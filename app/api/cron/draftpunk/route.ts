import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allRows } from "@/lib/readAll";
import { decide, quietAt, type AutoState, type Reading } from "@/lib/draftpunk/autopilot";
import { inkbirdSet, inkbirdStatuses, tuyaReady, tuyaUsage, TUYA_SLOW, TUYA_STOP } from "@/lib/draftpunk/tuya";
import { normalize } from "@/lib/draftpunk/defaults";
import { sendEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/config";
import type { Recipe } from "@/lib/draftpunk/types";
import { watched } from "@/lib/jobRunner";
import { pushTo } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * DraftPunk's fermentation autopilot, every 5 minutes (Nick, Dec 3 2026: "every 5 minutes for now") (Vercel Cron, vercel.json; CRON_SECRET like the others):
 * 1. reads every chamber's Inkbird through the Tuya cloud (when TUYA_* is set) into dp_readings;
 * 2. for each brew with autopilot on, moves it to its next fermentation step when the step's trigger is met and sets
 *    that chamber's Inkbird to the new step's temperature (only on a step change, so a brewer's own change by hand isn't
 *    fought: a mismatch is an alarm instead);
 * 3. emails the brewer each alarm, at most once every 6 hours per kind.
 */
async function runGET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const admin = createAdminClient();
  const now = new Date().toISOString();
  const out: string[] = [];

  // 1. chamber logging
  const { data: chambers } = await admin.from("dp_chambers").select("id, owner_id, name, device_id");
  const live = new Map<string, { tempF?: number; setF?: number }>();
  // the controllers are read every 15 minutes, all in one call, to stay inside Tuya's monthly free quota (see lib/draftpunk/tuya.ts)
  // slower as the month's calls add up, and not at all once Tuya says the quota is out (tuyaUsage, lib/draftpunk/tuya.ts)
  const use = tuyaReady() ? await tuyaUsage() : null;
  const mins = new Date().getUTCMinutes();
  const slow = !!use && use.calls >= TUYA_SLOW;
  const onlyAuto = !!use && use.calls >= TUYA_STOP;
  let withDevice = (chambers || []).filter((c) => c.device_id);
  if (onlyAuto) {
    const { data: autos } = await admin.from("dp_brews").select("measured").eq("measured->autopilot->>on", "true");
    const ids = new Set((autos || []).map((b) => (b.measured as { chamberId?: string })?.chamberId).filter(Boolean));
    withDevice = withDevice.filter((c) => ids.has(c.id as string));
  }
  if (use?.quotaOut) out.push(`Inkbirds: Tuya quota used up this month (${use.calls} calls): not read until the 1st`);
  if (tuyaReady() && !use?.quotaOut && withDevice.length && (slow ? mins < 5 : mins % 15 < 5)) {
    try {
      const got = await inkbirdStatuses(withDevice.map((c) => c.device_id as string));
      for (const ch of withDevice) {
        const s = got.get(ch.device_id as string);
        if (!s || s instanceof Error) { out.push(`${ch.name}: ${s?.message || "no answer"}`); continue; }
        live.set(ch.id as string, s);
        if (s.tempF != null) await admin.from("dp_readings").insert({ owner_id: ch.owner_id, chamber_id: ch.id, source: "inkbird", color: ch.name, temp_f: Math.round(s.tempF * 10) / 10, set_f: s.setF != null ? Math.round(s.setF * 10) / 10 : null });
      }
    } catch (e) { out.push(`Inkbirds: ${(e as Error).message}`); }
  }

  // 2 and 3. autopilot
  const { data: brews } = await admin.from("dp_brews").select("id, owner_id, recipe_snapshot, measured").eq("measured->autopilot->>on", "true");
  for (const b of brews || []) {
    const m = (b.measured || {}) as { og?: number; chamberId?: string; tiltColor?: string; autopilot: AutoState; alarmsOff?: string[]; beerTolF?: number };
    const r = normalize(b.recipe_snapshot as Recipe);
    const since = new Date(Date.now() - 8 * 86400000).toISOString();
    const [{ data: tilt }, { data: cham }] = await Promise.all([
      allRows((a, z) => admin.from("dp_readings").select("sg, temp_f, source, read_at").eq("brew_id", b.id).eq("source", "tilt").gte("read_at", since).order("read_at").order("id").range(a, z)),
      m.chamberId ? admin.from("dp_readings").select("sg, temp_f, set_f, source, read_at").eq("chamber_id", m.chamberId).gte("read_at", new Date(Date.now() - 6 * 3600000).toISOString()).order("read_at") : Promise.resolve({ data: [] }),
    ]);
    const st: AutoState = { ...m.autopilot, events: m.autopilot.events || [], lastAlert: m.autopilot.lastAlert || {} };
    const d = decide(r, st, (tilt || []) as Reading[], (cham || []) as Reading[], { og: m.og, beerTolF: m.beerTolF });
    const ch = (chambers || []).find((c) => c.id === m.chamberId);
    if (d.advanced) {
      st.stage = d.stage; st.stageStart = now;
      st.events = [{ at: now, text: d.advanced }, ...st.events].slice(0, 100);
      if (ch?.device_id && tuyaReady() && d.targetF != null) {
        try { await inkbirdSet(ch.device_id as string, d.targetF); st.sentF = d.targetF; st.trim = 0; st.trimAt = now; st.events.unshift({ at: now, text: `Set ${ch.name} to ${d.targetF}°F` }); }
        catch (e) { st.events.unshift({ at: now, text: `Couldn't set ${ch.name}: ${(e as Error).message}` }); d.alarms.push({ key: "set-failed", text: `Couldn't set ${ch.name} to ${d.targetF}°F. Set it by hand.` }); }
      } else if (d.targetF != null) d.alarms.push({ key: `step-${d.stage}`, text: `${d.advanced}. Set the chamber to ${d.targetF}°F now.` });
    }
    // holding the beer on its temperature: the chamber follows the trim (only when the trim moves, so a change by hand
    // between moves is an alarm, not a fight)
    const cs = ch ? live.get(ch.id as string) : undefined;
    st.trim = d.trim;
    // the plan changed some other way (a step moved by hand on the brew page or here, a schedule edited): send the
    // chamber what the plan wants now. sentF is what the autopilot last sent, so a chamber changed by hand at the
    // controller still shows as set-mismatch below instead of being overwritten (Nick, Dec 8 2026: moved to Free rise
    // by hand and the Inkbird stayed at 63°F)
    if (!d.advanced && !d.trimNote && d.setF != null && st.sentF !== d.setF && ch?.device_id && tuyaReady()) {
      try { await inkbirdSet(ch.device_id as string, d.setF); st.sentF = d.setF; st.events = [{ at: now, text: `Set ${ch.name} to ${d.setF}°F for ${d.step?.name}` }, ...st.events].slice(0, 100); if (cs) cs.setF = d.setF; }
      catch (e) { st.events = [{ at: now, text: `Couldn't set ${ch.name}: ${(e as Error).message}` }, ...st.events].slice(0, 100); d.alarms.push({ key: "set-failed", text: `Couldn't set ${ch.name} to ${d.setF}°F. Set it by hand.` }); }
    }
    if (d.trimNote && !d.advanced) {
      st.trimAt = now;
      if (ch?.device_id && tuyaReady() && d.setF != null) {
        try { await inkbirdSet(ch.device_id as string, d.setF); st.sentF = d.setF; st.events = [{ at: now, text: d.trimNote }, ...st.events].slice(0, 100); if (cs) cs.setF = d.setF; }
        catch (e) { st.events = [{ at: now, text: `Couldn't set ${ch.name}: ${(e as Error).message}` }, ...st.events].slice(0, 100); }
      }
    }
    // a chamber set by hand to something else
    if (cs?.setF != null && d.setF != null && Math.abs(cs.setF - d.setF) > 1 && !d.advanced && !d.trimNote) d.alarms.push({ key: "set-mismatch", text: `${ch!.name} is set to ${cs.setF}°F; ${d.step?.name} wants ${d.setF}°F.` });
    // alarms: email the brewer, once per 6 hours per kind
    const fresh = d.alarms.filter((a) => !(m.alarmsOff || []).includes(a.key) && !(a.once && quietAt(Date.now())) && (!st.lastAlert?.[a.key] || (!a.once && Date.now() - new Date(st.lastAlert[a.key]).getTime() > 6 * 3600000)));
    if (fresh.length) {
      const { data: u } = await admin.auth.admin.getUserById(b.owner_id as string);
      const to = u?.user?.email;
      const link = `${SITE_URL}/draftpunk/brews/${b.id}`;
      if (to) await sendEmail({ to, subject: `DraftPunk: ${r.name}: ${fresh[0].text.slice(0, 60)}`, html: `<p><b>${esc(r.name)}</b></p><ul>${fresh.map((a) => `<li>${esc(a.text)}</li>`).join("")}</ul><p><a href="${link}">Open the brew log</a></p>` });
      // and the phone (Nick, Dec 7 2026: "set some alarms so that if something goes wrong, I'm alerted")
      if (to) await pushTo(admin, to, { title: `${r.name}: ${fresh.length > 1 ? `${fresh.length} alarms` : "alarm"}`, body: fresh.map((a) => a.text).join(" · ").slice(0, 240), url: `/draftpunk/brews/${b.id}`, tag: `dp-alarm-${b.id}` }, "draftpunk").catch(() => undefined);
      for (const a of fresh) { st.lastAlert = { ...(st.lastAlert || {}), [a.key]: now }; st.events = [{ at: now, text: `Alarm: ${a.text}` }, ...st.events].slice(0, 100); }
    }
    await admin.from("dp_brews").update({ measured: { ...m, autopilot: st, alarms: d.alarms, lastCheck: now } }).eq("id", b.id);
    out.push(`${r.name}: step ${d.stage + 1}${d.advanced ? " (moved on)" : ""}, ${d.alarms.length} alarms`);
  }
  return NextResponse.json({ ok: true, ran: out });
}

/** written down as it runs, and checked every 15 minutes (lib/jobRunner.ts) */
export const GET = watched("draftpunk", runGET);

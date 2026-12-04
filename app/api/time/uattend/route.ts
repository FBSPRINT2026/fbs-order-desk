import { NextResponse } from "next/server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { uaPunches, uaRaw, uaSkipped, uaUserFields, uaUsers, uattendReady, type UaPunch, type UaUser } from "@/lib/uattend";
import { addDays, localDay, localToIso } from "@/lib/timeclock";
import { settleDoubleEntries } from "@/lib/timeclockServer";
import { allRows } from "@/lib/readAll";
import { watched } from "@/lib/jobRunner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * uAttend → our time clock (read-only from uAttend; nothing is ever written back to it).
 *   GET  (the database's schedule, every 2 minutes in shop hours, with the sync token): the last 3 weeks of punches
 *        (fixes made in uAttend to earlier days come over too).
 *   POST (an owner/admin on Time Clock → Import): { from, to } brings history over, a month at a time; {} = the same
 *        quick sync now.
 * Employees are matched by uAttend user ID, then by name (the ID is saved on the match). Anyone uAttend has who isn't on
 * our list is added (active in uAttend: a new hire; otherwise a former employee), so every punch is kept (Nick, Oct 20: "I'm audited… I have to be able to go
 * back the last three years and show everybody's punches"); they're reported so they can be linked or brought back.
 * A punch changed in uAttend is voided here and the new one added (unless someone edited it here).
 * Status (last run, last success, last error, counts) is kept in uattend_sync for the pages to show.
 */
type Admin = ReturnType<typeof createAdminClient>;
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();

/**
 * uAttend users → our employees. By uAttend ID, then by full name, then by last name + first name starting the same
 * (Kelsey / Kelsy). Sept 30 Nicholas said never add anyone from uAttend; Oct 20 the audit records come first: anyone
 * left over is added as a FORMER employee (off the clock, off the active list, not sent to the face clock), named as
 * in uAttend, so none of their punches are skipped. They're still reported, so a wrong match can be fixed by hand.
 */
async function matchUsers(admin: Admin, users: UaUser[]) {
  const { data } = await admin.from("employees").select("id, first_name, last_name, uattend_id");
  const emps = (data || []) as { id: string; first_name: string; last_name: string; uattend_id: string | null }[];
  const byUa = new Map(emps.filter((e) => e.uattend_id).map((e) => [e.uattend_id!, e.id]));
  const free = emps.filter((e) => !e.uattend_id);
  let linked = 0, added = 0;
  const unmatched: string[] = [];
  const take = async (u: UaUser, e: { id: string }) => { await admin.from("employees").update({ uattend_id: u.id }).eq("id", e.id); byUa.set(u.id, e.id); free.splice(free.indexOf(e as never), 1); linked++; };
  for (const u of users) {
    if (byUa.has(u.id)) continue;
    const full = norm(`${u.first} ${u.last}`), fn = norm(u.first), ln = norm(u.last);
    let hit = free.find((e) => norm(`${e.first_name} ${e.last_name}`) === full);
    if (!hit && ln) { const c = free.filter((e) => norm(e.last_name) === ln && fn && norm(e.first_name).slice(0, 3) === fn.slice(0, 3)); if (c.length === 1) hit = c[0]; }
    if (!hit && !ln && fn) { const c = free.filter((e) => norm(e.first_name) === fn); if (c.length === 1) hit = c[0]; }
    if (hit) { await take(u, hit); continue; }
    // keep their punches, linked by uAttend ID. Someone still active in uAttend is a new hire (Oct 30, Nick: "Terena
    // Nino is a new person"): on the list and in the Payroll Center, waiting for a pay rate; anyone else is a former employee
    const { data: made } = await admin.from("employees").insert({ first_name: u.first || "uAttend", last_name: u.last || `#${u.id}`, email: u.email || "", uattend_id: u.id, active: !!u.active, end_date: null,
      notes: u.active ? `New from uAttend (#${u.id}) on ${new Date().toISOString().slice(0, 10)}. Set their pay rate and how they're paid.` : `Added from uAttend (#${u.id}) on ${new Date().toISOString().slice(0, 10)} to keep their punch history. Not on the employee list.` }).select("id").maybeSingle();
    if (made?.id) { byUa.set(u.id, made.id as string); added++; }
    unmatched.push(`${u.first} ${u.last}`.trim() + ` (uAttend #${u.id})${u.active ? "" : " · former"}`);
  }
  return { byUa, linked, added, unmatched };
}

async function run(admin: Admin, from: string, to: string, withUsers: boolean) {
  const summary = { from, to, punches: 0, added: 0, updated: 0, linked: 0, newEmployees: 0, unknown: 0, unmatched: [] as string[] };
  let map: Map<string, string> | null = null;
  let usersDone = false, usersBlocked = "";
  // the user list; if uAttend won't give it (403 on /user), people are matched from the names on their punches instead
  const users = async (fallback: UaUser[]) => { if (usersBlocked) return fallback; try { return await uaUsers(); } catch (e) { const m = e instanceof Error ? e.message : String(e); if (!/ 403 /.test(m)) throw e; usersBlocked = m; return fallback; } };
  if (withUsers) { const got = await users([]); if (!usersBlocked) { const r = await matchUsers(admin, got); map = r.byUa; summary.linked = r.linked; summary.newEmployees = r.added; summary.unmatched = r.unmatched; usersDone = true; } }
  // a month at a time (uAttend allows up to three per request)
  for (let a = from; a <= to; a = addDays(a, 31)) {
    const b = addDays(a, 30) < to ? addDays(a, 30) : to;
    const ps = await uaPunches(a, b);
    summary.punches += ps.length;
    if (!ps.length) continue;
    if (!map || (!usersDone && ps.some((p) => !map!.has(p.user)))) {
      // (whether they're still active isn't known from a punch: they come in as former until someone checks)
      const fromPunches = [...new Map(ps.map((p) => [p.user, { id: p.user, first: p.first, last: p.last, active: false, email: "" }])).values()];
      const r = await matchUsers(admin, await users(fromPunches)); map = r.byUa; summary.linked += r.linked; summary.newEmployees += r.added; summary.unmatched = r.unmatched; usersDone = !usersBlocked;
    }
    const keys = [...new Set(ps.map((p) => p.key))], have = new Set<string>();
    for (let i = 0; i < keys.length; i += 300) {
      const { data } = await admin.from("time_punches").select("uattend_id").in("uattend_id", keys.slice(i, i + 300));
      for (const r of (data || []) as { uattend_id: string }[]) have.add(r.uattend_id);
    }
    const ins: Record<string, unknown>[] = [], seen = new Set<string>();
    for (const p of ps) {
      const emp = map.get(p.user); if (!emp) { summary.unknown++; continue; }
      if (have.has(p.key) || seen.has(p.key)) continue;
      seen.add(p.key);
      ins.push({ employee_id: emp, kind: p.kind, at: p.at, source: "uattend", uattend_id: p.key, note: "uAttend" });
    }
    // a punch changed or removed in uAttend: the old one here is voided (never deleted), unless someone edited it here.
    // Only from the second day of the window on (a shift that started the day before isn't in this report).
    const live = new Set(keys), fromIso = localToIso(addDays(a, 1), 0), toIso = localToIso(addDays(b, 1), 0);
    const emps = [...new Set(ps.map((p) => map!.get(p.user)).filter(Boolean))] as string[];
    if (emps.length && fromIso < toIso) {
      const { data: old } = await allRows((r0, r1) => admin.from("time_punches").select("id, uattend_id").eq("source", "uattend").eq("voided", false).is("edited_at", null).in("employee_id", emps).gte("at", fromIso).lt("at", toIso).order("id").range(r0, r1), 5000);
      const stale = ((old || []) as { id: string; uattend_id: string | null }[]).filter((r) => r.uattend_id && !live.has(r.uattend_id)).map((r) => r.id);
      for (let i = 0; i < stale.length; i += 200) await admin.from("time_punches").update({ voided: true, note: "Changed or removed in uAttend" }).in("id", stale.slice(i, i + 200));
      summary.updated += stale.length;
    }
    for (let i = 0; i < ins.length; i += 500) {
      const { data, error } = await admin.from("time_punches").upsert(ins.slice(i, i + 500), { onConflict: "uattend_id", ignoreDuplicates: true }).select("id");
      if (error) throw new Error(error.message);
      summary.added += (data || []).length;
    }
  }
  // a clock-in / clock-out now entered both in uAttend and here (a stand-in added on the issues list, a wall-clock
  // scan): the later entry wins, the other is voided
  const doubles = await settleDoubleEntries(admin, localToIso(addDays(from, -1), 0), localToIso(addDays(to, 2), 0));
  return { ...summary, doubles, skipped: uaSkipped(), usersBlocked: usersBlocked || undefined };
}

async function record(admin: Admin, ok: boolean, info: unknown, error = "") {
  const now = new Date().toISOString();
  await admin.from("uattend_sync").update(ok ? { last_run_at: now, last_ok_at: now, last_error: null, last_error_at: null, last_summary: info } : { last_run_at: now, last_error: error.slice(0, 500), last_error_at: now }).eq("id", 1);
}

async function runGET(req: Request) {
  const admin = createAdminClient();
  const { data: ps } = await admin.from("printavo_sync").select("token").eq("id", 1).single();
  if (!ps || req.headers.get("x-sync-token") !== (ps as { token: string }).token) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  if (!uattendReady()) { await record(admin, false, null, "The uAttend API key isn't set up yet (Vercel → UATTEND_API_KEY)."); return NextResponse.json({ error: "no key" }); }
  const today = localDay(new Date());
  // ?raw=<uAttend user id>&back=N: what uAttend sends for one person (read only, nothing saved), for checking the fields
  const raw = new URL(req.url).searchParams.get("raw");
  if (raw) { const n = Math.max(1, Math.min(31, +(new URL(req.url).searchParams.get("back") || 3) || 3)); try { return NextResponse.json(await uaRaw(addDays(today, -n), today, +raw || undefined, +(new URL(req.url).searchParams.get("max") || 40) || 40)); } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 }); } }
  const sp = new URL(req.url).searchParams;
  // ?bring=1&from=&to= (Nov 9, Nick: "if a person has a punch in uAttend… and doesn't have a punch here, can you bring in
  // those punches… I don't want to turn the sync back on"): uAttend's punches for people already linked here, each one
  // only when they have no punch here within 30 minutes of it (from any clock), never one still ahead of now. Nothing
  // else the sync does (no new employees, no voiding). &dry=1 lists what it would add.
  if (sp.get("bring") && /^\d{4}-\d{2}-\d{2}$/.test(sp.get("from") || "") && /^\d{4}-\d{2}-\d{2}$/.test(sp.get("to") || "")) {
    try {
      const dry = !!sp.get("dry");
      const ps = await uaPunches(sp.get("from")!, sp.get("to")!);
      const { data: es } = await admin.from("employees").select("id, first_name, last_name, uattend_id").not("uattend_id", "is", null);
      const byUa = new Map(((es || []) as { id: string; first_name: string; last_name: string; uattend_id: string }[]).map((e) => [e.uattend_id, e]));
      const ids = [...new Set(ps.map((p) => byUa.get(p.user)?.id).filter(Boolean))] as string[];
      const lo = new Date(Date.parse(localToIso(sp.get("from")!, 0)) - 864e5).toISOString(), hi = new Date(Date.parse(localToIso(sp.get("to")!, 0)) + 2 * 864e5).toISOString();
      const { data: mine } = ids.length ? await admin.from("time_punches").select("employee_id, at, uattend_id").in("employee_id", ids).gte("at", lo).lt("at", hi).limit(5000) : { data: [] };
      const ours = (mine || []) as { employee_id: string; at: string; uattend_id: string | null }[];
      const keys = new Set(ours.map((r) => r.uattend_id).filter(Boolean));
      const add: Record<string, unknown>[] = [], skipped: string[] = [], who = (p: UaPunch) => `${p.first} ${p.last}`.trim();
      const before = [...ours]; // only punches already here count as "already a punch" (not a lunch start brought in just now)
      for (const p of ps) {
        const e = byUa.get(p.user);
        if (!e) { skipped.push(`${who(p)} ${p.kind} ${p.at}: not linked here`); continue; }
        if (keys.has(p.key)) continue;
        if (Date.parse(p.at) > Date.now()) { skipped.push(`${who(p)} ${p.kind} ${p.at}: still ahead of now`); continue; }
        // typed in by hand in uAttend: it fills whole days ahead (Nov 4: Yolanda's, voided), so those wait for a person
        if (/manual/i.test(p.how || "")) { skipped.push(`${who(p)} ${p.kind} ${p.at}: typed in by hand in uAttend, check it`); continue; }
        const near = before.find((r) => r.employee_id === e.id && Math.abs(Date.parse(r.at) - Date.parse(p.at)) <= 30 * 60000);
        if (near) { skipped.push(`${who(p)} ${p.kind} ${p.at}: already a punch here at ${near.at}`); continue; }
        add.push({ employee_id: e.id, kind: p.kind, at: p.at, source: "uattend", uattend_id: p.key, note: "uAttend (brought in by hand, Nov 9)" });
        keys.add(p.key);
      }
      if (!dry && add.length) { const { error } = await admin.from("time_punches").upsert(add, { onConflict: "uattend_id", ignoreDuplicates: true }); if (error) throw new Error(error.message); }
      const name = new Map(((es || []) as { id: string; first_name: string; last_name: string }[]).map((e) => [e.id, `${e.first_name} ${e.last_name}`]));
      return NextResponse.json({ dry, added: add.map((r) => `${name.get(r.employee_id as string)} ${r.kind} ${r.at}`), skipped });
    } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 }); }
  }
  // ?fields=1: the field names uAttend keeps on a person (names only), e.g. whether it has pay rates
  if (sp.get("fields")) { try { return NextResponse.json({ fields: await uaUserFields() }); } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 }); } }
  // ?from=yyyy-mm-dd&to=yyyy-mm-dd (four months or less): history, for the 3-year catch-up run from the database
  const hf = sp.get("from") || "", ht = sp.get("to") || "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(hf) && /^\d{4}-\d{2}-\d{2}$/.test(ht)) {
    if (hf > ht || Date.parse(ht) - Date.parse(hf) > 125 * 86400000) return NextResponse.json({ error: "Four months or less, from before to." }, { status: 400 });
    try { const s = await run(admin, hf, ht, true); await record(admin, true, s); return NextResponse.json(s); }
    catch (e) { const m = e instanceof Error ? e.message : String(e); await record(admin, false, null, m); return NextResponse.json({ error: m, from: hf, to: ht }, { status: 502 }); }
  }
  const { data: st } = await admin.from("uattend_sync").select("users_at").eq("id", 1).single();
  // the employee list once every 6 hours (and whenever a punch comes from someone we don't know)
  const usersDue = !st?.users_at || Date.now() - Date.parse(st.users_at as string) > 6 * 3600000;
  try {
    // ?back=N (up to 120 days) catches up history; the schedule itself reads the last 3 weeks every run, so a punch
    // fixed in uAttend after the day (Oct 28, Nick: "Jose went in and fixed them… they're not taking them off the list":
    // Juan's missing clock-out on Oct 19, added in uAttend later) comes over and the issue clears
    const back = Math.max(1, Math.min(120, Math.round(+(new URL(req.url).searchParams.get("back") || 21)) || 21));
    const s = await run(admin, addDays(today, -back), today, usersDue);
    await record(admin, true, s);
    if (usersDue) await admin.from("uattend_sync").update({ users_at: new Date().toISOString() }).eq("id", 1);
    return NextResponse.json(s);
  } catch (e) { const m = e instanceof Error ? e.message : String(e); await record(admin, false, null, m); return NextResponse.json({ error: m }, { status: 502 }); }
}

export async function POST(req: Request) {
  const v = await getViewer();
  if (!v.user || !v.isStaff) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const { data: me } = await v.supabase.from("staff").select("role").eq("email", v.email).maybeSingle();
  if (!["owner", "admin"].includes((me?.role as string) || "")) return NextResponse.json({ error: "Only an owner or admin can sync uAttend." }, { status: 403 });
  if (!uattendReady()) return NextResponse.json({ error: "The uAttend API key isn't set up yet. Add it in Vercel as UATTEND_API_KEY (Production), then redeploy." }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  // { fields: true }: which fields uAttend has on a person (names only), e.g. whether it keeps pay rates
  if (b.fields) { try { return NextResponse.json({ fields: await uaUserFields() }); } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 }); } }
  const today = localDay(new Date());
  const ok = (d: unknown) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
  const from = ok(b.from) ? (b.from as string) : addDays(today, -1), to = ok(b.to) ? (b.to as string) : today;
  if (from > to) return NextResponse.json({ error: "From is after to." }, { status: 400 });
  // about 4 months per click keeps each request well inside the time limit; bigger ranges run in steps from the page
  if (Date.parse(to) - Date.parse(from) > 125 * 86400000) return NextResponse.json({ error: "Pick four months or less at a time." }, { status: 400 });
  const admin = createAdminClient();
  try {
    const s = await run(admin, from, to, true);
    await record(admin, true, s);
    await admin.from("uattend_sync").update({ users_at: new Date().toISOString() }).eq("id", 1);
    return NextResponse.json(s);
  } catch (e) { const m = e instanceof Error ? e.message : String(e); await record(admin, false, null, m); return NextResponse.json({ error: m }, { status: 502 }); }
}

/** written down as it runs, and checked every 15 minutes (lib/jobRunner.ts) */
export const GET = watched("uattend", runGET);

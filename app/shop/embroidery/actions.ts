"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { estimate, mergeProduction, needsForOrder, type Machine } from "@/lib/production";
import { orderGroups, COMMITTED_STATUSES, type Order, type Design } from "@/lib/pricing";
import { currentSewFile, digitizeState, liveSewout, type DgzSewout } from "@/lib/digitizeStatus";
import { needleThreads, stopColors } from "@/lib/needleThreads";
import { groupPictures } from "@/lib/mockupFresh";
import { guessHex, lineColor, mainLine } from "@/lib/mockup";
import { sewFilesOf } from "@/lib/brands";
import { bySize } from "@/lib/checkinShared";
import type { DigitizedSet } from "@/lib/digitizedFiles";
import type { Worksheet } from "@/lib/worksheet";
import { checkinJobs } from "@/lib/checkin";
import type { CheckJob } from "@/lib/checkinShared";
import { moveOnIfPrinted } from "@/lib/partsPrinted";
import { openOnMachine, closeOpenOnMachine } from "@/lib/machineHandoff";
import { allRows } from "@/lib/readAll";

/**
 * Embroidery Control (Nick, Dec 2 2026: "for now, we just need to simplify the schedule process for embroidery… she
 * should just have a list… start job… select the machine… the amount of heads… that will start the schedule and move
 * things down"). One page for the embroidery room's iPad (FBS-EMB), Maria and Amanda:
 *  - Floor: what's sewing on each machine, what's being cleaned up, and the jobs next in Amanda's order (Bulk / Carts /
 *    All My Sons), with whether their goods are counted and when they're really needed. Start job puts it on the
 *    schedule on that machine from now, at the heads picked, and the jobs after it move down.
 *  - Line up: Amanda's order (emb_rank), Run next, and when it's really needed (need_by); carts with the same logo are
 *    suggested together.
 * Nothing here makes a schedule: the schedule follows what's started.
 */
export type NeedBy = { day?: string; how?: "pickup" | "ship" | "deliver"; time?: string; note?: string };
export type EmbJob = {
  orderId: string; number: number; job: string; customer: string; pcs: number; stitches: number; logos: string[]; logoKey: string;
  due: string | null; rank: number | null; needBy: NeedBy | null; goods: "counted" | "issue" | "partial" | "here" | "not"; /** where its logos are in digitizing: the furthest behind */ dgz: DgzWhere; kind: "bulk" | "cart" | "ams";
  firm: boolean; rush: boolean; priority: boolean; /** why it is high priority (orders.priority_note) */ priorityNote: string; delivery: string | null; status: string; slotId: string | null;
};
export type DgzWhere = "need" | "asked" | "done" | "sent" | "ok";
export type EmbRun = { slotId: string; orderId: string; number: number; job: string; customer: string; pcs: number; machine: string; status: "running" | "paused"; startedAt: string | null; /** when it was paused (the time it stopped sewing) */ pausedAt: string | null; note: string; heads: number | null; /** stitches a minute it's set to run at (the pencil), else the shop's */ spm: number | null; minutes: number };
export type EmbClean = { orderId: string; number: number; job: string; customer: string; pcs: number; delivery: string | null; since: string | null };
export type EmbMachine = { id: string; name: string; heads: number };
export type EmbFloor = { /** the shop's stitches a minute (flats), Settings → Production */ spm: number; machines: EmbMachine[]; running: EmbRun[]; cleaning: EmbClean[]; next: EmbJob[]; today: string };

const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) });
async function staff() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) throw new Error("Staff only.");
  return { by: String(v.email || "staff"), admin: createAdminClient() };
}
const localDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const nowMin = () => { const p = new Date().toLocaleTimeString("en-GB", { timeZone: "America/Chicago", hour12: false }).split(":"); return +p[0] * 60 + +p[1]; };
const isCart = (s: string) => /\bcart\b|cart\s*#/i.test(s);
const isAms = (s: string) => /^\s*AMS\b|all my sons/i.test(s);
const embGroups = (o: Order) => orderGroups(o).filter((g) => !g.sample && g.imprints.some((im) => im.method === "embroidery"));
const pcsOf = (gs: ReturnType<typeof embGroups>) => gs.reduce((t, g) => t + g.lines.reduce((s, l) => s + Object.values(l.sizes || {}).reduce((a, q) => a + (+q || 0), 0), 0), 0);

async function prodSettings(admin: ReturnType<typeof createAdminClient>) {
  const { data } = await admin.from("settings").select("data").eq("id", 1).maybeSingle();
  return mergeProduction((data?.data as { production?: unknown } | null)?.production);
}
const embMachines = (ps: ReturnType<typeof mergeProduction>) => ps.machines.filter((m) => m.type === "embroidery" && m.active !== false);

export async function loadEmbFloor(): Promise<{ ok: true; floor: EmbFloor } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const ps = await prodSettings(admin);
    const machs = embMachines(ps), ids = machs.map((m) => m.id);
    const [{ data: sl }, { data: os }] = await Promise.all([
      allRows((a, b) => admin.from("production_slots").select("id, order_id, machine, status, started_at, progress_at, note, minutes, label").in("machine", ids).neq("status", "scheduled").not("order_id", "is", null).gte("day", localDay(new Date(Date.now() - 45 * 86400000))).order("id").range(a, b), 5000),
      admin.from("orders").select("id, number, nickname, status, due_date, groups, lines, emb_rank, need_by, delivery_method, firm, rush, priority, priority_note, updated_at, customers(company, name, is_test)").is("discarded_at", null).in("status", ["approved", "blanks", "production", "fulfillment"]).limit(1000),
    ]);
    type O = Order & { id: string; number: number; nickname: string | null; status: string; due_date: string | null; emb_rank: number | null; need_by: NeedBy | null; delivery_method: string | null; firm?: boolean | null; rush?: boolean | null; priority?: boolean | null; priority_note?: string | null; updated_at: string; customers: { company?: string; name?: string; is_test?: boolean } | null };
    const orders = ((os || []) as unknown as O[]).filter((o) => !o.customers?.is_test && embGroups(o).length);
    const byId = new Map(orders.map((o) => [o.id, o]));
    const slots = (sl || []) as { id: string; order_id: string; machine: string; status: string; started_at: string | null; note: string | null; minutes: number; label: string | null }[];
    const cust = (o: O) => o.customers?.company || o.customers?.name || "";
    const running: EmbRun[] = slots.filter((s) => s.status === "running" || s.status === "paused").map((s) => {
      const o = byId.get(s.order_id);
      return { slotId: s.id, orderId: s.order_id, number: o?.number || 0, job: o?.nickname || s.label || "", customer: o ? cust(o) : "", pcs: o ? pcsOf(embGroups(o)) : 0, machine: s.machine, status: s.status as "running" | "paused", startedAt: s.started_at, pausedAt: s.status === "paused" ? s.progress_at || null : null, note: s.note || "", heads: +((s.note || "").match(/(\d+) of \d+ heads/)?.[1] || 0) || null, spm: +((s.note || "").match(/(\d+) st\/min/)?.[1] || 0) || null, minutes: s.minutes };
    });
    const doneOrOn = new Set(slots.map((s) => s.order_id));
    const cleaning: EmbClean[] = orders.filter((o) => o.status === "fulfillment").map((o) => ({ orderId: o.id, number: o.number, job: o.nickname || "", customer: cust(o), pcs: pcsOf(embGroups(o)), delivery: o.delivery_method, since: o.updated_at }));
    const queue = orders.filter((o) => ["approved", "blanks", "production"].includes(o.status) && !doneOrOn.has(o.id));
    // goods: where they are, the same answer as Goods & Receiving (counted, here not counted, on the way / not here, a problem)
    const today = localDay(new Date());
    const gj = await checkinJobs(admin, today, today, null, true).catch(() => ({ jobs: [] as CheckJob[], problems: [] as CheckJob[] }));
    const gState = new Map<string, string>([...gj.jobs, ...gj.problems].map((j) => [j.ref, j.state]));
    const dgzOf = await dgzStates(admin, queue);
    const next: EmbJob[] = queue.map((o) => {
      const gs = embGroups(o), prints = gs.flatMap((g) => g.imprints.filter((im) => im.method === "embroidery"));
      const logos = [...new Set(prints.map((im) => im.design_id).filter(Boolean) as string[])].sort();
      const st = Math.max(0, ...prints.map((im) => +((im as unknown as { stitches?: number }).stitches || 0)));
      const g = gState.get(o.id);
      const name = o.nickname || "";
      return { orderId: o.id, number: o.number, job: name, customer: cust(o), pcs: pcsOf(gs), stitches: st, logos, logoKey: logos.join("+"), due: o.due_date, rank: o.emb_rank, needBy: o.need_by, goods: g === "checked" ? "counted" : g === "issue" ? "issue" : g === "ready" ? "here" : g === "partial" ? "partial" : "not", dgz: dgzOf.get(o.id) || "ok",
        // Cedar Promo's carts (MEI and their other little clients) are set aside; Cedar Promo's regular orders are bulk (Nick, Dec 2 2026)
        kind: isAms(name) ? "ams" : isCart(name) && /cedar\s*promo/i.test(cust(o)) ? "cart" : "bulk", firm: !!o.firm, rush: !!o.rush, priority: !!o.priority, priorityNote: o.priority_note || "", delivery: o.delivery_method, status: o.status, slotId: null } as EmbJob;
    }).sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || (a.needBy?.day || a.due || "9999").localeCompare(b.needBy?.day || b.due || "9999") || a.number - b.number);
    return { ok: true, floor: { spm: ps.embroidery?.spmFlat || 700, machines: machs.map((m) => ({ id: m.id, name: m.name.replace(/^Embroidery\s*·\s*/, ""), heads: m.heads || 1 })), running, cleaning, next, today: localDay(new Date()) } };
  } catch (e) { return fail(e); }
}

/** about how long a job takes on that machine at those heads */
export async function embEstimate(orderId: string, machine: string, heads: number): Promise<{ ok: true; minutes: number } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const ps = await prodSettings(admin);
    const m = embMachines(ps).find((x) => x.id === machine);
    const { data: o } = await admin.from("orders").select("groups, lines, number, nickname").eq("id", orderId).maybeSingle();
    if (!m || !o) throw new Error("That job or machine isn't there.");
    const need = needsForOrder(ps, o as unknown as Order).find((n) => n.type === "embroidery");
    if (!need) throw new Error("This job has no embroidery.");
    return { ok: true, minutes: estimate(ps, need, { ...m, heads: Math.max(1, Math.min(m.heads || 1, heads)) } as Machine).minutes };
  } catch (e) { return fail(e); }
}

/**
 * Start job: on that machine from now, at the heads picked (fewer than the machine has: why). Another job still on the
 * machine is asked about first (done, or still being cleaned up), the same question as the phone's press timer.
 */
export async function embStart(p: { orderId: string; machine: string; heads: number; why?: string; prior?: "finishing" | "done" }): Promise<{ ok: true } | { ok: false; error: string } | { ok: false; ask: { number: number; job: string }[] }> {
  try {
    const { admin, by } = await staff();
    const ps = await prodSettings(admin);
    const m = embMachines(ps).find((x) => x.id === p.machine);
    if (!m) throw new Error("Pick a machine.");
    if (p.prior) await closeOpenOnMachine(admin, m.id, p.orderId, p.prior, by);
    else { const open = await openOnMachine(admin, m.id, p.orderId); if (open.length) return { ok: false, ask: open.map((x) => ({ number: x.number, job: x.job })) }; }
    const { data: o } = await admin.from("orders").select("id, groups, lines, number, nickname, status").eq("id", p.orderId).maybeSingle();
    if (!o) throw new Error("That job isn't there.");
    const heads = Math.max(1, Math.min(m.heads || 1, Math.round(p.heads || m.heads || 1)));
    const need = needsForOrder(ps, o as unknown as Order).find((n) => n.type === "embroidery");
    if (!need) throw new Error("This job has no embroidery.");
    const minutes = estimate(ps, need, { ...m, heads } as Machine).minutes;
    const now = new Date().toISOString(), today = localDay(new Date()), at = nowMin();
    const note = `${heads} of ${m.heads} heads${heads < (m.heads || 1) && p.why ? ` · ${p.why}` : ""}`;
    // its booking, if it has one not started (it moves here), else a new one
    const { data: own } = await admin.from("production_slots").select("id, machine").eq("order_id", p.orderId).eq("status", "scheduled").in("machine", embMachines(ps).map((x) => x.id)).order("day").limit(1);
    const row = { machine: m.id, day: today, minutes, start_min: at, position: 0, status: "running", started_at: now, progress: 0, progress_at: now, note, updated_at: now };
    let slotId = ((own || []) as { id: string }[])[0]?.id;
    if (slotId) await admin.from("production_slots").update(row).eq("id", slotId);
    else {
      const ins = await admin.from("production_slots").insert({ ...row, order_id: p.orderId, kind: "embroidery", label: need.label, source: "emb_control" }).select("id").single();
      if (ins.error) throw new Error(ins.error.message);
      slotId = ins.data.id as string;
    }
    await admin.from("production_slot_log").insert({ slot_id: slotId, order_id: p.orderId, machine: m.id, action: "start", progress: 0, note: `Started on Embroidery Control · ${note}`, by });
    if (["approved", "blanks"].includes(String(o.status))) {
      await admin.from("orders").update({ status: "production" }).eq("id", p.orderId);
      await admin.from("order_events").insert({ order_id: p.orderId, kind: "status", detail: "production", actor: by });
    }
    return { ok: true };
  } catch (e) { return fail(e); }
}

/**
 * Change the heads a job on a machine is sewing on (Amanda, Dec 3 2026: "when a job is already assigned to a machine…
 * adjust the heads… sometimes that changes"). What's sewn so far stays; the rest is figured at the new heads, so its
 * finish and the jobs after it move with it. Fewer than the machine has says why, like Start job.
 */
/** the heads a job sews on and the stitches a minute it runs at, changed mid-run (the pencil on the Hub's machine card;
 *  Nick, Dec 3 2026: "something… about run speed… stitches per minute… so that it can adjust the time"): what's sewn so
 *  far stays, the rest is timed again at the new heads and speed */
export async function embHeads(slotId: string, heads: number, why?: string, spm?: number): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { admin, by } = await staff();
    const ps = await prodSettings(admin);
    const { data: s } = await admin.from("production_slots").select("id, order_id, machine, status, started_at, progress_at, minutes, note").eq("id", slotId).maybeSingle();
    if (!s || !["running", "paused"].includes(String(s.status))) throw new Error("That job isn't on a machine.");
    const sp = spm && spm > 0 ? Math.max(100, Math.min(1500, Math.round(spm))) : 0;
    const m = embMachines(ps).find((x) => x.id === s.machine);
    if (!m) throw new Error("That machine isn't an embroidery machine.");
    const h = Math.max(1, Math.min(m.heads || 1, Math.round(heads)));
    const { data: o } = await admin.from("orders").select("id, groups, lines").eq("id", s.order_id).maybeSingle();
    const need = o ? needsForOrder(ps, o as unknown as Order).find((n) => n.type === "embroidery") : null;
    const stop = s.status === "paused" && s.progress_at ? +new Date(s.progress_at) : Date.now();
    const used = s.started_at ? Math.max(0, Math.round((stop - +new Date(s.started_at)) / 60000)) : 0;
    const left = s.minutes ? Math.max(0, 1 - used / s.minutes) : 1;
    // a speed set on the pencil times the whole job at it (flats and caps alike: it's what this run is sewing at)
    const ps2 = sp ? { ...ps, embroidery: { ...ps.embroidery, spmFlat: sp, spmCap: sp } } : ps;
    const full = need ? estimate(ps2, need, { ...m, heads: h } as Machine).minutes : s.minutes;
    const minutes = Math.max(used + 1, Math.round(used + left * full));
    const was = String(s.note || "").match(/(\d+) of \d+ heads/)?.[1];
    const note = `${h} of ${m.heads} heads${h < (m.heads || 1) && why ? ` · ${why}` : ""}${sp ? ` · ${sp} st/min` : ""}`;
    const now = new Date().toISOString();
    await admin.from("production_slots").update({ minutes, note, updated_at: now }).eq("id", slotId);
    await admin.from("production_slot_log").insert({ slot_id: slotId, order_id: s.order_id, machine: s.machine, action: "heads", note: `Embroidery Hub · heads ${was || m.heads} → ${note}`, by });
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Pause / Resume / Move to cleaning up / Complete on a job that's on a machine */
export async function embAct(slotId: string, action: "pause" | "resume" | "cleaning" | "complete", why?: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { admin, by } = await staff();
    const { data: s } = await admin.from("production_slots").select("id, order_id, machine, status, started_at, progress, progress_at").eq("id", slotId).maybeSingle();
    if (!s) throw new Error("That job isn't on a machine.");
    const now = new Date().toISOString();
    if (action === "pause") await admin.from("production_slots").update({ status: "paused", progress_at: now, updated_at: now }).eq("id", slotId);
    else if (action === "resume") await admin.from("production_slots").update({ status: "running", progress_at: now, updated_at: now }).eq("id", slotId);
    else {
      const fin = s.status === "paused" && s.progress_at && s.progress_at < now ? s.progress_at : now;
      await admin.from("production_slots").update({ status: "done", finished_at: fin, started_at: s.started_at || now, progress: 1, progress_at: fin, updated_at: now }).eq("id", slotId);
      await moveOnIfPrinted(admin, s.order_id, by, action === "cleaning" ? "fulfillment" : "ready");
    }
    await admin.from("production_slot_log").insert({ slot_id: slotId, order_id: s.order_id, machine: s.machine, action: action === "cleaning" || action === "complete" ? "done" : action, note: `Embroidery Control · ${action === "cleaning" ? "sewn, moved to cleaning up" : action === "complete" ? "sewn and cleaned up: complete" : action}${why ? ` · ${why}` : ""}`, by });
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Mark ready: cleaned up, on to the pickup shelf, shipping or delivery (the order's own Ready) */
export async function embReady(orderId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { admin, by } = await staff();
    const r = await moveOnIfPrinted(admin, orderId, by, "ready");
    if (!r) {
      const { data: o } = await admin.from("orders").select("status").eq("id", orderId).maybeSingle();
      if (o?.status === "fulfillment") throw new Error("Another part of this order (screen print or heat press) isn't done yet.");
    }
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Amanda's order: the jobs in the order she wants them (1, 2, 3…) */
export async function embRank(orderIds: string[]): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    for (let i = 0; i < orderIds.length; i++) await admin.from("orders").update({ emb_rank: i + 1 }).eq("id", orderIds[i]);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** when it's really needed (Amanda), or null to clear it */
export async function embNeedBy(orderId: string, need: NeedBy | null): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { admin, by } = await staff();
    const clean = need && (need.day || need.how || need.time || need.note) ? { ...(need.day ? { day: String(need.day).slice(0, 10) } : {}), ...(need.how ? { how: need.how } : {}), ...(need.time ? { time: String(need.time).slice(0, 20) } : {}), ...(need.note ? { note: String(need.note).slice(0, 300) } : {}) } : null;
    await admin.from("orders").update({ need_by: clean }).eq("id", orderId);
    await admin.from("order_events").insert({ order_id: orderId, kind: "note", detail: clean ? `Really needed: ${[clean.day, clean.how, clean.time, clean.note].filter(Boolean).join(" · ")}` : "Really needed: cleared", actor: by });
    return { ok: true };
  } catch (e) { return fail(e); }
}

/* ── The embroidery work order (Nick, Dec 2 2026, option E1: "the main thing that she needs to be able to see are the
   threads, how it would sew on each piece, garment"): each logo once, with its picture, size, stitches, the thread on
   each needle (lib/needleThreads.ts, the same as the printed work order) and the sew order, then every garment it sews on. */
export type EmbNeedle = { needle: number; label: string; hex: string };
export type EmbWoLogo = {
  key: string; location: string; name: string; pic: string; size: string; stitches: number; colors: number; stops: number;
  file: string; dst: "ok" | "emb" | "none"; /** the stitch file itself, to draw when there's no picture */ dstUrl: string; stopHex: string[]; fabric: string; /** the group's mockup pictures */ mocks: string[]; needles: EmbNeedle[]; seq: number[]; details: string[];
  garments: { name: string; sizes: [string, number][]; total: number }[];
};
export type EmbWo = { logos: EmbWoLogo[]; note: string };

export async function embWorkOrder(orderId: string): Promise<{ ok: true; wo: EmbWo } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const { data: o } = await admin.from("orders").select("id, groups, lines, notes").eq("id", orderId).maybeSingle();
    if (!o) return { ok: false, error: "That job isn't here." };
    const gs = embGroups(o as unknown as Order);
    const dIds = [...new Set(gs.flatMap((g) => g.imprints.filter((im) => im.method === "embroidery").map((im) => im.design_id).filter(Boolean) as string[]))];
    const { data: ds } = dIds.length ? await admin.from("designs").select("id, name, specs, preview_path").in("id", dIds) : { data: [] };
    const dById = new Map(((ds || []) as unknown as (Design & { name: string })[]).map((d) => [d.id, d]));
    const { data: inn } = await admin.from("order_internal").select("production_notes").eq("order_id", orderId).maybeSingle();
    const byKey = new Map<string, EmbWoLogo>();
    const picPaths: Record<string, string> = {}, dstPaths: Record<string, string> = {}, mockPaths: Record<string, string[]> = {};
    const logoPv = Object.fromEntries([...dById.values()].map((d) => [d.id, (d as { preview_path?: string }).preview_path || ""]));
    for (const g of gs) for (const im of g.imprints.filter((x) => x.method === "embroidery")) {
      const d = im.design_id ? dById.get(im.design_id) || null : null;
      const f = currentSewFile(im, d ? (sewFilesOf(d) as unknown as DigitizedSet[]) : undefined) || (im.emb?.file as DigitizedSet | undefined);
      const ws = f?.ws as Worksheet | undefined;
      const key = `${im.design_id || im.id}|${im.location}|${im.size}`;
      let L = byKey.get(key);
      if (!L) {
        const seq: number[] = [];
        for (const s of ws?.sequence || []) if (seq[seq.length - 1] !== s.needle) seq.push(s.needle);
        const emb = im.emb || {};
        L = {
          key, location: im.location || "Embroidery", name: d?.name || "Logo",
          pic: "", size: f?.wIn ? `${f.wIn.toFixed(2)}" × ${(f.hIn || 0).toFixed(2)}"` : im.size || "",
          stitches: f?.stitches || ws?.stitches || +((im as unknown as { stitches?: number }).stitches || 0) || emb.estStitches || 0,
          colors: f?.colors || ws?.colors || needleThreads(ws, im.inks || "").filter((t) => !t.skip).length,
          stops: ws?.stops || 0, file: f?.name || "", dst: f ? (f.embOnly ? "emb" : "ok") : "none",
          needles: needleThreads(ws, im.inks || "").filter((t) => !t.skip).map((t) => ({ needle: t.needle, label: t.label, hex: t.hex })),
          seq, details: [emb.backing ? `Backing: ${emb.backing}` : "", emb.topping && emb.topping !== "None" ? `Topping: ${emb.topping}` : "", emb.puff ? (emb.puffNote || "3D puff") : "", emb.metallic ? "Metallic thread" : "", im.notes || ""].filter(Boolean),
          garments: [], dstUrl: "", stopHex: stopColors(ws, im.inks || ""), fabric: guessHex(lineColor(mainLine(g.lines))) || "#F4F4F1", mocks: [],
        };
        const pic = f?.pic?.path || d?.preview_path || "";
        if (pic) picPaths[key] = pic;
        // no picture of the logo: the stitch file is drawn instead (Nick, Dec 3 2026: #50155 "No picture")
        else if (f?.path && !f.embOnly) dstPaths[key] = f.path;
        byKey.set(key, L);
      }
      // the group's mockup (ours, a visual mockup, the customer's own: groupPictures, the same everywhere)
      mockPaths[key] = [...new Set([...(mockPaths[key] || []), ...groupPictures(g, true, logoPv)])];
      for (const l of g.lines || []) {
        const sizes = Object.entries(l.sizes || {}).map(([k, v]) => [k, +(v || 0)] as [string, number]).filter(([, v]) => v > 0).sort((a, b) => bySize(a[0], b[0]));
        const total = sizes.reduce((a, [, v]) => a + v, 0);
        if (!total) continue;
        L.garments.push({ name: [l.style, l.color, l.garment && !l.style ? l.garment : ""].filter(Boolean).join(" ") || l.garment || "Garment", sizes, total });
      }
    }
    const sign = async (paths: string[]) => { const u = [...new Set(paths.filter(Boolean))]; if (!u.length) return new Map<string, string>(); const { data } = await admin.storage.from("proofs").createSignedUrls(u, 3600); return new Map((data || []).map((r, i) => [u[i], r?.signedUrl || ""])); };
    const urls = await sign([...Object.values(picPaths), ...Object.values(dstPaths), ...Object.values(mockPaths).flat()]);
    for (const [k, L] of byKey) {
      L.pic = urls.get(picPaths[k]) || ""; L.dstUrl = urls.get(dstPaths[k]) || "";
      L.mocks = (mockPaths[k] || []).map((x) => urls.get(x) || "").filter(Boolean).slice(0, 4);
    }
    return { ok: true, wo: { logos: [...byKey.values()], note: ((inn?.production_notes as string) || (o as { notes?: string }).notes || "").trim() } };
  } catch (e) { return fail(e); }
}

/* ── Sew-outs on the Hub (Nick, Dec 2 2026: "a sew out section… jobs to sew out, ready to sew out… take that picture
   straight from this iPad, send it for approval"): where each embroidered print on an open order is in digitizing
   (digitizeState, the same answer as the Digitizing page); each opens on Digitizing, which does the sew-out itself. */
export type EmbSew = { key: string; orderId: string; number: number; job: string; location: string; logo: string; state: "done" | "sent"; changes: boolean; since: string | null };
export type EmbDgzCounts = { need: number; asked: number; done: number; sent: number };
export async function embSewouts(): Promise<{ ok: true; ready: EmbSew[]; waiting: EmbSew[]; changes: EmbSew[]; counts: EmbDgzCounts } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const { data: os } = await admin.from("orders").select("id, number, nickname, groups, lines, customers(is_test)").is("discarded_at", null).in("status", COMMITTED_STATUSES as unknown as string[]).limit(1000);
    const orders = ((os || []) as unknown as (Order & { id: string; number: number; nickname: string | null; customers: { is_test?: boolean } | null })[]).filter((o) => !o.customers?.is_test && embGroups(o).length);
    const dIds = [...new Set(orders.flatMap((o) => embGroups(o).flatMap((g) => g.imprints.map((im) => im.design_id).filter(Boolean) as string[])))];
    const ds: Design[] = [];
    for (let i = 0; i < dIds.length; i += 200) { const { data } = await admin.from("designs").select("id, name, specs").in("id", dIds.slice(i, i + 200)); ds.push(...((data || []) as unknown as Design[])); }
    const dById = new Map(ds.map((d) => [d.id, d]));
    const oIds = orders.map((o) => o.id);
    const sws: (DgzSewout & { created_at?: string })[] = [];
    for (let i = 0; i < oIds.length; i += 200) { const { data } = await admin.from("sewouts").select("order_id, imprint_id, status, archived_at, sent_at, created_at, version").in("order_id", oIds.slice(i, i + 200)).order("version", { ascending: false }); sws.push(...((data || []) as DgzSewout[])); }
    const out: EmbSew[] = [];
    // the Digitizing card's numbers: each embroidered print on an open order by where it is (the Digitizing page's stages)
    const counts: EmbDgzCounts = { need: 0, asked: 0, done: 0, sent: 0 };
    for (const o of orders) for (const g of embGroups(o)) for (const im of g.imprints.filter((x) => x.method === "embroidery")) {
      const d = im.design_id ? dById.get(im.design_id) || null : null;
      const live = liveSewout(sws, o.id, im.id);
      const st = digitizeState(im, d, live);
      if (st.state in counts) counts[st.state as keyof EmbDgzCounts]++;
      if (st.state !== "done" && st.state !== "sent") continue;
      out.push({ key: `${o.id}:${im.id}`, orderId: o.id, number: o.number, job: o.nickname || "", location: im.location || "", logo: (d as { name?: string } | null)?.name || "", state: st.state, changes: st.changes || live?.status === "changes", since: live?.sent_at || live?.created_at || null });
    }
    out.sort((a, b) => a.number - b.number);
    return { ok: true, counts, ready: out.filter((x) => x.state === "done" && !x.changes), waiting: out.filter((x) => x.state === "sent"), changes: out.filter((x) => x.state === "done" && x.changes) };
  } catch (e) { return fail(e); }
}

/** each order's embroidery, by where its logos are in digitizing (the Digitizing page's answer, digitizeState): the one
 *  furthest behind (needs digitizing, requested, needs sew-out, waiting on approval, ready) */
async function dgzStates(admin: ReturnType<typeof createAdminClient>, orders: (Order & { id: string })[]): Promise<Map<string, DgzWhere>> {
  const out = new Map<string, DgzWhere>();
  const dIds = [...new Set(orders.flatMap((o) => embGroups(o).flatMap((g) => g.imprints.map((im) => im.design_id).filter(Boolean) as string[])))];
  const ds: Design[] = [];
  for (let i = 0; i < dIds.length; i += 200) { const { data } = await admin.from("designs").select("id, specs").in("id", dIds.slice(i, i + 200)); ds.push(...((data || []) as unknown as Design[])); }
  const dById = new Map(ds.map((d) => [d.id, d]));
  const oIds = orders.map((o) => o.id), sws: DgzSewout[] = [];
  for (let i = 0; i < oIds.length; i += 200) { const { data } = await admin.from("sewouts").select("order_id, imprint_id, status, archived_at, sent_at, created_at, version").in("order_id", oIds.slice(i, i + 200)).order("version", { ascending: false }); sws.push(...((data || []) as DgzSewout[])); }
  const rank: DgzWhere[] = ["need", "asked", "done", "sent", "ok"];
  for (const o of orders) {
    let worst = 4;
    for (const g of embGroups(o)) for (const im of g.imprints.filter((x) => x.method === "embroidery")) {
      const st = digitizeState(im, im.design_id ? dById.get(im.design_id) || null : null, liveSewout(sws, o.id, im.id)).state as DgzWhere;
      worst = Math.min(worst, Math.max(0, rank.indexOf(st)));
    }
    out.set(o.id, rank[worst]);
  }
  return out;
}

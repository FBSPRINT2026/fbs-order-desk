"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { estimate, mergeProduction, needsForOrder, type Machine } from "@/lib/production";
import { orderGroups, type Order } from "@/lib/pricing";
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
  due: string | null; rank: number | null; needBy: NeedBy | null; goods: "counted" | "issue" | "partial" | "not"; kind: "bulk" | "cart" | "ams";
  firm: boolean; rush: boolean; priority: boolean; delivery: string | null; status: string; slotId: string | null;
};
export type EmbRun = { slotId: string; orderId: string; number: number; job: string; customer: string; pcs: number; machine: string; status: "running" | "paused"; startedAt: string | null; note: string; heads: number | null; minutes: number };
export type EmbClean = { orderId: string; number: number; job: string; customer: string; pcs: number; delivery: string | null; since: string | null };
export type EmbMachine = { id: string; name: string; heads: number };
export type EmbFloor = { machines: EmbMachine[]; running: EmbRun[]; cleaning: EmbClean[]; next: EmbJob[]; today: string };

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
      allRows((a, b) => admin.from("production_slots").select("id, order_id, machine, status, started_at, note, minutes, label").in("machine", ids).neq("status", "scheduled").not("order_id", "is", null).gte("day", localDay(new Date(Date.now() - 45 * 86400000))).order("id").range(a, b), 5000),
      admin.from("orders").select("id, number, nickname, status, due_date, groups, lines, emb_rank, need_by, delivery_method, firm, rush, priority, updated_at, customers(company, name, is_test)").is("discarded_at", null).in("status", ["approved", "blanks", "production", "fulfillment"]).limit(1000),
    ]);
    type O = Order & { id: string; number: number; nickname: string | null; status: string; due_date: string | null; emb_rank: number | null; need_by: NeedBy | null; delivery_method: string | null; firm?: boolean | null; rush?: boolean | null; priority?: boolean | null; updated_at: string; customers: { company?: string; name?: string; is_test?: boolean } | null };
    const orders = ((os || []) as unknown as O[]).filter((o) => !o.customers?.is_test && embGroups(o).length);
    const byId = new Map(orders.map((o) => [o.id, o]));
    const slots = (sl || []) as { id: string; order_id: string; machine: string; status: string; started_at: string | null; note: string | null; minutes: number; label: string | null }[];
    const cust = (o: O) => o.customers?.company || o.customers?.name || "";
    const running: EmbRun[] = slots.filter((s) => s.status === "running" || s.status === "paused").map((s) => {
      const o = byId.get(s.order_id);
      return { slotId: s.id, orderId: s.order_id, number: o?.number || 0, job: o?.nickname || s.label || "", customer: o ? cust(o) : "", pcs: o ? pcsOf(embGroups(o)) : 0, machine: s.machine, status: s.status as "running" | "paused", startedAt: s.started_at, note: s.note || "", heads: +((s.note || "").match(/(\d+) of \d+ heads/)?.[1] || 0) || null, minutes: s.minutes };
    });
    const doneOrOn = new Set(slots.map((s) => s.order_id));
    const cleaning: EmbClean[] = orders.filter((o) => o.status === "fulfillment").map((o) => ({ orderId: o.id, number: o.number, job: o.nickname || "", customer: cust(o), pcs: pcsOf(embGroups(o)), delivery: o.delivery_method, since: o.updated_at }));
    const queue = orders.filter((o) => ["approved", "blanks", "production"].includes(o.status) && !doneOrOn.has(o.id));
    // goods: the latest count of each
    const qIds = queue.map((o) => o.id);
    const goods = new Map<string, string>();
    for (let i = 0; i < qIds.length; i += 200) {
      const { data: ck } = await admin.from("goods_checkins").select("order_id, status, created_at").in("order_id", qIds.slice(i, i + 200)).order("created_at", { ascending: false });
      for (const c of (ck || []) as { order_id: string; status: string }[]) if (!goods.has(c.order_id)) goods.set(c.order_id, c.status);
    }
    const next: EmbJob[] = queue.map((o) => {
      const gs = embGroups(o), prints = gs.flatMap((g) => g.imprints.filter((im) => im.method === "embroidery"));
      const logos = [...new Set(prints.map((im) => im.design_id).filter(Boolean) as string[])].sort();
      const st = Math.max(0, ...prints.map((im) => +((im as unknown as { stitches?: number }).stitches || 0)));
      const g = goods.get(o.id);
      const name = o.nickname || "";
      return { orderId: o.id, number: o.number, job: name, customer: cust(o), pcs: pcsOf(gs), stitches: st, logos, logoKey: logos.join("+"), due: o.due_date, rank: o.emb_rank, needBy: o.need_by, goods: g === "complete" ? "counted" : g === "issue" ? "issue" : g ? "partial" : "not", kind: isAms(name) ? "ams" : isCart(name) ? "cart" : "bulk", firm: !!o.firm, rush: !!o.rush, priority: !!o.priority, delivery: o.delivery_method, status: o.status, slotId: null } as EmbJob;
    }).sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || (a.needBy?.day || a.due || "9999").localeCompare(b.needBy?.day || b.due || "9999") || a.number - b.number);
    return { ok: true, floor: { machines: machs.map((m) => ({ id: m.id, name: m.name.replace(/^Embroidery\s*·\s*/, ""), heads: m.heads || 1 })), running, cleaning, next, today: localDay(new Date()) } };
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

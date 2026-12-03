import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { suggestEmailOrder } from "@/lib/ai/emailOrder";
import { createOrderFromDraft } from "@/lib/emailOrderCreate";
import { requestSource } from "@/lib/simpleOrderSource";
import { customerTrainings, trainingSaid, trainingWords, type Training } from "@/lib/orderTrainings";

/**
 * The morning run (Amanda, Dec 3 2026: "go into the Job Center every morning and automatically input cart orders and
 * AMS helper orders without me having to ask"; 6 AM weekdays). Which jobs it makes is set on the order training, never
 * in code: a training with "Each morning: make them by themselves" (TrainingDefaults.auto_make) has every portal request
 * it's for (its words in the job's name, PO or the customer's own order type, as Cedar's "Cart") filled in by the one
 * Create order reader (lib/ai/emailOrder.ts suggestEmailOrder, with that customer's trainings, examples, logos and program
 * prices) and saved where the request is, keeping its number (lib/emailOrderCreate.ts createOrderFromDraft). Saved as a
 * quote, never approved: whoever turned it on gets one to-do listing what was made and what the reader guessed, to check.
 * A request is tried once a day; one it couldn't make stays a request, with why on its history.
 */
export const MORNING_BY = "Morning run";
const PER_RUN = 15;

type Req = { id: string; number: number; customer_id: string; nickname: string | null; po_number: string | null; order_lane: string | null; simple_order: { about?: string } | null; submitted_at: string | null; created_at: string };

/** the auto-make trainings that cover a request (its name, PO, their order type and, for a simple order, their words) */
export function autoTrainingFor(ts: Training[], r: Pick<Req, "nickname" | "po_number" | "order_lane" | "simple_order">): Training | null {
  const text = [r.nickname, r.po_number, r.order_lane, r.simple_order?.about].filter(Boolean).join(" \n ");
  return ts.find((t) => t.defaults?.auto_make && trainingWords(t.when_words).length && trainingSaid(t, text)) || null;
}

export async function morningOrders(admin: SupabaseClient, deadline: number, o: { only?: string[]; by?: string } = {}): Promise<{ made: string[]; failed: string[]; skipped: number }> {
  const made: string[] = [], failed: string[] = [];
  const { data: trs } = await admin.from("order_trainings").select("id, customer_id, name, when_words, rules, defaults").is("archived_at", null).eq("defaults->>auto_make", "true");
  const custs = [...new Set(((trs || []) as Training[]).map((t) => t.customer_id))];
  if (!custs.length) return { made, failed, skipped: 0 };
  let q = admin.from("orders").select("id, number, customer_id, nickname, po_number, order_lane, simple_order, submitted_at, created_at")
    .eq("status", "request").is("discarded_at", null).in("customer_id", custs).gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()).order("created_at").order("id").limit(200);
  if (o.only?.length) q = q.in("id", o.only);
  const { data: rs } = await q;
  const reqs = (rs || []) as Req[];
  // tried today already (made, or couldn't be): left for a person
  const { data: tried } = reqs.length ? await admin.from("order_events").select("order_id").in("order_id", reqs.map((r) => r.id)).eq("actor", MORNING_BY).gte("created_at", new Date(Date.now() - 20 * 3600_000).toISOString()) : { data: [] };
  const triedIds = new Set(((tried || []) as { order_id: string }[]).map((t) => t.order_id));
  const byCust = new Map<string, Training[]>();
  for (const c of custs) byCust.set(c, await customerTrainings(admin, c).catch(() => []));
  const notify = new Map<string, string[]>();
  let skipped = 0, n = 0;
  for (const r of reqs) {
    const t = autoTrainingFor(byCust.get(r.customer_id) || [], r);
    if (!t) continue;
    // still being sent (files uploading) or already tried today: next time
    if (triedIds.has(r.id) || Date.now() - Date.parse(r.submitted_at || r.created_at) < 10 * 60_000) { skipped++; continue; }
    if (n >= PER_RUN || Date.now() > deadline - 90_000) { skipped++; continue; }
    n++;
    const label = `#${r.number} ${r.nickname || ""}`.trim();
    const say = async (detail: string) => { await admin.from("order_events").insert({ order_id: r.id, kind: "note", actor: MORNING_BY, detail: detail.slice(0, 2000) }); };
    try {
      const src = await requestSource(admin, r.id, MORNING_BY);
      if (!src.ok) throw new Error(src.error);
      const rd = await suggestEmailOrder(admin, src.activityId, MORNING_BY, {});
      if (!rd.ok) throw new Error(rd.error);
      const d = rd.draft;
      const guesses = (d.check || []).map((c) => `${c.q}${c.guess ? ` → went with: ${c.guess}` : ""}`);
      if (guesses.length) d.notes = [d.notes, `Made by the morning run; it went with its guesses on: ${guesses.join("; ")}`].filter(Boolean).join("\n").slice(0, 2000);
      const mk = await createOrderFromDraft(admin, MORNING_BY, { activityId: src.activityId, draft: d, status: "quote" });
      if (!mk.ok) throw new Error(mk.error);
      await say(`Made by the morning run from the request (order training "${t.name}"). Check it, then approve it.${guesses.length ? ` It guessed: ${guesses.join("; ")}` : ""}`);
      made.push(label);
      const who = String(t.defaults?.auto_by || o.by || "").toLowerCase();
      if (who) notify.set(who, [...(notify.get(who) || []), `✓ ${label}${guesses.length ? ` (guessed: ${guesses.join("; ")})` : ""}`]);
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      await say(`The morning run couldn't make this one: ${why}. It's still a request; make it with Create order.`).catch(() => null);
      failed.push(`${label}: ${why}`);
      const who = String(t.defaults?.auto_by || o.by || "").toLowerCase();
      if (who) notify.set(who, [...(notify.get(who) || []), `✗ ${label}: couldn't make it (${why})`]);
    }
  }
  // one to-do for whoever turned it on: what was made, to check and approve
  const day = new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", weekday: "short", month: "short", day: "numeric" });
  for (const [owner, rows] of notify) {
    const ok = rows.filter((x) => x.startsWith("✓")).length;
    await admin.from("tasks").insert({ owner, title: `Morning run ${day}: ${ok} order${ok === 1 ? "" : "s"} made${rows.length > ok ? `, ${rows.length - ok} couldn't be` : ""}: check and approve`.slice(0, 200),
      notes: rows.join("\n").slice(0, 3800), area: "shop", status: "open", source: "ai", url: "/shop/jobs", created_by: "assistant" });
  }
  return { made, failed, skipped };
}

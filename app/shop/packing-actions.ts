"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Order } from "@/lib/pricing";
import { fromFinalCount, leftToShip, shippedBefore, slipDiffs, slipGroups, slipPcs, type PackingSlip, type SlipGroup, type SlipRest, type SlipRows } from "@/lib/packingSlips";

/** Packing slips (lib/packingSlips.ts): what the fill-in step starts from, and saving / printing one. Staff only. */
export type SlipStart = { number: number; name: string; groups: SlipGroup[]; left: SlipRows; counted: SlipRows | null; countedAt: string | null; draft: PackingSlip | null; printed: number; n: number; shippedPcs: number };

async function staff() { const v = await getViewer(); return v.user && v.isStaff ? v : null; }

export async function slipStart(orderId: string): Promise<{ ok: true; start: SlipStart } | { ok: false; error: string }> {
  if (!(await staff())) return { ok: false, error: "Staff only." };
  const admin = createAdminClient();
  const { data: o } = await admin.from("orders").select("id, number, nickname, groups, lines").eq("id", orderId).maybeSingle();
  if (!o) return { ok: false, error: "Order not found." };
  const { data: sl } = await admin.from("packing_slips").select("*").eq("order_id", orderId).order("n").order("created_at");
  const slips = (sl || []) as PackingSlip[];
  const groups = slipGroups(o as unknown as Order);
  const before = shippedBefore(slips);
  const left = leftToShip(groups, before);
  // the crew's last post-print count, when there is one
  const { data: pc } = await admin.from("post_counts").select("lines, created_at").eq("order_id", orderId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const cl = (pc?.lines || []) as { style: string; color: string; size: string; post: number }[];
  const counted = cl.length && !slips.some((s) => s.status === "printed") ? fromFinalCount(groups, left, cl) : null;
  const printed = slips.filter((s) => s.status === "printed");
  const draft = slips.filter((s) => s.status === "draft").pop() || null;
  return { ok: true, start: { number: o.number as number, name: (o.nickname as string) || "", groups, left, counted, countedAt: counted ? (pc!.created_at as string) : null, draft, printed: printed.length, n: draft?.n || printed.length + 1, shippedPcs: Object.values(before).reduce((a, m) => a + slipPcs(m), 0) } };
}

/** save the slip (a draft to finish later, or printed: then it counts as shipped and is logged on the order) */
export async function saveSlip(orderId: string, x: { id?: string | null; rows: SlipRows; boxes: number | null; why: string; rest: SlipRest; print: boolean }): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const v = await staff();
  if (!v) return { ok: false, error: "Staff only." };
  const admin = createAdminClient();
  const st = await slipStart(orderId);
  if (!st.ok) return st;
  const ids = new Set(st.start.groups.flatMap((g) => g.lines.map((l) => l.id)));
  const rows: SlipRows = Object.fromEntries(Object.entries(x.rows || {}).filter(([lid]) => ids.has(lid)).map(([lid, m]) => [lid, Object.fromEntries(Object.entries(m || {}).map(([s, q]) => [s.slice(0, 12), Math.max(0, Math.min(99999, Math.round(+q || 0)))]).filter(([, q]) => +q > 0))]));
  const rec = { order_id: orderId, n: st.start.n, rows, boxes: x.boxes && x.boxes > 0 ? Math.min(999, Math.round(x.boxes)) : null, why: String(x.why || "").slice(0, 1000), rest: (["follow", "wont", "note"] as const).includes(x.rest) ? x.rest : "follow",
    status: x.print ? "printed" : "draft", printed_at: x.print ? new Date().toISOString() : null, created_by: v.email };
  const id = x.id || st.start.draft?.id || null;
  const res = id ? await admin.from("packing_slips").update(rec).eq("id", id).eq("order_id", orderId).eq("status", "draft").select("id").maybeSingle()
    : await admin.from("packing_slips").insert(rec).select("id").single();
  if (res.error || !res.data) return { ok: false, error: res.error?.message || "That slip was already printed; open Packing slip again." };
  if (x.print) {
    const d = slipDiffs(st.start.groups, st.start.left, rows), shipped = Object.values(rows).reduce((a, m) => a + slipPcs(m), 0);
    const left = Object.values(st.start.left).reduce((a, m) => a + slipPcs(m), 0);
    const restWord = d.short ? (rec.rest === "follow" ? `${d.short} to follow` : rec.rest === "wont" ? `${d.short} won't ship` : `${d.short} not shipped (noted)`) : "";
    await admin.from("order_events").insert({ order_id: orderId, kind: "note", actor: v.email,
      detail: `Packing slip ${st.start.n > 1 || rec.rest === "follow" && d.short ? `(shipment ${st.start.n}) ` : ""}printed: ${shipped} of ${left} pcs${rec.boxes ? ` in ${rec.boxes} boxes` : ""}${d.words.length ? `. Changed: ${d.words.join("; ")}` : ""}${restWord ? `. ${restWord}` : ""}${rec.why ? ` (${rec.why})` : ""}.`.slice(0, 2000) });
  }
  return { ok: true, id: res.data.id as string };
}

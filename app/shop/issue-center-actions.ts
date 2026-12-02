"use server";
import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mergeSettings } from "@/lib/pricing";
import { mergeProduction } from "@/lib/production";
import { closeIssue, listIssues, repsFor } from "@/lib/goodsIssues";
import type { GoodsIssue } from "@/lib/goodsIssueShared";

/**
 * The Issue Center on Goods & Receiving (Nick, Nov 16 2026: "one of them needs to say issues… issue center… we need to be
 * able to work the issues… SMS or email the customer, tell him what's up"). Every goods issue with what working it
 * needs: who it's for (the account's contact, phone, email), when the job runs, who at the shop is on it, and a log of
 * what was said and done. Telling the customer is done by a person: the portal message (and their email, by their
 * settings) through staffMessage, or a text from the shop's phone that's then marked as sent. Nothing goes by itself.
 */
type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };
export type LogEv = { at: string; by: string; what: string };
export type CenterIssue = GoodsIssue & {
  assignee: string; told_at: string | null; log: LogEv[];
  /** who's working it: us, or the customer (set by hand, else worked out: ballOf) */ ball: "us" | "customer" | "";
  /** the count that found it: who counted, when, what they wrote, how many boxes */ counted: { by: string; at: string; note: string; boxes: number | null; received: number; expected: number } | null;
  /** when the goods were delivered (the carrier's scan), how, and how many boxes */ delivered: { at: string; how: string; boxes: number } | null;
  customer: string; contact: string; phone: string; email: string; runs: string | null; press: string;
};
export type CenterCtx = { issues: CenterIssue[]; staff: { email: string; name: string }[]; me: string; shop: string; shopPhone: string; shipTo: string; reps: { customer_id: string | null; supplier: string; email: string }[] };

async function staff() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) throw new Error("Shop staff only.");
  return { email: v.email, admin: createAdminClient() };
}
const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) });

export async function issueCenter(): Promise<R<CenterCtx>> {
  try {
    const { email, admin } = await staff();
    const [base, { data: st }, { data: s }] = await Promise.all([
      listIssues(admin, null),
      admin.from("staff").select("email, name, role"),
      admin.from("settings").select("data").eq("id", 1).maybeSingle(),
    ]);
    const ids = base.map((i) => i.id);
    const { data: extra } = ids.length ? await admin.from("goods_issues").select("id, assignee, told_at, log, ball").in("id", ids) : { data: [] };
    const ex = new Map(((extra || []) as { id: string; assignee: string; told_at: string | null; log: LogEv[]; ball: string | null }[]).map((x) => [x.id, x]));
    // the count that found each one, and when its goods were delivered (Nick, Dec 1 2026: "who counted it in, what they found")
    const ckIds = [...new Set(base.map((i) => i.checkin_id).filter(Boolean))] as string[];
    const { data: cks } = ckIds.length ? await admin.from("goods_checkins").select("id, by, created_at, note, boxes, received, expected").in("id", ckIds) : { data: [] };
    const ck = new Map(((cks || []) as { id: string; by: string; created_at: string; note: string | null; boxes: number | null; received: number; expected: number }[]).map((c) => [c.id, c]));
    const ordIds = [...new Set(base.map((i) => i.order_id).filter(Boolean))] as string[], arcIds = [...new Set(base.map((i) => i.archived_order_id).filter(Boolean))] as string[];
    const [{ data: ml1 }, { data: ml2 }] = await Promise.all([
      ordIds.length ? admin.from("supplier_manifest_lines").select("order_id, archived_order_id, tracking, box, method, delivered_at, track_detail").in("order_id", ordIds).not("delivered_at", "is", null).limit(3000) : Promise.resolve({ data: [] }),
      arcIds.length ? admin.from("supplier_manifest_lines").select("order_id, archived_order_id, tracking, box, method, delivered_at, track_detail").in("archived_order_id", arcIds).not("delivered_at", "is", null).limit(3000) : Promise.resolve({ data: [] }),
    ]);
    type MLx = { order_id: string | null; archived_order_id: string | null; tracking: string; box: string | null; method: string; delivered_at: string; track_detail: string | null };
    const dlv = new Map<string, MLx[]>();
    for (const l of [...(ml1 || []), ...(ml2 || [])] as MLx[]) { const k = l.order_id || l.archived_order_id || ""; dlv.set(k, [...(dlv.get(k) || []), l]); }
    const deliveredOf = (i: GoodsIssue) => {
      // a carrier's delivery only: counting in marks lines delivered too ("Counted in by …"), and that's the count, not a delivery
      const ls = (dlv.get(i.order_id || i.archived_order_id || "") || []).filter((l) => !/^Counted in by/i.test(l.track_detail || ""));
      if (!ls.length) return null;
      const at = ls.map((l) => l.delivered_at).sort()[0];
      const trk = ls.map((l) => l.tracking).filter(Boolean)[0] || "";
      const how = /^1Z/i.test(trk) ? "UPS" : trk ? (ls[0].method || "Carrier") : /s&s|ss/i.test(i.supplier) ? "S&S truck" : ls[0].method || "";
      return { at, how, boxes: new Set(ls.map((l) => l.box || l.tracking).filter(Boolean)).size };
    };
    const custIds = [...new Set(base.map((i) => i.customer_id).filter(Boolean))] as string[];
    const { data: cs } = custIds.length ? await admin.from("customers").select("id, company, name, phone, email").in("id", custIds) : { data: [] };
    const cust = new Map(((cs || []) as { id: string; company: string; name: string; phone: string | null; email: string | null }[]).map((c) => [c.id, c]));
    const oIds = [...new Set(base.map((i) => i.order_id).filter(Boolean))] as string[];
    // the day each job runs and on which press (its first booking not done yet)
    const { data: slots } = oIds.length ? await admin.from("production_slots").select("order_id, day, status, machine").in("order_id", oIds).neq("status", "done").order("day") : { data: [] };
    const run = new Map<string, { day: string; machine: string }>();
    for (const x of (slots || []) as { order_id: string; day: string; machine: string | null }[]) if (!run.has(x.order_id)) run.set(x.order_id, { day: x.day, machine: x.machine || "" });
    const mList = mergeProduction((s?.data as Record<string, unknown> | null)?.production).machines;
    const mName = new Map(mList.map((m) => [m.id, m.name]));
    const settings = mergeSettings(s?.data);
    const issues: CenterIssue[] = base.map((i) => {
      const c = i.customer_id ? cust.get(i.customer_id) : undefined, x = ex.get(i.id), r = i.order_id ? run.get(i.order_id) : undefined;
      const c0 = i.checkin_id ? ck.get(i.checkin_id) : undefined;
      return { ...i, assignee: x?.assignee || "", told_at: x?.told_at || null, log: x?.log || [], ball: (x?.ball === "us" || x?.ball === "customer" ? x.ball : "") as CenterIssue["ball"],
        counted: c0 ? { by: c0.by, at: c0.created_at, note: c0.note || "", boxes: c0.boxes, received: c0.received, expected: c0.expected } : null,
        delivered: deliveredOf(i),
        customer: c?.company || c?.name || "", contact: c?.name || "", phone: c?.phone || "", email: c?.email || "",
        runs: r?.day || null, press: r ? mName.get(r.machine) || "" : "" };
    });
    const reps = await repsFor(admin, null);
    return { ok: true, issues, me: email, shop: settings.shop.name, shopPhone: settings.shop.phone || "", shipTo: [settings.shop.name, settings.shop.address].filter(Boolean).join("\n"), reps,
      staff: ((st || []) as { email: string; name: string; role: string }[]).filter((p) => !/@station\./.test(p.email)).map((p) => ({ email: p.email, name: p.name || p.email.split("@")[0] })).sort((a, b) => a.name.localeCompare(b.name)) };
  } catch (e) { return fail(e); }
}

async function note(admin: ReturnType<typeof createAdminClient>, id: string, by: string, what: string, more: Record<string, unknown> = {}) {
  const { data } = await admin.from("goods_issues").select("log").eq("id", id).maybeSingle();
  const log = [...(((data?.log as LogEv[]) || [])), { at: new Date().toISOString(), by, what: what.slice(0, 500) }].slice(-60);
  await admin.from("goods_issues").update({ ...more, log, updated_at: new Date().toISOString() }).eq("id", id);
}

/** who at the shop is working it */
export async function issueAssign(id: string, who: string): Promise<R> {
  try {
    const { email, admin } = await staff();
    await note(admin, id, email, who ? `Given to ${who.split("@")[0]}` : "Taken off everyone", { assignee: who });
    revalidatePath("/shop/receiving");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** who's working it now: us, or the customer (Nick, Dec 1 2026: "we're working it, customer's working it") */
export async function issueBall(id: string, ball: "us" | "customer"): Promise<R> {
  try {
    const { email, admin } = await staff();
    await note(admin, id, email, ball === "us" ? "We're on it" : "The customer's on it", { ball });
    revalidatePath("/shop/receiving");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** the supplier was emailed about it (from the person's own email: the page opens it written): we're on it */
export async function issueVendor(id: string, supplier: string, subject: string): Promise<R> {
  try {
    const { email, admin } = await staff();
    const { data: i } = await admin.from("goods_issues").select("status").eq("id", id).maybeSingle();
    if (!i) return { ok: false, error: "That issue isn't here." };
    const now = new Date().toISOString();
    await note(admin, id, email, `Emailed ${supplier}${subject ? `: ${subject}` : ""}`, { ball: "us", ...(i.status === "open" ? { status: "reported", reported_at: now, reported_by: email } : {}) });
    revalidatePath("/shop/receiving");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/**
 * Tell the customer: "portal" posts it on the order's goods conversation and emails them by their settings
 * (staffMessage); "text" records a text sent from the shop's phone (the page opens Messages with it written). Either way
 * the issue moves to Told them.
 */
export async function issueTell(id: string, how: "portal" | "text", body: string): Promise<R<{ emailed?: boolean }>> {
  try {
    const { email, admin } = await staff();
    const text = body.trim().slice(0, 3000);
    if (!text) return { ok: false, error: "Write the message first." };
    const { data: i } = await admin.from("goods_issues").select("order_id, status").eq("id", id).maybeSingle();
    if (!i) return { ok: false, error: "That issue isn't here." };
    let emailed = false;
    if (how === "portal") {
      if (!i.order_id) return { ok: false, error: "An old Printavo job has no portal conversation: text them instead." };
      const { staffMessage } = await import("@/app/shop/actions");
      const r = await staffMessage(i.order_id, text, [], "goods");
      if (!r.ok) return { ok: false, error: r.error || "Couldn't send it." };
      emailed = !!(r as { emailed?: boolean }).emailed;
    }
    const now = new Date().toISOString();
    await note(admin, id, email, how === "portal" ? `Told them in the portal${emailed ? " and by email" : ""}: "${text}"` : `Texted them: "${text}"`,
      { told_at: now, ball: "customer", ...(i.status === "open" ? { status: "reported", reported_at: now, reported_by: email } : {}) });
    revalidatePath("/shop/receiving");
    return { ok: true, emailed };
  } catch (e) { return fail(e); }
}

export type FixHow = "sending" | "short" | "ordering" | "extras" | "recount" | "other" | "note";
const FIX: Record<FixHow, { say: string; close: boolean }> = {
  sending: { say: "They're sending more", close: false },
  ordering: { say: "We're ordering the replacements", close: false },
  short: { say: "Printing it short: they OK'd it", close: true },
  extras: { say: "Used our extras", close: true },
  recount: { say: "Counted again: it's all here", close: true },
  other: { say: "Closed", close: true },
  note: { say: "Note", close: false },
};
/** how it gets fixed: on its way (Fix on the way) or done (closed, the order's goods hold lifted) */
export async function issueFix(id: string, how: FixHow, words = ""): Promise<R> {
  try {
    const { email, admin } = await staff();
    const f = FIX[how];
    if (!f) return { ok: false, error: "How?" };
    const say = `${f.say}${words.trim() ? `: ${words.trim()}` : ""}`;
    if (how === "note") { if (!words.trim()) return { ok: false, error: "Write the note." }; await note(admin, id, email, words.trim()); }
    else if (f.close) { await note(admin, id, email, say); await closeIssue(admin, id, email, say); }
    else await note(admin, id, email, say, { status: "replacing" });
    revalidatePath("/shop/receiving");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** open a closed one again */
export async function issueReopen(id: string): Promise<R> {
  try {
    const { email, admin } = await staff();
    const { staffIssue } = await import("@/app/goods-issue-actions");
    const r = await staffIssue(id, "reopen");
    if (!r.ok) return r;
    await note(admin, id, email, "Opened again");
    return { ok: true };
  } catch (e) { return fail(e); }
}

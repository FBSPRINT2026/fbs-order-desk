"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { siteMailbox } from "@/lib/siteEmail";
import { peopleOf } from "@/lib/customerEmailServer";
import { recipientsOf } from "@/lib/customerEmails";
import { orderShipped } from "@/app/shop/tracking-actions";
import { shipmentShipped } from "@/app/shop/customer-email-actions";
import type { ThirdParty } from "@/lib/thirdParty";
import { addressFromText } from "@/lib/shipping";

/**
 * Customer supplied labels (Nick, Dec 1 2026: "if they haven't supplied them yet… request from customer… upload the
 * dimensions… Tiger Blue sends us boxes all the time, and we have to give him back the dimensions… email him
 * automatically… he'll reply to portal at FBS print, and then it'll automatically upload the labels to the job").
 * Request labels emails the boxes from portal@ with "[FBS #<order>]" in the subject; the reply's labels are put on the job
 * by lib/labelReplies.ts (every 10 minutes, every 2 from 4 to 6 PM). Outbound prints them on the Zebra, then Mark
 * completed ships the order (components/shipping/ShippingCenter.tsx).
 */
async function staff() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) throw new Error("Staff only.");
  return { admin: createAdminClient(), by: String((v.staff as { name?: string } | null)?.name || v.email || "shop") };
}
const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) });
const esc = (s: string) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
type BoxIn = { length: number; width: number; height: number; weight: number };

export async function requestLabels(orderId: string, boxes: BoxIn[], note = "") {
  try {
    const { admin, by } = await staff();
    const bs = boxes.map((b) => ({ length: +b.length || 0, width: +b.width || 0, height: +b.height || 0, weight: +b.weight || 0 })).filter((b) => b.length && b.width && b.height && b.weight);
    if (!bs.length) return { ok: false as const, error: "Fill in every box's size and weight first." };
    const { data: o } = await admin.from("orders").select("id, number, nickname, po_number, customer_id, ship_to, third_party").eq("id", orderId).maybeSingle();
    if (!o?.customer_id) return { ok: false as const, error: "No customer on this order." };
    const { people, prefs } = await peopleOf(admin, o.customer_id);
    let to = recipientsOf(prefs, "shipped", people);
    if (!to.length) to = recipientsOf(prefs, "approvals", people);
    if (!to.length) return { ok: false as const, error: "No email for this customer." };
    const box = await siteMailbox();
    const replyTo = box?.email || "portal@fbsprint.com";
    const subject = `Shipping labels for #${o.number}${o.nickname ? ` · ${o.nickname}` : ""} [FBS #${o.number}]`;
    const rows = bs.map((b, i) => `<tr><td style="padding:4px 12px 4px 0"><b>Box ${i + 1}</b></td><td style="padding:4px 12px 4px 0">${b.length} × ${b.width} × ${b.height} in</td><td style="padding:4px 0">${b.weight} lb</td></tr>`).join("");
    const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1c2230;line-height:1.5">
<p>Your order <b>#${o.number}${o.nickname ? ` · ${esc(o.nickname)}` : ""}</b>${o.po_number ? ` (PO ${esc(o.po_number)})` : ""} is packed and ready to ship on your labels.</p>
<p>Please reply to this email with a shipping label for each box (PDF):</p>
<table style="border-collapse:collapse;margin:6px 0 12px">${rows}</table>
${o.ship_to ? `<p><b>Ship to</b><br>${esc(o.ship_to).replace(/\n/g, "<br>")}</p>` : ""}
${note.trim() ? `<p>${esc(note.trim()).replace(/\n/g, "<br>")}</p>` : ""}
<p>Just reply with the labels attached and keep <b>[FBS #${o.number}]</b> in the subject: they go straight onto your order and print here.</p>
<p>Thank you,<br>FBS Print</p></div>`;
    const sent: string[] = [];
    for (const t of to) if (await sendEmail({ to: t, subject, html, replyTo })) sent.push(t);
    if (!sent.length) return { ok: false as const, error: "The email didn't go out. Try again." };
    const tp = ((o.third_party as ThirdParty | null) || { carrier: "", account: "" }) as ThirdParty;
    await admin.from("orders").update({ third_party: { ...tp, supplied: true, requested: { at: new Date().toISOString(), by, to: sent, boxes: bs } } }).eq("id", orderId);
    await admin.from("order_events").insert({ order_id: orderId, kind: "customer_email", detail: `labels · Asked for shipping labels (${bs.length} box${bs.length === 1 ? "" : "es"}) to ${sent.join(", ")}`, actor: by });
    return { ok: true as const, to: sent };
  } catch (e) { return fail(e); }
}

/** their labels went to the Zebra (Outbound's Print labels) */
export async function labelsPrinted(orderId: string) {
  try {
    const { admin, by } = await staff();
    const { data: o } = await admin.from("orders").select("third_party").eq("id", orderId).maybeSingle();
    const tp = (o?.third_party as ThirdParty | null) || null;
    if (!tp?.supplied) return { ok: false as const, error: "Not on customer supplied labels." };
    await admin.from("orders").update({ third_party: { ...tp, printed_at: new Date().toISOString() } }).eq("id", orderId);
    await admin.from("order_events").insert({ order_id: orderId, kind: "note", detail: `Printed their ${tp.labels?.length || 0} shipping label${tp.labels?.length === 1 ? "" : "s"}`, actor: by });
    return { ok: true as const };
  } catch (e) { return fail(e); }
}

/** Mark completed: shipped on their labels, a box each with the tracking read off it; the order is done */
export async function suppliedShipped(orderId: string) {
  try {
    const { admin } = await staff();
    const { data: o } = await admin.from("orders").select("id, customer_id, ship_method, ship_to, third_party").eq("id", orderId).maybeSingle();
    const tp = (o?.third_party as ThirdParty | null) || null;
    const ls = tp?.labels || [];
    if (!o || !tp?.supplied || !ls.length) return { ok: false as const, error: "No labels on this order yet." };
    const carrier = ls.find((l) => l.carrier)?.carrier || (/fedex/i.test(o.ship_method || "") ? "FedEx" : /ups/i.test(o.ship_method || "") ? "UPS" : /usps/i.test(o.ship_method || "") ? "USPS" : "");
    const boxes = ls.map((l, i) => ({ n: i + 1, length: "", width: "", height: "", weight: "", file: { path: l.path, name: l.name, ...(l.page ? { page: l.page } : {}) }, ...(l.tracking ? { tracking: l.tracking } : {}) }));
    const now = new Date().toISOString();
    const { data: sh, error } = await admin.from("shipments").insert({ order_id: orderId, customer_id: o.customer_id, status: "shipped", shipped_at: now, ship_to: addressFromText(String(o.ship_to || ""), "", ""), bill_to: "supplied", bill_account: "", bill_zip: "", carrier, service: o.ship_method || "", boxes, rates: null, note: "On the customer's own labels", updated_at: now }).select("id").single();
    if (error || !sh) return { ok: false as const, error: error?.message || "Couldn't save the shipment." };
    const nums = ls.map((l) => l.tracking || "").filter(Boolean);
    await admin.from("orders").update({ tracking: nums.join(", ") }).eq("id", orderId);
    await orderShipped(orderId, sh.id);
    void shipmentShipped(sh.id).catch(() => null);
    return { ok: true as const, shipmentId: sh.id };
  } catch (e) { return fail(e); }
}

import "server-only";
import { randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { siteUrl } from "@/lib/email";

/**
 * Easy pay link (Nick, Dec 16 2026: "send an easy pay link, where it's like multiple invoices and one payment request"):
 * one link, no sign-in, that shows the picked invoices (new and old) and pays them together in one payment. A statement's
 * Pay All is one too. /pay/<id>; good for 30 days; app/portal/pay-actions.ts guestOrder lets it pay exactly its invoices.
 */
export async function makePayLink(admin: SupabaseClient, x: { customerId: string; ids: string[]; total: number; by: string; kind?: "easy" | "statement" }) {
  const id = randomBytes(15).toString("base64url");
  const order_ids = x.ids.filter((i) => !i.startsWith("pv:")), old_ids = x.ids.filter((i) => i.startsWith("pv:")).map((i) => i.slice(3));
  const { error } = await admin.from("pay_links").insert({ id, customer_id: x.customerId, order_ids, old_ids, total: Math.round(x.total * 100) / 100, kind: x.kind || "easy", created_by: x.by });
  if (error) throw new Error(`Couldn't make the pay link: ${error.message}`);
  // asking to be paid: each new invoice on it is open to pay online now (as a bill does: lib/bills.ts recordBill)
  if (order_ids.length) await admin.from("orders").update({ pay_mode: "ready" }).in("id", order_ids).or("pay_mode.is.null,pay_mode.neq.ready");
  return id;
}
export const payLinkUrl = (id: string) => `${siteUrl()}/pay/${id}`;

"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { billInvoices, billPeople, recentBills, sendBill, type BillHow, type BillInvoice } from "@/lib/bills";
import { PAY_TERMS, type PayTerms } from "@/lib/pricing";

/** Send a bill (lib/bills.ts): what the tool needs to open, and the send. Staff only. */
async function staff() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) throw new Error("Staff only.");
  return { admin: createAdminClient(), by: String((v.staff as { name?: string } | null)?.name || v.email || "shop") };
}

export type BillView = { name: string; terms: string; invoices: BillInvoice[]; people: { email: string; name: string }[]; to: string[]; recent: Awaited<ReturnType<typeof recentBills>>;
  /** who is set to get their bills (empty: nobody yet, it goes to the main email) */ saved: string[]; /** how they were billed last */ billAs: "" | "statement" | "each" };

export async function billView(customerId: string): Promise<{ ok: true; v: BillView } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const [{ data: c }, invoices, who, recent] = await Promise.all([
      admin.from("customers").select("name, company, payment_terms, email_prefs, bill_as").eq("id", customerId).maybeSingle(),
      billInvoices(admin, customerId), billPeople(admin, customerId), recentBills(admin, customerId),
    ]);
    if (!c) return { ok: false, error: "Customer not found." };
    const cu = c as { name: string; company: string; payment_terms: string | null; email_prefs: { invoices?: { to?: string[] } } | null; bill_as: string | null };
    return { ok: true, v: { name: cu.company || cu.name, terms: PAY_TERMS[(cu.payment_terms || "receipt") as PayTerms] || "", invoices, people: who.people, to: who.to, recent,
      saved: (cu.email_prefs?.invoices?.to || []).map((e) => e.toLowerCase()), billAs: cu.bill_as === "each" || cu.bill_as === "statement" ? cu.bill_as : "" } };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

export async function sendBillNow(customerId: string, b: { orderIds: string[]; to: string[]; note: string; remind: boolean } & BillHow) {
  try {
    const { admin, by } = await staff();
    return await sendBill(admin, { customerId, ...b, by });
  } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : String(e) }; }
}

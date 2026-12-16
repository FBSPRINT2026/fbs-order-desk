"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { billInvoices, billPeople, previewBill, recentBills, sendBill, type BillHow, type BillInvoice, type BillKind } from "@/lib/bills";
import { PAY_TERMS, type PayTerms } from "@/lib/pricing";

/** Send a bill (lib/bills.ts): what the tool needs to open, and the send. Staff only. */
async function staff() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) throw new Error("Staff only.");
  return { admin: createAdminClient(), by: String((v.staff as { name?: string } | null)?.name || v.email || "shop"), userId: v.user.id, role: v.role, email: v.email };
}
/** the signed-in person's own connected mailbox, to send from (never while viewing as someone else) */
async function myBox(s: { admin: ReturnType<typeof createAdminClient>; userId: string; role?: string; email: string }) {
  const { viewedEmail } = await import("@/lib/mail/viewing");
  if (await viewedEmail({ role: s.role, email: s.email })) return null;
  const { accountForUser } = await import("@/lib/mail/config");
  const a = await accountForUser(s.admin, s.userId);
  return a && a.enabled !== false ? (a as import("@/lib/bills").BillBox) : null;
}

export type BillView = { name: string; terms: string; invoices: BillInvoice[]; people: { email: string; name: string }[]; to: string[]; recent: Awaited<ReturnType<typeof recentBills>>;
  /** who is set to get their bills (empty: nobody yet, it goes to the main email) */ saved: string[]; /** how they were billed last */ billAs: "" | "statement" | "each";
  /** the signed-in person's own email, to send from ("" when they haven't connected it) */ box: string; /** their name, for the greeting's sign-off */ me: string };

export async function billView(customerId: string): Promise<{ ok: true; v: BillView } | { ok: false; error: string }> {
  try {
    const st = await staff(), { admin } = st;
    const [{ data: c }, invoices, who, recent, box] = await Promise.all([
      admin.from("customers").select("name, company, payment_terms, email_prefs, bill_as").eq("id", customerId).maybeSingle(),
      billInvoices(admin, customerId), billPeople(admin, customerId), recentBills(admin, customerId), myBox(st),
    ]);
    if (!c) return { ok: false, error: "Customer not found." };
    const cu = c as { name: string; company: string; payment_terms: string | null; email_prefs: { invoices?: { to?: string[] } } | null; bill_as: string | null };
    return { ok: true, v: { name: cu.company || cu.name, terms: PAY_TERMS[(cu.payment_terms || "receipt") as PayTerms] || "", invoices, people: who.people, to: who.to, recent,
      saved: (cu.email_prefs?.invoices?.to || []).map((e) => e.toLowerCase()), billAs: cu.bill_as === "each" || cu.bill_as === "statement" ? cu.bill_as : "", box: box?.email || "", me: st.by } };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

/**
 * The emails a bill could answer, from the sender's own mailbox (Nick, Dec 16 2026: "reply to the last email… similar to
 * how the proof email works"): what the customer's people (and anyone at their company's address) wrote lately, the one
 * about the picked invoice first (lib/customerSend.ts replyChoices). Offered, never picked for them.
 */
export async function billReplies(customerId: string, orderIds: string[], emails: string[], /** who it's going to: their emails first */ to: string[] = []) {
  try {
    const st = await staff(); const box = await myBox(st);
    if (!box) return { ok: true as const, choices: [] };
    const first = orderIds.find((id) => !id.startsWith("pv:"));
    const { data: o } = first ? await st.admin.from("orders").select("id, number, nickname").eq("id", first).maybeSingle() : { data: null };
    const { replyChoices } = await import("@/lib/customerSend");
    const choices: { messageId: string; subject: string; from: string; fromEmail: string; at: string; likely?: boolean; thread?: boolean; bill?: boolean }[] = await replyChoices(st.admin, box, emails, o ? { name: o.nickname || "", number: o.number, orderId: orderIds.length === 1 ? o.id : undefined } : undefined, to);
    // the bills sent from my email for these invoices: a follow-up goes on that thread (Nick, Dec 16 2026)
    const news = orderIds.filter((id) => !id.startsWith("pv:"));
    if (news.length) {
      const { data: bl } = await st.admin.from("bills").select("id, sent_at, sent_to, total, mail_subject").eq("customer_id", customerId).eq("from_account", box.id).overlaps("order_ids", news).order("sent_at", { ascending: false }).limit(3);
      for (const b of (bl || []) as { id: string; sent_at: string; sent_to: string[]; total: number; mail_subject: string }[]) {
        choices.unshift({ messageId: `bill:${b.id}`, subject: `Your bill email: ${b.mail_subject || "bill"}`, from: "You", fromEmail: b.sent_to[0] || "", at: b.sent_at, bill: true });
      }
    }
    return { ok: true as const, choices };
  } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : String(e), choices: [] }; }
}

type BillIn = { orderIds: string[]; to: string[]; note: string; remind: boolean; /** from my own email */ fromMe?: boolean; reply?: string | null; after?: string; kind?: BillKind } & BillHow;
/** the email as it'll go (the first one, when each invoice goes on its own), for the tool's preview */
export async function previewBillNow(customerId: string, b: BillIn) {
  try {
    const st = await staff();
    const box = b.fromMe ? await myBox(st) : null;
    return await previewBill(st.admin, { customerId, ...b, by: st.by, box });
  } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : String(e) }; }
}

export async function sendBillNow(customerId: string, b: BillIn) {
  try {
    const st = await staff();
    const box = b.fromMe ? await myBox(st) : null;
    if (b.fromMe && !box) return { ok: false as const, error: "Connect your email in the Inbox first, so the bill can go out from your address." };
    return await sendBill(st.admin, { customerId, ...b, by: st.by, box });
  } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : String(e) }; }
}

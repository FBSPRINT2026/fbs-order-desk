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
  /** the signed-in person's own email, to send from ("" when they haven't connected it) */ box: string; /** their name, for the greeting's sign-off */ me: string;
  /** who can sign in to their portal (Open Portal only goes to them) */ portal: string[] };

export async function billView(customerId: string): Promise<{ ok: true; v: BillView } | { ok: false; error: string }> {
  try {
    const st = await staff(), { admin } = st;
    const { portalEmails } = await import("@/lib/bills");
    const [{ data: c }, invoices, who, recent, box, canSign] = await Promise.all([
      admin.from("customers").select("name, company, payment_terms, email_prefs, bill_as").eq("id", customerId).maybeSingle(),
      billInvoices(admin, customerId), billPeople(admin, customerId), recentBills(admin, customerId), myBox(st), portalEmails(admin, customerId),
    ]);
    if (!c) return { ok: false, error: "Customer not found." };
    const cu = c as { name: string; company: string; payment_terms: string | null; email_prefs: { invoices?: { to?: string[] } } | null; bill_as: string | null };
    return { ok: true, v: { name: cu.company || cu.name, terms: PAY_TERMS[(cu.payment_terms || "receipt") as PayTerms] || "", invoices, people: who.people, to: who.to, recent,
      saved: (cu.email_prefs?.invoices?.to || []).map((e) => e.toLowerCase()), billAs: cu.bill_as === "each" || cu.bill_as === "statement" ? cu.bill_as : "", box: box?.email || "", me: st.by, portal: [...canSign] } };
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

/**
 * Let this person into the customer's portal (Nick, Dec 16 2026: "we shouldn't be able to send a link to get into the
 * portal to somebody who doesn't have portal access without some sort of warning"): their contact gets portal access
 * (added as a contact when they aren't one), the same as ticking Portal on the customer's contacts.
 */
export async function grantPortal(customerId: string, email: string, name = "") {
  try {
    const { admin } = await staff();
    const e = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return { ok: false as const, error: "That isn't an email." };
    const { data: had } = await admin.from("customer_contacts").select("id").eq("customer_id", customerId).ilike("email", e).is("removed_at", null).limit(1).maybeSingle();
    const { error } = had ? await admin.from("customer_contacts").update({ portal_access: true }).eq("id", (had as { id: string }).id)
      : await admin.from("customer_contacts").insert({ customer_id: customerId, email: e, name: name.slice(0, 120), portal_access: true });
    return error ? { ok: false as const, error: error.message } : { ok: true as const };
  } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : String(e) }; }
}

/** an easy pay link made now, to copy into a text or anywhere (lib/payLinks.ts) */
export async function makePayLinkNow(customerId: string, orderIds: string[]) {
  try {
    const { admin, by } = await staff();
    const inv = (await billInvoices(admin, customerId)).filter((o) => orderIds.includes(o.id));
    if (!inv.length) return { ok: false as const, error: "Pick the invoices first." };
    const { makePayLink, payLinkUrl } = await import("@/lib/payLinks");
    const total = inv.reduce((a, o) => a + o.balance, 0);
    const id = await makePayLink(admin, { customerId, ids: inv.map((o) => o.id), total, by });
    return { ok: true as const, url: payLinkUrl(id), total };
  } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : String(e) }; }
}

/**
 * Everything the Receivables account panel shows (Nick, Dec 16 2026: "Select… What would you like to do?… the first tab
 * is invoices… see statement… actions on the right"): their open invoices with when each was last billed and to whom,
 * the bills sent, and the payments lately.
 */
export async function arAccount(customerId: string) {
  try {
    const { admin } = await staff();
    const [invoices, { data: bl }] = await Promise.all([
      billInvoices(admin, customerId),
      admin.from("bills").select("id, order_ids, old_ids, total, sent_to, sent_by, sent_at, from_account, reminded_at").eq("customer_id", customerId).order("sent_at", { ascending: false }).limit(30),
    ]);
    const bills = (bl || []) as { id: string; order_ids: string[]; old_ids: string[] | null; total: number; sent_to: string[]; sent_by: string; sent_at: string; from_account: string | null; reminded_at: string | null }[];
    const lastBill: Record<string, { at: string; to: string[] }> = {};
    for (const b of bills) for (const id of [...b.order_ids, ...(b.old_ids || []).map((x) => `pv:${x}`)]) if (!lastBill[id]) lastBill[id] = { at: b.sent_at, to: b.sent_to };
    // payments lately: on their invoices (new and old)
    const { data: os } = await admin.from("orders").select("id, number").eq("customer_id", customerId).order("created_at", { ascending: false }).limit(300);
    const ord = (os || []) as { id: string; number: number }[];
    const { data: ar } = await admin.from("archived_orders").select("id, visual_id").eq("customer_id", customerId).limit(500);
    const arc = (ar || []) as { id: string; visual_id: string }[];
    const [{ data: p1 }, { data: p2 }] = await Promise.all([
      ord.length ? admin.from("payments").select("id, order_id, archived_order_id, amount, method, paid_on, note").in("order_id", ord.map((o) => o.id)).order("paid_on", { ascending: false }).limit(30) : Promise.resolve({ data: [] }),
      arc.length ? admin.from("payments").select("id, order_id, archived_order_id, amount, method, paid_on, note").in("archived_order_id", arc.map((o) => o.id)).order("paid_on", { ascending: false }).limit(30) : Promise.resolve({ data: [] }),
    ]);
    const payments = [...((p1 || []) as { id: string; order_id: string | null; archived_order_id: string | null; amount: number; method: string; paid_on: string; note: string | null }[]), ...((p2 || []) as never[])]
      .sort((a, b) => String(b.paid_on).localeCompare(String(a.paid_on))).slice(0, 30)
      .map((p) => ({ ...p, number: p.order_id ? ord.find((o) => o.id === p.order_id)?.number || 0 : +(arc.find((o) => o.id === p.archived_order_id)?.visual_id || 0) }));
    return { ok: true as const, invoices, lastBill, bills, payments };
  } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : String(e) }; }
}

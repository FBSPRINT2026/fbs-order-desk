import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { openInvoices, type OpenInvoice } from "@/lib/statementServer";
import { customerEmailHtml, peopleOf } from "@/lib/customerEmailServer";
import { recipientsOf } from "@/lib/customerEmails";
import { mergeSettings, PAY_TERMS, type PayTerms } from "@/lib/pricing";
import { sendEmail, siteUrl } from "@/lib/email";
import { SHOP_NOTIFY_EMAIL } from "@/lib/config";
import { fmtDateLong, money } from "@/lib/format";

/**
 * Send a bill (Nick, Nov 16 2026: "when we finalize an invoice… we need to be able to just send them a bill… individual
 * bills or grouped… not everybody's going into the portal every day"). One email for one invoice or several: the total,
 * each invoice, and one Pay button that opens their portal with exactly those invoices picked (`?area=payments&pay=<ids>`,
 * AccountAreas). Each bill is kept (`bills`), logged on each order, and gets one reminder 7 days later for whatever of it
 * is still unpaid then (`billReminders`, the daily cron). The tool is components/tools/SendBillTool.tsx.
 */
export type BillInvoice = OpenInvoice & { ready: boolean; /** an old (Printavo) invoice, "pv:<id>" */ old?: boolean };
export type BillHow = { /** all on one statement (Receivables, Dec 14 2026) rather than a bill */ statement?: boolean; /** one email per invoice */ each?: boolean };
const isNew = (id: string) => !id.startsWith("pv:");
export const REMIND_DAYS = 7;

/** a customer's open invoices, ready to pay (finished: it has a pay date) or still being made */
export async function billInvoices(admin: SupabaseClient, customerId: string): Promise<BillInvoice[]> {
  // old (Printavo) invoices still owed go on bills and statements too (Nick, Dec 14 2026: Receivables); the portal pays
  // them by "pv:<id>" like its own
  const { oldOpenInvoices } = await import("@/lib/receivables");
  const [neu, old] = await Promise.all([openInvoices(admin, [customerId]), oldOpenInvoices(admin, [customerId])]);
  return [
    ...old.map((o): BillInvoice => ({ id: o.id, number: o.number, nickname: o.nickname, po_number: o.po_number, customer_id: o.customer_id, created_at: o.created_at, total: o.total, paid: o.paid, balance: o.balance, pay_due: o.pay_due || o.created_at.slice(0, 10) || null, status: "completed", cardFeeIn: 0, ready: true, old: true })),
    ...neu.map((o) => ({ ...o, ready: !!o.pay_due })),
  ].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.number - b.number);
}

/** days past its pay date, as a statement line says it */
function lateWords(o: BillInvoice) {
  if (!o.pay_due) return "";
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  const d = Math.floor((Date.parse(today) - Date.parse(o.pay_due.slice(0, 10))) / 86400000);
  return d > 0 ? ` · ${d} day${d === 1 ? "" : "s"} past due` : "";
}

/** who gets a bill: whoever at the customer gets invoices (Settings on their account), else their main email */
export async function billPeople(admin: SupabaseClient, customerId: string) {
  const pp = await peopleOf(admin, customerId);
  const to = recipientsOf({ ...pp.prefs, invoices: { ...(pp.prefs.invoices || {}), on: true } }, "invoices", pp.people);
  return { people: pp.people, to: to.length ? to : pp.people.filter((p) => p.main).map((p) => p.email), name: pp.name, company: pp.company };
}

/** each new invoice's own page and printable copy, opened with no sign-in (Nick, Dec 16 2026: "I'm not sure whether Dawn has
 *  portal access… will it allow her to pay… also need download options"): the order's link (lib/customerSend.ts), paid
 *  right there by card or bank, and /print/<id>?link= to view, save or print the invoice. Old (Printavo) invoices only
 *  have the portal. */
export type BillLinks = Record<string, { pay: string; pdf: string }>;
export async function billLinks(admin: SupabaseClient, inv: BillInvoice[], to: string[], by: string): Promise<BillLinks> {
  const { proofLinkFor, proofUrl } = await import("@/lib/proofLinks");
  const out: BillLinks = {};
  for (const o of inv.filter((x) => isNew(x.id))) {
    try { const id = await proofLinkFor(admin, { kind: "order", orderId: o.id, to: to.join(", "), by }); out[o.id] = { pay: proofUrl(id), pdf: `${siteUrl()}/print/${o.id}?link=${id}` }; } catch { /* that one pays in the portal */ }
  }
  return out;
}
const escA = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

export function billHtml(shop: ReturnType<typeof mergeSettings>["shop"], who: { name: string; company: string }, inv: BillInvoice[], note: string, reminder: boolean, terms: string, how: BillHow = {}, links: BillLinks = {}) {
  const st = !!how.statement && !reminder;
  const total = inv.reduce((a, o) => a + o.balance, 0);
  const first = (who.name || "").trim().split(/\s+/)[0];
  const ids = inv.map((o) => o.id).join(",");
  const portal = `${siteUrl()}/portal?area=payments&pay=${ids}`;
  // one invoice: Pay opens its own page, no sign-in needed; several: each line has its own Pay and Invoice links, and the
  // button pays them all together in their portal
  const one = inv.length === 1 ? links[inv[0].id] : undefined;
  const a = (url: string, label: string) => `<a href="${escA(url)}" style="color:#1479C4;font-weight:700;text-decoration:underline">${label}</a>`;
  const right = (o: BillInvoice) => { const l = links[o.id]; return `${money(o.balance)}${l ? `<div style="font-size:12px;font-weight:400;margin-top:2px">${inv.length > 1 ? `${a(l.pay, "Pay")} · ` : ""}${a(l.pdf, "Invoice PDF")}</div>` : ""}`; };
  return customerEmailHtml({
    shop, chip: { text: reminder ? "Reminder" : st ? "Statement" : "Ready to pay", tone: reminder ? "amber" : "blue" },
    head: reminder ? "A reminder: your bill" : st ? "Your statement" : "Your bill", big: money(total),
    hi: first ? `Hi ${first}${who.company && who.company.toLowerCase() !== first.toLowerCase() ? ` with ${who.company}` : ""},` : undefined,
    lines: [
      ...(note.trim() ? [note.trim()] : []),
      reminder ? `${inv.length === 1 ? "This invoice is" : `These ${inv.length} invoices are`} still open.`
        : st ? `Here's where your account stands: ${inv.length === 1 ? "one open invoice" : `${inv.length} open invoices`}, oldest first.${inv.length > 1 ? " You can pay them all at once, or one at a time." : ""}`
        : `Here ${inv.length === 1 ? "is your invoice" : `are ${inv.length} invoices`}, ready to pay.${inv.length > 1 ? " You can pay them all at once, or one at a time." : ""}`,
    ],
    rows: inv.map((o): [string, string] => [`#${o.number}${o.nickname ? ` ${o.nickname}` : ""}${o.po_number ? ` · PO ${o.po_number}` : ""}${st || reminder ? lateWords(o) : ""}`, right(o)]),
    button: one ? { label: `Pay ${money(total)}`, url: one.pay } : { label: `Pay ${money(total)} in your portal`, url: portal },
    alt: one ? { label: "Or open it in your portal", url: portal } : undefined,
    after: one ? `${terms ? `Terms: ${terms}. ` : ""}Pay by card or bank, no sign-in needed.` : `${terms ? `Terms: ${terms}. ` : ""}Pay one at a time from its own link, no sign-in needed, or all at once in your portal.`,
  });
}

/** a staff member's own mailbox to send from (lib/mail/config.ts) */
export type BillBox = import("@/lib/mail/config").MailAccount & { signature_html?: string | null; signature_css?: string | null; signature_on?: boolean | null };

/**
 * send it: the invoices still open of those picked; kept and logged. From the shop's address (one email to each person),
 * or from the sender's own mailbox (Nick, Dec 16 2026: "they should come from my email because they're my clients… I
 * like the replies… reply to the last email… similar to how the proof email works"): one email to everyone picked, their
 * words around the bill's card, their signature, as a reply on the thread they picked, kept in their Sent items.
 */
export async function sendBill(admin: SupabaseClient, b: { customerId: string; orderIds: string[]; to: string[]; note: string; remind: boolean; by: string;
  box?: BillBox | null; /** the email (or "msg:<id>" order message) it answers */ reply?: string | null; /** their words under the card */ after?: string } & BillHow) {
  const [all, { data: s }, { data: c }, who] = await Promise.all([
    billInvoices(admin, b.customerId),
    admin.from("settings").select("data").eq("id", 1).maybeSingle(),
    admin.from("customers").select("payment_terms").eq("id", b.customerId).maybeSingle(),
    billPeople(admin, b.customerId),
  ]);
  const want = new Set(b.orderIds);
  const inv = all.filter((o) => want.has(o.id));
  if (!inv.length) return { ok: false as const, error: "Nothing picked is still owed." };
  const to = [...new Set(b.to.map((x) => x.trim().toLowerCase()).filter((x) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x)))];
  if (!to.length) return { ok: false as const, error: "Add who it goes to." };
  const shop = mergeSettings(s?.data).shop;
  const terms = PAY_TERMS[((c as { payment_terms?: string } | null)?.payment_terms || "receipt") as PayTerms] || "";
  const total = Math.round(inv.reduce((a, o) => a + o.balance, 0) * 100) / 100;
  const links = await billLinks(admin, inv, to, b.by);
  // each invoice on its own (one email each), or all of them on one bill or statement
  const sets = b.each ? inv.map((o) => [o]) : [inv];
  const sent = new Set<string>();
  // who it's to, by first name, for "Hi Dawn," (the people we know, else the customer's name)
  const named = to.map((t) => who.people.find((p) => p.email.toLowerCase() === t)?.name || "").map((n) => n.trim().split(/\s+/)[0]).filter(Boolean);
  const hi = named.length ? named.join(" and ") : (who.name || "").trim().split(/\s+/)[0] || "there";
  for (const [i, set] of sets.entries()) {
    const sum = Math.round(set.reduce((a, o) => a + o.balance, 0) * 100) / 100;
    const statement = !!b.statement && !b.each;
    const subject = statement ? `Your statement from ${shop.name}: ${money(sum)} open` : `Your bill from ${shop.name}: ${money(sum)}${set.length > 1 ? ` for ${set.length} invoices` : ` · #${set[0].number}`}`;
    const went: string[] = [];
    let mail: { subject: string; refs: string[] } | null = null;
    if (b.box) {
      // the card is the bill itself, without a greeting (theirs is above it)
      const card = billHtml(shop, { name: "", company: "" }, set, "", false, terms, { statement }, links);
      const { mineEmail } = await import("@/lib/customerSend");
      const typed = b.note.trim() || `Hi ${hi},\n\nHere's ${set.length === 1 ? `the invoice for ${set[0].nickname || `#${set[0].number}`}` : statement ? "your statement" : `${set.length} invoices`}. You can pay from the link below.`;
      // only the first email answers the thread; with each invoice on its own the rest go as new emails
      const m = await mineEmail(admin, b.box, { subject, html: card }, { note: typed, after: b.after ?? "Thank you for your order!", reply: i === 0 && b.reply ? { messageId: b.reply } : null }, hi);
      const { cfgOf } = await import("@/lib/mail/config"); const { sendFromMailbox } = await import("@/lib/mail/send");
      const { ewsReady, ewsSaveSent } = await import("@/lib/mail/ewsBox");
      const ews = await ewsReady(admin, b.box).catch(() => false);
      const r = await sendFromMailbox(cfgOf(b.box), { to: to.join(", "), subject: m.subject, text: m.text, html: m.html, attachments: m.attachments, inReplyTo: m.inReplyTo || undefined, references: m.refs }, ews ? (raw) => ewsSaveSent(b.box!, raw) : undefined);
      went.push(...to);
      mail = { subject: m.subject, refs: [...m.refs, r.messageId].filter(Boolean).slice(-20) };
    } else {
      const html = billHtml(shop, who, set, b.note, false, terms, { statement }, links);
      for (const t of to) if (await sendEmail({ to: t, subject, html, replyTo: SHOP_NOTIFY_EMAIL || undefined })) went.push(t);
    }
    if (!went.length) continue;
    went.forEach((t) => sent.add(t));
    await recordBill(admin, { customerId: b.customerId, inv: set, total: sum, sent: went, note: b.note, by: b.by, remind: b.remind, fromAccount: b.box?.id || null, mail });
  }
  if (!sent.size) return { ok: false as const, error: "The email didn't go out. Check Settings → Site email." };
  // how they like to be billed is remembered for next time (Receivables' Send as)
  await admin.from("customers").update({ bill_as: b.each ? "each" : b.statement ? "statement" : "" }).eq("id", b.customerId);
  return { ok: true as const, sent: [...sent], total, count: inv.length, emails: sets.length, from: b.box?.email || "" };
}

/** a bill that went out (from the shop, or from someone's own mailbox: CustomerMessageTool): kept for its reminder, each
 *  order opened to pay online now, and logged on each order */
export async function recordBill(admin: SupabaseClient, x: { customerId: string; inv: BillInvoice[]; total: number; sent: string[]; note: string; by: string; remind: boolean;
  /** sent from someone's own mailbox: which one, and its thread (the reminder goes the same way) */ fromAccount?: string | null; mail?: { subject: string; refs: string[] } | null }) {
  const b = { customerId: x.customerId, note: x.note, by: x.by, remind: x.remind }, inv = x.inv, total = x.total, sent = x.sent;
  const newIds = inv.map((o) => o.id).filter(isNew), oldIds = inv.map((o) => o.id).filter((id) => !isNew(id)).map((id) => id.slice(3));
  await admin.from("bills").insert({ customer_id: b.customerId, order_ids: newIds, old_ids: oldIds, total, sent_to: sent, note: b.note.trim(), sent_by: b.by, remind_at: b.remind ? new Date(Date.now() + REMIND_DAYS * 86400000).toISOString() : null,
    ...(x.fromAccount && x.mail ? { from_account: x.fromAccount, mail_subject: x.mail.subject, mail_refs: x.mail.refs } : {}) });
  // a bill is asking to be paid: each order on it is open to pay online now, finished or not, whatever the terms (Nick, Nov 19
  // 2026, #50135: Fossil's bill went out while it was in production on due-on-receipt terms, and the link wouldn't take her
  // payment). Send a bill asks first when any isn't done yet (SendBillTool); this is the order page's Online payment → Ready.
  if (newIds.length) await admin.from("orders").update({ pay_mode: "ready" }).in("id", newIds).or("pay_mode.is.null,pay_mode.neq.ready");
  if (newIds.length) await admin.from("order_events").insert(inv.filter((o) => isNew(o.id)).map((o) => ({ order_id: o.id, kind: "customer_email", detail: `bill · Bill sent${x.fromAccount ? " from my email" : ""} to ${sent.join(", ")}${inv.length > 1 ? ` (with ${inv.length - 1} other invoice${inv.length > 2 ? "s" : ""}, ${money(total)} in all)` : ""}`, actor: b.by })));
}

/** the daily reminders: a bill sent 7 days ago with anything still unpaid gets one reminder for what's left, then stops */
export async function billReminders(admin: SupabaseClient) {
  const { data } = await admin.from("bills").select("id, customer_id, order_ids, old_ids, sent_to, remind_at, sent_by, from_account, mail_subject, mail_refs").is("reminded_at", null).not("remind_at", "is", null).lte("remind_at", new Date().toISOString()).order("remind_at").limit(50);
  let n = 0;
  const { data: s } = await admin.from("settings").select("data").eq("id", 1).maybeSingle();
  const shop = mergeSettings(s?.data).shop;
  for (const b of (data || []) as { id: string; customer_id: string; order_ids: string[]; old_ids?: string[] | null; sent_to: string[]; sent_by: string; from_account: string | null; mail_subject: string | null; mail_refs: string[] | null }[]) {
    await admin.from("bills").update({ reminded_at: new Date().toISOString() }).eq("id", b.id);
    const left = (await billInvoices(admin, b.customer_id)).filter((o) => b.order_ids.includes(o.id) || (b.old_ids || []).includes(o.id.replace(/^pv:/, "")));
    if (!left.length) continue;
    const [who, { data: c }] = await Promise.all([billPeople(admin, b.customer_id), admin.from("customers").select("payment_terms").eq("id", b.customer_id).maybeSingle()]);
    const terms = PAY_TERMS[((c as { payment_terms?: string } | null)?.payment_terms || "receipt") as PayTerms] || "";
    const total = left.reduce((a, o) => a + o.balance, 0);
    const links = await billLinks(admin, left, b.sent_to, "Automatic");
    const sent: string[] = [];
    // a bill sent from someone's own mailbox: its reminder goes from that mailbox too, a reply on the same thread
    const { accountById } = await import("@/lib/mail/config");
    const box = b.from_account ? (await accountById(admin, b.from_account).catch(() => null)) as BillBox | null : null;
    if (box && box.enabled !== false && (b.mail_refs || []).length) {
      try {
        const { replyHtml, replyText, inlineImages } = await import("@/lib/mail/compose");
        const card = billHtml(shop, { name: "", company: "" }, left, "", true, terms, {}, links);
        const first = b.sent_to.map((t) => who.people.find((p) => p.email.toLowerCase() === t.toLowerCase())?.name || "").map((x) => x.trim().split(/\s+/)[0]).filter(Boolean);
        const body = `Hi ${first.length ? first.join(" and ") : "there"},\n\nJust a friendly reminder that ${left.length === 1 ? "this invoice is" : "these invoices are"} still open. You can pay from the link below.`;
        const signature = box.signature_on !== false ? box.signature_html || "" : "";
        const page = replyHtml({ body, signature, css: signature ? box.signature_css : "", card, after: "Thank you!" });
        const { html, attachments } = inlineImages(page);
        const refs = (b.mail_refs || []).slice(-20), subj = b.mail_subject || `Your bill from ${shop.name}`;
        const { cfgOf } = await import("@/lib/mail/config"); const { sendFromMailbox } = await import("@/lib/mail/send");
        await sendFromMailbox(cfgOf(box), { to: b.sent_to.join(", "), subject: /^re:/i.test(subj) ? subj : `Re: ${subj}`, text: replyText({ body, after: "Thank you!", signature }), html, attachments, inReplyTo: refs[refs.length - 1], references: refs });
        sent.push(...b.sent_to);
      } catch (e) { console.warn(`bill reminder from ${box.email} failed, sending from the shop: ${e instanceof Error ? e.message : e}`); }
    }
    if (!sent.length) {
      const html = billHtml(shop, who, left, "", true, terms, {}, links);
      for (const t of b.sent_to) if (await sendEmail({ to: t, subject: `Reminder: ${money(total)} open with ${shop.name}`, html, replyTo: SHOP_NOTIFY_EMAIL || undefined })) sent.push(t);
    }
    if (sent.length) { n++; await admin.from("order_events").insert(left.filter((o) => isNew(o.id)).map((o) => ({ order_id: o.id, kind: "customer_email", detail: `bill-reminder · Bill reminder sent${box ? ` from ${box.email}` : ""} to ${sent.join(", ")}`, actor: "Automatic" }))); }
  }
  return n;
}

/** the bills sent to a customer lately, for the tool's history line */
export async function recentBills(admin: SupabaseClient, customerId: string) {
  const { data } = await admin.from("bills").select("id, order_ids, total, sent_to, sent_by, sent_at, remind_at, reminded_at").eq("customer_id", customerId).order("sent_at", { ascending: false }).limit(5);
  return ((data || []) as { id: string; order_ids: string[]; total: number; sent_to: string[]; sent_by: string; sent_at: string; remind_at: string | null; reminded_at: string | null }[])
    .map((b) => ({ ...b, when: fmtDateLong(b.sent_at.slice(0, 10)) }));
}

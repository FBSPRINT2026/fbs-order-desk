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
 *  right there by card or bank, and /print/<id>?link= to view, save or print the invoice; an old (Printavo) invoice opens
 *  its own page, /b/<signed id> (lib/oldBillLink.ts). Pay opens the card form straight away (?pay=1). */
export type BillLinks = Record<string, { pay: string; pdf: string }>;
export async function billLinks(admin: SupabaseClient, inv: BillInvoice[], to: string[], by: string): Promise<BillLinks> {
  const { proofLinkFor, proofUrl } = await import("@/lib/proofLinks");
  const out: BillLinks = {};
  const { oldBillToken } = await import("@/lib/oldBillLink");
  for (const o of inv) {
    if (!isNew(o.id)) { const t = oldBillToken(o.id.slice(3)); out[o.id] = { pay: `${siteUrl()}/b/${t}?pay=1`, pdf: `${siteUrl()}/b/${t}` }; continue; }
    try { const id = await proofLinkFor(admin, { kind: "order", orderId: o.id, to: to.join(", "), by }); out[o.id] = { pay: `${proofUrl(id)}?pay=1`, pdf: `${siteUrl()}/print/${o.id}?link=${id}` }; } catch { /* that one pays in the portal */ }
  }
  return out;
}
const escA = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

/** days past its pay date (0: not due yet) */
function lateDays(o: BillInvoice) {
  if (!o.pay_due) return 0;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  return Math.max(0, Math.floor((Date.parse(today) - Date.parse(o.pay_due.slice(0, 10))) / 86400000));
}
const shortDay = (d: string) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

/**
 * The bill's card. One invoice: View Bill · Open Portal, then Pay Bill (Nick, Dec 16 2026: "Open Portal should take them to
 * the payments page in their portal… Pay Bill should just be a credit card payment link"). Several, or a statement: each
 * line's own View and Pay, then Open Portal, and Pay All as one payment through an easy pay link (/pay/<id>, no sign-in).
 * A statement adds the aging and each invoice's date and how late (Nick, Dec 16 2026). Open Portal only goes to people who
 * can sign in (Nick, Dec 16 2026: "we shouldn't be able to send a link to get into the portal to somebody who doesn't have
 * portal access").
 */
export function billHtml(shop: ReturnType<typeof mergeSettings>["shop"], who: { name: string; company: string }, inv: BillInvoice[], note: string, reminder: boolean, terms: string, how: BillHow = {}, links: BillLinks = {},
  x: { /** everyone it's to can sign in to the portal */ portal?: boolean; /** the easy pay link for all of them */ payAll?: string; /** an easy pay link email: one payment for these */ easy?: boolean } = {}) {
  const st = !!how.statement && !reminder;
  const total = inv.reduce((a, o) => a + o.balance, 0);
  const first = (who.name || "").trim().split(/\s+/)[0];
  const ids = inv.map((o) => o.id).join(",");
  const portal = `${siteUrl()}/portal?area=payments&pay=${ids}`;
  const canPortal = x.portal !== false;
  const one = inv.length === 1 && !st && !x.easy ? links[inv[0].id] : undefined;
  const a = (url: string, label: string) => `<a href="${escA(url)}" style="color:#1479C4 !important;font-weight:700;text-decoration:underline">${label}</a>`;
  const right = (o: BillInvoice) => { const l = links[o.id]; return `${money(o.balance)}${l && !one ? `<div style="font-size:12px;font-weight:400;margin-top:2px">${a(l.pdf, "View")} · ${a(l.pay, "Pay")}</div>` : ""}`; };
  // a statement: the aging, then each invoice with its date and how late
  let block = "";
  if (st) {
    const bk = [0, 0, 0, 0, 0];
    for (const o of inv) { const d = lateDays(o); bk[d <= 0 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4] += o.balance; }
    const names = ["Not due", "1–30", "31–60", "61–90", "91+"];
    const cell = (i: number) => `<td style="width:20%;padding:6px 2px;text-align:center;font-size:12px;${i ? "border-left:1px solid #EEF1F5;" : ""}${i >= 3 && bk[i] > 0.004 ? "background:#FDF1EF;" : ""}"><div style="color:#6B7686">${names[i]}</div><div style="font-weight:700;color:${i >= 3 && bk[i] > 0.004 ? "#C23B2B" : "#141D2B"}">${bk[i] > 0.004 ? money(bk[i]) : "—"}</div></td>`;
    const late = inv.reduce((s0, o) => s0 + (lateDays(o) > 0 ? o.balance : 0), 0);
    block = `${late > 0.004 ? `<div style="font-size:13px;color:#C23B2B;font-weight:700;margin:0 0 6px">${money(late)} past due</div>` : ""}<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border:1px solid #EEF1F5;border-radius:6px;border-collapse:separate;margin:2px 0 10px"><tr>${[0, 1, 2, 3, 4].map(cell).join("")}</tr></table>`
      + `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 8px;font-size:13px"><tr><td style="padding:4px 0;color:#6B7686;font-size:11px;font-weight:700">INVOICE</td><td style="padding:4px 0;color:#6B7686;font-size:11px;font-weight:700">DATE</td><td style="padding:4px 0;color:#6B7686;font-size:11px;font-weight:700">STATUS</td><td style="padding:4px 0;color:#6B7686;font-size:11px;font-weight:700;text-align:right">OPEN</td></tr>`
      + inv.map((o) => { const d = lateDays(o), l = links[o.id]; return `<tr><td style="padding:7px 6px 7px 0;border-top:1px solid #EEF1F5;color:#141D2B">#${o.number}${o.nickname ? ` ${escA(o.nickname)}` : ""}${l ? `<div style="font-size:12px;margin-top:2px">${a(l.pdf, "View")} · ${a(l.pay, "Pay")}</div>` : ""}</td><td style="padding:7px 6px;border-top:1px solid #EEF1F5;white-space:nowrap">${shortDay(o.created_at)}</td><td style="padding:7px 6px;border-top:1px solid #EEF1F5;white-space:nowrap;font-weight:700;color:${d > 30 ? "#C23B2B" : d > 0 ? "#9A5B00" : "#6B7686"}">${d > 0 ? `${d} day${d === 1 ? "" : "s"} late` : "Not due yet"}</td><td style="padding:7px 0;border-top:1px solid #EEF1F5;text-align:right;font-weight:700;white-space:nowrap">${money(o.balance)}</td></tr>`; }).join("")
      + `</table>`;
  }
  const payAll = x.payAll || portal;
  return customerEmailHtml({
    shop, chip: { text: x.easy ? "One payment" : reminder ? "Still open" : st ? `Statement · ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" })}` : "Ready to pay", tone: reminder ? "amber" : "blue" },
    head: reminder ? "Your bill" : st ? `${who.company || "Your"} open balance`.replace(/^Your open balance$/, "Your open balance") : "Your bill", big: money(total),
    hi: first ? `Hi ${first}${who.company && who.company.toLowerCase() !== first.toLowerCase() ? ` with ${who.company}` : ""},` : undefined,
    lines: [
      ...(note.trim() ? [note.trim()] : []),
      ...(st ? [] : [reminder ? `${inv.length === 1 ? "This invoice is" : `These ${inv.length} invoices are`} still open.`
        : `Here ${inv.length === 1 ? "is your invoice" : `are ${inv.length} invoices`}, ready to pay.`]),
    ],
    rows: st ? [] : inv.map((o): [string, string] => [`#${o.number}${o.nickname ? ` ${o.nickname}` : ""}${o.po_number ? ` · PO ${o.po_number}` : ""}${reminder ? lateWords(o) : ""}`, right(o)]),
    block,
    actions: one ? [{ label: "View Bill", url: one.pdf }, ...(canPortal ? [{ label: "Open Portal", url: portal }] : [])] : st && x.payAll ? [{ label: "View Statement", url: x.payAll }, ...(canPortal ? [{ label: "Open Portal", url: portal }] : [])] : canPortal ? [{ label: "Open Portal", url: portal }] : [],
    button: one ? { label: `Pay Bill · ${money(total)}`, url: one.pay } : { label: `${x.easy ? "Pay" : "Pay All ·"} ${money(total)}`, url: x.payAll ? `${x.payAll}?pay=1` : payAll },
    after: `${terms ? `Terms: ${terms}. ` : ""}${one ? "Pay Bill opens a card payment, no sign-in needed." : x.payAll ? "Pay All is one card payment for everything, no sign-in needed." : "Pay one at a time from its own link, no sign-in needed."}`,
  });
}

/** a staff member's own mailbox to send from (lib/mail/config.ts) */
export type BillBox = import("@/lib/mail/config").MailAccount & { signature_html?: string | null; signature_css?: string | null; signature_on?: boolean | null };

/** the first email, or a follow-up on one that's still open (Nick, Dec 16 2026: "one is… here's the invoice, please pay
 *  when you get a chance… two would be a follow-up… just checking in on this invoice… let me know if you have an update
 *  on payment") */
export type BillKind = "invoice" | "followup" | /** one link that pays the picked invoices together (pay_links) */ "easy";
export type BillSend = { customerId: string; orderIds: string[]; to: string[]; note: string; remind: boolean; by: string; kind?: BillKind;
  box?: BillBox | null; /** the email it answers: an email's id, "msg:<id>" (an order message) or "bill:<id>" (a bill we sent) */ reply?: string | null;
  /** their words under the card */ after?: string } & BillHow;
type Composed = { set: BillInvoice[]; sum: number; to: string[]; subject: string; html: string; preview: string; text?: string;
  attachments?: { filename: string; content: Buffer; contentType: string; cid?: string; contentDisposition?: "inline" | "attachment" }[]; inReplyTo?: string; refs?: string[] };

const firstOfName = (n: string) => n.trim().split(/\s+/)[0] || "";
/** what we write for them until they change it: the bill, or the follow-up */
/** the emails that can sign in to this customer's portal (the same ones the sign-in page lets in: app/login/actions.ts) */
export async function portalEmails(admin: SupabaseClient, customerId: string) {
  const [{ data: c }, { data: cs }] = await Promise.all([
    admin.from("customers").select("email, contact2_email").eq("id", customerId).maybeSingle(),
    admin.from("customer_contacts").select("email").eq("customer_id", customerId).eq("portal_access", true).is("removed_at", null),
  ]);
  const cu = (c || {}) as { email?: string | null; contact2_email?: string | null };
  return new Set([cu.email, cu.contact2_email, ...((cs || []) as { email: string }[]).map((x) => x.email)].filter(Boolean).map((e) => String(e).trim().toLowerCase()));
}

export function billWords(kind: BillKind, hi: string, inv: { nickname: string | null; number: number }[], statement: boolean) {
  const what = inv.length === 1 ? (inv[0].nickname || `#${inv[0].number}`) : "";
  if (kind === "easy") return { note: `Hi ${hi},\n\nHere's one link to pay ${inv.length === 1 ? (what || "this invoice") : `these ${inv.length} invoices`} together.`, after: "Thank you!" };
  if (kind === "followup") return { note: `Hi ${hi},\n\nJust checking in on ${inv.length === 1 ? `this invoice for ${what}` : `these ${inv.length} invoices`}. Please let me know if you have an update on payment, or if you need anything from us.`, after: "Thank you!" };
  return { note: `Hi ${hi},\n\nThanks for the order! ${inv.length === 1 ? `${what} is all wrapped up, and here's the invoice` : statement ? "Here's your statement" : `Here are the ${inv.length} invoices`}. Please pay ${inv.length === 1 ? "it" : "them"} when you get a chance.`, after: "Thank you!" };
}

/** everything an email of this bill is, without sending it: for the preview and for the send */
async function composeBill(admin: SupabaseClient, b: BillSend, forSend = false) {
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
  const shop = mergeSettings(s?.data).shop;
  const terms = PAY_TERMS[((c as { payment_terms?: string } | null)?.payment_terms || "receipt") as PayTerms] || "";
  const kind: BillKind = b.kind === "followup" || b.kind === "easy" ? b.kind : "invoice", follow = kind === "followup", easy = kind === "easy";
  const links = await billLinks(admin, inv, to, b.by);
  // Open Portal only when everyone it's to can sign in
  const canSign = await portalEmails(admin, b.customerId);
  const portal = to.length > 0 && to.every((e) => canSign.has(e));
  const sets = b.each && !easy ? inv.map((o) => [o]) : [inv];
  // Pay All / an easy pay link: one no-sign-in link for the whole set (made when it's sent; the preview shows its place)
  const payAllFor = async (set: BillInvoice[], statement: boolean) => {
    if (!(easy || statement || set.length > 1)) return undefined;
    if (!forSend) return `${siteUrl()}/pay/preview`;
    const { makePayLink, payLinkUrl } = await import("@/lib/payLinks");
    return payLinkUrl(await makePayLink(admin, { customerId: b.customerId, ids: set.map((o) => o.id), total: set.reduce((a, o) => a + o.balance, 0), by: b.by, kind: statement ? "statement" : "easy" }));
  };
  const named = to.map((t) => who.people.find((p) => p.email.toLowerCase() === t)?.name || "").map(firstOfName).filter(Boolean);
  const hi = named.length ? named.join(" and ") : firstOfName(who.name || "") || "there";
  const out: Composed[] = [];
  for (const [i, set] of sets.entries()) {
    const sum = Math.round(set.reduce((a, o) => a + o.balance, 0) * 100) / 100;
    const statement = !!b.statement && !b.each && !follow && !easy;
    const payAll = await payAllFor(set, statement);
    const xo = { portal, payAll, easy };
    const subject = easy ? `Pay ${set.length === 1 ? `#${set[0].number}` : `${set.length} invoices`} in one payment: ${money(sum)}` : follow ? `Checking in: ${money(sum)} open with ${shop.name}` : statement ? `Your statement from ${shop.name}: ${money(sum)} open` : `Your bill from ${shop.name}: ${money(sum)}${set.length > 1 ? ` for ${set.length} invoices` : ` · #${set[0].number}`}`;
    if (!b.box) {
      const html = billHtml(shop, who, set, b.note, follow, terms, { statement }, links, xo);
      out.push({ set, sum, to, subject, html, preview: html });
      continue;
    }
    const card = billHtml(shop, { name: "", company: "" }, set, "", follow, terms, { statement }, links, xo);
    const words = billWords(kind, hi, set, statement);
    const typed = b.note.trim() || words.note, after = b.after ?? words.after;
    const reply = i === 0 ? b.reply || null : null;
    if (reply?.startsWith("bill:")) {
      // following up on a bill we sent from this mailbox: on its thread, with it quoted under
      const { data: bl } = await admin.from("bills").select("sent_at, sent_to, total, mail_subject, mail_refs, from_account").eq("id", reply.slice(5)).maybeSingle();
      const x = bl as { sent_at: string; sent_to: string[]; total: number; mail_subject: string | null; mail_refs: string[] | null; from_account: string | null } | null;
      const { replyHtml, replyText, inlineImages } = await import("@/lib/mail/compose");
      const signature = b.box.signature_on !== false ? b.box.signature_html || "" : "";
      const sent = x ? new Date(x.sent_at).toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" }).replace(" at ", " ") : "";
      const quote = x ? { from: `${b.box.name || ""} <${b.box.email}>`.trim(), sent, to: x.sent_to.join("; "), subject: x.mail_subject || subject, text: `Your bill: ${money(+x.total)}. Pay from the link in this email.` } : undefined;
      const page = replyHtml({ body: typed, signature, css: signature ? b.box.signature_css : "", card, after, quote });
      const { html, attachments } = inlineImages(page);
      const refs = (x?.from_account === b.box.id ? x?.mail_refs || [] : []).slice(-20);
      const subj = x?.mail_subject ? (/^re:/i.test(x.mail_subject) ? x.mail_subject : `RE: ${x.mail_subject}`) : subject;
      out.push({ set, sum, to, subject: subj, html, preview: page, text: replyText({ body: typed, after, signature, quote }), attachments, inReplyTo: refs[refs.length - 1], refs });
      continue;
    }
    const { mineEmail } = await import("@/lib/customerSend");
    const m = await mineEmail(admin, b.box, { subject, html: card }, { note: typed, after, reply: reply ? { messageId: reply } : null }, hi);
    out.push({ set, sum, to, subject: m.subject, html: m.html, preview: m.page, text: m.text, attachments: m.attachments, inReplyTo: m.inReplyTo || undefined, refs: m.refs });
  }
  return { ok: true as const, emails: out, inv, to, who, total: Math.round(inv.reduce((a, o) => a + o.balance, 0) * 100) / 100, hi, portal, noPortal: to.filter((e) => !canSign.has(e)) };
}

/** the first email as it'll go, for the tool's preview */
export async function previewBill(admin: SupabaseClient, b: BillSend) {
  const c = await composeBill(admin, b);
  if (!c.ok) return c;
  const e = c.emails[0];
  return { ok: true as const, from: b.box ? `${b.box.name || ""} <${b.box.email}>`.trim() : "FBS Print (portal@)", to: e.to.join(", "), subject: e.subject, html: e.preview, count: c.emails.length, noPortal: c.noPortal };
}

/**
 * send it: the invoices still open of those picked; kept and logged. From the shop's address (one email to each person),
 * or from the sender's own mailbox (Nick, Dec 16 2026: "they should come from my email because they're my clients… I
 * like the replies… reply to the last email… similar to how the proof email works"): one email to everyone picked, their
 * words around the bill's card, their signature, as a reply on the thread they picked, kept in their Sent items.
 */
export async function sendBill(admin: SupabaseClient, b: BillSend) {
  const c = await composeBill(admin, b, true);
  if (!c.ok) return c;
  if (!c.to.length) return { ok: false as const, error: "Add who it goes to." };
  const sent = new Set<string>();
  for (const e of c.emails) {
    const went: string[] = [];
    let mail: { subject: string; refs: string[] } | null = null;
    if (b.box) {
      const { cfgOf } = await import("@/lib/mail/config"); const { sendFromMailbox } = await import("@/lib/mail/send");
      const { ewsReady, ewsSaveSent } = await import("@/lib/mail/ewsBox");
      const ews = await ewsReady(admin, b.box).catch(() => false);
      const r = await sendFromMailbox(cfgOf(b.box), { to: e.to.join(", "), subject: e.subject, text: e.text || "", html: e.html, attachments: e.attachments, inReplyTo: e.inReplyTo, references: e.refs }, ews ? (raw) => ewsSaveSent(b.box!, raw) : undefined);
      went.push(...e.to);
      mail = { subject: e.subject, refs: [...(e.refs || []), r.messageId].filter(Boolean).slice(-20) };
    } else {
      for (const t of e.to) if (await sendEmail({ to: t, subject: e.subject, html: e.html, replyTo: SHOP_NOTIFY_EMAIL || undefined })) went.push(t);
    }
    if (!went.length) continue;
    went.forEach((t) => sent.add(t));
    await recordBill(admin, { customerId: b.customerId, inv: e.set, total: e.sum, sent: went, note: b.note, by: b.by, remind: b.remind, fromAccount: b.box?.id || null, mail, followup: b.kind === "followup", easy: b.kind === "easy" });
  }
  if (!sent.size) return { ok: false as const, error: "The email didn't go out. Check Settings → Site email." };
  // how they like to be billed is remembered for next time (Receivables' Send as)
  if (b.kind !== "followup" && b.kind !== "easy") await admin.from("customers").update({ bill_as: b.each ? "each" : b.statement ? "statement" : "" }).eq("id", b.customerId);
  return { ok: true as const, sent: [...sent], total: c.total, count: c.inv.length, emails: c.emails.length, from: b.box?.email || "" };
}

/** a bill that went out (from the shop, or from someone's own mailbox: CustomerMessageTool): kept for its reminder, each
 *  order opened to pay online now, and logged on each order */
export async function recordBill(admin: SupabaseClient, x: { customerId: string; inv: BillInvoice[]; total: number; sent: string[]; note: string; by: string; remind: boolean;
  /** sent from someone's own mailbox: which one, and its thread (the reminder goes the same way) */ fromAccount?: string | null; mail?: { subject: string; refs: string[] } | null; /** a follow-up on one already sent */ followup?: boolean; /** an easy pay link */ easy?: boolean }) {
  const b = { customerId: x.customerId, note: x.note, by: x.by, remind: x.remind }, inv = x.inv, total = x.total, sent = x.sent;
  const newIds = inv.map((o) => o.id).filter(isNew), oldIds = inv.map((o) => o.id).filter((id) => !isNew(id)).map((id) => id.slice(3));
  await admin.from("bills").insert({ customer_id: b.customerId, order_ids: newIds, old_ids: oldIds, total, sent_to: sent, note: b.note.trim(), sent_by: b.by, remind_at: b.remind ? new Date(Date.now() + REMIND_DAYS * 86400000).toISOString() : null,
    ...(x.fromAccount && x.mail ? { from_account: x.fromAccount, mail_subject: x.mail.subject, mail_refs: x.mail.refs } : {}) });
  // a bill is asking to be paid: each order on it is open to pay online now, finished or not, whatever the terms (Nick, Nov 19
  // 2026, #50135: Fossil's bill went out while it was in production on due-on-receipt terms, and the link wouldn't take her
  // payment). Send a bill asks first when any isn't done yet (SendBillTool); this is the order page's Online payment → Ready.
  if (newIds.length) await admin.from("orders").update({ pay_mode: "ready" }).in("id", newIds).or("pay_mode.is.null,pay_mode.neq.ready");
  if (newIds.length) await admin.from("order_events").insert(inv.filter((o) => isNew(o.id)).map((o) => ({ order_id: o.id, kind: "customer_email", detail: `bill · ${x.easy ? "Easy pay link" : x.followup ? "Follow-up on the bill" : "Bill"} sent${x.fromAccount ? " from my email" : ""} to ${sent.join(", ")}${inv.length > 1 ? ` (with ${inv.length - 1} other invoice${inv.length > 2 ? "s" : ""}, ${money(total)} in all)` : ""}`, actor: b.by })));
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
    const canSign = await portalEmails(admin, b.customer_id);
    let payAll: string | undefined;
    if (left.length > 1) { const { makePayLink, payLinkUrl } = await import("@/lib/payLinks"); payAll = payLinkUrl(await makePayLink(admin, { customerId: b.customer_id, ids: left.map((o) => o.id), total, by: "Automatic" })); }
    const xo = { portal: b.sent_to.every((e) => canSign.has(e.toLowerCase())), payAll };
    const sent: string[] = [];
    // a bill sent from someone's own mailbox: its reminder goes from that mailbox too, a reply on the same thread
    const { accountById } = await import("@/lib/mail/config");
    const box = b.from_account ? (await accountById(admin, b.from_account).catch(() => null)) as BillBox | null : null;
    if (box && box.enabled !== false && (b.mail_refs || []).length) {
      try {
        const { replyHtml, replyText, inlineImages } = await import("@/lib/mail/compose");
        const card = billHtml(shop, { name: "", company: "" }, left, "", true, terms, {}, links, xo);
        const first = b.sent_to.map((t) => who.people.find((p) => p.email.toLowerCase() === t.toLowerCase())?.name || "").map((x) => x.trim().split(/\s+/)[0]).filter(Boolean);
        const body = billWords("followup", first.length ? first.join(" and ") : "there", left, false).note;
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
      const html = billHtml(shop, who, left, "", true, terms, {}, links, xo);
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

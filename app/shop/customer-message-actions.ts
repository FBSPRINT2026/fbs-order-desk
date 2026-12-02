"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { draftFor, messageFacts, MESSAGE_KINDS, type MessageKind, type MsgFacts } from "@/lib/customerMessages";
import { sendEmail } from "@/lib/email";
import { SHOP_NOTIFY_EMAIL } from "@/lib/config";
import { billHtml, billInvoices, billPeople, recordBill } from "@/lib/bills";
import { customerEmailHtml } from "@/lib/customerEmailServer";
import { mergeSettings, PAY_TERMS, type PayTerms } from "@/lib/pricing";
import { money } from "@/lib/format";
import { siteUrl } from "@/lib/email";

/** Messages ▾ on a customer (lib/customerMessages.ts, components/tools/CustomerMessageTool.tsx). Staff only. */
async function me() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) throw new Error("Only shop staff can do that.");
  const { data } = await v.supabase.from("staff").select("name").eq("email", v.email).maybeSingle();
  return { email: v.email, name: (data?.name as string) || v.email.split("@")[0], userId: v.user.id, role: v.role };
}
/** the person's own connected mailbox (never while viewing as someone else) */
async function myBox(who: { userId: string; role?: string; email: string }) {
  const { viewedEmail } = await import("@/lib/mail/viewing");
  if (await viewedEmail({ role: who.role, email: who.email })) return null;
  const { accountForUser } = await import("@/lib/mail/config");
  const a = await accountForUser(createAdminClient(), who.userId);
  return a && a.enabled !== false ? (a as typeof a & { signature_html?: string | null; signature_css?: string | null; signature_on?: boolean | null }) : null;
}
const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) });

export type MsgDraft = { to: string[]; subject: string; body: string; orderIds?: string[] };
export type MsgView = { facts: MsgFacts; draft: MsgDraft; box: string; myName: string;
  choices: { messageId: string; subject: string; from: string; at: string; likely?: boolean }[];
  last: { kind: string; subject: string; at: string; by: string } | null };

export async function messageView(customerId: string, kind: MessageKind, quoteId?: string): Promise<{ ok: true; v: MsgView } | { ok: false; error: string }> {
  try {
    if (!MESSAGE_KINDS.includes(kind)) throw new Error("Which message?");
    const who = await me(), admin = createAdminClient();
    const [facts, box, { data: last }] = await Promise.all([messageFacts(admin, customerId), myBox(who),
      admin.from("customer_sends").select("kind, subject, sent_at, sent_by").eq("customer_id", customerId).order("sent_at", { ascending: false }).limit(1)]);
    const draft = draftFor(kind, facts, { quoteId });
    let choices: MsgView["choices"] = [];
    if (box) {
      const { replyChoices } = await import("@/lib/customerSend");
      choices = (await replyChoices(admin, box, facts.people.map((p) => p.email)).catch(() => [])).filter((c) => !c.messageId.startsWith("msg:")).map((c) => ({ messageId: c.messageId, subject: c.subject, from: c.from, at: c.at, likely: c.likely }));
    }
    const l = ((last || []) as { kind: string; subject: string; sent_at: string; sent_by: string }[])[0];
    return { ok: true, v: { facts, draft: { ...draft, body: draft.body + (box ? "" : `\n${who.name.split(" ")[0]}`) }, box: box?.email || "", myName: who.name, choices, last: l ? { kind: l.kind, subject: l.subject, at: l.sent_at, by: l.sent_by } : null } };
  } catch (e) { return fail(e); }
}

/** send it: from the person's own mailbox (new, or as a reply in the thread it answers) when connected, else from the shop */
export async function sendCustomerMessage(customerId: string, m: { kind: MessageKind; to: string[]; subject: string; body: string; reply?: string | null; orderIds?: string[]; /** a bill: one reminder 7 days on if still unpaid */ remind?: boolean }) {
  try {
    const who = await me(), admin = createAdminClient();
    const to = [...new Set(m.to.map((e) => e.trim().toLowerCase()).filter((e) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e)))];
    if (!to.length) throw new Error("Who does it go to?");
    if (!m.subject.trim()) throw new Error("Give it a subject.");
    if (!m.body.trim()) throw new Error("Write the message.");
    const box = await myBox(who);
    let subject = m.subject.trim(), replied = "", sentTo = to;
    // a bill or a statement carries its card under what's typed (the invoices, the total, the Pay button), like a proof's
    const [{ data: st }, { data: cu }, who2] = await Promise.all([admin.from("settings").select("data").eq("id", 1).maybeSingle(), admin.from("customers").select("payment_terms").eq("id", customerId).maybeSingle(), billPeople(admin, customerId)]);
    const shop = mergeSettings(st?.data).shop, terms = PAY_TERMS[((cu as { payment_terms?: string } | null)?.payment_terms || "receipt") as PayTerms] || "";
    const owed = m.kind === "bill" || m.kind === "statement" ? await billInvoices(admin, customerId) : [];
    const inv = m.kind === "bill" ? owed.filter((o) => (m.orderIds || []).includes(o.id)) : owed;
    if (m.kind === "bill" && !inv.length) throw new Error("Pick the invoices this bill is for.");
    const total = Math.round(inv.reduce((a, o) => a + o.balance, 0) * 100) / 100;
    const card = m.kind === "bill" ? billHtml(shop, who2, inv, "", false, terms)
      : m.kind === "statement" ? customerEmailHtml({ shop, chip: { text: "Statement", tone: "blue" }, head: "Your statement", big: money(total),
          rows: inv.map((o): [string, string] => [`#${o.number}${o.nickname ? ` ${o.nickname}` : ""}${o.po_number ? ` · PO ${o.po_number}` : ""}`, money(o.balance)]),
          button: { label: inv.length ? "View and pay statement" : "View statement", url: `${siteUrl()}/portal/statement` }, after: terms ? `Terms: ${terms}.` : undefined })
      : "";
    if (box) {
      const { replyHtml, replyText, inlineImages } = await import("@/lib/mail/compose");
      let quote: { from: string; sent: string; to: string; cc?: string; subject: string; html?: string; text: string } | undefined, inReplyTo = "", refs: string[] = [];
      if (m.reply) {
        const { data: mc } = await admin.from("mail_cache").select("message_id, in_reply_to, subject, from_name, from_email, to_text, sent_at, body_text, body_html, refs, cc_text").eq("account_id", box.id).eq("message_id", m.reply).limit(1).maybeSingle();
        const { data: ix0 } = mc ? { data: null } : await admin.from("mail_index").select("message_id, in_reply_to, subject, from_name, from_email, to_text, sent_at").eq("account_id", box.id).eq("message_id", m.reply).limit(1).maybeSingle();
        const x = (mc || ix0) as { message_id: string; in_reply_to: string | null; subject: string | null; from_name: string | null; from_email: string; to_text: string | null; sent_at: string; body_text?: string | null; body_html?: string | null; refs?: string[] | null; cc_text?: string | null } | null;
        // answering their email is a reply to everyone on it, like Send proof's (lib/customerSend.ts chainOf)
        const { chainOf } = await import("@/lib/customerSend");
        const chain = await chainOf(admin, box, m.reply).catch(() => ({ list: [] as string[] }));
        if (chain.list.length) sentTo = chain.list;
        if (x) {
          inReplyTo = x.message_id; refs = [...(x.refs || (x.in_reply_to ? [x.in_reply_to] : [])), x.message_id].filter(Boolean).slice(-20);
          subject = /^re:/i.test(x.subject || "") ? String(x.subject) : `Re: ${x.subject || subject}`; replied = x.subject || "";
          const sent = new Date(x.sent_at).toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" }).replace(" at ", " ");
          if (x.body_text || x.body_html) quote = { from: `${x.from_name || ""} <${x.from_email}>`.trim(), sent, to: x.to_text || "", cc: x.cc_text || "", subject: x.subject || "", html: x.body_html && x.body_html.length < 1_500_000 ? x.body_html : "", text: x.body_text || "" };
        }
      }
      const signature = box.signature_on !== false ? box.signature_html || "" : "";
      const page = replyHtml({ body: m.body, signature, css: signature ? box.signature_css : "", quote, ...(card ? { card } : {}) });
      const { html, attachments } = inlineImages(page);
      const { cfgOf } = await import("@/lib/mail/config"); const { sendFromMailbox } = await import("@/lib/mail/send");
      const { ewsReady, ewsSaveSent } = await import("@/lib/mail/ewsBox");
      const ews = await ewsReady(admin, box).catch(() => false);
      await sendFromMailbox(cfgOf(box), { to: sentTo.join(", "), subject, text: replyText({ body: m.body, signature, quote }), html, attachments, inReplyTo: inReplyTo || undefined, references: refs.length ? refs : undefined },
        ews ? (raw) => ewsSaveSent(box, raw) : undefined);
    } else {
      const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1c2430">${m.body.trim().split(/\r?\n/).map((l) => (l.trim() ? esc(l).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>') : "&nbsp;")).map((l) => `<p style="margin:0">${l}</p>`).join("")}</div>`;
      let any = false;
      // from the shop: the card is the email, with what was typed on top (a bill's note)
      const page = m.kind === "bill" ? billHtml(shop, who2, inv, m.body.replace(/\n*Thanks,[\s\S]*$/, "").replace(/^Hi [^\n]*\n+/, ""), false, terms) : card ? html + card : html;
      for (const t of to) if (await sendEmail({ to: t, replyTo: SHOP_NOTIFY_EMAIL, subject, html: page })) any = true;
      if (!any) throw new Error("The email didn't go out. Try again, or connect your mailbox in Settings.");
    }
    if (m.kind === "bill") await recordBill(admin, { customerId, inv, total, sent: sentTo, note: "", by: who.email, remind: m.remind !== false });
    const ids = m.kind === "bill" ? [] : (m.kind === "statement" ? inv.map((o) => o.id) : (m.orderIds || [])).filter((x) => /^[0-9a-f-]{36}$/.test(x));
    await admin.from("customer_sends").insert({ customer_id: customerId, kind: m.kind, subject, sent_to: sentTo, from_box: box?.email || null, reply_to: replied || null, order_ids: ids, sent_by: who.email });
    if (ids.length) await admin.from("order_events").insert(ids.map((id) => ({ order_id: id, kind: "note", actor: who.email, detail: `Emailed ${sentTo.join(", ")}: "${subject}"${box ? ` from ${box.email}` : ""}` })));
    return { ok: true as const, msg: `Sent to ${sentTo.join(", ")}${box ? ` from ${box.email}` : ""}${replied ? ` as a reply to "${replied}"` : ""}.` };
  } catch (e) { return fail(e); }
}

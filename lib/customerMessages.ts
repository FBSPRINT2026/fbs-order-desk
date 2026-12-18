import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { billInvoices, billPeople } from "@/lib/bills";
import { money } from "@/lib/format";
import { siteUrl } from "@/lib/email";

/**
 * Messages to a customer from their page (Nick, Dec 1 2026: "there's just times I need to send messages to customers…
 * can I get a payment… a check-in… a holiday one… follow up… tax form… sales tax certificate… W-9s", option F1).
 * Each kind is a starting draft written for this customer from what we know (what's past due, their last order, their
 * open quotes); staff change anything before it goes. components/tools/CustomerMessageTool.tsx is the one tool.
 */
export const MESSAGE_KINDS = ["bill", "statement", "payment", "checkin", "holiday", "followup", "reorder", "taxform", "salestax", "blank"] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export type MsgFacts = {
  name: string; first: string; people: { email: string; name: string }[]; billTo: string[]; mainTo: string[];
  owed: { id: string; number: number; nickname: string; po_number: string; balance: number; pay_due: string | null; late: boolean }[];
  last: { id: string; number: number; nickname: string; at: string } | null;
  quotes: { id: string; number: number; nickname: string; at: string }[];
};

export async function messageFacts(admin: SupabaseClient, customerId: string): Promise<MsgFacts> {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  const [who, inv, { data: last }, { data: qs }] = await Promise.all([
    // what they owe, old Printavo invoices included (Dec 18 2026, Amanda: Messages → Send a bill said Maverick owed
    // nothing with #34028's $512.50 open): the same list Send a bill and the statement use
    billPeople(admin, customerId), billInvoices(admin, customerId),
    admin.from("orders").select("id, number, nickname, created_at, status").eq("customer_id", customerId).in("status", ["approved", "production", "fulfillment", "ready", "completed"]).is("declined_at", null).order("created_at", { ascending: false }).limit(1),
    admin.from("orders").select("id, number, nickname, created_at").eq("customer_id", customerId).in("status", ["quote", "quote_sent", "art"]).order("created_at", { ascending: false }).limit(5),
  ]);
  const main = who.people.find((p) => (p as { main?: boolean }).main) || who.people[0];
  const nm = (main?.name && !/@/.test(main.name) ? main.name : "") || who.name || "";
  const l = ((last || []) as { id: string; number: number; nickname: string | null; created_at: string }[])[0];
  return {
    name: who.company || who.name, first: nm.trim().split(/\s+/)[0] || "there",
    people: who.people.map((p) => ({ email: p.email, name: p.name })), billTo: who.to,
    mainTo: who.people.filter((p) => (p as { main?: boolean }).main).map((p) => p.email).slice(0, 1).concat(main && !(main as { main?: boolean }).main ? [main.email] : []).slice(0, 1),
    owed: inv.map((o) => ({ id: o.id, number: o.number, nickname: o.nickname, po_number: o.po_number || "", balance: o.balance, pay_due: o.pay_due, late: !!o.pay_due && o.pay_due < today })),
    last: l ? { id: l.id, number: l.number, nickname: l.nickname || "", at: l.created_at } : null,
    quotes: ((qs || []) as { id: string; number: number; nickname: string | null; created_at: string }[]).map((q) => ({ id: q.id, number: q.number, nickname: q.nickname || "", at: q.created_at })),
  };
}

const mo = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", timeZone: "America/Chicago" });
const due = (d: string | null) => (d ? new Date(d + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const invName = (o: { number: number; nickname: string }) => `#${o.number}${o.nickname ? ` (${o.nickname})` : ""}`;
export const payLink = (ids: string[]) => `${siteUrl()}/portal?area=payments&pay=${ids.join(",")}`;

/** the invoices a payment ask is about: what's past due, else everything ready to pay, else everything owed */
export function payFor(f: MsgFacts) {
  const late = f.owed.filter((o) => o.late), ready = f.owed.filter((o) => o.pay_due);
  return late.length ? late : ready.length ? ready : f.owed;
}

/** the first draft for a kind: subject, body (the signature is added when it's sent), who it goes to */
export function draftFor(kind: MessageKind, f: MsgFacts, pick?: { quoteId?: string }) {
  const hi = `Hi ${f.first},\n\n`;
  const to = kind === "bill" || kind === "statement" || kind === "payment" || kind === "taxform" || kind === "salestax" ? (f.billTo.length ? f.billTo : f.mainTo) : f.mainTo.length ? f.mainTo : f.billTo.slice(0, 1);
  const owedAll = f.owed.reduce((a, o) => a + o.balance, 0);
  switch (kind) {
    case "bill":
      return { to, subject: "Your bill from FBS Print", body: `${hi}Here's your bill, ready to pay. The Pay button below opens your portal with these invoices picked, by card or bank.\n\nLet me know if you have any questions.\n\nThanks,` };
    case "statement":
      return { to, orderIds: f.owed.map((o) => o.id), subject: `Your statement from FBS Print: ${money(owedAll)}`, body: f.owed.length ? `${hi}Here's your current statement: ${f.owed.length} open invoice${f.owed.length === 1 ? "" : "s"}, ${money(owedAll)} in all. You can see each one and pay any or all of them in your portal.\n\nLet me know if you have any questions.\n\nThanks,` : `${hi}Here's your current statement. You're all paid up with us. Thank you!\n\nThanks,` };
    case "payment": {
      const inv = payFor(f), tot = inv.reduce((a, o) => a + o.balance, 0);
      if (!inv.length) return { to, subject: "Checking in", body: `${hi}Just checking in: you're all paid up with us. Thank you!\n\nThanks,` };
      const list = inv.map((o) => `${invName(o)}: ${money(o.balance)}${o.pay_due ? `, due ${due(o.pay_due)}` : ""}`).join("\n");
      return { to, orderIds: inv.map((o) => o.id), subject: `Payment for invoice${inv.length > 1 ? "s" : ""} ${inv.map((o) => `#${o.number}`).join(", ")}`,
        body: `${hi}Hope you're doing well! Just checking in on ${inv.length === 1 ? "this invoice" : "these invoices"}:\n\n${list}\n\nYou can pay ${inv.length === 1 ? "it" : `all ${inv.length} (${money(tot)})`} here: ${payLink(inv.map((o) => o.id))}\n\nLet me know if you need anything from us.\n\nThanks,` };
    }
    case "checkin":
      return { to, subject: "Anything coming up?", body: `${hi}Hope all is well! Just checking in to see if you have anything coming up we can help with.${f.last ? ` Your last order with us was ${f.last.nickname ? `${f.last.nickname} ` : ""}back in ${mo(f.last.at)}.` : ""} If something's on the way, send it over and we'll get it on the schedule.\n\nThanks,` };
    case "holiday":
      return { to, subject: "Anything for the holidays?", body: `${hi}The holidays are coming up fast and our schedule fills up this time of year. Do you have anything planned we should save press time for? Let me know and we'll hold a spot for you, so it's done well before the break.\n\nThanks,` };
    case "followup": {
      const q = f.quotes.find((x) => x.id === pick?.quoteId) || f.quotes[0];
      return { to, orderIds: q ? [q.id] : [], subject: q ? `Following up on quote #${q.number}${q.nickname ? ` · ${q.nickname}` : ""}` : "Following up",
        body: `${hi}Just following up${q ? ` on quote ${invName(q)}` : " on my last message"}. Let me know if you have any questions, or if you'd like to move forward and we'll get it going.\n\nThanks,` };
    }
    case "reorder":
      return { to, orderIds: f.last ? [f.last.id] : [], subject: f.last ? `Run ${f.last.nickname || `#${f.last.number}`} again?` : "Ready for a reorder?",
        body: `${hi}It's been a little while since your last order${f.last ? ` (${invName(f.last)}, ${mo(f.last.at)})` : ""}. Want us to run it again? Just reply with the quantities and sizes and we'll take it from there.\n\nThanks,` };
    case "taxform":
      return { to, subject: "W-9 / tax form", body: `${hi}We're updating our records. Could you send over your W-9 (or the tax form your accounting team uses) when you get a chance? Just reply with a copy.\n\nThanks,` };
    case "salestax":
      return { to, subject: "Sales tax certificate", body: `${hi}We're updating our records. Could you send us a current sales tax certificate (resale or exemption) so we can keep it on file? Just reply with a copy.\n\nThanks,` };
    default:
      return { to, subject: "", body: hi };
  }
}

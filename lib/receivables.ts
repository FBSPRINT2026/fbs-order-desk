import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "@/lib/readAll";
import { openInvoices } from "@/lib/statementServer";
import { billedCalc, isShipFee, mergeSettings, r2, PAY_TERMS, type Order, type PayTerms } from "@/lib/pricing";
import { Qbo, qboConnected } from "@/lib/qbo/client";

/**
 * Receivables (Nick, Dec 14 2026: "under sales… an accounts receivable… separated by Amanda and me… my accounts and all
 * accounts… who's passed due, just like… QuickBooks, then a tool… that checks and says… everything's been updated…
 * your invoices are finalized, so you don't need [to] add shipping… these are good to send a statement or send
 * individual invoices"). Sales → Receivables (app/shop/receivables).
 *
 * One list of what every customer owes, new orders and old (Printavo) invoices alike, aged like QuickBooks' A/R Aging
 * (Not due yet, 1–30, 31–60, 61–90, 91+ days past the pay date), with the account owner, who gets their bills, the last
 * bill and the last check. The portal is the gold standard (Nick, Dec 4), so these are our balances; QuickBooks' own total
 * for the customer sits beside it and a difference is one of the check's findings.
 *
 * The check (`checkCustomers`) looks at each open invoice the way a person finishing it would: still being made, marked
 * "not final", shipped on our account with no shipping charged (or shipping still "to be decided"), held back from or
 * stuck on the way to QuickBooks, a question the customer asked that's still open, QuickBooks' total different from
 * ours, and nobody set to get their bills. What staff say is fine (`ar_ok`, for one invoice or for every one of the
 * customer's) is never asked again: it learns.
 */
export const BUCKETS = ["Not due yet", "1–30", "31–60", "61–90", "91+"] as const;
export type ArInvoice = { id: string; old: boolean; customer_id: string; number: number; nickname: string; po_number: string; created_at: string; total: number; paid: number; balance: number;
  /** the day it was to be paid; null while it's still being made */ due: string | null; late: number; bucket: number };
export type Finding = { kind: "making" | "notfinal" | "ship" | "shiptbd" | "qbohold" | "qbosync" | "asked" | "qbo" | "contact" | "zero" | "total";
  /** the $0 lines themselves (kind "zero") */ lines?: ZeroLine[];
  /** blocks "ready to send" until it's fixed or said to be fine */ fix: boolean; text: string; orderId?: string; number?: number; href?: string; amount?: number;
  /** what "it's fine" is said about (a QuickBooks total, the question's date): asked again only when it changes */ key?: string };
export type Verdict = "ready" | "fix" | "call" | "clear";
export type ArCheck = { at: string; by: string; verdict: Verdict; found: Finding[] };
export type ArRow = { id: string; name: string; terms: string; owner: string;
  /** where the owner comes from: set on the customer, or the owner of their latest Printavo order (lib/accountOwners.ts' rule) */ ownerFrom: "set" | "printavo" | ""; b: number[]; total: number; late: number; count: number;
  billTo: string[]; billSet: boolean;
  /** who gets the bills, by name where we know it (a contact with that email, or the customer's own name for their main email) */ billPeople: { name: string; email: string }[]; billAs: "" | "statement" | "each"; lastBill: string | null; qbo: number | null; check: ArCheck | null };

export const todayCT = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const daysBetween = (a: string, b: string) => Math.floor((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86400000);
export const bucketOf = (late: number) => (late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : 4);

/** old (Printavo) invoices still owed, as "pv:<id>" (paid in the portal and on Receive a payment by that id) */
export async function oldOpenInvoices(admin: SupabaseClient, customerIds: string[]) {
  if (!customerIds.length) return [];
  const out: { old: true; id: string; number: number; nickname: string; po_number: string; created_at: string; total: number; paid: number; balance: number; pay_due: string | null; customer_id: string }[] = [];
  for (let i = 0; i < customerIds.length; i += 150) {
    const { data } = await allRows((r0, r1) => admin.from("archived_orders").select("id, visual_id, nickname, po_number, total, balance, order_date, due_date, imported_at, customer_id").in("customer_id", customerIds.slice(i, i + 150)).eq("kind", "invoice").is("removed_at", null).gt("balance", 0.004).order("id").range(r0, r1));
    for (const a of (data || []) as { id: string; visual_id: string; nickname: string | null; po_number: string | null; total: number; balance: number; order_date: string | null; due_date: string | null; imported_at: string | null; customer_id: string }[])
      out.push({ old: true, id: `pv:${a.id}`, number: +a.visual_id || 0, nickname: a.nickname || "Printavo invoice", po_number: a.po_number || "", created_at: a.order_date || a.imported_at || "", total: r2(+a.total || 0), paid: r2((+a.total || 0) - (+a.balance || 0)), balance: r2(+a.balance || 0), pay_due: a.due_date || null, customer_id: a.customer_id });
  }
  return out;
}

/** every customer with something owed (new invoices or old ones) */
async function owingCustomers(admin: SupabaseClient) {
  const [{ data: os }, { data: ar }] = await Promise.all([
    allRows((r0, r1) => admin.from("orders").select("customer_id").eq("type", "invoice").is("discarded_at", null).is("declined_at", null).gt("total", 0).not("customer_id", "is", null).order("id").range(r0, r1)),
    allRows((r0, r1) => admin.from("archived_orders").select("customer_id").eq("kind", "invoice").is("removed_at", null).gt("balance", 0.004).not("customer_id", "is", null).order("id").range(r0, r1)),
  ]);
  return [...new Set([...((os || []) as { customer_id: string }[]), ...((ar || []) as { customer_id: string }[])].map((x) => x.customer_id).filter(Boolean))];
}

/** each customer's open invoices, new and old, aged as of today */
export async function arInvoices(admin: SupabaseClient, customerIds: string[], today = todayCT()): Promise<ArInvoice[]> {
  const out: ArInvoice[] = [];
  for (let i = 0; i < customerIds.length; i += 80) {
    const part = customerIds.slice(i, i + 80);
    const [a, b] = await Promise.all([openInvoices(admin, part), oldOpenInvoices(admin, part)]);
    for (const o of a) {
      const late = o.pay_due ? daysBetween(o.pay_due, today) : 0;
      out.push({ id: o.id, old: false, customer_id: o.customer_id, number: o.number, nickname: o.nickname, po_number: o.po_number, created_at: o.created_at, total: o.total, paid: o.paid, balance: o.balance, due: o.pay_due, late: Math.max(0, late), bucket: o.pay_due ? bucketOf(late) : 0 });
    }
    for (const o of b) {
      const due = (o.pay_due || o.created_at || "").slice(0, 10) || null;
      const late = due ? daysBetween(due, today) : 0;
      out.push({ id: o.id, old: true, customer_id: o.customer_id, number: o.number, nickname: o.nickname, po_number: o.po_number, created_at: o.created_at, total: o.total, paid: o.paid, balance: o.balance, due, late: Math.max(0, late), bucket: due ? bucketOf(late) : 0 });
    }
  }
  return out.sort((x, y) => x.created_at.localeCompare(y.created_at) || x.number - y.number);
}

type Cell = { value?: string; id?: string };
type Row = { type?: string; ColData?: Cell[]; Rows?: { Row?: Row[] } };
/** QuickBooks' A/R Aging total per customer of ours (kept 10 minutes), or null when QuickBooks isn't connected */
export async function qboOwed(admin: SupabaseClient, fresh = false): Promise<{ at: string; by: Map<string, number> } | null> {
  // a customer never linked to QuickBooks (an old Printavo-only one, States Made) is matched by its QuickBooks name, so its
  // QuickBooks total is still compared
  const key = "ar-owed-by-customer";
  let got: { at: string; byQbo: Record<string, number>; names?: Record<string, string> } | null = null;
  if (!fresh) {
    const { data: c } = await admin.from("qbo_report_cache").select("data, fetched_at").eq("key", key).maybeSingle();
    if (c && Date.now() - Date.parse(c.fetched_at) < 10 * 60000 && (c.data as { names?: unknown })?.names) got = c.data as { at: string; byQbo: Record<string, number>; names: Record<string, string> };
  }
  if (!got) {
    if (!(await qboConnected(admin))) return null;
    try {
      const r = await new Qbo(admin, { entity: "Report" }).request<{ Rows?: { Row?: Row[] } }>("GET", "reports/AgedReceivables", { params: { report_date: todayCT(), aging_method: "Report_Date" }, label: "report AgedReceivables (receivables)" });
      const byQbo: Record<string, number> = {}, names: Record<string, string> = {};
      const walk = (rows: Row[] = []) => { for (const x of rows) { const id = x.ColData?.[0]?.id; if (id && x.type !== "Section") { byQbo[id] = r2(parseFloat(String(x.ColData![x.ColData!.length - 1]?.value || "0").replace(/,/g, "")) || 0); names[id] = String(x.ColData?.[0]?.value || ""); } if (x.Rows?.Row) walk(x.Rows.Row); } };
      walk(r.Rows?.Row);
      got = { at: new Date().toISOString(), byQbo, names };
      await admin.from("qbo_report_cache").upsert({ key, data: got, fetched_at: got.at });
    } catch { return null; }
  }
  const { data: links } = await admin.from("qbo_links").select("local_id, qbo_id").eq("entity", "customer");
  const by = new Map<string, number>();
  const used = new Set<string>();
  for (const l of (links || []) as { local_id: string; qbo_id: string }[]) { by.set(l.local_id, r2((by.get(l.local_id) || 0) + (got.byQbo[l.qbo_id] || 0))); used.add(l.qbo_id); }
  // QuickBooks customers owing money that no customer of ours is linked to: matched by name (company, else name), only
  // when exactly one customer of ours has that name
  const loose = Object.entries(got.names || {}).filter(([id]) => !used.has(id) && (got!.byQbo[id] || 0) > 0.004);
  if (loose.length) {
    const want = new Map(loose.map(([id, n]) => [norm(n), id]));
    const { data: cs } = await allRows((r0, r1) => admin.from("customers").select("id, name, company").order("id").range(r0, r1));
    const hits = new Map<string, string[]>();
    for (const c of (cs || []) as { id: string; name: string | null; company: string | null }[]) {
      const k = norm(c.company || c.name || "");
      if (k && want.has(k)) hits.set(k, [...(hits.get(k) || []), c.id]);
    }
    for (const [k, ids] of hits) if (ids.length === 1 && !by.has(ids[0])) by.set(ids[0], got.byQbo[want.get(k)!] || 0);
  }
  return { at: got.at, by };
}

const low = (s: string) => s.trim().toLowerCase();
function norm(s: string) { return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }

/** the whole list: every customer who owes, aged, with owner, who gets their bills, last bill, QuickBooks' total, last check */
export async function arRows(admin: SupabaseClient): Promise<{ rows: ArRow[]; asOf: string; qboAt: string | null }> {
  const today = todayCT();
  const ids = await owingCustomers(admin);
  const [inv, qbo] = await Promise.all([arInvoices(admin, ids, today), qboOwed(admin)]);
  const cust: { id: string; name: string | null; company: string | null; is_test?: boolean; payment_terms: string | null; email: string | null; email_prefs: { invoices?: { on?: boolean; to?: string[] } } | null; bill_as: string | null }[] = [];
  const people = new Map<string, Map<string, string>>(); // customer → email → name
  const own = new Map<string, string>(), pvOwn = new Map<string, string>(), last = new Map<string, string>(), checks = new Map<string, ArCheck>();
  for (let i = 0; i < ids.length; i += 150) {
    const part = ids.slice(i, i + 150);
    const [{ data: c }, { data: p }, { data: b }, { data: k }, { data: cc }] = await Promise.all([
      admin.from("customers").select("id, name, company, is_test, payment_terms, email, email_prefs, bill_as").in("id", part),
      admin.from("customer_private").select("customer_id, account_owner").in("customer_id", part),
      admin.from("bills").select("customer_id, sent_at").in("customer_id", part).order("sent_at", { ascending: false }).limit(1000),
      admin.from("ar_checks").select("customer_id, checked_at, checked_by, verdict, found").in("customer_id", part),
      admin.from("customer_contacts").select("customer_id, name, email").in("customer_id", part).is("removed_at", null).limit(5000),
    ]);
    for (const x of (cc || []) as { customer_id: string; name: string | null; email: string | null }[]) {
      if (!x.email || !x.name?.trim()) continue;
      const m = people.get(x.customer_id) || new Map<string, string>(); m.set(low(x.email), x.name.trim()); people.set(x.customer_id, m);
    }
    // no owner set: the owner of their latest Printavo order, the same rule as every "My accounts" view (lib/accountOwners.ts)
    const { data: pv } = await admin.rpc("archived_owners", { p_ids: part });
    for (const x of (pv || []) as { customer_id: string; owner: string | null }[]) if (x.owner && !pvOwn.has(x.customer_id)) pvOwn.set(x.customer_id, x.owner);
    cust.push(...((c || []) as typeof cust));
    for (const x of (p || []) as { customer_id: string; account_owner: string | null }[]) if (x.account_owner) own.set(x.customer_id, x.account_owner);
    for (const x of (b || []) as { customer_id: string; sent_at: string }[]) if (!last.has(x.customer_id)) last.set(x.customer_id, x.sent_at);
    for (const x of (k || []) as { customer_id: string; checked_at: string; checked_by: string; verdict: Verdict; found: Finding[] }[]) checks.set(x.customer_id, { at: x.checked_at, by: x.checked_by, verdict: x.verdict, found: x.found || [] });
  }
  const byCust = new Map<string, ArInvoice[]>();
  for (const o of inv) byCust.set(o.customer_id, [...(byCust.get(o.customer_id) || []), o]);
  const rows: ArRow[] = [];
  for (const c of cust) {
    if (c.is_test) continue;
    const list = byCust.get(c.id) || [];
    if (!list.length) continue;
    const b = [0, 0, 0, 0, 0];
    for (const o of list) b[o.bucket] = r2(b[o.bucket] + o.balance);
    const to = (c.email_prefs?.invoices?.to || []).map(low).filter(Boolean);
    rows.push({ id: c.id, name: c.company || c.name || "Customer", terms: PAY_TERMS[(c.payment_terms || "receipt") as PayTerms] || "", owner: own.get(c.id) || pvOwn.get(c.id) || "", ownerFrom: own.has(c.id) ? "set" : pvOwn.has(c.id) ? "printavo" : "",
      b, total: r2(b.reduce((a, x) => a + x, 0)), late: Math.max(0, ...list.map((o) => o.late)), count: list.length,
      billTo: to.length ? to : c.email ? [low(c.email)] : [], billSet: to.length > 0,
      billPeople: to.map((e) => ({ email: e, name: people.get(c.id)?.get(e) || (c.email && low(c.email) === e ? c.name || "" : "") })), billAs: c.bill_as === "each" || c.bill_as === "statement" ? c.bill_as : "",
      lastBill: last.get(c.id) || null, qbo: qbo ? (qbo.by.has(c.id) ? qbo.by.get(c.id)! : null) : null, check: checks.get(c.id) || null });
  }
  rows.sort((x, y) => y.total - x.total);
  return { rows, asOf: today, qboAt: qbo?.at || null };
}

/** a line with pieces and no price on an invoice (the "$0 line items" report, Nick, Nov 18 / Dec 14 2026) */
export type ZeroLine = { style: string; color: string; what: string; pcs: number };
type PvLine = { items?: number; price?: number; itemNumber?: string; style?: string; color?: string; description?: string };
type NewLine = { style?: string; garment?: string; color?: string; note?: string; sizes?: Record<string, number>; priceOverride?: number | null };
const pcsOf = (z: Record<string, number> | undefined) => Object.values(z || {}).reduce((a, n) => a + (+n || 0), 0);
/** a new order's lines priced at $0 by hand (a price set by hand is the price, so 0 is $0) with pieces on them */
export function zeroNew(groups: { lines?: NewLine[] }[] | null | undefined): ZeroLine[] {
  const out: ZeroLine[] = [];
  for (const g of groups || []) for (const l of g.lines || []) {
    const pcs = pcsOf(l.sizes);
    if (pcs > 0 && l.priceOverride !== null && l.priceOverride !== undefined && +l.priceOverride === 0) out.push({ style: (l.style || "").trim(), color: (l.color || "").trim(), what: (l.note || l.garment || "").trim().slice(0, 80), pcs });
  }
  return out;
}
/** an old (Printavo) invoice's lines with pieces and no price */
export function zeroOld(data: { groups?: { lines?: PvLine[] }[] } | null | undefined): ZeroLine[] {
  const out: ZeroLine[] = [];
  for (const g of data?.groups || []) for (const l of g.lines || []) if ((+(l.items || 0)) > 0 && !(+(l.price || 0))) out.push({ style: (l.itemNumber || l.style || "").trim(), color: (l.color || "").trim(), what: (l.description || "").replace(/\s+/g, " ").trim().slice(0, 80), pcs: +(l.items || 0) });
  return out;
}

type OrderBits = { id: string; number: number; nickname: string | null; customer_id: string; type: string; status: string; total: number | null; pay_not_final: boolean | null; pay_mode: string | null; qbo_hold: string | null; fees: { label?: string; ship?: boolean; amount: number | ""; free?: boolean; tbd?: boolean }[] | null; groups: { lines?: NewLine[] }[] | null };

/**
 * Check customers' open invoices and keep the result (ar_checks). A finding staff said is fine (ar_ok) is left out:
 * for its invoice, or for every invoice of the customer when it was said for all of them.
 */
export async function checkCustomers(admin: SupabaseClient, customerIds: string[], by: string): Promise<Map<string, ArCheck>> {
  const ids = [...new Set(customerIds)].slice(0, 400);
  const out = new Map<string, ArCheck>();
  if (!ids.length) return out;
  const [inv, qbo] = await Promise.all([arInvoices(admin, ids), qboOwed(admin, true)]);
  const newIds = inv.filter((o) => !o.old).map((o) => o.id);
  const orders: OrderBits[] = [], ships: { order_id: string; bill_to: string | null; ship_on: string | null; bill_account: string | null; status: string; cost: number | null }[] = [], queue: { local_id: string; status: string; last_error: string | null }[] = [];
  for (let i = 0; i < newIds.length; i += 200) {
    const part = newIds.slice(i, i + 200);
    const [{ data: o }, { data: s }, { data: q }] = await Promise.all([
      admin.from("orders").select("*").in("id", part),
      admin.from("shipments").select("order_id, bill_to, ship_on, bill_account, status, cost").in("order_id", part),
      admin.from("qbo_queue").select("local_id, status, last_error").eq("entity", "invoice").in("local_id", part).in("status", ["pending", "error", "needs_review"]),
    ]);
    orders.push(...((o || []) as OrderBits[])); ships.push(...((s || []) as typeof ships)); queue.push(...((q || []) as typeof queue));
  }
  // old (Printavo) invoices still owed: their lines, for the $0 check
  const oldIds = inv.filter((o) => o.old).map((o) => o.id.slice(3)), oldData = new Map<string, { groups?: { lines?: PvLine[] }[] }>();
  for (let i = 0; i < oldIds.length; i += 200) {
    const { data } = await admin.from("archived_orders").select("id, data").in("id", oldIds.slice(i, i + 200));
    for (const a of (data || []) as { id: string; data: { groups?: { lines?: PvLine[] }[] } | null }[]) oldData.set(`pv:${a.id}`, a.data || {});
  }
  const [{ data: oks }, { data: asks }, { data: cs }, { data: st }] = await Promise.all([
    admin.from("ar_ok").select("customer_id, order_id, kind, note").in("customer_id", ids),
    admin.from("support_issues").select("customer_id, message, page, created_at").in("customer_id", ids).in("status", ["open", "working"]),
    admin.from("customers").select("id, email, email_prefs, ship_on").in("id", ids),
    admin.from("settings").select("data").eq("id", 1).maybeSingle(),
  ]);
  const settings = mergeSettings((st as { data?: unknown } | null)?.data);
  const okList = (oks || []) as { customer_id: string; order_id: string | null; kind: string; note: string }[];
  const isOk = (cid: string, kind: string, orderId?: string, note?: string) => okList.some((k) => k.customer_id === cid && k.kind === kind && (!k.order_id || k.order_id === orderId) && (note === undefined || k.note === note));
  const ord = new Map(orders.map((o) => [o.id, o]));
  const custOf = (cid: string) => ((cs || []) as { id: string; email: string | null; email_prefs: { invoices?: { to?: string[] } } | null; ship_on: string | null }[]).find((x) => x.id === cid);
  const rows: { customer_id: string; checked_at: string; checked_by: string; verdict: Verdict; found: Finding[] }[] = [];
  const now = new Date().toISOString();
  for (const cid of ids) {
    const list = inv.filter((o) => o.customer_id === cid);
    const f: Finding[] = [];
    if (!list.length) { out.set(cid, { at: now, by, verdict: "clear", found: [] }); rows.push({ customer_id: cid, checked_at: now, checked_by: by, verdict: "clear", found: [] }); continue; }
    for (const i of list) {
      const href = i.old ? `/shop/search?q=${i.number}` : `/shop/orders/${i.id}`, tag = `#${i.number}${i.nickname ? ` ${i.nickname}` : ""}`;
      // lines with pieces and no price on an invoice that charges for others: a missed price, unless staff said it's fine
      // (a free extra, a replacement); kept per invoice (ar_ok note = the invoice's id)
      const zl = i.old ? zeroOld(oldData.get(i.id)) : zeroNew(ord.get(i.id)?.groups);
      if (zl.length && i.total > 0.004 && !isOk(cid, "zero", undefined, i.id)) {
        const pcs = zl.reduce((a, l) => a + l.pcs, 0);
        f.push({ kind: "zero", fix: true, text: `${tag} has ${zl.length === 1 ? "a line" : `${zl.length} lines`} at $0 (${pcs} piece${pcs === 1 ? "" : "s"}) next to priced lines`, orderId: i.old ? undefined : i.id, number: i.number, href, amount: i.balance, key: i.id, lines: zl });
      }
      if (i.old) continue;
      const o = ord.get(i.id);
      if (!i.due) f.push({ kind: "making", fix: false, text: `${tag} is still being made (left off until it's finished)`, orderId: i.id, number: i.number, href, amount: i.balance });
      if (!o) continue;
      if ((o.pay_not_final || o.pay_mode === "not_yet") && !isOk(cid, "notfinal", i.id)) f.push({ kind: "notfinal", fix: true, text: `${tag} is marked "not final yet"`, orderId: i.id, number: i.number, href, amount: i.balance });
      const shipFee = (o.fees || []).find(isShipFee);
      // a label we paid for (a cost on it) on our own carrier account: not one billed to their account (bill_account), nor
      // on the carrier account they ship on (customers.ship_on: Nine18's own FedEx), nor tracking typed in with no cost
      const theirAcct = custOf(cid)?.ship_on || "";
      const ours = ships.some((s) => s.order_id === i.id && s.status !== "void" && s.status !== "draft" && (s.bill_to || "fbs") === "fbs" && !s.bill_account && !(s.ship_on && s.ship_on === theirAcct) && (+(s.cost || 0)) > 0.004);
      if (shipFee?.tbd && !isOk(cid, "shiptbd", i.id)) f.push({ kind: "shiptbd", fix: true, text: `${tag}: shipping is still "to be decided"`, orderId: i.id, number: i.number, href, amount: i.balance });
      else if (ours && !shipFee && !isOk(cid, "ship", i.id)) f.push({ kind: "ship", fix: true, text: `${tag} shipped on our account with no shipping on the invoice`, orderId: i.id, number: i.number, href, amount: i.balance });
      // billed at one amount, lines now working out to another (Nick, Dec 23 2026, Reed Creative #50089: $300 billed, $305
      // charged once pricing kept four decimals): what they owe stays what they were billed (lib/pricing.ts billedTotal)
      // until staff change the invoice, or say it's fine
      { const d = billedCalc(o as unknown as Order, settings).drift;
        if (Math.abs(d) >= 0.01 && !isOk(cid, "total", i.id)) f.push({ kind: "total", fix: true, text: `${tag} was billed at $${(+(o.total || 0)).toFixed(2)}, but its lines now come to $${(+(o.total || 0) + d).toFixed(2)} (${d > 0 ? "+" : "-"}$${Math.abs(d).toFixed(2)}). They owe what they were billed until the invoice is changed.`, orderId: i.id, number: i.number, href, amount: i.balance, key: d.toFixed(2) }); }
      if (o.qbo_hold && !isOk(cid, "qbohold", i.id)) f.push({ kind: "qbohold", fix: true, text: `${tag} is held back from QuickBooks: ${o.qbo_hold}`, orderId: i.id, number: i.number, href, amount: i.balance });
      const q = queue.find((x) => x.local_id === i.id);
      if (q && q.status !== "pending" && !isOk(cid, "qbosync", i.id)) f.push({ kind: "qbosync", fix: true, text: `${tag} didn't go to QuickBooks${q.last_error ? `: ${q.last_error.slice(0, 120)}` : ""}`, orderId: i.id, number: i.number, href, amount: i.balance });
    }
    for (const a of ((asks || []) as { customer_id: string; message: string; created_at: string }[]).filter((x) => x.customer_id === cid))
      if (!isOk(cid, "asked", undefined, a.created_at)) f.push({ kind: "asked", fix: true, text: `They asked (${a.created_at.slice(5, 10).replace("-", "/")}): "${a.message.replace(/\s+/g, " ").slice(0, 140)}"`, href: "/shop/support", key: a.created_at });
    const ours = r2(list.reduce((a, o) => a + o.balance, 0));
    const theirs = qbo ? qbo.by.get(cid) : undefined;
    if (theirs !== undefined && Math.abs(theirs - ours) > 0.009 && !isOk(cid, "qbo", undefined, theirs.toFixed(2)))
      f.push({ kind: "qbo", fix: true, text: `QuickBooks shows $${theirs.toFixed(2)} owed; we show $${ours.toFixed(2)} (${theirs > ours ? "QuickBooks is higher" : "we're higher"} by $${Math.abs(theirs - ours).toFixed(2)})`, amount: theirs, key: theirs.toFixed(2) });
    const c = custOf(cid);
    if (!(c?.email_prefs?.invoices?.to || []).length) f.push({ kind: "contact", fix: false, text: c?.email ? `Nobody set to get their bills yet: it goes to ${c.email}` : "Nobody set to get their bills, and no main email" });
    const ready = list.filter((o) => o.due);
    const late91 = ready.filter((o) => o.bucket === 4).reduce((a, o) => a + o.balance, 0);
    const verdict: Verdict = f.some((x) => x.fix) ? "fix" : late91 > 0.5 * ours && late91 >= 500 ? "call" : "ready";
    out.set(cid, { at: now, by, verdict, found: f });
    rows.push({ customer_id: cid, checked_at: now, checked_by: by, verdict, found: f });
  }
  for (let i = 0; i < rows.length; i += 200) await admin.from("ar_checks").upsert(rows.slice(i, i + 200));
  return out;
}

/** "it's fine as it is": one invoice, or every invoice of the customer (all), never asked again */
export async function markOk(admin: SupabaseClient, x: { customerId: string; orderId?: string | null; kind: string; note?: string; all?: boolean; by: string }) {
  await admin.from("ar_ok").insert({ customer_id: x.customerId, order_id: x.all ? null : x.orderId || null, kind: x.kind, note: x.note || "", ok_by: x.by });
}

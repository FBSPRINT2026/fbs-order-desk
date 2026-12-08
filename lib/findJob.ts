import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "crypto";
import { askClaude, aiState } from "@/lib/ai/claude";
import { SHOP_CONTEXT } from "@/lib/ai/tasks";
import { orderGroups, lineQty, type Order } from "@/lib/pricing";
import { ssOrderLook } from "@/lib/ss";
import type { FindEv, FindRead, FindRow } from "@/lib/findJobShared";

/**
 * Find a job (Goods & Receiving's third tab; Nick, Dec 8 2026: "anything not counted and should be on the way… receiving
 * can open this tab and see any notes… read my emails, Amanda and Claudia's… the customer supplied portal notes… you should
 * search everything"). For every open job whose goods aren't counted, every place the goods could be talked about is read:
 *  - the three mailboxes (Nick, Amanda, Claudia): anything naming the job #, its PO, or from the customer's own domain;
 *  - S&S and SanMar's shipping lists (by job, PO, or the customer's account), linked to this job or to another one;
 *  - S&S live: order status and tracking for any S&S order # or PO we know of;
 *  - our tracking (the job's shipments and blank orders), customer shipments entered in the portal (linked or not);
 *  - the customer's portal messages, texts and ClickUp job; the order's goods note;
 *  - counts saved on the customer's other jobs with the same PO (goods counted to the wrong job).
 * The AI reads it all and says one thing: here, on the way, counted under another job, or no trace, and what to look for.
 * Nothing is re-read until what it found changes (or an hour has passed and something new could have come in).
 */

const OPEN = ["approved", "blanks", "production"];
const DAYS = 45;
const GENERIC = /^(gmail|yahoo|hotmail|outlook|icloud|aol|live|msn|me|comcast|att|sbcglobal|protonmail)\./i;
const GOODS = /ship|track|deliver|arriv|drop(ped)? off|pallet|box|blank|goods|package|ups|fedex|dhl|usps|warehouse|sweatshirt|shirt|hood|tee/i;

type O = Pick<Order, "groups" | "lines"> & { id: string; number: number; nickname: string | null; po_number: string | null; customer_id: string | null; status: string; due_date: string | null; created_at: string; notes: string | null };
const day = (iso?: string | null) => (iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" }) : "");
const since = (d = DAYS) => new Date(Date.now() - d * 864e5).toISOString();
const clip = (s: string, n = 260) => s.replace(/\s+/g, " ").trim().slice(0, n);
/** the part of a long text around the first of these words */
function around(text: string, words: string[], n = 320) {
  const t = text.replace(/\s+/g, " ");
  const low = t.toLowerCase();
  let at = -1;
  for (const w of words) { const i = w ? low.indexOf(w.toLowerCase()) : -1; if (i >= 0 && (at < 0 || i < at)) at = i; }
  if (at < 0) return clip(t, n);
  const a = Math.max(0, at - n / 2);
  return (a > 0 ? "…" : "") + t.slice(a, a + n).trim() + (a + n < t.length ? "…" : "");
}
const esc = (s: string) => s.replace(/[%,()]/g, " ").trim();

function itemsOf(o: O) {
  const m = new Map<string, number>();
  let pcs = 0;
  for (const g of orderGroups(o)) for (const l of g.lines) {
    const q = lineQty(l); if (!q) continue; pcs += q;
    const k = [l.color, l.style || l.garment].filter(Boolean).join(" ");
    m.set(k, (m.get(k) || 0) + q);
  }
  return { pcs, items: [...m.entries()].map(([k, n]) => `${n} ${k}`).join(", ") };
}
/** a PO worth searching for: not empty, not the job's own name, not a word anyone could write */
const goodPo = (po: string | null, nick: string | null) => { const p = (po || "").trim(); return p.length >= 3 && p.toLowerCase() !== (nick || "").trim().toLowerCase() && /\d/.test(p) ? p : ""; };

/** every source, for these jobs */
async function gather(admin: SupabaseClient, os: O[]): Promise<Map<string, FindEv[]>> {
  const out = new Map<string, FindEv[]>(os.map((o) => [o.id, []]));
  const add = (id: string, e: FindEv) => out.get(id)?.push(e);
  const ids = os.map((o) => o.id), cids = [...new Set(os.map((o) => o.customer_id).filter(Boolean))] as string[];
  const [cuR, ogR, gsR, bsR, boR, csR, msR, mlR, txR, cuT] = await Promise.all([
    cids.length ? admin.from("customers").select("id, company, name, email, contact2_email").in("id", cids) : { data: [] },
    admin.from("order_goods").select("order_id, status, supplier, supplier_po, expected, ship_date, issue_note, updated_at").in("order_id", ids),
    admin.from("goods_shipments").select("order_id, carrier, tracking, boxes, eta, note, track_status, track_detail, est_delivery, delivered_at, created_at, author_name").in("order_id", ids),
    admin.from("blank_shipments").select("order_id, supplier, carrier, tracking, boxes, pcs, eta, track_status, est_delivery, delivered_at").in("order_id", ids),
    admin.from("blank_orders").select("order_id, supplier, supplier_order, po, status, created_at").in("order_id", ids),
    admin.from("customer_shipments").select("customer_id, linked_order_id, job_text, vendor, vendor_order, carrier, tracking, boxes, note, track_status, est_delivery, delivered_at, created_at, author_name").or(`linked_order_id.in.(${ids.join(",")})${cids.length ? `,and(customer_id.in.(${cids.join(",")}),linked_order_id.is.null)` : ""}`).is("archived_at", null).gte("created_at", since()),
    admin.from("messages").select("order_id, author_type, author_name, body, created_at, reason").in("order_id", ids).eq("author_type", "customer").gte("created_at", since(60)).order("created_at", { ascending: false }).limit(300),
    admin.from("supplier_manifest_lines").select("supplier, customer_name, customer_po, supplier_order, ship_date, tracking, style, color, qty_shipped, order_id, suggest_order_id, customer_id, track_status, est_delivery, delivered_at, created_at").gte("created_at", since()).or(`order_id.in.(${ids.join(",")}),suggest_order_id.in.(${ids.join(",")})${cids.length ? `,customer_id.in.(${cids.join(",")})` : ""}`).limit(5000),
    cids.length ? admin.from("text_messages").select("customer_id, from_me, body, sent_at, chat_name").in("customer_id", cids).gte("sent_at", since()).order("sent_at", { ascending: false }).limit(400) : { data: [] },
    admin.from("clickup_tasks").select("order_id, name, description, comments, url").in("order_id", ids),
  ]);
  const cust = new Map(((cuR.data || []) as { id: string; company: string | null; name: string | null; email: string | null; contact2_email: string | null }[]).map((c) => [c.id, c]));
  const byId = new Map(os.map((o) => [o.id, o]));

  for (const g of (ogR.data || []) as { order_id: string; status: string; supplier: string; supplier_po: string; expected: string; ship_date: string | null; issue_note: string }[]) {
    const t = [g.status && `status ${g.status}`, g.supplier && `supplier ${g.supplier}`, g.supplier_po && `PO ${g.supplier_po}`, g.ship_date && `ships ${day(g.ship_date)}`, g.expected, g.issue_note].filter(Boolean).join(" · ");
    if (t) add(g.order_id, { src: "Goods note", at: "", text: t });
  }
  for (const s of (gsR.data || []) as { order_id: string; carrier: string; tracking: string; boxes: number | null; eta: string | null; note: string; track_status: string | null; track_detail: string | null; est_delivery: string | null; delivered_at: string | null; created_at: string; author_name: string | null }[])
    add(s.order_id, { src: "Tracking", who: s.author_name || undefined, at: day(s.created_at), text: `${s.carrier || ""} ${s.tracking || ""}${s.boxes ? ` · ${s.boxes} boxes` : ""} · ${s.delivered_at ? `delivered ${day(s.delivered_at)}` : s.track_status || "no status"}${s.est_delivery || s.eta ? ` · due ${day(s.est_delivery || s.eta)}` : ""}${s.track_detail ? ` · ${clip(s.track_detail, 80)}` : ""}${s.note ? ` · ${clip(s.note, 120)}` : ""}` });
  for (const s of (bsR.data || []) as { order_id: string; supplier: string; carrier: string; tracking: string; boxes: number | null; pcs: number | null; eta: string | null; track_status: string | null; est_delivery: string | null; delivered_at: string | null }[])
    add(s.order_id, { src: `Our order · ${s.supplier || "blanks"}`, at: "", text: `${s.carrier || ""} ${s.tracking || ""}${s.pcs ? ` · ${s.pcs} pcs` : ""}${s.boxes ? ` · ${s.boxes} boxes` : ""} · ${s.delivered_at ? `delivered ${day(s.delivered_at)}` : s.track_status || "no status"}${s.est_delivery || s.eta ? ` · due ${day(s.est_delivery || s.eta)}` : ""}` });
  const ssIds = new Map<string, Set<string>>();
  const wantSS = (oid: string, id: string) => { if (!id) return; if (!ssIds.has(oid)) ssIds.set(oid, new Set()); ssIds.get(oid)!.add(id); };
  for (const b of (boR.data || []) as { order_id: string; supplier: string; supplier_order: string | null; po: string | null; status: string; created_at: string }[]) {
    add(b.order_id, { src: `We ordered · ${b.supplier}`, at: day(b.created_at), text: `${b.supplier} order ${b.supplier_order || "?"}${b.po ? ` · PO ${b.po}` : ""} · ${b.status}` });
    if (/^s/i.test(b.supplier || "") && !/sanmar/i.test(b.supplier)) wantSS(b.order_id, b.supplier_order || b.po || "");
  }
  for (const g of (ogR.data || []) as { order_id: string; supplier: string; expected: string }[]) {
    if (!/^ss$|s&s/i.test(g.supplier || "") && !/s&s/i.test(g.expected || "")) continue;
    for (const n of (g.expected || "").match(/\b\d{8}\b/g) || []) wantSS(g.order_id, n);
  }
  // customer shipments: on this job, or the customer's own not linked to any job yet
  for (const c of (csR.data || []) as { customer_id: string; linked_order_id: string | null; job_text: string | null; vendor: string | null; vendor_order: string | null; carrier: string | null; tracking: string | null; boxes: number | null; note: string | null; track_status: string | null; est_delivery: string | null; delivered_at: string | null; created_at: string; author_name: string | null }[]) {
    const t = `${c.job_text ? `"${clip(c.job_text, 80)}" · ` : ""}${[c.vendor, c.vendor_order].filter(Boolean).join(" ")} ${c.carrier || ""} ${c.tracking || ""}${c.boxes ? ` · ${c.boxes} boxes` : ""} · ${c.delivered_at ? `delivered ${day(c.delivered_at)}` : c.track_status || "no status"}${c.est_delivery ? ` · due ${day(c.est_delivery)}` : ""}${c.note ? ` · ${clip(c.note, 100)}` : ""}`;
    if (c.linked_order_id && out.has(c.linked_order_id)) add(c.linked_order_id, { src: "Customer portal · shipment", who: c.author_name || undefined, at: day(c.created_at), text: t });
    else for (const o of os) if (o.customer_id === c.customer_id) add(o.id, { src: "Customer portal · not linked to a job", who: c.author_name || undefined, at: day(c.created_at), text: t });
  }
  for (const m of (msR.data || []) as { order_id: string; author_name: string | null; body: string | null; created_at: string; reason: string | null }[])
    if (GOODS.test(m.body || "") || m.reason === "tracking") add(m.order_id, { src: "Customer portal · message", who: m.author_name || undefined, at: day(m.created_at), text: clip(m.body || "", 300) });
  for (const t of (txR.data || []) as { customer_id: string; from_me: boolean; body: string | null; sent_at: string; chat_name: string | null }[])
    if (GOODS.test(t.body || "")) for (const o of os) if (o.customer_id === t.customer_id) add(o.id, { src: "Text", who: t.from_me ? "us" : t.chat_name || "customer", at: day(t.sent_at), text: clip(t.body || "", 240) });
  for (const c of (cuT.data || []) as { order_id: string; name: string; description: string | null; comments: { text?: string; comment_text?: string; user?: string; date?: string }[] | null; url: string }[]) {
    const bits = [c.description || "", ...((c.comments || []).map((x) => x.text || x.comment_text || ""))].filter((x) => GOODS.test(x));
    for (const b of bits.slice(-3)) add(c.order_id, { src: "ClickUp", at: "", text: around(b, ["ship", "track", "deliver", "drop"], 260), href: c.url });
  }

  // the suppliers' shipping lists: this job's, and the customer's going to other jobs or none
  type ML = { supplier: string; customer_name: string; customer_po: string; supplier_order: string; ship_date: string | null; tracking: string; style: string; color: string; qty_shipped: number; order_id: string | null; suggest_order_id: string | null; customer_id: string | null; track_status: string | null; est_delivery: string | null; delivered_at: string | null };
  const ml = (mlR.data || []) as ML[];
  const pos = [...new Set(os.map((o) => goodPo(o.po_number, o.nickname)).filter(Boolean))];
  if (pos.length) { const { data } = await admin.from("supplier_manifest_lines").select("supplier, customer_name, customer_po, supplier_order, ship_date, tracking, style, color, qty_shipped, order_id, suggest_order_id, customer_id, track_status, est_delivery, delivered_at").gte("created_at", since()).in("customer_po", pos).limit(3000); ml.push(...((data || []) as ML[])); }
  const otherIds = [...new Set(ml.map((m) => m.order_id).filter((x) => x && !out.has(x)))] as string[];
  const { data: others } = otherIds.length ? await admin.from("orders").select("id, number, nickname").in("id", otherIds) : { data: [] };
  const numOf = new Map(((others || []) as { id: string; number: number; nickname: string | null }[]).map((x) => [x.id, x]));
  const groupsM = new Map<string, { m: ML; pcs: number; boxes: Set<string>; colors: Map<string, number>; delivered: string[]; eta: string[] }>();
  for (const m of ml) {
    const k = `${m.supplier}|${m.supplier_order}|${m.customer_po}|${m.order_id || ""}`;
    const g = groupsM.get(k) || { m, pcs: 0, boxes: new Set(), colors: new Map(), delivered: [], eta: [] };
    g.pcs += +m.qty_shipped || 0; if (m.tracking) g.boxes.add(m.tracking);
    const ck = `${m.style} ${m.color}`; g.colors.set(ck, (g.colors.get(ck) || 0) + (+m.qty_shipped || 0));
    if (m.delivered_at) g.delivered.push(m.delivered_at); else if (m.est_delivery) g.eta.push(m.est_delivery);
    groupsM.set(k, g);
  }
  for (const g of groupsM.values()) {
    const m = g.m, sup = /sanmar/i.test(m.supplier) ? "SanMar" : /ss/i.test(m.supplier) ? "S&S" : m.supplier;
    const where = g.delivered.length ? `delivered ${[...new Set(g.delivered.map((d) => day(d)))].join(", ")}` : g.eta.length ? `due ${day(g.eta.sort()[0])}` : m.track_status || "shipped";
    const link = m.order_id ? (out.has(m.order_id) ? "" : `linked to #${numOf.get(m.order_id)?.number || "another job"}${numOf.get(m.order_id)?.nickname ? ` ${numOf.get(m.order_id)!.nickname}` : ""}`) : "not linked to any job";
    const text = `${sup} order ${m.supplier_order} · PO "${m.customer_po}" · ${m.customer_name} · ${g.pcs} pcs, ${g.boxes.size} box${g.boxes.size === 1 ? "" : "es"} · ${where}${link ? ` · ${link}` : ""} · ${[...g.colors.entries()].slice(0, 12).map(([k, n]) => `${n} ${k}`).join(", ")}`;
    const targets = new Set<string>();
    if (m.order_id && out.has(m.order_id)) targets.add(m.order_id);
    if (m.suggest_order_id && out.has(m.suggest_order_id)) targets.add(m.suggest_order_id);
    for (const o of os) {
      const po = goodPo(o.po_number, o.nickname);
      if ((po && m.customer_po?.toLowerCase().includes(po.toLowerCase())) || (m.customer_id && m.customer_id === o.customer_id && !targets.has(o.id) && (!m.order_id || !out.has(m.order_id)))) targets.add(o.id);
    }
    for (const t of targets) add(t, { src: `${sup} shipping list`, at: m.ship_date ? `shipped ${day(m.ship_date)}` : "", text });
    if (sup === "S&S" && !g.delivered.length) for (const t of targets) wantSS(t, m.supplier_order);
  }

  // the customer's other jobs with the same PO: goods counted there
  const poJobs = os.filter((o) => goodPo(o.po_number, o.nickname) && o.customer_id);
  if (poJobs.length) {
    const { data: same } = await admin.from("orders").select("id, number, nickname, po_number, customer_id, status").in("customer_id", [...new Set(poJobs.map((o) => o.customer_id!))]).in("po_number", [...new Set(poJobs.map((o) => o.po_number!))]).is("discarded_at", null);
    const sameRows = ((same || []) as { id: string; number: number; nickname: string | null; po_number: string; customer_id: string; status: string }[]).filter((x) => !out.has(x.id) || poJobs.some((o) => o.id !== x.id && o.po_number === x.po_number));
    const { data: cks } = sameRows.length ? await admin.from("goods_checkins").select("order_id, received, expected, created_at, by").in("order_id", sameRows.map((x) => x.id)) : { data: [] };
    for (const c of (cks || []) as { order_id: string; received: number; expected: number; created_at: string; by: string }[]) {
      const x = sameRows.find((r) => r.id === c.order_id)!;
      for (const o of poJobs) if (o.id !== x.id && o.customer_id === x.customer_id && o.po_number === x.po_number)
        add(o.id, { src: "Counted on another job", at: day(c.created_at), text: `#${x.number} ${x.nickname || ""} (same PO ${x.po_number}, ${x.status}): ${c.received} of ${c.expected} counted by ${c.by}` });
    }
  }

  // S&S live: where the orders we know of are now
  for (const [oid, set] of ssIds) for (const id of [...set].slice(0, 3)) {
    const r = await ssOrderLook(id);
    for (const x of r) add(oid, { src: "S&S live", at: x.shipDate ? `shipped ${day(x.shipDate)}` : "", text: `S&S order ${x.orderNumber}${x.po ? ` · PO ${x.po}` : ""} · ${x.status || "?"}${x.warehouse ? ` · from ${x.warehouse}` : ""}${x.boxes ? ` · ${x.boxes} boxes` : ""}${x.tracking.length ? ` · tracking ${x.tracking.slice(0, 4).join(", ")}` : ""}` });
  }

  // email: the three mailboxes, anything naming the job # or PO, or from the customer's own domain about goods
  const { data: accts } = await admin.from("mail_accounts").select("id, email");
  const acctOf = new Map(((accts || []) as { id: string; email: string }[]).map((a) => [a.id, (a.email || "").split("@")[0]]));
  type Mail = { id: string; account_id: string; message_id: string | null; subject: string | null; from_name: string | null; from_email: string | null; sent_at: string; body_text: string | null };
  const pool = [...os];
  const work = async () => {
    for (let o = pool.shift(); o; o = pool.shift()) {
      const c = o.customer_id ? cust.get(o.customer_id) : undefined;
      const doms = [c?.email, c?.contact2_email].map((e) => (e || "").split("@")[1]?.toLowerCase() || "").filter((d) => d && !GENERIC.test(d));
      const po = goodPo(o.po_number, o.nickname);
      const ors = [`subject.ilike.%${o.number}%`, `body_text.ilike.%${o.number}%`, ...(po ? [`subject.ilike.%${esc(po)}%`, `body_text.ilike.%${esc(po)}%`] : []), ...[...new Set(doms)].map((d) => `from_email.ilike.%@${esc(d)}`)];
      const { data } = await admin.from("mail_cache").select("id, account_id, message_id, subject, from_name, from_email, sent_at, body_text").is("gone_at", null).gte("sent_at", since()).or(ors.join(",")).order("sent_at", { ascending: false }).limit(40);
      const seen = new Set<string>(); let n = 0;
      for (const m of (data || []) as Mail[]) {
        const k = m.message_id || m.id; if (seen.has(k)) continue; seen.add(k);
        const body = `${m.subject || ""}\n${m.body_text || ""}`;
        const named = body.includes(String(o.number)) || (po && body.toLowerCase().includes(po.toLowerCase()));
        if (!named && !GOODS.test(body)) continue;
        if (/^A\/R report/i.test(m.subject || "")) continue;
        add(o.id, { src: `Email · ${acctOf.get(m.account_id) || "mail"}`, who: m.from_name || m.from_email || undefined, at: day(m.sent_at), text: `${clip(m.subject || "", 90)}: ${around(m.body_text || "", [String(o.number), po, "ship", "track", "deliver", "drop", "arriv"].filter(Boolean), 300)}`, href: `/shop/inbox?mail=${m.id}` });
        if (++n >= 10) break;
      }
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  for (const o of os) if (o.notes && GOODS.test(o.notes)) add(o.id, { src: "Order notes", at: "", text: around(o.notes, ["ship", "goods", "blank", "deliver"], 240) });
  void byId;
  return out;
}

async function readOne(admin: SupabaseClient, o: O, customer: string, ev: FindEv[]): Promise<FindRead> {
  const { settings: s, ready } = await aiState(admin);
  const at = new Date().toISOString();
  const { pcs, items } = itemsOf(o);
  if (!ready) return { kind: "none", say: "AI is off: read the sources below.", look: "", at, err: "off" };
  const today = new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/Chicago" });
  const r = await askClaude<{ kind: FindRead["kind"]; say: string; look: string; when?: string }>({
    task: "find_job", model: s.assistant.ai.model, maxTokens: 700, timeoutMs: 45_000, admin,
    ctx: { order_id: o.id, customer_id: o.customer_id, by: "AI (Find a job)" },
    tool: { name: "find_job", description: "Where this job's goods most likely are.", input_schema: { type: "object", properties: {
      kind: { type: "string", enum: ["here", "way", "elsewhere", "none"], description: "here: they're most likely in the building already (delivered, dropped off), just not counted; way: shipped or ordered and still coming; elsewhere: they came in but were counted or linked to another job or under another PO; none: nothing says where they are." },
      say: { type: "string", description: "ONE line for the receiving crew, plain words, under 90 characters, the finding: \"They dropped off a box Mon 11/23. Never counted.\", \"Under PO089: S&S delivered 2,040 F260 on 12/3 and 12/7.\", \"SanMar, 1 box, out for delivery today.\"" },
      look: { type: "string", description: "What to look for on the floor or who to ask, one short line: \"1 box from Amazing Life, black long sleeves, at the front\", \"S&S boxes marked PO089\". Empty when it's still on the way." },
      when: { type: "string", description: "way only: the day it should arrive when a source gives one, as \"Tue 12/8\"; else an empty string (never a placeholder)." },
    }, required: ["kind", "say", "look"] } },
    system: `${SHOP_CONTEXT(s)}

You help the receiving crew find a job's goods (the blank garments) before it can be counted in and printed. Today is ${today}. You get the job and everything our sources say about its goods: emails in Nick's, Amanda's and Claudia's mailboxes, the suppliers' shipping lists (S&S, SanMar), live S&S order status, tracking, the customer portal, texts, ClickUp and notes. Decide where the goods most likely are, from the evidence only. A delivered shipment or "dropped off" means here. A shipping list going to another job, or another PO from the same customer with the same styles and colors, means elsewhere (say which job or PO). Emails not about this job's goods are noise: ignore them. Never invent tracking, dates or places.`,
    prompt: `Job #${o.number} · ${o.nickname || ""} · customer ${customer} · PO ${o.po_number || "none"} · ${o.status} · due ${day(o.due_date) || "not set"} · made ${day(o.created_at)}
Goods needed: ${pcs} pcs: ${items || "?"}

What the sources say (newest first where dated):
${ev.length ? ev.map((e) => `- [${e.src}${e.who ? ` · ${e.who}` : ""}${e.at ? ` · ${e.at}` : ""}] ${e.text}`).join("\n") : "(nothing found anywhere)"}`,
  });
  if (!r.ok) return { kind: "none", say: "Couldn't read this one: see the sources below.", look: "", at, err: r.error };
  return { kind: r.data.kind, say: clip(r.data.say || "", 140), look: clip(r.data.look || "", 160), when: /\d/.test(r.data.when || "") && !/unknown/i.test(r.data.when || "") ? r.data.when : "", at };
}

const sigOf = (ev: FindEv[]) => createHash("sha1").update(JSON.stringify(ev.map((e) => [e.src, e.at, e.text]))).digest("hex").slice(0, 16);

/** the open jobs not counted yet (or, with a search, every open job it finds), each with its read; reads the stale ones */
export async function findJobs(admin: SupabaseClient, opts: { q?: string; refresh?: string; budget?: number } = {}): Promise<{ rows: FindRow[]; pending: number }> {
  const cols = "id, number, nickname, po_number, customer_id, status, due_date, created_at, notes, groups, lines";
  const base = () => admin.from("orders").select(cols).eq("draft", false).is("discarded_at", null).gt("number", 0);
  const q = (opts.q || "").trim().replace(/^#/, "").replace(/[%,()]/g, " ").trim();
  let list: O[] = [];
  if (q.length >= 2) {
    const found = new Map<string, O>();
    const put = (rows: unknown) => { for (const o of (rows || []) as O[]) found.set(o.id, o); };
    const live = () => base().in("status", [...OPEN, "request", "quote", "quote_sent"]);
    if (/^\d+$/.test(q)) put((await live().gte("number", +q).lte("number", +(q + "9".repeat(Math.max(0, 5 - q.length)))).limit(40)).data);
    const { data: cs } = await admin.from("customers").select("id").or(`company.ilike.%${q}%,name.ilike.%${q}%`).limit(30);
    const ci = ((cs || []) as { id: string }[]).map((c) => c.id);
    if (ci.length) put((await live().in("customer_id", ci).limit(120)).data);
    put((await live().or(`nickname.ilike.%${q}%,po_number.ilike.%${q}%`).limit(60)).data);
    list = [...found.values()];
  } else {
    const { data } = await base().in("status", OPEN).limit(1000);
    list = (data || []) as O[];
  }
  if (!list.length) return { rows: [], pending: 0 };
  const ids = list.map((o) => o.id);
  const [{ data: started }, { data: cks }, { data: reads }] = await Promise.all([
    admin.from("production_slots").select("order_id").in("order_id", ids).not("started_at", "is", null),
    admin.from("goods_checkins").select("order_id, received, expected, created_at").in("order_id", ids).order("created_at", { ascending: false }),
    admin.from("find_job_reads").select("order_id, sig, read, evidence, read_at, checked_at, mark").in("order_id", ids),
  ]);
  const busy = new Set(((started || []) as { order_id: string }[]).map((x) => x.order_id));
  const counted = new Map<string, { created_at: string; received: number; expected: number }>();
  for (const c of (cks || []) as { order_id: string; received: number; expected: number; created_at: string }[]) if (!counted.has(c.order_id)) counted.set(c.order_id, c);
  const rd = new Map(((reads || []) as { order_id: string; sig: string; read: FindRead | null; evidence: FindEv[] | null; read_at: string | null; checked_at: string | null; mark: FindRow["mark"] }[]).map((r) => [r.order_id, r]));
  list = list.filter((o) => !busy.has(o.id) && itemsOf(o).pcs > 0 && (q.length >= 2 || !counted.has(o.id)));
  // what needs a fresh look: never read, asked for, or an hour since anything was checked
  const hour = Date.now() - 3600e3;
  const stale = list.filter((o) => !counted.has(o.id) && (opts.refresh === o.id || opts.refresh === "all" || !rd.get(o.id)?.checked_at || +new Date(rd.get(o.id)!.checked_at!) < hour));
  const budget = opts.budget ?? 10;
  const doNow = stale.sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9")).slice(0, budget);
  if (doNow.length) {
    const cids = [...new Set(doNow.map((o) => o.customer_id).filter(Boolean))] as string[];
    const { data: cu } = cids.length ? await admin.from("customers").select("id, company, name").in("id", cids) : { data: [] };
    const cn = new Map(((cu || []) as { id: string; company: string | null; name: string | null }[]).map((c) => [c.id, c.company || c.name || ""]));
    const ev = await gather(admin, doNow);
    const now = new Date().toISOString();
    await Promise.all(doNow.map(async (o) => {
      const e = ev.get(o.id) || [], sig = sigOf(e), prev = rd.get(o.id);
      const read = prev?.read && prev.sig === sig && opts.refresh !== o.id && !prev.read.err ? prev.read : await readOne(admin, o, cn.get(o.customer_id || "") || "", e);
      const row = { order_id: o.id, sig, read, evidence: e, read_at: read === prev?.read ? (prev?.read_at ?? null) : now, checked_at: now, mark: prev?.mark || null };
      await admin.from("find_job_reads").upsert(row);
      rd.set(o.id, row);
    }));
  }
  const cids = [...new Set(list.map((o) => o.customer_id).filter(Boolean))] as string[];
  const { data: cu } = cids.length ? await admin.from("customers").select("id, company, name").in("id", cids) : { data: [] };
  const cn = new Map(((cu || []) as { id: string; company: string | null; name: string | null }[]).map((c) => [c.id, c.company || c.name || ""]));
  const md = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "numeric", day: "numeric" });
  const rows: FindRow[] = list.map((o) => {
    const r = rd.get(o.id), c = counted.get(o.id), it = itemsOf(o);
    return { id: o.id, number: o.number, name: o.nickname || "", customer: cn.get(o.customer_id || "") || "", po: o.po_number || "", status: o.status, due: o.due_date, pcs: it.pcs, items: it.items,
      counted: c ? { day: md(c.created_at), got: +c.received || 0, of: +c.expected || 0 } : null,
      read: r?.read || null, evidence: r?.evidence || [], mark: r?.mark || null, checked: r?.checked_at || null };
  }).sort((a, b) => +!!a.counted - +!!b.counted || (a.due || "9999").localeCompare(b.due || "9999") || a.number - b.number);
  return { rows, pending: Math.max(0, stale.length - doNow.length) };
}

/** what receiving marked on a job: found it here (the goods note says so), or not here (a to-do for Amanda) */
export async function markFindJob(admin: SupabaseClient, orderId: string, what: "found" | "missing" | "clear", by: string, note = "") {
  const now = new Date().toISOString();
  const { data: o } = await admin.from("orders").select("id, number, nickname").eq("id", orderId).maybeSingle();
  if (!o) throw new Error("That job wasn't found.");
  const { data: prev } = await admin.from("find_job_reads").select("read").eq("order_id", orderId).maybeSingle();
  const read = (prev?.read || null) as FindRead | null;
  if (what === "found") {
    const { data: g } = await admin.from("order_goods").select("expected").eq("order_id", orderId).maybeSingle();
    const line = `Found here by ${by}, ${day(now)}${note ? `: ${note}` : ""} (Find a job)`;
    await admin.from("order_goods").upsert({ order_id: orderId, status: "arrived", expected: [g?.expected, line].filter(Boolean).join(" · ").slice(0, 900), updated_by: by, updated_at: now });
  }
  if (what === "missing") {
    await admin.from("tasks").insert({ owner: "amanda@fbsprint.com", title: `#${o.number}: goods not found by receiving`, notes: [`${o.nickname || ""}`, read?.say ? `Find a job: ${read.say}` : "", note ? `${by}: ${note}` : `Marked by ${by}`].filter(Boolean).join("\n"), area: "shop", source: "receiving", status: "open", order_id: orderId, created_by: by, ref: `findjob:${orderId}:${now.slice(0, 10)}`, url: `/shop/orders/${orderId}` });
  }
  await admin.from("find_job_reads").upsert({ order_id: orderId, mark: what === "clear" ? null : { what, by, at: now, note } }, { onConflict: "order_id" });
}

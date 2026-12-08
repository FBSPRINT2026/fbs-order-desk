import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadJobCard, parseJobCode } from "@/lib/jobCard";
import { inboundLabelSvg, inboundLabelZpl, type InboundJob } from "@/lib/zpl";

/**
 * Inbound labels (Nick, Dec 7 2026): every box that comes in for a job gets a 2" × 1" label (lib/zpl.ts drawInbound) that
 * ties it to the job: QR, job #, job name, customer and the day it came in. No box numbers and nothing kept (Nick: "I
 * don't like how it adds a box each time"): print as many as there are boxes, today or any day after.
 */
export type InboundInfo = InboundJob & { kind: "o" | "a"; id: string; qty: number };

const short = () => { const [, m, d] = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }).split("-"); return `${+m}/${+d}`; };

export async function inboundJob(admin: SupabaseClient, job: unknown): Promise<InboundInfo | null> {
  const ref = typeof job === "object" && job && ((job as { kind?: string }).kind === "o" || (job as { kind?: string }).kind === "a")
    ? { kind: (job as { kind: "o" | "a" }).kind, id: String((job as { id: unknown }).id) } : parseJobCode(String(job || ""));
  const c = ref ? await loadJobCard(admin, ref) : null;
  return c ? { kind: c.kind, id: c.id, number: c.number, name: c.name, customer: c.customer || c.brand || "", qty: c.qty } : null;
}

/** the job's label (all its labels are the same), as a picture for the print window and as ZPL */
export async function inboundLabel(admin: SupabaseClient, job: unknown, dpi = 203) {
  const j = await inboundJob(admin, job);
  if (!j) return null;
  const day = short();
  return { job: j, day, svg: inboundLabelSvg(j, day), zpl: inboundLabelZpl(j, day, dpi) };
}

/**
 * The jobs a search finds for inbound labels (Nick, Dec 8 2026: "you search like a customer… every job that's not been
 * counted… then grey out or a separate list… already counted… if a job is already printing or it's completed it doesn't
 * show up… just open jobs that are coming in"). Open jobs only (a request sent in, a quote, approved, in production)
 * whose printing hasn't started on the schedule; split into not counted yet and already counted (any count saved, with
 * what it found). Matches the customer, the job name, the PO or the job #.
 */
export type InboundHit = { number: string; name: string; customer: string; due: string | null; counted: null | { day: string; got: number; of: number; issue: boolean } };
const OPEN = ["request", "quote", "quote_sent", "approved", "blanks", "production"];
export async function inboundFind(admin: SupabaseClient, q: string): Promise<{ open: InboundHit[]; counted: InboundHit[] }> {
  const t = q.trim().replace(/^#/, "").replace(/[%,()]/g, " ").trim();
  if (t.length < 2) return { open: [], counted: [] };
  const base = () => admin.from("orders").select("id, number, nickname, due_date, customer_id, status, draft").is("discarded_at", null).gt("number", 0).in("status", OPEN);
  type O = { id: string; number: number; nickname: string | null; due_date: string | null; customer_id: string | null; draft: boolean | null };
  const found = new Map<string, O>();
  const add = (rows: unknown) => { for (const o of (rows || []) as O[]) if (!o.draft) found.set(o.id, o); };
  if (/^\d+$/.test(t)) add((await base().gte("number", +t).lte("number", +(t + "9".repeat(Math.max(0, 5 - t.length)))).limit(60)).data);
  const { data: cs } = await admin.from("customers").select("id").or(`company.ilike.%${t}%,name.ilike.%${t}%`).limit(40);
  const ids = ((cs || []) as { id: string }[]).map((c) => c.id);
  if (ids.length) add((await base().in("customer_id", ids).limit(200)).data);
  add((await base().or(`nickname.ilike.%${t}%,po_number.ilike.%${t}%`).limit(100)).data);
  const all = [...found.values()];
  if (!all.length) return { open: [], counted: [] };
  const oids = all.map((o) => o.id);
  // printing started on the schedule: not coming in any more
  const { data: started } = await admin.from("production_slots").select("order_id").in("order_id", oids).not("started_at", "is", null);
  const busy = new Set(((started || []) as { order_id: string }[]).map((s) => s.order_id));
  const { data: cks } = await admin.from("goods_checkins").select("order_id, created_at, status, expected, received").in("order_id", oids).order("created_at", { ascending: false });
  const last = new Map<string, { created_at: string; status: string; expected: number | null; received: number | null }>();
  for (const c of (cks || []) as { order_id: string; created_at: string; status: string; expected: number | null; received: number | null }[]) if (!last.has(c.order_id)) last.set(c.order_id, c);
  const cids = [...new Set(all.map((o) => o.customer_id).filter(Boolean))] as string[];
  const { data: cus } = cids.length ? await admin.from("customers").select("id, company, name").in("id", cids) : { data: [] };
  const cn = new Map(((cus || []) as { id: string; company: string | null; name: string | null }[]).map((c) => [c.id, c.company || c.name || ""]));
  const md = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/Chicago", month: "numeric", day: "numeric" });
  const hits = all.filter((o) => !busy.has(o.id)).map((o): InboundHit => {
    const c = last.get(o.id);
    return { number: String(o.number), name: o.nickname || "", customer: cn.get(o.customer_id || "") || "", due: o.due_date,
      counted: c ? { day: md(c.created_at), got: +(c.received || 0), of: +(c.expected || 0), issue: c.status === "issue" } : null };
  });
  const byDue = (a: InboundHit, b: InboundHit) => (a.due || "9999").localeCompare(b.due || "9999") || +a.number - +b.number;
  return { open: hits.filter((h) => !h.counted).sort(byDue), counted: hits.filter((h) => h.counted).sort(byDue) };
}

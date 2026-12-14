import type { SupabaseClient } from "@supabase/supabase-js";
import { LEAD_READ_REV, namedRequests, parseLeadNotes, readLead, type LeadForm, type LeadRead } from "@/lib/leadRead";

/** a website request with its form and its reading (lib/leadRead.ts), for Leads */
export type Lead = { orderId: string; number: number; customerId: string; sentAt: string; srId: string | null; form: LeadForm; read: LeadRead | null; detail: Record<string, unknown> };

const chiDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const sentTxt = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** the website requests among these orders, each read once (and again only when the reading's rules change) */
export async function leadsFor(admin: SupabaseClient, orderIds: string[], opts: { read?: boolean; maxReads?: number } = {}): Promise<Lead[]> {
  if (!orderIds.length) return [];
  const [{ data: os }, { data: srs }] = await Promise.all([
    admin.from("orders").select("id, number, customer_id, notes, submitted_at, created_at, source").in("id", orderIds).eq("source", "website"),
    admin.from("site_requests").select("id, order_id, detail, created_at").in("order_id", orderIds).order("created_at", { ascending: false }),
  ]);
  const srOf = new Map<string, { id: string; detail: Record<string, unknown> | null }>();
  for (const r of (srs || []) as { id: string; order_id: string; detail: Record<string, unknown> | null }[]) if (!srOf.has(r.order_id)) srOf.set(r.order_id, r);
  const leads: Lead[] = ((os || []) as { id: string; number: number; customer_id: string; notes: string | null; submitted_at: string | null; created_at: string }[]).map((o) => {
    const sr = srOf.get(o.id), d = (sr?.detail || {}) as Record<string, unknown>;
    const form = (d.form as LeadForm | undefined) || parseLeadNotes(String(o.notes || ""));
    const rd = d.read as LeadRead | undefined;
    return { orderId: o.id, number: o.number, customerId: o.customer_id, sentAt: o.submitted_at || o.created_at, srId: sr?.id || null, form, read: rd && rd.rev === LEAD_READ_REV ? rd : null, detail: d };
  });
  if (opts.read === false) return leads;
  const todo = leads.filter((l) => !l.read && l.srId && !l.detail.junk).sort((a, b) => a.sentAt.localeCompare(b.sentAt)).slice(0, opts.maxReads ?? 6);
  if (todo.length) {
    // what else this sender has open, so a note that only adds to an earlier request is seen as that
    const custs = [...new Set(todo.map((l) => l.customerId))];
    const { data: open } = await admin.from("orders").select("id, number, customer_id, notes, submitted_at").in("customer_id", custs).eq("source", "website").eq("status", "request").is("discarded_at", null);
    const op = (open || []) as { id: string; number: number; customer_id: string; notes: string | null; submitted_at: string | null }[];
    await Promise.all(todo.map(async (l) => {
      const earlier = op.filter((x) => x.customer_id === l.customerId && x.id !== l.orderId && (x.submitted_at || "") < l.sentAt).map((x) => ({ number: x.number, sent: sentTxt(x.submitted_at || l.sentAt), text: parseLeadNotes(String(x.notes || "")).message || String(x.notes || "") }));
      const rd = await readLead(admin, l.form, earlier, chiDay());
      if (!rd) return;
      l.read = rd;
      await admin.from("site_requests").update({ detail: { ...l.detail, read: rd } }).eq("id", l.srId!);
    }));
  }
  return leads;
}

/** the earlier open request a website request only adds to: the one the reading says, else a request # they wrote that's
 *  an earlier open request of the same sender (only while it hasn't been read yet) */
export function foldTarget(l: Lead, all: Lead[]): Lead | null {
  const earlier = all.filter((x) => x.customerId === l.customerId && x.orderId !== l.orderId && x.sentAt < l.sentAt);
  const n = l.read?.followUpOf ?? null;
  const hit = n != null ? earlier.find((x) => x.number === n) : null;
  if (hit || l.read) return hit || null;
  const named = namedRequests(l.form.message);
  return earlier.find((x) => named.includes(x.number)) || null;
}

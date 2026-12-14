"use server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getViewer } from "@/lib/supabase/server";
import { domainOf, junkReason, phoneKey } from "@/lib/siteJunk";
import { foldTarget, leadsFor, type Lead } from "@/lib/leadServer";

/**
 * Leads → Website submissions: Ignore, or Ignore and block (Nov 6, Nick). Blocking keeps the sender's email, their
 * company's email domain (not Gmail and the like), their IP and their phone in site_blocks: what they send next is kept
 * as spam and never shows (app/site/actions.ts), and what they sent becomes an example of junk for the check that flags
 * the next one (lib/siteJunk.ts).
 */
async function staff() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) throw new Error("Only shop staff can do that.");
  return v;
}
type Sub = { id: string; email: string | null; ip: string | null; detail: Record<string, unknown> | null };
async function subOf(admin: ReturnType<typeof createAdminClient>, orderId: string) {
  const { data: sr } = await admin.from("site_requests").select("id, email, ip, detail").eq("order_id", orderId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: o } = await admin.from("orders").select("notes, customer_id, source").eq("id", orderId).maybeSingle();
  const { data: c } = o?.customer_id ? await admin.from("customers").select("email, phone").eq("id", o.customer_id).maybeSingle() : { data: null };
  return { sr: (sr || null) as Sub | null, notes: String(o?.notes || ""), web: o?.source === "website", email: String(sr?.email || c?.email || "").toLowerCase(), phone: String(c?.phone || "") };
}

/** what's known about a website submission: who sent it and whether it reads like junk (checked once, then kept) */
export async function leadInfo(orderId: string): Promise<{ ok: true; email: string; domain: string; ip: string; phone: string; junk: string } | { ok: false; error: string }> {
  try {
    await staff();
    const admin = createAdminClient();
    const x = await subOf(admin, orderId);
    if (!x.web) return { ok: false, error: "Not a website submission." };
    let junk = String(x.sr?.detail?.junk || "");
    if (x.sr && !x.sr.detail?.checked) {
      junk = await junkReason(admin, x.notes);
      await admin.from("site_requests").update({ detail: { ...(x.sr.detail || {}), junk: junk || null, checked: true } }).eq("id", x.sr.id);
    }
    return { ok: true, email: x.email, domain: domainOf(x.email), ip: x.sr?.ip || "", phone: x.phone, junk };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." }; }
}

export async function ignoreLead(orderId: string, block: boolean): Promise<{ ok: true; blocked: string[] } | { ok: false; error: string }> {
  try {
    const v = await staff();
    const admin = createAdminClient();
    const x = await subOf(admin, orderId);
    const { error } = await admin.from("orders").update({ discarded_at: new Date().toISOString() }).eq("id", orderId).eq("status", "request");
    if (error) return { ok: false, error: error.message };
    const blocked: string[] = [];
    if (block && x.web) {
      const reason = String(x.sr?.detail?.junk || "") || "Blocked by staff";
      const ip = x.sr?.ip && x.sr.ip !== "unknown" ? x.sr.ip : "";
      const rows = ([["email", x.email], ["domain", domainOf(x.email)], ["ip", ip], ["phone", phoneKey(x.phone)]] as const)
        .filter(([, val]) => val && val.length > 3)
        .map(([kind, value], i) => ({ kind, value, reason, sample: i === 0 ? x.notes.slice(0, 2000) : null, order_id: orderId, created_by: v.email }));
      for (const r of rows) {
        const { data: had } = await admin.from("site_blocks").select("id").eq("kind", r.kind).eq("value", r.value).is("removed_at", null).maybeSingle();
        if (had) continue;
        const { error: e2 } = await admin.from("site_blocks").insert(r);
        if (!e2) blocked.push(r.value);
      }
    }
    // a note that only added to this request goes with it
    const { ups } = await followUpsOf(admin, orderId).catch(() => ({ ups: [] as Lead[] }));
    for (const u of ups) await admin.from("orders").update({ discarded_at: new Date().toISOString() }).eq("id", u.orderId).eq("status", "request");
    await admin.from("order_events").insert({ order_id: orderId, kind: "request_put_away", detail: block ? `Ignored and blocked in Leads${blocked.length ? ` (${blocked.join(", ")})` : ""}` : "Archived in Leads", actor: v.email });
    return { ok: true, blocked };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." }; }
}

/** the open website requests that only add to this one (a CC, a correction): shown inside it, put away with it */
async function followUpsOf(admin: ReturnType<typeof createAdminClient>, orderId: string) {
  const { data: me } = await admin.from("orders").select("customer_id").eq("id", orderId).maybeSingle();
  if (!me?.customer_id) return { lead: null, ups: [] as Lead[] };
  const { data: os } = await admin.from("orders").select("id").eq("customer_id", me.customer_id).eq("source", "website").eq("status", "request").is("discarded_at", null);
  const ids = [...new Set([orderId, ...((os || []) as { id: string }[]).map((o) => o.id)])];
  const all = await leadsFor(admin, ids, { maxReads: 4 });
  const lead = all.find((l) => l.orderId === orderId) || null;
  return { lead, ups: lead ? all.filter((l) => foldTarget(l, all)?.orderId === orderId) : [] };
}

/**
 * Start the quote (Leads, Dec 14 2026, Nick): the request becomes a simple order (what they wrote, a later note folded
 * in, the pieces, garment, kind of work, date and delivery the reading found, their files) and opens in the one Create
 * order tool, which fills the order in from it like any request. A note that only added to it is put away with it.
 */
export async function startLeadQuote(orderId: string): Promise<{ ok: true; activityId: string; text: string } | { ok: false; error: string }> {
  try {
    const v = await staff();
    const admin = createAdminClient();
    const { lead, ups } = await followUpsOf(admin, orderId);
    if (!lead) return { ok: false, error: "Not a website request." };
    const f = lead.form, rd = lead.read;
    const { data: o } = await admin.from("orders").select("number, simple_order, due_date, delivery_method").eq("id", orderId).maybeSingle();
    const { data: ms } = await admin.from("messages").select("attachments").in("order_id", [orderId, ...ups.map((u) => u.orderId)]).eq("author_type", "customer");
    const files = ((ms || []) as { attachments: { path?: string; name?: string }[] | null }[]).flatMap((m) => m.attachments || []).filter((a) => a?.path).map((a) => ({ path: String(a.path), name: String(a.name || String(a.path).split("/").pop()), kind: "" }));
    const svc = `${rd?.service || ""} ${f.needs.join(" ")}`.toLowerCase();
    const kinds = [/screen/.test(svc) && "screen", /embroider/.test(svc) && "embroidery", /(transfer|dtf|heat)/.test(svc) && "transfer"].filter(Boolean) as string[];
    const about = [
      f.message,
      ...ups.map((u) => `Later note from them (#${u.number}): ${u.form.message}`),
      rd?.cc.length ? `Also copy on replies: ${rd.cc.join(", ")}` : "",
      rd?.timing ? `Timing: ${rd.timing}` : "", rd?.sample ? `Sample: ${rd.sample}` : "", rd?.blanks === "theirs" ? "They supply the blank garments." : "",
    ].filter(Boolean).join("\n\n");
    const qty = parseInt(String(rd?.qty || f.qty).replace(/[^\d]/g, ""), 10);
    if (!o?.simple_order) {
      const patch: Record<string, unknown> = {
        simple_order: { from: "website", about, qty: Number.isFinite(qty) && qty > 0 ? qty : null, garments: rd?.garment || f.garment, method: kinds.length > 1 ? "mixed" : kinds[0] || "", files, by: f.email },
      };
      if (!o?.due_date && (rd?.needBy || f.by)) patch.due_date = rd?.needBy || f.by;
      if (rd?.delivery && (!o?.delivery_method || o.delivery_method === "pickup")) patch.delivery_method = rd.delivery;
      const { error } = await admin.from("orders").update(patch).eq("id", orderId);
      if (error) return { ok: false, error: error.message };
    }
    for (const u of ups) {
      await admin.from("orders").update({ discarded_at: new Date().toISOString() }).eq("id", u.orderId).eq("status", "request");
      await admin.from("order_events").insert({ order_id: u.orderId, kind: "request_put_away", detail: `Folded into #${lead.number}: it only added to that request`, actor: v.email });
    }
    const { simpleOrderSource } = await import("@/lib/simpleOrderSource");
    return await simpleOrderSource(admin, orderId, v.email || "");
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." }; }
}

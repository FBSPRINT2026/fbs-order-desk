"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { viewerPerms } from "@/lib/access";
import { arRows, checkCustomers, markOk, type ArCheck, type ArRow } from "@/lib/receivables";
import { isMe, mergeSettings } from "@/lib/pricing";

/** Sales → Receivables (lib/receivables.ts). Anyone who can see money (Settings → User Access) */
async function allowed() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) throw new Error("Staff only.");
  const admin = createAdminClient();
  const perms = await viewerPerms(admin, v.email, v.role);
  if (!perms.money) throw new Error("Receivables is for people who can see money (Settings → User Access).");
  return { v, admin, by: String((v.staff as { name?: string } | null)?.name || v.email) };
}
const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) });

export type ArList = { rows: ArRow[]; asOf: string; qboAt: string | null; owners: string[]; me: string };

export async function arList(): Promise<{ ok: true; v: ArList } | { ok: false; error: string }> {
  try {
    const { v, admin, by } = await allowed();
    const [r, { data: s }] = await Promise.all([arRows(admin), admin.from("settings").select("data").eq("id", 1).maybeSingle()]);
    const owners = mergeSettings(s?.data).accountOwners || [];
    // "Mine" is the account owner that is the person signed in (their email on Settings → Account owners, else first name)
    const me = owners.find((o) => isMe(o.name, owners, { email: v.email, name: by }))?.name || "";
    return { ok: true, v: { ...r, owners: owners.map((o) => o.name).filter(Boolean), me } };
  } catch (e) { return fail(e); }
}

export async function arCheck(customerIds: string[]): Promise<{ ok: true; checks: Record<string, ArCheck> } | { ok: false; error: string }> {
  try {
    const { admin, by } = await allowed();
    const ids = customerIds.filter((x) => /^[0-9a-f-]{36}$/i.test(x));
    const m = await checkCustomers(admin, ids, by);
    return { ok: true, checks: Object.fromEntries(m) };
  } catch (e) { return fail(e); }
}

/** a finding is fine as it is: for this invoice, or every invoice of the customer (all); then the customer is checked again */
export async function arOk(customerId: string, x: { kind: string; orderId?: string | null; note?: string; all?: boolean }) {
  try {
    const { admin, by } = await allowed();
    if (!/^[0-9a-f-]{36}$/i.test(customerId)) throw new Error("Which customer?");
    await markOk(admin, { customerId, orderId: x.orderId || null, kind: String(x.kind).slice(0, 20), note: String(x.note || "").slice(0, 200), all: !!x.all, by });
    const m = await checkCustomers(admin, [customerId], by);
    return { ok: true as const, check: m.get(customerId)! };
  } catch (e) { return fail(e); }
}

/**
 * Who gets a customer's bills and statements (Nick, Dec 14 2026: "if we send… to three people… should we make this the
 * account receivable contact… memorize this… cause not everybody gets invoices"): the customer's "Invoices and
 * statements" email setting (lib/customerEmails.ts). An address that isn't one of their people yet is added as a contact
 * without portal sign-in (a bill's Pay link works without signing in).
 */
export async function saveBillTo(customerId: string, emails: string[]) {
  try {
    const { admin } = await allowed();
    if (!/^[0-9a-f-]{36}$/i.test(customerId)) throw new Error("Which customer?");
    const want = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter((e) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e)))].slice(0, 10);
    if (!want.length) throw new Error("Add at least one email.");
    const { peopleOf } = await import("@/lib/customerEmailServer");
    const pp = await peopleOf(admin, customerId);
    const have = new Set(pp.people.map((p) => p.email.toLowerCase()));
    const add = want.filter((e) => !have.has(e));
    if (add.length) {
      const { error } = await admin.from("customer_contacts").insert(add.map((e) => ({ customer_id: customerId, name: "", email: e, title: "Billing", portal_access: false })));
      if (error) throw new Error(error.message);
    }
    const prefs = { ...(pp.prefs || {}), invoices: { on: true, to: want } };
    const { error } = await admin.from("customers").update({ email_prefs: prefs }).eq("id", customerId);
    if (error) throw new Error(error.message);
    return { ok: true as const, to: want, added: add };
  } catch (e) { return fail(e); }
}

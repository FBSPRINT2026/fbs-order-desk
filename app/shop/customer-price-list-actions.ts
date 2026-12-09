"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { accessOf, permsFor } from "@/lib/roles";
import type { CustomerList, PriceList } from "@/lib/pricing";

/**
 * A customer's own price list (Nick, Dec 9 2026: "Phenomenal gets their own pricing"): saved in
 * settings.data.customerLists[customerId], read by priceList() wherever their orders are priced. Only people who can
 * change customers' details (pricing) save it; the rest of the settings row is kept as it is now.
 */
async function canEdit() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) return { ok: false as const, v };
  const admin = createAdminClient();
  const { data: st } = await admin.from("settings").select("data").eq("id", 1).maybeSingle();
  const p = permsFor(v.role, accessOf(st?.data)[v.email]);
  return { ok: !!p.editCustomers, v, admin, data: ((st?.data || {}) as Record<string, unknown>) };
}

export async function saveCustomerList(customerId: string, list: PriceList | null, meta?: { name?: string; source?: string }): Promise<{ ok: boolean; error?: string; saved?: CustomerList | null }> {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(customerId || "")) return { ok: false, error: "No customer." };
    const c = await canEdit();
    if (!c.ok || !c.admin) return { ok: false, error: "Only someone who can change customers' pricing can save this." };
    const lists = { ...((c.data.customerLists || {}) as Record<string, CustomerList>) };
    let saved: CustomerList | null = null;
    if (!list) delete lists[customerId];
    else {
      if (!Array.isArray(list.tiers) || !Array.isArray(list.screen) || !list.tiers.length) return { ok: false, error: "The price list has no quantity breaks." };
      const { data: cu } = await c.admin.from("customers").select("name, company").eq("id", customerId).maybeSingle();
      const old = lists[customerId];
      saved = { name: meta?.name || String(cu?.company || cu?.name || old?.name || "Customer"), type: "wholesale", list, source: meta?.source ?? old?.source ?? "", by: c.v.email, at: new Date().toISOString() };
      lists[customerId] = saved;
    }
    const { error } = await c.admin.from("settings").update({ data: { ...c.data, customerLists: lists }, updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) return { ok: false, error: error.message };
    return { ok: true, saved };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Couldn't save the price list." }; }
}

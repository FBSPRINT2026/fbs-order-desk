"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CustomLabel } from "@/lib/zpl";

/** Box Label's saved templates ("The Bar"…), shared by the shop (migration 358) */
async function staff() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) throw new Error("Staff only.");
  return { by: String(v.email || "staff"), admin: createAdminClient() };
}
const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) });
export type LabelTemplate = { id: string; name: string; spec: CustomLabel; updated_at: string; created_by: string };

export async function labelTemplates(): Promise<{ ok: true; list: LabelTemplate[] } | { ok: false; error: string }> {
  try { const { admin } = await staff(); const { data, error } = await admin.from("box_label_templates").select("id, name, spec, updated_at, created_by").order("name"); if (error) throw error; return { ok: true, list: (data || []) as LabelTemplate[] }; } catch (e) { return fail(e); }
}
/** saved under its name; the same name again replaces it */
export async function saveLabelTemplate(name: string, spec: CustomLabel): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const { admin, by } = await staff();
    const n = name.trim().slice(0, 80); if (!n) throw new Error("Give the template a name.");
    const { data: old } = await admin.from("box_label_templates").select("id").ilike("name", n).maybeSingle();
    if (old) { await admin.from("box_label_templates").update({ spec, name: n, updated_at: new Date().toISOString() }).eq("id", old.id); return { ok: true, id: old.id as string }; }
    const { data, error } = await admin.from("box_label_templates").insert({ name: n, spec, created_by: by }).select("id").single();
    if (error) throw error; return { ok: true, id: data.id as string };
  } catch (e) { return fail(e); }
}
export async function deleteLabelTemplate(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try { const { admin } = await staff(); await admin.from("box_label_templates").delete().eq("id", id); return { ok: true }; } catch (e) { return fail(e); }
}

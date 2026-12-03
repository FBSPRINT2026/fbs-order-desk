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
export type LabelTemplate = { id: string; name: string; spec: CustomLabel; updated_at: string; created_by: string; favorite?: boolean; last_used?: string | null };

export async function labelTemplates(): Promise<{ ok: true; list: LabelTemplate[] } | { ok: false; error: string }> {
  try { const { admin } = await staff(); const { data, error } = await admin.from("box_label_templates").select("id, name, spec, updated_at, created_by, favorite, last_used").order("name"); if (error) throw error; return { ok: true, list: (data || []) as LabelTemplate[] }; } catch (e) { return fail(e); }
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

/** every custom label printed, for Outbound's Box labels panel (the 10 most recent, to reprint; migration 359) */
export type LabelPrint = { id: string; title: string; spec: CustomLabel; count: number; numbered: boolean; printed_by: string; created_at: string };
export async function recordLabelPrint(spec: CustomLabel, count: number, numbered: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { admin, by } = await staff();
    const title = (spec.kind === "simple" && spec.big ? spec.big : spec.title || "").trim() || "Box label";
    await admin.from("box_label_prints").insert({ title: title.slice(0, 120), spec, count: Math.max(1, Math.min(50, Math.round(count) || 1)), numbered: !!numbered, printed_by: by });
    return { ok: true };
  } catch (e) { return fail(e); }
}
export async function recentLabelPrints(limit = 10): Promise<{ ok: true; list: LabelPrint[] } | { ok: false; error: string }> {
  try { const { admin } = await staff(); const { data, error } = await admin.from("box_label_prints").select("id, title, spec, count, numbered, printed_by, created_at").order("created_at", { ascending: false }).limit(limit); if (error) throw error; return { ok: true, list: (data || []) as LabelPrint[] }; } catch (e) { return fail(e); }
}

/** Manage templates (Nick, Dec 3 2026): favorite (the shop's, first in the dropdown), rename, duplicate; and "used" */
export async function favoriteLabelTemplate(id: string, favorite: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  try { const { admin } = await staff(); await admin.from("box_label_templates").update({ favorite }).eq("id", id); return { ok: true }; } catch (e) { return fail(e); }
}
export async function renameLabelTemplate(id: string, name: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { admin } = await staff(); const n = name.trim().slice(0, 80); if (!n) throw new Error("Give it a name.");
    const { data: clash } = await admin.from("box_label_templates").select("id").ilike("name", n).neq("id", id).maybeSingle();
    if (clash) throw new Error(`There's already a template called "${n}".`);
    await admin.from("box_label_templates").update({ name: n, updated_at: new Date().toISOString() }).eq("id", id); return { ok: true };
  } catch (e) { return fail(e); }
}
export async function duplicateLabelTemplate(id: string): Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }> {
  try {
    const { admin, by } = await staff();
    const { data: t } = await admin.from("box_label_templates").select("name, spec").eq("id", id).maybeSingle();
    if (!t) throw new Error("That template is gone.");
    const { data: all } = await admin.from("box_label_templates").select("name");
    const taken = new Set(((all || []) as { name: string }[]).map((x) => x.name.toLowerCase()));
    let n = `${t.name} (copy)`, i = 2; while (taken.has(n.toLowerCase())) n = `${t.name} (copy ${i++})`;
    const { data, error } = await admin.from("box_label_templates").insert({ name: n, spec: t.spec, created_by: by }).select("id").single();
    if (error) throw error; return { ok: true, id: data.id as string, name: n };
  } catch (e) { return fail(e); }
}
export async function usedLabelTemplate(id: string) {
  try { const { admin } = await staff(); await admin.from("box_label_templates").update({ last_used: new Date().toISOString() }).eq("id", id); } catch { /* only for sorting */ }
}

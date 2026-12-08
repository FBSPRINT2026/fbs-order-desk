"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { phoneOk, textTo, type TextTo } from "@/lib/textOutbox";

/** who gets a text when a first shirt waits on a person (lib/textOutbox.ts), set on the First Shirts page */
export async function getTextTo(): Promise<TextTo[]> {
  const v = await getViewer();
  if (!v.user || !v.isStaff) return [];
  return textTo(createAdminClient());
}
export async function saveTextTo(list: TextTo[]): Promise<{ ok: boolean; error?: string }> {
  const v = await getViewer();
  if (!v.user || !v.isStaff) return { ok: false, error: "Staff only." };
  const clean = list.slice(0, 8).map((p) => ({ name: String(p.name || "").slice(0, 40), email: String(p.email || "").slice(0, 80), phone: phoneOk(String(p.phone || "")), on: !!p.on }));
  const admin = createAdminClient();
  const { data } = await admin.from("settings").select("data").eq("id", 1).maybeSingle();
  const d = (data?.data || {}) as Record<string, unknown>;
  const { error } = await admin.from("settings").update({ data: { ...d, firstShirt: { ...((d.firstShirt || {}) as object), textTo: clean } }, updated_at: new Date().toISOString() }).eq("id", 1);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** a press check job's first shirt, made into the press check the customer approves (lib/firstShirt.ts pressCheckSewout) */
export async function makePressCheck(checkId: string): Promise<{ ok: true; sewoutId: string } | { ok: false; error: string }> {
  const v = await getViewer();
  if (!v.user || !v.isStaff) return { ok: false, error: "Staff only." };
  const { pressCheckSewout } = await import("@/lib/firstShirt");
  return pressCheckSewout(createAdminClient(), checkId, v.email);
}

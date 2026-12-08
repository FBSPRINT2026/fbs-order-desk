"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { proofCheck, type ProofResult } from "@/lib/proofCheck";

/**
 * The check on Send (lib/proofCheck.ts): run when a proof is about to go (components/tools/SendProofTool.tsx), and the
 * reason kept when staff send it anyway.
 */
export async function runProofCheck(orderId: string): Promise<{ ok: true; check: ProofResult & { id: string | null } } | { ok: false; error: string }> {
  try {
    const v = await getViewer();
    if (!v.user || !v.isStaff) return { ok: false, error: "Only shop staff can do that." };
    return { ok: true, check: await proofCheck(createAdminClient(), orderId, v.email) };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "The check failed." }; }
}

export async function sendAnyway(checkId: string, reason: string): Promise<{ ok: boolean }> {
  const v = await getViewer();
  if (!v.user || !v.isStaff || !checkId) return { ok: false };
  const admin = createAdminClient();
  const { data } = await admin.from("proof_checks").update({ override_reason: reason.slice(0, 400) || "Sent anyway" }).eq("id", checkId).select("order_id").maybeSingle();
  if (data?.order_id) await admin.from("order_events").insert({ order_id: data.order_id, kind: "note", detail: `Proof sent past the check: ${reason || "no reason given"}`, actor: v.email });
  return { ok: true };
}

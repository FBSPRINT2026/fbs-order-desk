"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { closeOpenOnMachine } from "@/lib/machineHandoff";

/** The schedule's Mark started on an embroidery machine with another job still on it: that job is sewn, done or still
 * being finished (lib/machineHandoff.ts), and comes off the machine now. */
export async function handoffAction(machine: string, startingOrderId: string, how: "finishing" | "done"): Promise<{ ok: true; n: number } | { ok: false; error: string }> {
  try {
    const v = await getViewer();
    if (!v.user || !v.isStaff) throw new Error("Staff only.");
    const done = await closeOpenOnMachine(createAdminClient(), machine, startingOrderId, how, String(v.email || "schedule"));
    return { ok: true, n: done.length };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}

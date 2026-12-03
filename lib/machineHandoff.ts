import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { moveOnIfPrinted } from "@/lib/partsPrinted";

/**
 * The next job on an embroidery machine (Nick, Dec 2 2026: "when the press operator finishes sewing a job and they're
 * gonna start the next job you should say are we marking this complete or are we still finishing this… if you're
 * cleaning it up it should move to… embroidery finishing"). Sewn is off the machine: cleanup (trimming, backing, threads)
 * never holds the machine or pushes the schedule down. Starting a job on an embroidery machine that still has another
 * job running or paused asks which it is, and either way that job's booking ends now:
 *  - "finishing": its order goes to Finishing (status fulfillment) once every part of it is sewn/printed; whoever
 *    finishes it moves it to the shelf (Ready) as always;
 *  - "done": its order goes on to Ready, the way Job done does.
 * Used by the phone's press timer and the schedule's Mark started, so they ask the same thing.
 */
export type OpenOnMachine = { slotId: string; orderId: string; number: number; job: string; status: string };

export async function machineTypeOf(admin: SupabaseClient, machine: string): Promise<string> {
  const { data } = await admin.from("settings").select("data").eq("id", 1).maybeSingle();
  const ms = (((data?.data as { production?: { machines?: { id: string; name: string; type: string }[] } } | null)?.production?.machines) || []);
  return ms.find((m) => m.id === machine || m.name === machine)?.type || "";
}

/** jobs still running or paused on this embroidery machine, other than this order's */
export async function openOnMachine(admin: SupabaseClient, machine: string, exceptOrderId: string): Promise<OpenOnMachine[]> {
  if (!machine || (await machineTypeOf(admin, machine)) !== "embroidery") return [];
  const { data } = await admin.from("production_slots").select("id, order_id, status, orders(number, nickname)").eq("machine", machine).in("status", ["running", "paused"]).not("order_id", "is", null).neq("order_id", exceptOrderId).limit(10);
  return ((data || []) as unknown as { id: string; order_id: string; status: string; orders: { number: number; nickname: string | null } | null }[])
    .map((x) => ({ slotId: x.id, orderId: x.order_id, number: x.orders?.number || 0, job: x.orders?.nickname || "", status: x.status }));
}

/** end those bookings now, and move each order on: to Finishing (still being cleaned up) or Ready (done) */
export async function closeOpenOnMachine(admin: SupabaseClient, machine: string, exceptOrderId: string, how: "finishing" | "done", by: string): Promise<OpenOnMachine[]> {
  const open = await openOnMachine(admin, machine, exceptOrderId);
  const now = new Date().toISOString();
  for (const o of open) {
    const { data: s } = await admin.from("production_slots").select("status, started_at, progress_at").eq("id", o.slotId).maybeSingle();
    const fin = s?.status === "paused" && s.progress_at && s.progress_at < now ? s.progress_at : now;
    await admin.from("production_slots").update({ status: "done", finished_at: fin, started_at: s?.started_at || now, progress: 1, progress_at: fin, updated_at: now }).eq("id", o.slotId);
    await admin.from("production_slot_log").insert({ slot_id: o.slotId, order_id: o.orderId, machine, action: "done", progress: 1, note: how === "finishing" ? "Sewn: off the machine, being finished (cleanup)" : "Sewn and done", by });
    await moveOnIfPrinted(admin, o.orderId, by, how === "finishing" ? "fulfillment" : "ready");
  }
  return open;
}

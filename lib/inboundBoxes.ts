import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadJobCard, parseJobCode } from "@/lib/jobCard";
import { inboundLabelSvg, inboundLabelZpl, type InboundJob } from "@/lib/zpl";

/**
 * Inbound labels (Nick, Dec 7 2026): every box that comes in for a job gets a 2" × 1" label (lib/zpl.ts drawInbound) that
 * ties it to the job: QR, job #, job name, customer and the day it came in. No box numbers and nothing kept (Nick: "I
 * don't like how it adds a box each time"): print as many as there are boxes, today or any day after.
 */
export type InboundInfo = InboundJob & { kind: "o" | "a"; id: string; qty: number };

const short = () => { const [, m, d] = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }).split("-"); return `${+m}/${+d}`; };

export async function inboundJob(admin: SupabaseClient, job: unknown): Promise<InboundInfo | null> {
  const ref = typeof job === "object" && job && ((job as { kind?: string }).kind === "o" || (job as { kind?: string }).kind === "a")
    ? { kind: (job as { kind: "o" | "a" }).kind, id: String((job as { id: unknown }).id) } : parseJobCode(String(job || ""));
  const c = ref ? await loadJobCard(admin, ref) : null;
  return c ? { kind: c.kind, id: c.id, number: c.number, name: c.name, customer: c.customer || c.brand || "", qty: c.qty } : null;
}

/** the job's label (all its labels are the same), as a picture for the print window and as ZPL */
export async function inboundLabel(admin: SupabaseClient, job: unknown, dpi = 203) {
  const j = await inboundJob(admin, job);
  if (!j) return null;
  const day = short();
  return { job: j, day, svg: inboundLabelSvg(j, day), zpl: inboundLabelZpl(j, day, dpi) };
}

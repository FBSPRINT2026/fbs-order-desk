import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadJobCard, parseJobCode, type JobCard } from "@/lib/jobCard";
import { inboundLabelSvg, inboundLabelZpl, type InboundJob } from "@/lib/zpl";

/**
 * Inbound box labels (Nick, Dec 7 2026): every box that comes in for a job gets a 2" × 1" label (lib/zpl.ts drawInbound),
 * numbered as it comes in. Today's 3 boxes are BOX 1–3; 2 more on Wednesday are BOX 4 and 5, so nothing already stuck
 * on a box is ever wrong. Each box's first print is kept in `inbound_boxes` (migration 373); a reprint of box 2 uses its
 * own number and day.
 */
export type InboundState = { job: InboundJob & { kind: "o" | "a"; id: string; qty: number }; labeled: { box: number; day: string }[] };

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
const short = (d: string) => { const [, m, dd] = d.split("-"); return `${+m}/${+dd}`; };

async function card(admin: SupabaseClient, job: unknown): Promise<JobCard | null> {
  const ref = typeof job === "object" && job && ((job as { kind?: string }).kind === "o" || (job as { kind?: string }).kind === "a")
    ? { kind: (job as { kind: "o" | "a" }).kind, id: String((job as { id: unknown }).id) } : parseJobCode(String(job || ""));
  return ref ? loadJobCard(admin, ref) : null;
}

/** the job and its boxes labeled so far */
export async function inboundState(admin: SupabaseClient, job: unknown): Promise<InboundState | null> {
  const c = await card(admin, job);
  if (!c) return null;
  const { data } = await admin.from("inbound_boxes").select("box_no, day").eq("number", String(c.number)).order("box_no");
  return {
    job: { kind: c.kind, id: c.id, number: c.number, name: c.name, customer: c.customer || c.brand || "", qty: c.qty },
    labeled: ((data || []) as { box_no: number; day: string }[]).map((r) => ({ box: r.box_no, day: r.day })),
  };
}

/**
 * Labels for `boxes` new boxes (numbered after the last one labeled), or a reprint of the boxes in `reprint`. Returns
 * each label as a picture (the browser's print window) and as ZPL, and the numbers used.
 */
export async function inboundLabels(admin: SupabaseClient, job: unknown, o: { boxes?: number; reprint?: number[]; preview?: boolean; by?: string; dpi?: number }) {
  const st = await inboundState(admin, job);
  if (!st) return null;
  const had = new Map(st.labeled.map((l) => [l.box, l.day]));
  const t = today();
  let list: { box: number; day: string }[];
  if (o.reprint?.length) list = o.reprint.filter((b) => had.has(b)).map((b) => ({ box: b, day: had.get(b)! }));
  else {
    const n = Math.max(1, Math.min(99, Math.round(o.boxes || 1)));
    const next = (st.labeled.at(-1)?.box || 0) + 1;
    list = Array.from({ length: n }, (_, i) => ({ box: next + i, day: t }));
    if (!o.preview) {
      const rows = list.map((l) => ({ number: String(st.job.number), order_id: st.job.kind === "o" ? st.job.id : null, archived_order_id: st.job.kind === "a" ? st.job.id : null, box_no: l.box, day: l.day, printed_by: o.by || null }));
      const { error } = await admin.from("inbound_boxes").insert(rows);
      // two people printing the same job at once: the second gets the numbers after the first's
      if (error) return inboundLabels(admin, job, o);
    }
  }
  return {
    ...st,
    labels: list.map((l) => ({ box: l.box, day: l.day, svg: inboundLabelSvg(st.job, l.box, short(l.day)), zpl: inboundLabelZpl(st.job, l.box, short(l.day), o.dpi || 203) })),
  };
}

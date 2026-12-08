import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { groupPictures } from "@/lib/mockupFresh";
import type { Group } from "@/lib/pricing";

/**
 * What a print is checked against, in the order the shop trusts it (Nick, Dec 8 2026: "from there out the proof is the
 * bible… if proof wasn't sent… it checks back to the customer uploaded POs and art… if it's a reorder it compares previous
 * photos taken"). Used by the separation check (lib/sepCheck.ts) and the first-shirt check (lib/firstShirt.ts):
 *   1. the proof the customer approved: the exact pictures of the version they said yes to, and what they wrote with it
 *   2. a reorder: the last first shirt of the same logo at the same spot that passed (another job)
 *   3. the order's mockups and logos (not approved by the customer: said so)
 * The customer's own files (lib/customerMaterial.ts) are added by the caller when nothing was approved.
 */
export type ApprovedRef = { paths: string[]; basis: string; kind: "proof" | "reorder" | "mockup" | "none"; comment: string; logos: string[] };

export async function approvedFor(admin: SupabaseClient, orderId: string, groups: Group[], loc: string, groupIdx: number | null): Promise<ApprovedRef> {
  const gs = (groupIdx == null ? groups : [groups[groupIdx]]).filter((g) => g && (g.imprints || []).some((im) => im.location === loc));
  const designIds = [...new Set(gs.flatMap((g) => (g.imprints || []).filter((im) => im.location === loc).map((im) => im.design_id).filter(Boolean) as string[]))];
  const { data: ds } = designIds.length ? await admin.from("designs").select("id, preview_path").in("id", designIds) : { data: [] };
  const logos = ((ds || []) as { preview_path: string | null }[]).map((d) => d.preview_path || "").filter(Boolean).slice(0, 2);
  const back = /back|yoke|nape/i.test(loc);
  // 1. the approved proof (its latest approved version), the pictures of this spot's groups
  const { data: pf } = await admin.from("proofs").select("version, file_path, mockup_id, decided_at, decided_name, customer_comment, approved_via").eq("order_id", orderId).eq("status", "approved").is("archived_at", null).order("version", { ascending: false }).limit(40);
  const appr = (pf || []) as { version: number; file_path: string; mockup_id: string | null; decided_at: string | null; decided_name: string | null; customer_comment: string | null; approved_via: string | null }[];
  if (appr.length) {
    const v = appr[0].version, rows = appr.filter((p) => p.version === v);
    const mids = rows.map((r) => r.mockup_id).filter(Boolean) as string[];
    const { data: ms } = mids.length ? await admin.from("mockups").select("id, group_id").in("id", mids) : { data: [] };
    const gOf = new Map(((ms || []) as { id: string; group_id: string | null }[]).map((m) => [m.id, m.group_id]));
    const want = new Set(gs.map((g) => g.id));
    let mine = rows.filter((r) => r.mockup_id && want.has(gOf.get(r.mockup_id) || ""));
    if (!mine.length) mine = rows;
    const paths = mine.map((r) => r.file_path).filter(Boolean);
    // a spot on the back: the back mockup first when the version has front and back
    const ordered = back && paths.length > 1 ? [paths[1], paths[0], ...paths.slice(2)] : paths;
    const r0 = rows[0], when = r0.decided_at ? new Date(r0.decided_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" }) : "";
    return { paths: ordered.slice(0, 2), logos, kind: "proof", comment: rows.map((r) => r.customer_comment || "").filter(Boolean).join(" · "),
      basis: `the proof ${r0.approved_via === "staff" ? "approved for the customer" : `${r0.decided_name || "the customer"} approved`}${when ? ` ${when}` : ""} (version ${v})` };
  }
  // 2. a reorder: the last passed first shirt of the same logo at the same spot, on another job
  if (designIds.length) {
    const { data: fs } = await admin.from("first_shirt_checks").select("photo_path, location, order_id, created_at, status").overlaps("design_ids", designIds).neq("order_id", orderId).in("status", ["ok", "approved"]).order("created_at", { ascending: false }).limit(10);
    const hit = ((fs || []) as { photo_path: string; location: string; order_id: string; created_at: string }[]).find((x) => x.location.replace(/^.* · /, "") === loc);
    if (hit) {
      const { data: o } = await admin.from("orders").select("number").eq("id", hit.order_id).maybeSingle();
      return { paths: [hit.photo_path], logos, kind: "reorder", comment: "", basis: `the shirt that passed on #${o?.number || "an earlier job"} (${new Date(hit.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" })})` };
    }
  }
  // 3. the order's mockups, not approved by the customer
  const mocks = [...new Set(gs.flatMap((g) => groupPictures(g, true)))];
  const ordered = back && mocks.length > 1 ? [mocks[1], mocks[0], ...mocks.slice(2)] : mocks;
  if (ordered.length || logos.length) return { paths: ordered.slice(0, 2), logos, kind: "mockup", comment: "", basis: "the order's mockup (no approved proof on file)" };
  return { paths: [], logos, kind: "none", comment: "", basis: "" };
}

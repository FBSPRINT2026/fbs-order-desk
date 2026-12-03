import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getViewer } from "@/lib/supabase/server";
import { catalogRound } from "@/lib/stitchCatalog";
import { describeRound, groupLogos } from "@/lib/stitchFinder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * The DST Finder's catalog, a round at a time (lib/stitchCatalog.ts): a one-time look back (Nick, Dec 3 2026: "once you catalog them once, that's all we really need"; new jobs keep their DST on the job), run from the DST Finder page's Build the catalog now; also the sync
 * token by hand, or anyone on the staff from the DST Finder page (Scan again). Each round lists what's new in the FBS
 * Embroidery Folder, the Printavo, portal and email files once a day, then reads files until its time is up.
 */
export async function GET(req: Request) {
  const admin = createAdminClient();
  const secret = process.env.CRON_SECRET;
  const cron = !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
  const tok = req.headers.get("x-sync-token");
  const { data: s } = tok ? await admin.from("printavo_sync").select("token").eq("id", 1).single() : { data: null };
  let ok = cron || !!(s?.token && tok === s.token);
  if (!ok) { const v = await getViewer().catch(() => null); ok = !!(v?.user && v.isStaff); }
  if (!ok) { console.warn("[stitch-catalog] refused", { cron: !!secret, auth: !!req.headers.get("authorization") }); return NextResponse.json({ error: "Not allowed" }, { status: 401 }); }
  console.log("[stitch-catalog] round starts", cron ? "cron" : "by hand");
  try {
    const t0 = Date.now(), budget = cron ? 240_000 : 100_000; // a round from the page: under 2 minutes, so the browser never gives up waiting on it (a 4½-minute round stopped the page, Dec 3)
    const out = await catalogRound(admin, budget * 0.8);
    const grouped = await groupLogos(admin);
    const described = await describeRound(admin, t0 + budget - 10_000);
    console.log("[stitch-catalog] round done", JSON.stringify({ ...out, grouped, described }).slice(0, 800));
    return NextResponse.json({ ok: true, ...out, grouped, described });
  } catch (e) {
    console.error("[stitch-catalog] round failed", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

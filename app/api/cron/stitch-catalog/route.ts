import { NextResponse, after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getViewer } from "@/lib/supabase/server";
import { catalogRound } from "@/lib/stitchCatalog";
import { describeRound, groupLogos } from "@/lib/stitchFinder";
import { watched } from "@/lib/jobRunner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * The DST Finder's catalog, a round at a time (lib/stitchCatalog.ts): a one-time look back (Nick, Dec 3 2026: "once you catalog them once, that's all we really need"; new jobs keep their DST on the job), run from the DST Finder page's Build the catalog now; also the sync
 * token by hand, or anyone on the staff from the DST Finder page (Scan again). Each round lists what's new in the FBS
 * Embroidery Folder, the Printavo, portal and email files once a day, then reads files until its time is up.
 */
async function runGET(req: Request) {
  const admin = createAdminClient();
  const secret = process.env.CRON_SECRET;
  const cron = !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
  const tok = req.headers.get("x-sync-token");
  const { data: s } = tok ? await admin.from("printavo_sync").select("token").eq("id", 1).single() : { data: null };
  let ok = cron || !!(s?.token && tok === s.token);
  if (!ok) { const v = await getViewer().catch(() => null); ok = !!(v?.user && v.isStaff); }
  if (!ok) { console.warn("[stitch-catalog] refused", { cron: !!secret, auth: !!req.headers.get("authorization") }); return NextResponse.json({ error: "Not allowed" }, { status: 401 }); }
  // ?chain=1: the server keeps going by itself, round after round, until every file is read and every logo described,
  // then stops (Nick, Dec 3 2026: a page that had to stay open "sucks"); nothing has to stay open, nothing stays scheduled
  const chain = new URL(req.url).searchParams.get("chain") === "1";
  console.log("[stitch-catalog] round starts", cron ? "cron" : chain ? "chain" : "by hand");
  try {
    const t0 = Date.now(), budget = cron || chain ? 190_000 : 100_000; // well inside the 5-minute limit with the grouping after it (a 240-second round was cut off at the limit and the chain stopped, Dec 3) // a round from the page: under 2 minutes, so the browser never gives up waiting on it
    const out = await catalogRound(admin, budget * 0.8);
    const grouped = await groupLogos(admin);
    const described = await describeRound(admin, t0 + budget - 10_000);
    console.log("[stitch-catalog] round done", JSON.stringify({ ...out, grouped, described }).slice(0, 800));
    if (chain) {
      const r = (out as { reads?: { read?: number; copies?: number; errors?: number } }).reads || {};
      const moved = (r.read || 0) + (r.copies || 0) + (r.errors || 0) + (described?.done || 0) + (described?.failed || 0);
      const { count: left } = await admin.from("stitch_files").select("id", { count: "exact", head: true }).eq("status", "new");
      const { count: undescribed } = await admin.from("stitch_logos").select("id", { count: "exact", head: true }).not("pic_path", "is", null).is("ai", null);
      // the next round, after this answer: only while there's work and this round got somewhere (never a loop going nowhere)
      if (moved > 0 && ((left || 0) > 0 || (undescribed || 0) > 0)) {
        const { data: t } = await admin.from("printavo_sync").select("token").eq("id", 1).single();
        const next = new URL(req.url); next.searchParams.set("chain", "1");
        if (t?.token) after(async () => { await fetch(next.toString(), { headers: { "x-sync-token": String(t.token) }, signal: AbortSignal.timeout(5000) }).catch(() => {}); });
      } else console.log("[stitch-catalog] chain stops", { left, undescribed, moved });
    }
    return NextResponse.json({ ok: true, ...out, grouped, described });
  } catch (e) {
    console.error("[stitch-catalog] round failed", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

/** written down as it runs, and checked every 15 minutes (lib/jobRunner.ts) */
export const GET = watched("stitch-catalog", runGET);

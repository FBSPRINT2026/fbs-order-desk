import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getViewer } from "@/lib/supabase/server";
import { catalogRound } from "@/lib/stitchCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * The DST Finder's catalog, a round at a time (lib/stitchCatalog.ts): Vercel Cron every 10 minutes (CRON_SECRET), the sync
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
  if (!ok) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, ...(await catalogRound(admin, cron ? 250_000 : 50_000)) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

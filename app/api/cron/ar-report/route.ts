import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { arAging, arEmail, arPdf, sendArReport } from "@/lib/arReport";
import { watched } from "@/lib/jobRunner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The daily A/R report to Amanda and Claudia (Nick, Dec 7 2026), lib/arReport.ts. Started on workday mornings by the
 * database schedule (ar_report_tick, migration 371) with the sync token; ?force=1 by hand sends again the same day; ?preview=1 shows the email without sending it; &note= adds a message from Nick in place of the greeting.
 */
async function runGET(req: Request) {
  const admin = createAdminClient();
  const { data: ps } = await admin.from("printavo_sync").select("token").eq("id", 1).single();
  if (req.headers.get("x-sync-token") !== (ps as { token: string } | null)?.token) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  try {
    if (sp.get("pdf") === "1") { const a = await arAging(admin); return a ? new NextResponse(new Uint8Array(await arPdf(a)), { headers: { "content-type": "application/pdf" } }) : NextResponse.json({ error: "QuickBooks isn't connected" }); }
    if (sp.get("preview") === "1") { const a = await arAging(admin); return a ? new NextResponse(arEmail(a, sp.get("note") || undefined).html, { headers: { "content-type": "text/html" } }) : NextResponse.json({ error: "QuickBooks isn't connected" }); }
    return NextResponse.json(await sendArReport(admin, sp.get("force") === "1", sp.get("note") || undefined));
  }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 }); }
}

/** written down as it runs, and checked every 15 minutes (lib/jobRunner.ts) */
export const GET = watched("ar-report", runGET);

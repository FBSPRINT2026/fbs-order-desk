import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkLabelReplies } from "@/lib/labelReplies";
import { watched } from "@/lib/jobRunner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Customers' shipping labels from portal@'s inbox onto their jobs (lib/labelReplies.ts): every 10 minutes, and every 2
 *  from 4 to 6 PM Central (Nick, Dec 1 2026), vercel.json. CRON_SECRET like the others. */
async function runGET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  // the fast run (every 2 minutes) only from 4 to 6 PM in Chicago, whatever daylight time does to UTC
  if (new URL(req.url).searchParams.get("fast")) {
    const h = +new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", hour12: false }).format(new Date());
    if (h < 16 || h >= 18) return NextResponse.json({ skipped: "outside 4–6 PM" });
  }
  try { return NextResponse.json(await checkLabelReplies(createAdminClient())); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 }); }
}

/** written down as it runs, and checked every 15 minutes (lib/jobRunner.ts) */
export const GET = watched("label-replies", runGET);

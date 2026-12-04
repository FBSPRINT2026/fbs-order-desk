import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getViewer } from "@/lib/supabase/server";
import { aiState } from "@/lib/ai/claude";
import { morningOrders } from "@/lib/ai/morningOrders";
import { watched } from "@/lib/jobRunner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// The morning run (lib/ai/morningOrders.ts): portal requests for the order trainings set to "make them by themselves"
// are made at 6 AM shop time on weekdays. Vercel Cron (vercel.json) calls it every 15 minutes around then, in UTC, so it
// works out the shop's own hour and only runs from 6:00 to 7:59 (summer or winter time); each call makes what fits.
async function runGET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const now = new Date();
  const hr = +now.toLocaleTimeString("en-GB", { timeZone: "America/Chicago", hour12: false }).slice(0, 2);
  const wd = now.toLocaleDateString("en-US", { timeZone: "America/Chicago", weekday: "short" });
  if (hr < 6 || hr > 7 || wd === "Sat" || wd === "Sun") return NextResponse.json({ ok: true, waiting: `${wd} ${hr}:00 shop time` });
  const admin = createAdminClient();
  const st = await aiState(admin);
  if (!st.ready) return NextResponse.json({ ok: false, error: st.reason });
  return NextResponse.json({ ok: true, ...(await morningOrders(admin, Date.now() + 290_000)) });
}

// "Run it now" (Settings → Order training, on a training set to make them by itself): staff only, any time
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v.user || !v.isStaff) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const st = await aiState(admin);
  if (!st.ready) return NextResponse.json({ ok: false, error: st.reason });
  const only = Array.isArray(b.only) ? b.only.map(String).slice(0, 50) : undefined;
  return NextResponse.json({ ok: true, ...(await morningOrders(admin, Date.now() + 290_000, { only, by: String(v.email || "") })) });
}

/** written down as it runs, and checked every 15 minutes (lib/jobRunner.ts) */
export const GET = watched("morning-orders", runGET);

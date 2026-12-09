import { NextResponse } from "next/server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { inspectManifestMail } from "@/lib/manifestMail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Staff only: what supplier emails are in the shipping mailbox and what's in each manifest file (nothing imported). */
export async function GET(req: Request) {
  const v = await getViewer();
  if (!v.user || !v.isStaff) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const days = Math.min(30, Math.max(1, +(new URL(req.url).searchParams.get("days") || 7)));
  try { return NextResponse.json(await inspectManifestMail(createAdminClient(), days)); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 }); }
}

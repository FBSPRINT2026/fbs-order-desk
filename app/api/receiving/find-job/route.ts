import { NextResponse } from "next/server";
import { getViewer } from "@/lib/supabase/server";
import { viewerPerms } from "@/lib/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { findJobs, markFindJob } from "@/lib/findJob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Find a job (Goods & Receiving): staff with the Goods & Receiving permission. */
async function who() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) return null;
  if (!(await viewerPerms(v.supabase, v.email, v.role)).receiving) return null;
  const { data } = await v.supabase.from("staff").select("name").eq("email", v.email).maybeSingle();
  return { ...v, name: ((data?.name as string) || v.email.split("@")[0]) };
}

/** the jobs and where their goods most likely are (?q= search, ?refresh=<order id> or all) */
export async function GET(req: Request) {
  if (!(await who())) return NextResponse.json({ error: "Goods & Receiving only." }, { status: 403 });
  const sp = new URL(req.url).searchParams;
  try { return NextResponse.json(await findJobs(createAdminClient(), { q: sp.get("q") || "", refresh: sp.get("refresh") || "" })); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 }); }
}

/** mark a job: found (here), missing (a to-do for Amanda), clear */
export async function POST(req: Request) {
  const v = await who();
  if (!v) return NextResponse.json({ error: "Goods & Receiving only." }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  if (!b.order || !["found", "missing", "clear"].includes(b.what)) return NextResponse.json({ error: "Pick a job and what to mark." }, { status: 400 });
  try { await markFindJob(createAdminClient(), String(b.order), b.what, v.name, String(b.note || "").slice(0, 300)); return NextResponse.json({ ok: true }); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 }); }
}

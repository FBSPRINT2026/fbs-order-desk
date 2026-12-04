import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getViewer } from "@/lib/supabase/server";
import { checkJobs, watched } from "@/lib/jobRunner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** every background job checked (lib/jobRunner.ts): the database's timer every 15 minutes, or staff from Settings → Background jobs */
async function runGET(req: Request) {
  const admin = createAdminClient();
  const tok = req.headers.get("x-sync-token");
  const { data: s } = tok ? await admin.from("printavo_sync").select("token").eq("id", 1).single() : { data: null };
  let ok = !!(s?.token && tok === s.token);
  if (!ok) { const v = await getViewer().catch(() => null); ok = !!(v?.user && v.isStaff); }
  if (!ok) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const jobs = await checkJobs(admin);
  const bad = jobs.filter((j) => j.state !== "ok");
  return NextResponse.json({ ok: true, checked: jobs.length, notOk: bad });
}

export const GET = watched("job-health", runGET);

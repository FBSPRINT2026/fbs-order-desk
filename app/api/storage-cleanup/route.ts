import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getViewer } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Old mockup pictures nothing uses any more, deleted from storage (Dec 3 2026, Nick: "yes you can delete old files you
 * recommended"; the redraw loop left ~145 GB and Supabase's storage went over its 110 GB). What's kept is decided by the
 * database (storage_leftovers, migration 356): every picture an order's groups, a live, proof or starred mockup, or a proof
 * names stays. Owner only. GET counts what's left; POST deletes up to 2,000 and says how many are left.
 */
async function owner() { const v = await getViewer(); return !!(v.user && v.isStaff && v.role === "owner"); }

export async function GET() {
  if (!(await owner())) return NextResponse.json({ error: "Owner only." }, { status: 401 });
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("storage_leftovers", { lim: 1_000_000 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const list = (data || []) as { name: string; sz: number }[];
  return NextResponse.json({ ok: true, files: list.length, bytes: list.reduce((a, x) => a + Number(x.sz || 0), 0) });
}

export async function POST() {
  if (!(await owner())) return NextResponse.json({ error: "Owner only." }, { status: 401 });
  const admin = createAdminClient();
  const t0 = Date.now();
  let files = 0, bytes = 0;
  while (Date.now() - t0 < 200_000) {
    const { data, error } = await admin.rpc("storage_leftovers", { lim: 1000 });
    if (error) return NextResponse.json({ error: error.message, files, bytes }, { status: 500 });
    const list = (data || []) as { name: string; sz: number }[];
    if (!list.length) break;
    const r = await admin.storage.from("proofs").remove(list.map((x) => x.name));
    if (r.error) return NextResponse.json({ error: r.error.message, files, bytes }, { status: 500 });
    files += list.length; bytes += list.reduce((a, x) => a + Number(x.sz || 0), 0);
    if (list.length < 1000) break;
  }
  return NextResponse.json({ ok: true, files, bytes });
}

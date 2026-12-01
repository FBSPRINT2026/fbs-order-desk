import { NextResponse } from "next/server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readLabelPages } from "@/lib/labelRead";

export const dynamic = "force-dynamic";
export const maxDuration = 60;


/**
 * A label the customer sent, read (Nick, Dec 1 2026: "I uploaded the labels, but it doesn't do anything"): each page of
 * the PDF is one label (a reseller often sends every box's label in one file), with the tracking number printed on it.
 * POST { path } (a file in the proofs bucket) → { pages: [{ tracking, carrier }] }; a picture is one label, unread.
 */
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v.user || !v.isStaff) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const { path } = (await req.json().catch(() => ({}))) as { path?: string };
  if (!path || !path.startsWith("shipping/")) return NextResponse.json({ error: "No label." }, { status: 400 });
  const admin = createAdminClient();
  const { data: f } = await admin.storage.from("proofs").download(path);
  if (!f) return NextResponse.json({ error: "Couldn't open the label." }, { status: 404 });
  const buf = new Uint8Array(await f.arrayBuffer());
  return NextResponse.json({ pages: await readLabelPages(buf, path, f.type, admin) });
}

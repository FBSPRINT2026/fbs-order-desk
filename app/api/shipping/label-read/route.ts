import { NextResponse } from "next/server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { trackingInText } from "@/lib/shipping";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Doc = { numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str?: string }[] }> }> };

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
  if (!(f.type === "application/pdf" || /\.pdf$/i.test(path) || (buf[0] === 0x25 && buf[1] === 0x50))) return NextResponse.json({ pages: [{ tracking: "", carrier: "" }] });
  try {
    const w = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
    (globalThis as unknown as { pdfjsWorker?: unknown }).pdfjsWorker = w;
    const m = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as unknown as { getDocument: (o: Record<string, unknown>) => { promise: Promise<Doc> } };
    const doc = await m.getDocument({ data: buf, isEvalSupported: false, useSystemFonts: false, disableFontFace: true }).promise;
    const pages: { tracking: string; carrier: string }[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 60); n++) {
      const t = (await (await doc.getPage(n)).getTextContent()).items.map((x) => x.str || "").join(" ");
      pages.push(trackingInText(t));
    }
    return NextResponse.json({ pages: pages.length ? pages : [{ tracking: "", carrier: "" }] });
  } catch { return NextResponse.json({ pages: [{ tracking: "", carrier: "" }] }); }
}

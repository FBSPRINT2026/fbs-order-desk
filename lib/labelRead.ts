import "server-only";
import { trackingInText } from "@/lib/shipping";

type Doc = { numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str?: string }[] }> }> };

/**
 * A label file the customer sent, read on the server: each page of a PDF is one box's label (a reseller often sends every
 * box's label in one file), with the tracking printed on it; a picture is one label, unread (Dec 1 2026).
 */
export async function readLabelPages(buf: Uint8Array, name = "", type = ""): Promise<{ tracking: string; carrier: string }[]> {
  const pdf = type === "application/pdf" || /\.pdf$/i.test(name) || (buf[0] === 0x25 && buf[1] === 0x50);
  if (!pdf) return [{ tracking: "", carrier: "" }];
  try {
    const w = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
    (globalThis as unknown as { pdfjsWorker?: unknown }).pdfjsWorker = w;
    const m = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as unknown as { getDocument: (o: Record<string, unknown>) => { promise: Promise<Doc> } };
    const doc = await m.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: false, disableFontFace: true }).promise;
    const pages: { tracking: string; carrier: string }[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 60); n++) pages.push(trackingInText((await (await doc.getPage(n)).getTextContent()).items.map((x) => x.str || "").join(" ")));
    return pages.length ? pages : [{ tracking: "", carrier: "" }];
  } catch { return [{ tracking: "", carrier: "" }]; }
}

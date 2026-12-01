import "server-only";
import { trackingInText } from "@/lib/shipping";
import type { SupabaseClient } from "@supabase/supabase-js";

type Doc = { numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str?: string }[] }> }> };

/**
 * A label file the customer sent, read on the server: each page of a PDF is one box's label (a reseller often sends every
 * box's label in one file), with the tracking printed on it; a picture is one label, unread (Dec 1 2026).
 */
export async function readLabelPages(buf: Uint8Array, name = "", type = "", admin?: SupabaseClient): Promise<{ tracking: string; carrier: string }[]> {
  const pages = await textPages(buf, name, type);
  // a label that's only a picture (most resellers' PDFs, a scan, a photo): AI reads the tracking off it (Dec 1 2026,
  // Nick: "by default, just read the tracking off the labels"; #50258's three PDFs had no words in them)
  if (admin && pages.some((p) => !p.tracking)) {
    const seen = await aiRead(admin, buf, name, type, pages.length).catch(() => null);
    if (seen) return pages.map((p, i) => (p.tracking ? p : seen[i]?.tracking ? seen[i] : p));
  }
  return pages;
}

async function aiRead(admin: SupabaseClient, buf: Uint8Array, name: string, type: string, n: number): Promise<{ tracking: string; carrier: string }[] | null> {
  const { aiState, askClaude } = await import("@/lib/ai/claude");
  const ai = await aiState(admin);
  if (!ai.ready) return null;
  const pdf = isPdf(buf, name, type), b64 = Buffer.from(buf).toString("base64");
  const img = /png/i.test(type) || /\.png$/i.test(name) ? "image/png" : /gif/i.test(type) ? "image/gif" : /webp/i.test(type) ? "image/webp" : "image/jpeg";
  const r = await askClaude<{ labels: { tracking: string; carrier: string }[] }>({
    task: "supplied_label_tracking", model: ai.settings.assistant.ai.fastModel || ai.settings.assistant.ai.model, maxTokens: 400, admin, ctx: { by: "supplied labels" }, timeoutMs: 40_000,
    ...(pdf ? { documents: [{ data: b64 }] } : { images: [{ media_type: img as "image/png", data: b64 }] }),
    tool: { name: "labels", description: "The tracking number printed on each shipping label, in page order.", input_schema: { type: "object", required: ["labels"], properties: { labels: { type: "array", items: { type: "object", required: ["tracking", "carrier"], properties: {
      tracking: { type: "string", description: "The tracking number exactly as printed, no spaces (UPS 1Z…, FedEx 12/15/20/22 digits, USPS 20–22 digits). Empty when there is none on this page." },
      carrier: { type: "string", description: "UPS, FedEx, USPS, DHL… or empty." } } } } } } },
    system: "Read shipping labels a customer sent to be printed and stuck on boxes. One entry per page (or the one picture). Copy the tracking number exactly; never invent one.",
    prompt: `${n} page${n === 1 ? "" : "s"}. The tracking number on each.`,
  });
  const ls = r.ok ? r.data?.labels : null;
  return Array.isArray(ls) ? ls.map((l) => ({ tracking: String(l.tracking || "").replace(/\s+/g, "").toUpperCase().slice(0, 40), carrier: String(l.carrier || "").slice(0, 20) })) : null;
}

const isPdf = (buf: Uint8Array, name: string, type: string) => type === "application/pdf" || /\.pdf$/i.test(name) || (buf[0] === 0x25 && buf[1] === 0x50);

async function textPages(buf: Uint8Array, name: string, type: string): Promise<{ tracking: string; carrier: string }[]> {
  if (!isPdf(buf, name, type)) return [{ tracking: "", carrier: "" }];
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

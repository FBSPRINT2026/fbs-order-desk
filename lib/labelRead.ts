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

/** a UPS tracking number's check digit (the last of its 18) is right: an AI misread almost never passes */
export function upsOk(t: string) {
  const s = t.toUpperCase(); if (!/^1Z[0-9A-Z]{16}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i++) { const c = s[2 + i], v = /\d/.test(c) ? +c : (c.charCodeAt(0) - 63) % 10; sum += i % 2 ? v * 2 : v; }
  return (10 - (sum % 10)) % 10 === +s[17];
}
const looksRight = (t: string) => !t || (/^1Z/i.test(t) ? upsOk(t) : /^\d{12}$|^\d{15}$|^\d{20,22}$/.test(t));

async function aiRead(admin: SupabaseClient, buf: Uint8Array, name: string, type: string, n: number): Promise<{ tracking: string; carrier: string }[] | null> {
  // the fast model first; a number that fails its check (UPS's check digit, the right length) is read again by the main one
  const first = await aiReadWith(admin, buf, name, type, n, false);
  if (first && first.every((l) => looksRight(l.tracking))) return first;
  const second = await aiReadWith(admin, buf, name, type, n, true);
  if (!second) return first?.map((l) => (looksRight(l.tracking) ? l : { tracking: "", carrier: l.carrier })) || null;
  return second.map((l, i) => (looksRight(l.tracking) ? l : first && first[i] && looksRight(first[i].tracking) ? first[i] : { tracking: "", carrier: l.carrier }));
}

async function aiReadWith(admin: SupabaseClient, buf: Uint8Array, name: string, type: string, n: number, careful: boolean): Promise<{ tracking: string; carrier: string }[] | null> {
  const { aiState, askClaude } = await import("@/lib/ai/claude");
  const ai = await aiState(admin);
  if (!ai.ready) return null;
  const pdf = isPdf(buf, name, type), b64 = Buffer.from(buf).toString("base64");
  const img = /png/i.test(type) || /\.png$/i.test(name) ? "image/png" : /gif/i.test(type) ? "image/gif" : /webp/i.test(type) ? "image/webp" : "image/jpeg";
  const r = await askClaude<{ labels: { tracking: string; carrier: string }[] }>({
    task: "supplied_label_tracking", model: careful ? ai.settings.assistant.ai.model : ai.settings.assistant.ai.fastModel || ai.settings.assistant.ai.model, maxTokens: 400, admin, ctx: { by: "supplied labels" }, timeoutMs: 40_000,
    ...(pdf ? { documents: [{ data: b64 }] } : { images: [{ media_type: img as "image/png", data: b64 }] }),
    tool: { name: "labels", description: "The tracking number printed on each shipping label, in page order.", input_schema: { type: "object", required: ["labels"], properties: { labels: { type: "array", items: { type: "object", required: ["tracking", "carrier"], properties: {
      tracking: { type: "string", description: "The tracking number exactly as printed in the words beside \"TRACKING #\", WITH its spaces, character by character (UPS: 1Z + 16, written like \"1Z 2AT 971 03 2793 2383\"; FedEx 12/15/20/22 digits; USPS 20–22). Never add or drop a character. Empty when there is none." },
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

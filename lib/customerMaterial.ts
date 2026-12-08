import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { imageTypeOf } from "@/lib/ai/claude";
import { orderOrigin } from "@/lib/orderOrigin";
import type { Group } from "@/lib/pricing";

/**
 * What the customer sent for an order, for the AI checks that compare against it (the Send check, lib/proofCheck.ts; the
 * first-shirt check when no proof was sent, lib/firstShirt.ts): their words (email, portal order, ClickUp job, texts:
 * lib/orderOrigin.ts), and their pictures and PDFs (the art, their mockup, their PO or order sheet). Supplier paperwork,
 * our films, gang sheets and old mockups are left out: they aren't the customer's.
 */
type Pic = { media_type: "image/jpeg" | "image/png" | "image/gif" | "image/webp"; data: string; label: string };
type Doc = { data: string; label: string };
const THEIRS = new Set(["customer_mockup", "order_sheet", "art", "print_art", "placement"]);
const NOT_THEIRS = new Set(["supplier_order", "gang_sheet", "film", "old_mockup", "barcodes", "embroidery"]);

async function fetchFile(admin: SupabaseClient, path: string): Promise<Uint8Array | null> {
  const { data } = await admin.storage.from("proofs").download(path);
  return data ? new Uint8Array(await data.arrayBuffer()) : null;
}

export async function customerMaterial(admin: SupabaseClient, orderId: string, number: number, o: { maxPics?: number; maxDocs?: number } = {}) {
  const maxPics = o.maxPics ?? 4, maxDocs = o.maxDocs ?? 2;
  const [items, { data: af }] = await Promise.all([
    orderOrigin(admin, orderId, number).catch(() => []),
    admin.from("art_files").select("name, file_path, file_type, category, guess, note").eq("order_id", orderId).order("created_at").limit(60),
  ]);
  const text = items.map((it) => [`[${it.label}${it.who ? ` from ${it.who}` : ""}${it.at ? `, ${it.at.slice(0, 10)}` : ""}]`, it.subject ? `Subject: ${it.subject}` : "", it.text,
    ...it.notes.map((n) => `${n.who}: ${n.text}`), it.files.length ? `Files: ${it.files.map((f) => f.name).join(", ")}` : ""].filter(Boolean).join("\n")).join("\n\n").slice(0, 9000);
  // their files: the origin's attachments, then the order's files sorted as theirs
  const paths: { path: string; name: string }[] = [];
  for (const it of items) for (const f of it.files) { const p = new URLSearchParams(f.href.split("?")[1] || "").get("p"); if (p) paths.push({ path: p, name: f.name }); }
  for (const f of (af || []) as { name: string; file_path: string; category: string | null; guess: string | null }[]) {
    const k = f.category || f.guess || "";
    if (NOT_THEIRS.has(k) || (k && !THEIRS.has(k) && k !== "?")) continue;
    if (!paths.some((x) => x.path === f.file_path)) paths.push({ path: f.file_path, name: f.name });
  }
  const pics: Pic[] = [], docs: Doc[] = [], names: string[] = [];
  for (const f of paths) {
    if (pics.length >= maxPics && docs.length >= maxDocs) break;
    const isPdf = /\.pdf$/i.test(f.name) || /\.pdf$/i.test(f.path), isPic = /\.(png|jpe?g|webp|gif)$/i.test(f.name) || /\.(png|jpe?g|webp|gif)$/i.test(f.path);
    if ((!isPdf || docs.length >= maxDocs) && (!isPic || pics.length >= maxPics)) { if (!isPdf && !isPic) names.push(f.name); continue; }
    const b = await fetchFile(admin, f.path).catch(() => null);
    if (!b || b.length > 4_500_000) continue;
    if (isPdf && b[0] === 0x25 && b[1] === 0x50) docs.push({ data: Buffer.from(b).toString("base64"), label: `The customer's file "${f.name}":` });
    else { const t = imageTypeOf(b); if (t) pics.push({ media_type: t, data: Buffer.from(b).toString("base64"), label: `The customer's file "${f.name}":` }); }
  }
  return { text, pics, docs, otherFiles: names.slice(0, 12), any: !!(text.trim() || pics.length || docs.length) };
}

/** the order as we entered it, in words: each group's shirts and sizes, and each print */
export function orderSpec(groups: Group[]): string {
  return groups.map((g, i) => {
    const lines = (g.lines || []).map((l) => { const sz = Object.entries(l.sizes || {}).filter(([, v]) => +(v || 0) > 0).map(([k, v]) => `${k} ${v}`).join(", "); const names = (l.persList || []).map((x) => `${x.text}${x.size ? ` (${x.size})` : ""}`).filter(Boolean);
      return `  - ${[l.style, l.garment, l.color].filter(Boolean).join(" ")}${sz ? `: ${sz}` : ""}${names.length ? `\n    Names on these: ${names.join("; ")}` : ""}`; });
    const prints = (g.imprints || []).map((im) => `  - Print: ${im.location}, ${im.size || "size not set"}, ${im.method || "screen"}, ${im.colors || "?"} color(s): ${im.inks || "inks not named"}${im.notes ? `. Notes: ${im.notes}` : ""}`);
    return [`${g.name || `Group ${i + 1}`}:`, ...lines, ...prints].join("\n");
  }).join("\n");
}

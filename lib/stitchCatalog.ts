import { createHash } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { download, dropboxFolderPage } from "@/lib/dropbox";
import { readDst } from "@/lib/dst";
import { readEmb } from "@/lib/embFile";
import { readAll } from "@/lib/readAll";

/**
 * The DST Finder's catalog (Nick, Dec 3 2026: "find all the .dsts, .embs, and .pdfs… catalog those… sorted by known
 * customer… the Printavo file would supersede probably the other ones"). Every stitch file we have, from
 *  - Dropbox: the whole FBS Embroidery Folder (Documents, assorted, printable files, old embroidery…),
 *  - Printavo: the files kept from its jobs (archived_orders, named through printavo_file_names),
 *  - the portal: the stitch files on our logos (designs.specs.embroidery.files),
 *  - email: DSTs and EMBs that came in on mail (the digitizer's, Amanda's), as saved on the activity,
 * one row per place (stitch_files), the same bytes found twice kept once (the others listed under `places`), each read for
 * what it sews and given the customer its folder or job names (else a guess from the folder).
 * Pictures, what the AI sees in them, and grouping into logos come after (lib/stitchFinder.ts).
 */

export type StitchExt = "dst" | "emb" | "pdf";
const EXT = /\.(dst|emb|pdf)$/i;

/** the name a file's versions share: "GISD_ER_v4.DST", "GISD ER (1).dst", "GISD-ER-final.EMB" → "gisd er" */
export function stemOf(name: string): string {
  return name.replace(EXT, "").toLowerCase()
    .replace(/\(\d+\)/g, " ")
    .replace(/[_\-.]+/g, " ")
    .replace(/\b(v|ver|version|rev|r)\s*\d+\b/g, " ")
    .replace(/\b(final|update|updated|new|old|copy|edit|edited|revised|dst|emb|pdf|sewout|sew out|proof|approved)\b/g, " ")
    .replace(/\s\d{1,2}$/g, " ")
    .replace(/\s+/g, " ").trim();
}

const norm = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/\b(inc|llc|co|company|corp|the|group|promos?|promotions?)\b/g, "").replace(/[^a-z0-9]/g, "");
/** folder names that say nothing about who it's for */
const NOISE = /^(fbs embroidery folder|documents|old embroidery|embroidery|assorted|printable files?|printables?|new files?|files?|dst|emb|pdf|final|__macosx|archive|misc|done|to do|digitized|logos?|hats?|caps?|shirts?|polos?|\d{4,}|[a-z]{1,2})$/i;

type Cust = { id: string; key: string; name: string };
/** who a file is for, from its folder names: the first one that's one of our customers (a reseller's end client stays in
 *  the guess beside it: "Cedar Promo · Mei"), else the first folder that isn't a generic one, as a guess */
export async function customerMatcher(admin: SupabaseClient) {
  const rows = await readAll<{ id: string; company: string | null; name: string | null }>((a, b) => admin.from("customers").select("id, company, name").order("id").range(a, b));
  const custs: Cust[] = [];
  for (const r of rows) for (const n of [r.company, r.name]) { const k = norm(n || ""); if (k.length >= 3) custs.push({ id: r.id, key: k, name: (r.company || r.name || "").trim() }); }
  const find = (seg: string) => {
    const k = norm(seg); if (k.length < 3) return null;
    return custs.find((c) => c.key === k) || (k.length >= 5 ? custs.find((c) => c.key.startsWith(k) || (c.key.length >= 5 && k.startsWith(c.key))) : null) || null;
  };
  return (segs: string[]): { customer_id: string | null; guess: string } => {
    const useful = segs.filter((s) => !NOISE.test(s.trim()));
    let hit: Cust | null = null, at = -1;
    useful.forEach((s, i) => { if (!hit) { const c = find(s); if (c) { hit = c; at = i; } } });
    const after = at >= 0 ? useful.slice(at + 1, at + 2) : [];
    const guess = hit ? [(hit as Cust).name, ...after].join(" · ") : useful.slice(0, 2).join(" · ");
    return { customer_id: hit ? (hit as Cust).id : null, guess };
  };
}

type Row = { source: string; ref: string; path: string; name: string; ext: StitchExt; stem: string; folder: string; size: number | null; modified: string | null; customer_id: string | null; customer_guess: string; job: string };
async function upsert(admin: SupabaseClient, rows: Row[]) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await admin.from("stitch_files").upsert(rows.slice(i, i + 500), { onConflict: "source,ref", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  return rows.length;
}
const extOf = (n: string) => (n.match(EXT)?.[1] || "").toLowerCase() as StitchExt;

type ScanState = { dropboxDone?: boolean; printavoAt?: string; portalAt?: string; emailAt?: string; counts?: Record<string, number> };
async function state(admin: SupabaseClient): Promise<{ cursor: string | null; root: string; state: ScanState }> {
  const { data } = await admin.from("stitch_scan").select("cursor, root, state").eq("id", 1).single();
  return { cursor: (data?.cursor as string) || null, root: (data?.root as string) || "/FBS Embroidery Folder", state: (data?.state as ScanState) || {} };
}
async function saveState(admin: SupabaseClient, patch: { cursor?: string | null; state?: ScanState }) {
  await admin.from("stitch_scan").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", 1);
}

/** the FBS Embroidery Folder, a page of 2,000 at a time (its cursor kept, so later runs only see what changed) */
export async function scanDropbox(admin: SupabaseClient, deadline: number) {
  const st = await state(admin);
  const who = await customerMatcher(admin);
  let cursor = st.cursor, added = 0, pages = 0;
  for (;;) {
    if (pages && Date.now() > deadline) break; // at least one page each round
    const p = await dropboxFolderPage(admin, st.root, cursor);
    pages++;
    const rows: Row[] = [];
    for (const e of p.entries) {
      if (e[".tag"] !== "file" || !e.path_display || !EXT.test(e.path_display) || /\/__MACOSX\//i.test(e.path_display) || /\/\._/.test(e.path_display)) continue;
      const parts = e.path_display.split("/").filter(Boolean), name = parts.pop() || "";
      const c = who(parts.slice(1));
      rows.push({ source: "dropbox", ref: e.id || e.path_display, path: e.path_display, name, ext: extOf(name), stem: stemOf(name), folder: parts.join("/"), size: e.size ?? null, modified: e.server_modified || null, customer_id: c.customer_id, customer_guess: c.guess, job: "" });
    }
    added += await upsert(admin, rows);
    cursor = p.cursor;
    if (!p.has_more) { await saveState(admin, { cursor, state: { ...st.state, dropboxDone: true } }); return { added, pages, done: true }; }
    await saveState(admin, { cursor });
  }
  return { added, pages, done: false };
}

/** the stitch files kept from Printavo jobs: the ones that were sewn (Nick: "the Printavo file would supersede") */
export async function scanPrintavo(admin: SupabaseClient) {
  // read in pages: the database answers 1,000 rows at most (the first run stopped at exactly 1,000 of 2,022)
  type PF = { order_id: string; visual_id: string; customer_id: string | null; order_date: string | null; path: string; filename: string; size: number | null };
  const list = await readAll<PF>((a, b) => admin.rpc("stitch_printavo_files").order("path").range(a, b));
  const ids = [...new Set(list.map((x) => x.customer_id).filter(Boolean) as string[])];
  const names = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 300) { const { data: cs } = await admin.from("customers").select("id, company, name").in("id", ids.slice(i, i + 300)); for (const c of (cs || []) as { id: string; company: string | null; name: string | null }[]) names.set(c.id, (c.company || c.name || "").trim()); }
  return upsert(admin, list.map((x) => ({ source: "printavo", ref: x.path, path: `Printavo #${x.visual_id} · ${x.filename}`, name: x.filename, ext: extOf(x.filename), stem: stemOf(x.filename), folder: `Printavo #${x.visual_id}`, size: x.size ?? null, modified: x.order_date ? `${x.order_date}T12:00:00Z` : null, customer_id: x.customer_id, customer_guess: x.customer_id ? names.get(x.customer_id) || "" : "", job: `#${x.visual_id}` })));
}

/** the stitch files already on the portal's logos */
export async function scanPortal(admin: SupabaseClient) {
  const ds = await readAll<{ id: string; number: number; name: string; customer_id: string | null; specs: { embroidery?: { files?: { name?: string; path?: string; at?: string; size?: number }[] } } | null }>((a, b) => admin.from("designs").select("id, number, name, customer_id, specs").not("specs->embroidery->files", "is", null).order("id").range(a, b));
  const rows: Row[] = [];
  for (const d of ds) for (const f of d.specs?.embroidery?.files || []) {
    if (!f.path || !f.name || !EXT.test(f.name)) continue;
    rows.push({ source: "portal", ref: f.path, path: `Logo D-${d.number} ${d.name} · ${f.name}`, name: f.name, ext: extOf(f.name), stem: stemOf(f.name), folder: `D-${d.number}`, size: f.size ?? null, modified: f.at || null, customer_id: d.customer_id, customer_guess: "", job: `D-${d.number}` });
  }
  return upsert(admin, rows);
}

/** DSTs and EMBs that came in on email (and a PDF beside one with its name: the digitizer's visual) */
export async function scanEmail(admin: SupabaseClient) {
  const acts = await readAll<{ id: string; customer_id: string | null; occurred_at: string; from_email: string | null; subject: string | null; meta: { attachments?: { name?: string; path?: string; size?: number }[] } | null }>((a, b) => admin.from("activities").select("id, customer_id, occurred_at, from_email, subject, meta").ilike("meta->>attachments", "%.dst%").order("id").range(a, b)).catch(() => []);
  const more = await readAll<{ id: string; customer_id: string | null; occurred_at: string; from_email: string | null; subject: string | null; meta: { attachments?: { name?: string; path?: string; size?: number }[] } | null }>((a, b) => admin.from("activities").select("id, customer_id, occurred_at, from_email, subject, meta").ilike("meta->>attachments", "%.emb%").order("id").range(a, b)).catch(() => []);
  const seen = new Set<string>(), rows: Row[] = [];
  for (const a of [...acts, ...more]) {
    if (seen.has(a.id)) continue; seen.add(a.id);
    const atts = Array.isArray(a.meta?.attachments) ? a.meta!.attachments! : [];
    const stitchStems = new Set(atts.filter((f) => /\.(dst|emb)$/i.test(f.name || "")).map((f) => stemOf(f.name || "")));
    for (const f of atts) {
      if (!f.path || !f.name || !EXT.test(f.name)) continue;
      if (/\.pdf$/i.test(f.name) && !stitchStems.has(stemOf(f.name))) continue;
      rows.push({ source: "email", ref: f.path, path: `Email from ${a.from_email || "?"} · ${(a.subject || "").slice(0, 80)} · ${f.name}`, name: f.name, ext: extOf(f.name), stem: stemOf(f.name), folder: `Email ${a.from_email || ""}`, size: f.size ?? null, modified: a.occurred_at, customer_id: a.customer_id, customer_guess: "", job: "" });
    }
  }
  return upsert(admin, rows);
}

/** read files not read yet: their bytes (the same bytes found before = a copy, listed on the first), and what they sew */
export async function readRound(admin: SupabaseClient, deadline: number, limit = 120) {
  const { data } = await admin.from("stitch_files").select("id, source, ref, path, name, ext, size").eq("status", "new").order("ext").limit(limit);
  let read = 0, copies = 0, errors = 0;
  type F = { id: string; source: string; ref: string; path: string; name: string; ext: StitchExt; size: number | null };
  const list = (data || []) as F[];
  const fetchOne = async (f: F): Promise<ArrayBuffer> => f.source === "dropbox" ? (await download(admin, f.ref, Math.max(5_000, Math.min(60_000, deadline - Date.now())))).buf
    : await (async () => { const { data: b, error } = await admin.storage.from("proofs").download(f.ref); if (error || !b) throw new Error(error?.message || "Not in storage"); return b.arrayBuffer(); })();
  const fail = async (f: F, e: unknown) => { errors++; await admin.from("stitch_files").update({ status: "error", error: (e instanceof Error ? e.message : String(e)).slice(0, 300), updated_at: new Date().toISOString() }).eq("id", f.id); };
  // 8 downloads at a time (one at a time read ~11 files a round, Dec 3 2026); what's done with each is one after another,
  // so two copies of the same file in one batch are still found as copies
  for (let i = 0; i < list.length; i += 8) {
    if (Date.now() > deadline) break;
    const batch = list.slice(i, i + 8);
    const got = await Promise.all(batch.map(async (f) => {
      if ((f.size || 0) > 40_000_000) return { f, err: new Error("Too big to read") };
      try { return { f, buf: await fetchOne(f) }; } catch (e) { return { f, err: e }; }
    }));
    for (const g of got) {
      const f = g.f;
      if (!("buf" in g) || !g.buf) { await fail(f, (g as { err: unknown }).err); continue; }
      const buf = g.buf;
      try {
        const hash = createHash("sha256").update(Buffer.from(buf)).digest("hex");
        const { data: first } = await admin.from("stitch_files").select("id, places").eq("hash", hash).is("dupe_of", null).neq("id", f.id).limit(1).maybeSingle();
        const now = new Date().toISOString();
        if (first) {
          const places = [...((first.places as unknown[]) || []), { source: f.source, path: f.path, ref: f.ref }];
          await admin.from("stitch_files").update({ places, updated_at: now }).eq("id", first.id);
          await admin.from("stitch_files").update({ hash, dupe_of: first.id, status: "read", size: buf.byteLength, updated_at: now }).eq("id", f.id);
          copies++; continue;
        }
        let info: Record<string, unknown> | null = null, pic_path: string | null = null, pic_from: string | null = null;
        if (f.ext === "dst") {
          const d = readDst(buf);
          info = { stitches: d.stitches, colors: d.colors, stops: d.changes, wIn: Math.round(d.wIn * 100) / 100, hIn: Math.round(d.hIn * 100) / 100, title: (d.header?.LA || d.name || "").trim() };
        } else if (f.ext === "emb") {
          const e = await readEmb(buf);
          info = { stitches: e.stitches, colors: e.colors, stops: e.stops, wIn: Math.round(e.wIn * 100) / 100, hIn: Math.round(e.hIn * 100) / 100, title: e.title, threads: (e.ws?.threads || []).map((t) => ({ n: t.needle, name: t.name, code: t.code, chart: t.chart })) };
          if (e.preview?.length) {
            const p = `stitch/${f.id}.jpg`;
            const up = await admin.storage.from("proofs").upload(p, e.preview, { contentType: "image/jpeg", upsert: true });
            if (!up.error) { pic_path = p; pic_from = "emb"; }
          }
        }
        // a file's own text can hold characters the database won't store (a DST's title padded with NUL bytes, Dec 4 2026
        // "Tripple C- DST.dst"): they're taken out, and a save that's still refused marks the file, never leaves it "new"
        // (the refused save was counted as read, so every round read the same two files over and over until its time ran out)
        const clean = (v: unknown): unknown => typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim()
          : Array.isArray(v) ? v.map(clean) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)])) : v;
        const { error: saveErr } = await admin.from("stitch_files").update({ hash, info: clean(info), pic_path, pic_from, size: buf.byteLength, status: "read", error: null, updated_at: now }).eq("id", f.id);
        if (saveErr) throw new Error(`Couldn't save what was read: ${saveErr.message}`);
        read++;
      } catch (e) { await fail(f, e); }
    }
  }
  return { read, copies, errors };
}

/** one round of the catalog: the Dropbox folder until it's all listed, the other places once a day, then reading */
export async function catalogRound(admin: SupabaseClient, ms = 240_000) {
  const deadline = Date.now() + ms;
  const out: Record<string, unknown> = {};
  // listing gets half the round at most (a round by hand is under a minute; the 60s held back for reading once left it none)
  out.dropbox = await scanDropbox(admin, deadline - Math.min(60_000, ms / 2));
  const day = new Date().toISOString().slice(0, 10), s2 = { ...(await state(admin)).state };
  if (s2.printavoAt !== day) { out.printavo = await scanPrintavo(admin); s2.printavoAt = day; }
  if (s2.portalAt !== day) { out.portal = await scanPortal(admin); s2.portalAt = day; }
  if (s2.emailAt !== day) { out.email = await scanEmail(admin); s2.emailAt = day; }
  await saveState(admin, { state: s2 });
  const reads: { read: number; copies: number; errors: number; stuck?: number } = { read: 0, copies: 0, errors: 0 };
  const stopAt = deadline - Math.min(20_000, ms * 0.1);
  while (Date.now() < stopAt) {
    const { count: before } = await admin.from("stitch_files").select("id", { count: "exact", head: true }).eq("status", "new");
    const r = await readRound(admin, stopAt);
    reads.read += r.read; reads.copies += r.copies; reads.errors += r.errors;
    if (!r.read && !r.copies && !r.errors) break;
    // a pass that left as many files waiting as it found went nowhere: stop instead of reading them again until time runs out
    const { count: after } = await admin.from("stitch_files").select("id", { count: "exact", head: true }).eq("status", "new");
    if ((after ?? 0) >= (before ?? 0)) { reads.stuck = after ?? 0; break; }
  }
  out.reads = reads;
  return out;
}

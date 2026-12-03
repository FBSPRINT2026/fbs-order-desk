"use server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readAll } from "@/lib/readAll";
import { pictureSearch, groupLogos, type FinderHit, type LogoAi } from "@/lib/stitchFinder";

/** The DST Finder page (lib/stitchCatalog.ts, lib/stitchFinder.ts): the logos, one logo's files, and the picture search */
async function staff() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) throw new Error("Staff only.");
  return { by: String(v.email || "staff"), admin: createAdminClient() };
}
const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) });

export type FinderLogo = { id: string; name: string; customer: string; known: boolean; pic: string; dst: number; emb: number; pdf: number; sources: string[]; latest: string | null; sewn: boolean; ai: string };
export type FinderCounts = { logos: number; dst: number; emb: number; pdf: number; known: number; guessed: number; copies: number; waiting: number; pictured: number; described: number };

export async function finderLoad(): Promise<{ ok: true; logos: FinderLogo[]; counts: FinderCounts; customers: string[] } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const ls = await readAll<{ id: string; name: string; customer_id: string | null; customer_guess: string; pic_path: string | null; files: { dst?: number; emb?: number; pdf?: number; sources?: string[] }; latest: string | null; sewn: boolean; ai: LogoAi | null; ai_text: string }>((a, b) =>
      admin.from("stitch_logos").select("id, name, customer_id, customer_guess, pic_path, files, latest, sewn, ai, ai_text").order("id").range(a, b));
    const cids = [...new Set(ls.map((l) => l.customer_id).filter(Boolean) as string[])];
    const names = new Map<string, string>();
    for (let i = 0; i < cids.length; i += 300) { const { data } = await admin.from("customers").select("id, company, name").in("id", cids.slice(i, i + 300)); for (const c of (data || []) as { id: string; company: string | null; name: string | null }[]) names.set(c.id, (c.company || c.name || "").trim()); }
    const paths = ls.map((l) => l.pic_path).filter(Boolean) as string[];
    const urls = new Map<string, string>();
    for (let i = 0; i < paths.length; i += 500) {
      const { data } = await admin.storage.from("proofs").createSignedUrls(paths.slice(i, i + 500), 6 * 3600);
      (data || []).forEach((r, j) => { if (r?.signedUrl) urls.set(paths[i + j], r.signedUrl); });
    }
    const logos: FinderLogo[] = ls.map((l) => ({
      id: l.id, name: l.name, customer: (l.customer_id && names.get(l.customer_id)) || l.customer_guess || "Not known yet", known: !!l.customer_id,
      pic: (l.pic_path && urls.get(l.pic_path)) || "", dst: l.files?.dst || 0, emb: l.files?.emb || 0, pdf: l.files?.pdf || 0, sources: l.files?.sources || [],
      latest: l.latest, sewn: l.sewn, ai: l.ai_text || "",
    }));
    const cnt = async (q: (x: ReturnType<typeof admin.from>) => unknown) => { const { count } = await (q(admin.from("stitch_files")) as PromiseLike<{ count: number | null }>); return count || 0; };
    const base = (x: ReturnType<typeof admin.from>) => x.select("id", { count: "exact", head: true });
    const counts: FinderCounts = {
      logos: logos.length,
      dst: await cnt((x) => base(x).eq("ext", "dst").is("dupe_of", null)),
      emb: await cnt((x) => base(x).eq("ext", "emb").is("dupe_of", null)),
      pdf: await cnt((x) => base(x).eq("ext", "pdf").is("dupe_of", null)),
      known: logos.filter((l) => l.known).length, guessed: logos.filter((l) => !l.known && l.customer !== "Not known yet").length,
      copies: await cnt((x) => base(x).not("dupe_of", "is", null)),
      waiting: await cnt((x) => base(x).eq("status", "new")),
      pictured: logos.filter((l) => l.pic).length, described: ls.filter((l) => l.ai_text).length,
    };
    const customers = [...new Set(logos.map((l) => l.customer))].sort((a, b) => a.localeCompare(b));
    return { ok: true, logos, counts, customers };
  } catch (e) { return fail(e); }
}

export type FinderFile = { id: string; name: string; ext: string; source: string; path: string; job: string; modified: string | null; info: { stitches?: number; colors?: number; stops?: number; wIn?: number; hIn?: number; threads?: { n: number; name: string; code: string }[] } | null; pic: string; url: string; places: { source: string; path: string }[] };
export async function finderLogo(id: string): Promise<{ ok: true; files: FinderFile[] } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const { data } = await admin.from("stitch_files").select("id, name, ext, source, ref, path, job, modified, info, pic_path, places").eq("logo_id", id).is("dupe_of", null);
    const fs = (data || []) as { id: string; name: string; ext: string; source: string; ref: string; path: string; job: string; modified: string | null; info: FinderFile["info"]; pic_path: string | null; places: { source: string; path: string }[] }[];
    const sign = async (p: string | null) => (p ? (await admin.storage.from("proofs").createSignedUrl(p, 3600)).data?.signedUrl || "" : "");
    const { dropboxLinks } = await import("@/lib/dropbox");
    const dbx = await dropboxLinks(admin, fs.filter((f) => f.source === "dropbox").map((f) => f.ref)).catch(() => ({} as Record<string, string>));
    const files: FinderFile[] = await Promise.all(fs.map(async (f) => ({
      id: f.id, name: f.name, ext: f.ext, source: f.source, path: f.path, job: f.job, modified: f.modified, info: f.info, places: f.places || [],
      pic: await sign(f.pic_path), url: f.source === "dropbox" ? dbx[f.ref] || "" : await sign(f.ref),
    })));
    // the EMB first (the edit file), then the DSTs newest first (a Printavo job's file first among them: that's the one sewn), then the PDF
    const order = { emb: 0, dst: 1, pdf: 2 } as Record<string, number>;
    files.sort((a, b) => (order[a.ext] ?? 3) - (order[b.ext] ?? 3) || (a.source === "printavo" ? -1 : 0) - (b.source === "printavo" ? -1 : 0) || (b.modified || "").localeCompare(a.modified || ""));
    return { ok: true, files };
  } catch (e) { return fail(e); }
}

/** search by a picture (a photo, mockup or screenshot; cropped to the logo on the page) */
export async function finderPicture(b64: string, type: string): Promise<{ ok: true; seen: LogoAi; hits: FinderHit[] } | { ok: false; error: string }> {
  try {
    const { admin, by } = await staff();
    const mt = (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(type) ? type : "image/png") as "image/jpeg" | "image/png" | "image/webp" | "image/gif";
    return await pictureSearch(admin, { media_type: mt, data: b64 }, by);
  } catch (e) { return fail(e); }
}

/** files that still need a picture, for the browser to draw (DSTs thread by thread, PDFs' first page) */
export async function picsNeeded(limit = 6): Promise<{ ok: true; files: { id: string; name: string; ext: string; url: string; threads: string[] }[] } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const { data } = await admin.from("stitch_files").select("id, name, ext, source, ref, logo_id").is("dupe_of", null).is("pic_path", null).in("ext", ["dst", "pdf"]).eq("status", "read").lt("pic_tries", 3).order("ext", { ascending: false }).limit(limit);
    const fs = (data || []) as { id: string; name: string; ext: string; source: string; ref: string }[];
    if (!fs.length) return { ok: true, files: [] };
    await admin.from("stitch_files").update({ pic_tries: 1 }).in("id", fs.map((f) => f.id)).eq("pic_tries", 0);
    const { dropboxLinks } = await import("@/lib/dropbox");
    const dbx = await dropboxLinks(admin, fs.filter((f) => f.source === "dropbox").map((f) => f.ref)).catch(() => ({} as Record<string, string>));
    const out = await Promise.all(fs.map(async (f) => ({ id: f.id, name: f.name, ext: f.ext, threads: [] as string[], url: f.source === "dropbox" ? dbx[f.ref] || "" : (await admin.storage.from("proofs").createSignedUrl(f.ref, 600)).data?.signedUrl || "" })));
    return { ok: true, files: out.filter((f) => f.url) };
  } catch (e) { return fail(e); }
}

export async function picSave(id: string, b64: string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const { data: f } = await admin.from("stitch_files").select("id, ext, pic_tries, logo_id").eq("id", id).maybeSingle();
    if (!f) return { ok: true };
    if (!b64) { await admin.from("stitch_files").update({ pic_tries: (f.pic_tries || 0) + 1 }).eq("id", id); return { ok: true }; }
    const p = `stitch/${id}.png`;
    const up = await admin.storage.from("proofs").upload(p, Buffer.from(b64, "base64"), { contentType: "image/png", upsert: true });
    if (up.error) throw new Error(up.error.message);
    await admin.from("stitch_files").update({ pic_path: p, pic_from: f.ext, status: "pictured", updated_at: new Date().toISOString() }).eq("id", id);
    // its logo shows a picture as soon as it has one (a PDF's or an EMB's wins when the logo is grouped again)
    if (f.logo_id) await admin.from("stitch_logos").update({ pic_path: p }).eq("id", f.logo_id).is("pic_path", null);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** group the read files into logos now (the 10-minute round does it too) */
export async function finderGroup() {
  try { const { admin } = await staff(); return { ok: true as const, ...(await groupLogos(admin)) }; } catch (e) { return fail(e); }
}

/**
 * A catalog logo's files brought in for the order's "Already digitized?" finder (components/DigitizedFinder.tsx): the
 * DST it sews (a Printavo job's first, then the newest), its EMB and its PDF worksheet, copied into storage like an
 * email's or Dropbox's so the finder reads them, keeps them on the order's logo and asks about the sew-out.
 */
export async function finderTake(logoId: string): Promise<{ ok: true; files: { path: string; name: string; type: string }[] } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const { data } = await admin.from("stitch_files").select("id, name, ext, source, ref, modified").eq("logo_id", logoId).is("dupe_of", null);
    const fs = (data || []) as { id: string; name: string; ext: string; source: string; ref: string; modified: string | null }[];
    const best = (ext: string) => fs.filter((f) => f.ext === ext).sort((a, b) => (a.source === "printavo" ? -1 : 0) - (b.source === "printavo" ? -1 : 0) || (b.modified || "").localeCompare(a.modified || ""))[0];
    const pick = [best("dst"), best("emb"), best("pdf")].filter(Boolean) as typeof fs;
    if (!pick.some((f) => f.ext === "dst" || f.ext === "emb")) return { ok: false, error: "That logo has no DST or EMB in the catalog, only a picture." };
    const { download } = await import("@/lib/dropbox");
    const stamp = Date.now(), out: { path: string; name: string; type: string }[] = [];
    for (const f of pick) {
      let buf: ArrayBuffer | null = null;
      if (f.source === "dropbox") buf = (await download(admin, f.ref).catch(() => null))?.buf || null;
      else { const { data: b } = await admin.storage.from("proofs").download(f.ref); buf = b ? await b.arrayBuffer() : null; }
      if (!buf) continue;
      const name = /\.[a-z0-9]+$/i.test(f.name) ? f.name : `${f.name}.${f.ext}`;
      const path = `embroidery/incoming/${stamp}-${name.replace(/[^\w.\- ]+/g, "_").slice(0, 120)}`;
      const type = f.ext === "pdf" ? "application/pdf" : "";
      const up = await admin.storage.from("proofs").upload(path, new Uint8Array(buf), { contentType: type || "application/octet-stream", upsert: true });
      if (!up.error) out.push({ path, name, type });
    }
    if (!out.some((x) => /\.(dst|emb)$/i.test(x.name))) return { ok: false, error: "Couldn't fetch that logo's stitch file. Try it from the DST Finder page." };
    return { ok: true, files: out };
  } catch (e) { return fail(e); }
}

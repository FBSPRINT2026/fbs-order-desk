import type { SupabaseClient } from "@supabase/supabase-js";
import { aiState, askClaude, imageTypeOf } from "@/lib/ai/claude";
import { readAll } from "@/lib/readAll";

/**
 * The DST Finder's logos and its picture search (Nick, Dec 3 2026: "I have to be able to do a visual search of like a
 * logo… use AI to figure out which logo it is… the logos might not be the same size or the same layout… on a shirt or
 * not"). After the catalog (lib/stitchCatalog.ts):
 *  1. files are grouped into logos: one customer (known or guessed) + one name stem, its EMB, its DST versions, its PDF;
 *  2. each logo's picture (the EMB's TrueView, else the PDF, else the DST drawn: components/StitchPictures.tsx) is read by
 *     the AI once, for what's in it: the words, the symbols and shapes, the layout and who it's likely for (never color);
 *  3. a picture search reads the picture it's given the same way (a photo of a shirt, a mockup, a screenshot), finds the
 *     logos that share its words and symbols, then the AI looks at the best of them beside it and says which one it is.
 */

export type LogoAi = { words: string[]; symbols: string[]; colors: string[]; layout: string; org: string; summary: string };
const DESCRIBE_TOOL = {
  name: "logo",
  description: "What the logo in the picture is",
  input_schema: {
    type: "object",
    properties: {
      words: { type: "array", items: { type: "string" }, description: "every word, letter group or number readable in the logo, exactly as written (initials like GISD count)" },
      symbols: { type: "array", items: { type: "string" }, description: "the pictures in it: mascot, animal, shape, emblem, object (e.g. 'shield', 'eagle head', 'star', 'wrench')" },
      colors: { type: "array", items: { type: "string" }, description: "the main colors, plain words" },
      layout: { type: "string", description: "how it's arranged, a few words: 'stacked text over a circle', 'left icon, text right'" },
      org: { type: "string", description: "who the logo is most likely for (a school, team, company), or empty" },
      summary: { type: "string", description: "one short sentence a person would use to recognize it" },
    },
    required: ["words", "symbols", "colors", "layout", "org", "summary"],
  },
};
// colors never count (Nick, Dec 3 2026: "you're not gonna be able to match a logo ever by color… it's almost always gonna
// have to be dimensional shapes"): a DST has no real thread colors, so a logo is its words, its shapes and their layout
const DESCRIBE_SYSTEM = `You catalog embroidery logos for a print shop. A picture may be a stitch-file render (its colors are made up), a digitizer's PDF visual, a mockup, or a photo of a garment. Read only the logo itself: its words exactly, its symbols and the shapes they're made of, and how they're arranged. Never rely on color. Ignore the garment, the background, size labels, file names and worksheet text around the logo.`;

export const aiTextOf = (a: LogoAi | null | undefined) => !a ? "" : [a.words.join(" "), a.symbols.join(" "), a.org, a.summary, a.layout].join(" · ").toLowerCase();

/** group the read files into logos: customer + stem, the EMB, the DST versions, the PDF; a Printavo job's file marks it sewn */
export async function groupLogos(admin: SupabaseClient) {
  const files = await readAll<{ id: string; source: string; name: string; ext: string; stem: string; customer_id: string | null; customer_guess: string; modified: string | null; pic_path: string | null; pic_from: string | null; logo_id: string | null; places: unknown[] }>((a, b) =>
    admin.from("stitch_files").select("id, source, name, ext, stem, customer_id, customer_guess, modified, pic_path, pic_from, logo_id, places").is("dupe_of", null).in("status", ["read", "pictured", "described"]).order("id").range(a, b));
  const groups = new Map<string, typeof files>();
  for (const f of files) {
    const who = f.customer_id || (f.customer_guess || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() || "unknown";
    const key = `${who}|${f.stem || f.name.toLowerCase()}`;
    groups.set(key, [...(groups.get(key) || []), f]);
  }
  // each logo as it's saved now: one whose files haven't changed isn't written again (Dec 4 2026: all 2,852 were rewritten
  // every round, minutes of the server's 5, and the fresh updated_at made the restart timer think the catalog was moving)
  type Saved = { id: string; key: string; name: string; customer_id: string | null; customer_guess: string | null; pic_path: string | null; files: unknown; latest: string | null; sewn: boolean | null };
  const existing = await readAll<Saved>((a, b) => admin.from("stitch_logos").select("id, key, name, customer_id, customer_guess, pic_path, files, latest, sewn").order("id").range(a, b));
  const byKey = new Map(existing.map((l) => [l.key, l.id]));
  const savedBy = new Map(existing.map((l) => [l.id, l]));
  const t = (v: string | null | undefined) => (v ? new Date(v).getTime() : 0);
  // the database hands JSON back with its keys in its own order
  const js = (v: unknown): string => (Array.isArray(v) ? `[${v.map(js).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${k}:${js((v as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(v ?? null));
  const same = (a: Saved | undefined, r: { name: string; customer_id: string | null; customer_guess: string; pic_path: string | null; files: unknown; latest: string | null; sewn: boolean }) =>
    !!a && a.name === r.name && (a.customer_id || null) === r.customer_id && (a.customer_guess || "") === r.customer_guess && (a.pic_path || null) === r.pic_path
    && js(a.files) === js(r.files) && t(a.latest) === t(r.latest) && !!a.sewn === r.sewn;
  let made = 0;
  for (const [key, fs] of groups) {
    const newest = [...fs].sort((a, b) => (b.modified || "").localeCompare(a.modified || ""))[0];
    const pic = fs.find((f) => f.pic_from === "emb" && f.pic_path) || fs.find((f) => f.pic_from === "pdf" && f.pic_path) || fs.find((f) => f.pic_path);
    const files = { dst: fs.filter((f) => f.ext === "dst").length, emb: fs.filter((f) => f.ext === "emb").length, pdf: fs.filter((f) => f.ext === "pdf").length, sources: [...new Set(fs.flatMap((f) => [f.source, ...((f.places || []) as { source?: string }[]).map((p) => p.source || "")]).filter(Boolean))] };
    const row = {
      key, name: newest.name.replace(/\.(dst|emb|pdf)$/i, ""), customer_id: fs.find((f) => f.customer_id)?.customer_id || null,
      customer_guess: fs.find((f) => f.customer_guess)?.customer_guess || "", pic_path: pic?.pic_path || null, files,
      latest: newest.modified, sewn: fs.some((f) => f.source === "printavo" || ((f.places || []) as { source?: string }[]).some((p) => p.source === "printavo")), updated_at: new Date().toISOString(),
    };
    let id = byKey.get(key);
    if (id) { if (!same(savedBy.get(id), row)) await admin.from("stitch_logos").update(row).eq("id", id); }
    else {
      const { data } = await admin.from("stitch_logos").insert(row).select("id").single();
      id = data?.id as string; if (id) { byKey.set(key, id); made++; }
    }
    const loose = fs.filter((f) => f.logo_id !== id).map((f) => f.id);
    for (let i = 0; i < loose.length; i += 300) await admin.from("stitch_files").update({ logo_id: id }).in("id", loose.slice(i, i + 300));
  }
  return { logos: groups.size, made };
}

async function picB64(admin: SupabaseClient, path: string, px = 700): Promise<{ media_type: "image/jpeg" | "image/png"; data: string } | null> {
  let { data } = await admin.storage.from("proofs").download(path, { transform: { width: px, height: px, resize: "contain", quality: 80 } });
  if (!data) ({ data } = await admin.storage.from("proofs").download(path));
  if (!data) return null;
  const u = new Uint8Array(await data.arrayBuffer()), t = imageTypeOf(u);
  if (t !== "image/jpeg" && t !== "image/png") return null;
  return { media_type: t, data: Buffer.from(u).toString("base64") };
}

/** read a picture for what's in it (a logo's own, or one a person searches with) */
export async function describePicture(admin: SupabaseClient, img: { media_type: "image/jpeg" | "image/png" | "image/gif" | "image/webp"; data: string }, by = "system"): Promise<LogoAi | null> {
  const { settings, ready } = await aiState(admin);
  if (!ready) return null;
  const r = await askClaude<LogoAi>({ task: "dst_finder_describe", model: settings.assistant.ai.fastModel || settings.assistant.ai.model, system: DESCRIBE_SYSTEM, prompt: "What is this logo?", tool: DESCRIBE_TOOL, images: [img], maxTokens: 600, timeoutMs: 40_000, admin, ctx: { by } });
  return r.ok ? r.data : null;
}

/** each logo's picture read once by the AI */
export async function describeRound(admin: SupabaseClient, deadline: number, limit = 40) {
  const { data } = await admin.from("stitch_logos").select("id, pic_path").not("pic_path", "is", null).is("ai", null).limit(limit);
  let done = 0, failed = 0;
  for (const l of (data || []) as { id: string; pic_path: string }[]) {
    if (Date.now() > deadline) break;
    const img = await picB64(admin, l.pic_path).catch(() => null);
    const ai = img ? await describePicture(admin, img).catch(() => null) : null;
    if (!ai) { failed++; await admin.from("stitch_logos").update({ ai: { failed: true } }).eq("id", l.id); continue; }
    await admin.from("stitch_logos").update({ ai, ai_text: aiTextOf(ai), updated_at: new Date().toISOString() }).eq("id", l.id);
    done++;
  }
  return { done, failed };
}

export type FinderHit = { id: string; name: string; customer: string; pic: string; score: number; why: string; sure: "yes" | "maybe" | "no" };

/** a picture search: read the picture, find the logos that share its words and symbols, then the AI picks among the best */
export async function pictureSearch(admin: SupabaseClient, img: { media_type: "image/jpeg" | "image/png" | "image/gif" | "image/webp"; data: string }, by: string): Promise<{ ok: true; seen: LogoAi; hits: FinderHit[] } | { ok: false; error: string }> {
  const seen = await describePicture(admin, img, by);
  if (!seen) return { ok: false, error: "The AI couldn't read that picture (or AI is switched off)." };
  const logos = await readAll<{ id: string; name: string; customer_id: string | null; customer_guess: string; pic_path: string | null; ai: LogoAi | null; ai_text: string }>((a, b) =>
    admin.from("stitch_logos").select("id, name, customer_id, customer_guess, pic_path, ai, ai_text").not("pic_path", "is", null).order("id").range(a, b));
  const tok = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length >= 2);
  const qWords = new Set(seen.words.flatMap(tok)), qSym = new Set(seen.symbols.flatMap(tok)), qOrg = new Set(tok(seen.org));
  const scored = logos.map((l) => {
    const a = l.ai && !("failed" in (l.ai as object)) ? l.ai : null;
    const w = new Set([...(a?.words || []).flatMap(tok), ...tok(l.name)]), s = new Set((a?.symbols || []).flatMap(tok)), o = new Set([...tok(a?.org || ""), ...tok(l.customer_guess)]);
    let sc = 0;
    for (const x of qWords) if (w.has(x)) sc += x.length >= 3 ? 5 : 2;
    for (const x of qSym) if (s.has(x)) sc += 3;
    for (const x of qOrg) if (o.has(x) || w.has(x)) sc += 2;
    return { l, sc };
  }).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, 16);
  if (!scored.length) return { ok: true, seen, hits: [] };
  // the AI looks at the closest ones beside the picture and says which are the same logo (size, layout and thread colors
  // may differ; on a garment or not)
  const pics = await Promise.all(scored.map((x) => picB64(admin, x.l.pic_path!, 320).catch(() => null)));
  const ids = scored.map((x, i) => (pics[i] ? x.l.id : "")).filter(Boolean);
  const { settings } = await aiState(admin);
  const pick = await askClaude<{ matches: { n: number; sure: "yes" | "maybe" | "no"; why: string }[] }>({
    task: "dst_finder_match", model: settings.assistant.ai.model, admin, ctx: { by }, maxTokens: 1200, timeoutMs: 55_000,
    system: `You match embroidery logos. The first picture is what a person is looking for (maybe a photo of a garment, a mockup or a screenshot). The numbered pictures are stitch files we have. Colors mean nothing here (stitch renders use made-up colors): compare only the words, the shapes and how they're built. Say for each numbered one whether it is the same logo: "yes" (same design, even if the size, proportions, layout, colors or rendering differ), "maybe" (very close: same organization and mostly the same art, but something real differs), or "no". Be strict: the same school name with different art is "maybe" at most.`,
    prompt: "Which of the numbered stitch files is the logo in the first picture?",
    tool: { name: "matches", description: "Each numbered file: the same logo or not", input_schema: { type: "object", properties: { matches: { type: "array", items: { type: "object", properties: { n: { type: "number" }, sure: { type: "string", enum: ["yes", "maybe", "no"] }, why: { type: "string", description: "a few words" } }, required: ["n", "sure", "why"] } } }, required: ["matches"] } },
    images: [{ ...img, label: "Looking for this:" }, ...scored.flatMap((x, i) => (pics[i] ? [{ ...pics[i]!, label: `#${ids.indexOf(x.l.id) + 1}` }] : []))],
  });
  const verdict = new Map<string, { sure: "yes" | "maybe" | "no"; why: string }>();
  if (pick.ok) for (const m of pick.data.matches || []) { const id = ids[m.n - 1]; if (id) verdict.set(id, { sure: m.sure, why: m.why }); }
  const custIds = [...new Set(scored.map((x) => x.l.customer_id).filter(Boolean) as string[])];
  const names = new Map<string, string>();
  if (custIds.length) { const { data: cs } = await admin.from("customers").select("id, company, name").in("id", custIds); for (const c of (cs || []) as { id: string; company: string | null; name: string | null }[]) names.set(c.id, (c.company || c.name || "").trim()); }
  const { data: urls } = await admin.storage.from("proofs").createSignedUrls(scored.map((x) => x.l.pic_path!), 3600);
  const rank = { yes: 0, maybe: 1, no: 2 } as const;
  const hits: FinderHit[] = scored.map((x, i) => {
    const v = verdict.get(x.l.id) || { sure: pick.ok ? "no" as const : "maybe" as const, why: "" };
    return { id: x.l.id, name: x.l.name, customer: (x.l.customer_id && names.get(x.l.customer_id)) || x.l.customer_guess || "Not known yet", pic: urls?.[i]?.signedUrl || "", score: x.sc, why: v.why, sure: v.sure };
  }).sort((a, b) => rank[a.sure] - rank[b.sure] || b.score - a.score);
  return { ok: true, seen, hits };
}

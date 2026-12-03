import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { download, listFolder, searchFiles, type DbxEntry } from "@/lib/dropbox";

/**
 * The film folder: "FBS Film Folder/<customer>/<job>.ai" in Dropbox. Finds the customer's folder by name and their
 * film files that look like the job (by its nickname: "Sit Down Shirts" → SitDown.ai, "FJ Shirts" → FJ.ai), newest
 * near the job's date first. A film opened from here is copied into our storage (films/…) so the browser can read it
 * and the order can keep it in its production files.
 */
export const FILM_ROOT = "/FBS Film Folder";
const ART = /\.(ai|pdf|eps)$/i;
const STOP = new Set(["shirt", "shirts", "tee", "tees", "tshirt", "tshirts", "t", "hoodie", "hoodies", "new", "colors", "color", "reorder", "the", "and", "of", "for", "a", "order", "job", "print", "prints", "logo", "logos", "front", "back"]);
const words = (s: string) => (s || "").toLowerCase().replace(/\.[a-z0-9]+$/, "").split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w));
const squash = (s: string) => words(s).join("");
/** company-name words too common to match a folder on their own */
const GENERIC = new Set(["brands", "brand", "group", "inc", "llc", "ltd", "co", "company", "companies", "corp", "corporation", "enterprises", "designs", "design", "apparel", "clothing", "printing", "print", "prints", "solutions", "services", "marketing", "promo", "promotions", "promotional", "creative", "studio", "studios", "media", "church", "school", "isd", "high", "club", "team", "sports", "athletics", "foundation", "association", "dallas", "texas", "tx", "usa", "america", "american", "north", "south", "east", "west", "global", "international", "products", "supply", "gear", "goods", "shop", "store", "online", "ink", "custom", "customs"]);

let rootCache: { at: number; list: DbxEntry[] } | null = null;

async function customerFolder(admin: SupabaseClient, names: string[]) {
  if (!rootCache || Date.now() - rootCache.at > 10 * 60_000) rootCache = { at: Date.now(), list: (await listFolder(admin, FILM_ROOT)).filter((e) => e[".tag"] === "folder") };
  const want = names.filter(Boolean).map((n) => ({ w: words(n), s: squash(n) }));
  let best: { e: DbxEntry; score: number } | null = null;
  for (const e of rootCache.list) {
    const fw = words(e.name), fs = squash(e.name);
    for (const n of want) {
      if (!fs) continue;
      // a shared word only counts when it's the customer's own name, not a word lots of companies have (Oct 26, Nick: JJB
      // Brands was shown Incentive Brands' film folder because both say "Brands")
      // one name inside the other counts too, when it's long enough to mean something ("theMcKennagroup" is the
      // McKennagroup folder; Dec 3 2026)
      const inside = Math.min(fs.length, n.s.length) >= 6 && (n.s.includes(fs) || fs.includes(n.s));
      const score = fs === n.s ? 10 : n.s.startsWith(fs) || fs.startsWith(n.s) ? 6 : inside ? 5 : fw.filter((w) => n.w.includes(w) && w.length > 2 && !GENERIC.has(w)).length * 3;
      if (score > (best?.score || 0)) best = { e, score };
    }
  }
  return best && best.score >= 3 ? best.e : null;
}

export type FilmHit = { id: string; name: string; path: string; modified: string; size: number; score: number };

/** the film folder's customer folders (for picking one on the customer page) */
export async function filmFolders(admin: SupabaseClient) {
  if (!rootCache || Date.now() - rootCache.at > 10 * 60_000) rootCache = { at: Date.now(), list: (await listFolder(admin, FILM_ROOT)).filter((e) => e[".tag"] === "folder") };
  return rootCache.list.map((e) => e.path_display).sort((a, b) => a.localeCompare(b));
}
export const guessFolder = async (admin: SupabaseClient, names: string[]) => (await customerFolder(admin, names))?.path_display || null;

export async function findFilms(admin: SupabaseClient, o: { names: string[]; nickname: string; date?: string | null; folder?: string | null }) {
  const path = o.folder || (await customerFolder(admin, o.names))?.path_display;
  // no folder of their own (Nick, Dec 3 2026: "that automatically finds it isn't working"): the whole film folder is
  // searched for the job's name, then the customer's, so there's still something to pick
  if (!path) return { folder: null, searched: true, films: await searchFilmFolder(admin, [o.nickname, ...o.names]) };
  const folder = { path_display: path, path_lower: path.toLowerCase() };
  const files = (await listFolder(admin, folder.path_lower, true)).filter((e) => e[".tag"] === "file" && ART.test(e.name));
  const nw = words(o.nickname), ns = squash(o.nickname);
  const when = o.date ? new Date(o.date).getTime() : 0;
  const films = files.map((f) => {
    const fw = words(f.name), fs = squash(f.name);
    let score = 0;
    if (ns && fs && (fs === ns || fs.includes(ns) || ns.includes(fs))) score += 6;
    score += fw.filter((w) => nw.includes(w)).length * 2;
    // made around the time of the old job: a little more likely
    const t = new Date(f.client_modified || f.server_modified || 0).getTime();
    if (when && t && Math.abs(t - when) < 45 * 86400_000) score += 1;
    return { id: f.id, name: f.name, path: f.path_display, modified: f.client_modified || f.server_modified || "", size: f.size || 0, score };
  }).sort((a, b) => b.score - a.score || b.modified.localeCompare(a.modified));
  return { folder: folder.path_display, films };
}

/** copies a film into our storage (once per version) and returns where it is */
export async function cacheFilm(admin: SupabaseClient, id: string) {
  const { buf, meta } = await download(admin, id);
  const ext = (meta.name.match(/\.[a-z0-9]+$/i)?.[0] || ".ai").toLowerCase();
  const path = `films/${id.replace(/[^\w-]/g, "")}-${(meta.rev || "").slice(0, 12)}${ext}`;
  const up = await admin.storage.from("proofs").upload(path, buf, { contentType: ext === ".pdf" ? "application/pdf" : "application/postscript", upsert: true });
  if (up.error) throw new Error(up.error.message);
  return { path, name: meta.name, display: meta.path_display };
}


/** film files anywhere in FBS Film Folder whose names match, best first: each text is tried in turn (the job's name, the
 *  customer's), its own words too, and what's found first ranks first. For a customer with no folder, and "Find a file…" */
export async function searchFilmFolder(admin: SupabaseClient, texts: string[], max = 40): Promise<FilmHit[]> {
  const seen = new Map<string, FilmHit>();
  const tries: string[] = [];
  for (const t of texts) { const w = words(t); if (w.length) { tries.push(w.join(" ")); if (w.length > 1) tries.push(...w.filter((x) => x.length > 3 && !GENERIC.has(x))); } }
  let rank = 1000;
  for (const q of [...new Set(tries)].slice(0, 6)) {
    const got = await searchFiles(admin, q, ["ai", "pdf", "eps"], 100).catch(() => [] as DbxEntry[]);
    for (const f of got) {
      if (!(f.path_lower || "").startsWith(FILM_ROOT.toLowerCase() + "/") || !ART.test(f.name) || seen.has(f.id)) continue;
      seen.set(f.id, { id: f.id, name: f.name, path: f.path_display || f.name, modified: f.client_modified || f.server_modified || "", size: f.size || 0, score: rank-- });
    }
    if (seen.size >= max) break;
  }
  // in the order found; never scored like a name match in the customer's own folder (a reorder only takes one of those
  // by itself: another customer's film found by a shared word must be picked by a person)
  return [...seen.values()].sort((a, b) => b.score - a.score).slice(0, max).map((f) => ({ ...f, score: 0 }));
}

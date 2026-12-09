/**
 * The brewing knowledge base the assistant reads before it answers (Nick, Dec 9 2026: the Workshop said "no prior
 * Märzen… from scratch" when the club has Jamil's, Braukaiser's and NHC references on file). The files live in
 * `dp_knowledge` (migration 382), the same ones as the claude.ai Project's claude/brewing-knowledge/*.md:
 * recipe-formulation is the master (the method); process, water, yeast and hops apply to every beer; each style family
 * has its own recipes-by-style file.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

/** which recipes-by-style files a BJCP style reads, by its category number (and a few by id) */
export function styleFiles(styleId: string): string[] {
  const id = styleId.toUpperCase();
  const cat = parseInt(id, 10);
  const out: string[] = [];
  if (cat >= 1 && cat <= 9) out.push("brewing-classic-styles");          // lagers: Jamil Ch. 5–9, Braukaiser's Edel Hell
  if (cat >= 24 && cat <= 26) out.push("belgian-beers");                 // Belgian & French ales, strong Belgian ales
  if ([12, 18, 21, 22].includes(cat) || id === "12C") out.push("hoppy-beers", "hops"); // pale ales, IPAs
  if (!out.includes("hops")) out.push("hops");                           // substitution and hop technique, every beer
  return out;
}

/** the master, the general files and the style's own files, ready to put in a prompt */
export async function knowledgeFor(admin: SupabaseClient, styleId: string | undefined): Promise<string> {
  const keys = ["recipe-formulation", "process", "water", "yeast", ...(styleId ? styleFiles(styleId) : [])];
  const { data } = await admin.from("dp_knowledge").select("key, title, body").in("key", [...new Set(keys)]);
  if (!data?.length) return "";
  const order = (k: string) => keys.indexOf(k);
  return (data as { key: string; title: string; body: string }[])
    .sort((a, b) => order(a.key) - order(b.key))
    .map((d) => `<knowledge file="${d.key}" title="${d.title}">\n${d.body}\n</knowledge>`)
    .join("\n");
}

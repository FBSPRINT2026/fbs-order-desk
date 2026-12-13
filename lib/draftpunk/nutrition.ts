import "server-only";
import { randomBytes } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { readAll } from "@/lib/readAll";
import { abvOf, calcRecipe, calories, carbs } from "@/lib/draftpunk/calc";
import type { Recipe } from "@/lib/draftpunk/types";

/**
 * Calories and carbs for every beer a brewer has made (Nick, Dec 12 2026: "a tool that will cross over between my two
 * chats, one in my health chat and one in my homebrew chat, to know the calories"). One line per beer, its latest
 * batch: what's on tap first, then brews by date. Measured gravities when the brew log has them, else the recipe's.
 */
export type NutritionRow = {
  name: string; style?: string; when?: string; status: "on tap" | "in a keg" | "brewed";
  og: number; fg: number; abv: number; measured: boolean;
  cal12: number; carbs12: number; cal16: number; carbs16: number;
};

const ok = (g: unknown): g is number => typeof g === "number" && g > 1 && g < 1.2;

function row(name: string, og: number, fg: number, measured: boolean, extra: Partial<NutritionRow>): NutritionRow {
  const c = calories(og, fg), k = carbs(og, fg);
  return {
    name: name.trim() || "Unnamed beer", og, fg, abv: abvOf(og, fg), measured, status: "brewed",
    cal12: Math.round(c), carbs12: Math.round(k * 10) / 10, cal16: Math.round((c * 16) / 12), carbs16: Math.round((k * 160) / 12) / 10,
    ...extra,
  };
}

export async function nutritionFor(ownerId: string): Promise<NutritionRow[]> {
  const sb = createAdminClient();
  type Brew = { id: string; brewed_on: string; recipe_snapshot: Recipe; measured: { og?: number; fg?: number } | null };
  type Arch = { name: string; brewed_on: string | null; calc: { og?: number; fg?: number } | null };
  type Keg = { beer: string; brew_id: string | null; status: string; tapped_on: string | null };
  const [brews, arch, kegs] = await Promise.all([
    readAll<Brew>((a, b) => sb.from("dp_brews").select("id, brewed_on, recipe_snapshot, measured").eq("owner_id", ownerId).order("brewed_on", { ascending: false }).order("id").range(a, b)),
    readAll<Arch>((a, b) => sb.from("dp_archive").select("name, brewed_on, calc").eq("owner_id", ownerId).order("brewed_on", { ascending: false, nullsFirst: false }).order("id").range(a, b)),
    readAll<Keg>((a, b) => sb.from("dp_kegs").select("beer, brew_id, status, tapped_on").eq("owner_id", ownerId).in("status", ["serving", "carbonating", "conditioning"]).order("slot").order("id").range(a, b)),
  ]);

  // a DraftPunk brew: measured OG/FG from its log, else the recipe as it was brewed
  const brewRow = (b: Brew, extra: Partial<NutritionRow> = {}): NutritionRow | null => {
    const m = b.measured || {};
    if (ok(m.og) && ok(m.fg)) return row(b.recipe_snapshot?.name || "", m.og, m.fg, true, { when: b.brewed_on, ...extra });
    try {
      const c = calcRecipe(b.recipe_snapshot);
      return ok(c.og) && ok(c.fg) ? row(b.recipe_snapshot.name, ok(m.og) ? m.og : c.og, c.fg, ok(m.og), { when: b.brewed_on, ...extra }) : null;
    } catch { return null; }
  };

  const out: NutritionRow[] = [];
  const seen = new Set<string>();
  const key = (n: string) => n.trim().toLowerCase();
  const byId = new Map(brews.map((b) => [b.id, b]));
  for (const k of kegs) {
    const status = k.status === "serving" ? "on tap" : "in a keg";
    const b = k.brew_id ? byId.get(k.brew_id) : undefined;
    let r = b ? brewRow(b, { status }) : null;
    if (!r) { const a = arch.find((x) => key(x.name) === key(k.beer)); if (a && ok(a.calc?.og) && ok(a.calc?.fg)) r = row(a.name, a.calc.og, a.calc.fg, false, { when: a.brewed_on || undefined, status }); }
    if (!r) continue;
    if (k.beer.trim()) r.name = k.beer.trim();
    if (!seen.has(key(r.name))) { seen.add(key(r.name)); out.push(r); }
  }
  // then every other beer, its latest batch (DraftPunk brews and the BeerSmith archive together, newest first)
  const rest: NutritionRow[] = [];
  for (const b of brews) { const r = brewRow(b); if (r) rest.push(r); }
  for (const a of arch) if (ok(a.calc?.og) && ok(a.calc?.fg)) rest.push(row(a.name, a.calc.og, a.calc.fg, false, { when: a.brewed_on || undefined }));
  rest.sort((x, y) => (y.when || "").localeCompare(x.when || ""));
  for (const r of rest) if (!seen.has(key(r.name))) { seen.add(key(r.name)); out.push(r); }
  return out;
}

/** the brewer's nutrition link code, made the first time it's asked for (or a new one, which retires the old) */
export async function nutritionCode(ownerId: string, fresh = false): Promise<string> {
  const sb = createAdminClient();
  if (!fresh) {
    const { data } = await sb.from("dp_shares").select("token").eq("owner_id", ownerId).eq("kind", "nutrition").maybeSingle();
    if (data?.token) return data.token as string;
  }
  await sb.from("dp_shares").delete().eq("owner_id", ownerId).eq("kind", "nutrition");
  const token = randomBytes(12).toString("base64url");
  await sb.from("dp_shares").insert({ token, owner_id: ownerId, kind: "nutrition" });
  return token;
}

export async function ownerOfCode(code: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{12,40}$/.test(code)) return null;
  const { data } = await createAdminClient().from("dp_shares").select("owner_id").eq("token", code).eq("kind", "nutrition").maybeSingle();
  return (data?.owner_id as string) || null;
}

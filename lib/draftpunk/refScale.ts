import { calcRecipe } from "./calc";
import { newRecipe } from "./defaults";
import type { Equipment, Recipe } from "./types";

/** the medal facts saved with a recipe from the Recipe database (dp_refs) */
export type Award = {
  comp: string; year: number; medal: string; source?: string; category?: string; entries?: number; entered?: string;
  brewer?: string; city?: string; club?: string; og?: number; fg?: number; srm?: number; ibu?: number; abv?: number;
  silver?: string; bronze?: string;
};
export type RefRecipe = Recipe & { award?: Award };

const isLate = (h: Recipe["hops"][number]) => h.use === "whirlpool" || h.use === "dry_hop" || (h.min ?? 60) <= 20;

/**
 * Brew another brewer's recipe on your own gear (Nick, Dec 8 2026: "you'd look at the grain percentages… scale to our
 * system… the IBUs are given"):
 * - the grain keeps its percentages and is sized to the OG they published, on your equipment and efficiency;
 * - late hops (20 minutes or less, whirlpool, dry hop) scale by ounces per gallon: they're there for flavor and aroma;
 * - the bittering hops keep their split and give the bitterness their own schedule gives (not the printed IBU);
 * - their mash, fermentation, yeast and water profile come along (the water built from your source).
 * Without published numbers it keeps their gravity and bitterness as DraftPunk works them out on their batch.
 */
export function scaleToGear(ref: RefRecipe, eq: Equipment): RefRecipe {
  const theirs = calcRecipe(ref);
  // bitterness: what their own hop schedule gives on DraftPunk's calculator, not the IBU they printed. A printed IBU
  // comes from their software and often counts whirlpool and hop-stand bitterness ours leaves out (Steph's Morning Star:
  // 38 printed, 2 from its one boil addition), so sizing bittering to it over-bitters (Nick, Dec 10 2026, NHC golds)
  const wantOg = ref.award?.og || theirs.og, wantIbu = theirs.ibu > 0.5 ? theirs.ibu : ref.award?.ibu || 0;
  const base = newRecipe(eq);
  const r: RefRecipe = structuredClone({ ...ref, equipment: { ...eq }, byPercent: undefined, imported: undefined });
  if (eq.sparge === "none") r.mash = { ...r.mash, sparge: "none" };
  r.water = { ...r.water, source: base.water.source, auto: true, lodo: base.water.lodo, salts: base.water.salts };

  // grain: same shares, sized to their OG
  const lb0 = ref.ferms.map((f) => f.lb);
  const size = (k: number) => { r.ferms = r.ferms.map((f, i) => ({ ...f, lb: lb0[i] * k })); };
  let lo = 0.05, hi = 20;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; size(m); if (calcRecipe(r).og > wantOg) hi = m; else lo = m; }
  size((lo + hi) / 2);
  r.ferms = r.ferms.map((f) => ({ ...f, lb: Math.round(f.lb * 100) / 100 }));

  // late hops by ounces per gallon
  const per = (eq.batchGal || 5) / (ref.equipment.batchGal || 5);
  const oz0 = ref.hops.map((h) => h.oz);
  r.hops = r.hops.map((h, i) => (isLate(h) ? { ...h, oz: oz0[i] * per } : h));
  // bittering to their IBU
  const bitter = r.hops.map((h, i) => (isLate(h) ? -1 : i)).filter((i) => i >= 0);
  if (bitter.length) {
    const setB = (k: number) => { r.hops = r.hops.map((h, i) => (bitter.includes(i) ? { ...h, oz: oz0[i] * k } : h)); };
    lo = 0; hi = 30;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; setB(m); if (calcRecipe(r).ibu > wantIbu) hi = m; else lo = m; }
    setB((lo + hi) / 2);
  }
  r.hops = r.hops.map((h) => ({ ...h, oz: Math.round(h.oz * 100) / 100 }));
  r.yeasts = r.yeasts.map((y) => ({ ...y, packs: Math.max(1, Math.round(y.packs * per)) }));
  r.miscs = r.miscs.map((m) => (/acid|metabisulfite|salt/i.test(m.name) ? m : { ...m, amount: Math.round(m.amount * per * 100) / 100 }));
  return r;
}

/** the middle value and the range of a list of numbers */
export function spread(xs: (number | undefined)[]) {
  const v = xs.filter((x): x is number => typeof x === "number" && isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  return { mid, lo: v[0], hi: v[v.length - 1], n: v.length };
}

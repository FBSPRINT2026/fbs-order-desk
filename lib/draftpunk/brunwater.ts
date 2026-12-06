/**
 * Brewing water the way Bru'n Water 5.5 works it out (Martin Brungard; Nick and Jeff's spreadsheet, Dec 6 2026: "you're
 * gonna build in the sheet to this page… select a target profile like yellow balanced… then you have to adjust the
 * salts to hit it and then it also calculates mash pH and then you have to add an acid… do that automatically").
 *
 * The same math as the sheet, cell for cell:
 * - Grain Bill Input: each mashed grain's acidity by kind and color (base 0.28·°L, wheat/oat 0.28·°L − 2.7, crystal
 *   0.21·°L + 2.5, roast 38, acid malt 95 at Bru'n's default strength setting of 1), per pound.
 * - Water Adjustment: the ppm each salt adds per gram in a gallon; the mash water's residual alkalinity
 *   (bicarbonate as CaCO3 − Ca/1.4 − Mg/1.7); what an acid takes out of the bicarbonate (its strength, density and
 *   how much of it is dissociated at pH 5.4).
 * - Mash pH = 5.76 − 0.17 × (grain acidity − RA meq × thickness/1.5) ÷ liters of mash water − SMB ppm/1000.
 *
 * Bru'n's own rules kept: the target's bicarbonate is never aimed at, only the pH; salts match the sulfate, chloride
 * and magnesium; acid (or baking soda, for a mash that comes out too low) moves the pH to the target.
 * The salts Nick uses (Dec 6 2026): gypsum, calcium chloride, Epsom and baking soda; lactic or phosphoric acid; SMB.
 */
import type { RFerm, WaterProfile } from "./types";

export type ProfileGroup = "Color" | "Style" | "City";
export type BrunProfile = WaterProfile & { group: ProfileGroup };
const P = (group: ProfileGroup, name: string, ca: number, mg: number, na: number, so4: number, cl: number, hco3: number, notes?: string): BrunProfile =>
  ({ group, name, ca, mg, na, so4, cl, hco3, ...(notes ? { notes } : {}) });

/** Bru'n Water 5.5's water profiles, as in the sheet */
export const BRUN_PROFILES: BrunProfile[] = [
  P("Color", "Yellow Full", 50, 5, 5, 55, 70, 0, "Pale beers under 6 SRM, rounder"),
  P("Color", "Yellow Balanced", 50, 7, 5, 75, 60, 0, "Pale beers under 6 SRM"),
  P("Color", "Yellow Dry", 50, 10, 5, 105, 45, 0, "Pale beers under 6 SRM, crisper"),
  P("Color", "Amber Full", 50, 5, 15, 55, 65, 35, "7 to 17 SRM, rounder"),
  P("Color", "Amber Balanced", 50, 10, 15, 75, 63, 40, "7 to 17 SRM"),
  P("Color", "Amber Dry", 50, 15, 15, 110, 50, 45, "7 to 17 SRM, crisper"),
  P("Color", "Brown Full", 50, 5, 27, 50, 60, 85, "18 to 30 SRM, rounder"),
  P("Color", "Brown Balanced", 50, 10, 27, 70, 55, 90, "18 to 30 SRM"),
  P("Color", "Brown Dry", 50, 15, 27, 99, 45, 95, "18 to 30 SRM, crisper"),
  P("Color", "Black Full", 50, 5, 33, 35, 45, 140, "Over 31 SRM, rounder"),
  P("Color", "Black Balanced", 50, 10, 33, 57, 44, 142, "Over 31 SRM"),
  P("Color", "Black Dry", 50, 15, 33, 84, 39, 145, "Over 31 SRM, crisper"),
  P("Style", "Pale Ale Profile", 113, 20, 25, 300, 55, 35, "For hoppy beers"),
  P("Style", "Mild Ale Profile", 50, 0, 20, 40, 65, 45),
  P("Style", "American Lager", 13, 6, 8, 37, 13, 20),
  P("Style", "PseudoBohPils", 20, 0, 8, 15, 35, 0),
  P("Style", "NEIPA", 105, 0, 12, 75, 150, 0),
  P("City", "Burton", 275, 40, 25, 610, 35, 270),
  P("City", "Burton (boiled)", 255, 40, 25, 610, 35, 210),
  P("City", "Dortmund", 230, 15, 40, 330, 130, 235),
  P("City", "Dublin", 120, 4, 12, 55, 19, 315),
  P("City", "Dublin (boiled)", 43, 4, 12, 55, 19, 80),
  P("City", "Edinburgh", 100, 20, 55, 140, 50, 285),
  P("City", "Edinburgh (boiled)", 33, 20, 55, 140, 50, 80),
  P("City", "London", 70, 6, 15, 40, 38, 166),
  P("City", "London (boiled)", 42, 6, 15, 40, 38, 80),
  P("City", "Munich", 77, 17, 4, 18, 8, 295),
  P("City", "Munich (boiled)", 12, 17, 4, 18, 8, 100),
  P("City", "Pilsen", 7, 2, 2, 8, 6, 16),
  P("City", "Vienna", 75, 15, 10, 60, 15, 225),
  P("City", "Vienna (boiled)", 27, 15, 10, 60, 15, 80),
  P("City", "Dusseldorf", 40, 15, 25, 80, 45, 81),
  P("City", "Dusseldorf (boiled)", 39, 15, 25, 80, 45, 80),
  P("City", "Cologne (boiled)", 37, 10, 25, 70, 35, 80),
  P("City", "Jever (boiled)", 46, 5, 15, 75, 30, 60),
  P("City", "Wicklow Mtn", 18, 2, 13, 22, 20, 35),
  P("City", "Beerse", 73, 13, 52, 125, 80, 128),
  P("City", "Beerse (boiled)", 57, 13, 52, 125, 80, 80),
  P("City", "Brugse", 132, 13, 20, 99, 38, 326),
  P("City", "Brugse (boiled)", 51, 13, 20, 99, 38, 80),
  P("City", "Brussels", 100, 11, 18, 70, 41, 250),
  P("City", "Brussels (boiled)", 44, 11, 18, 70, 41, 80),
  P("City", "Hoegaarden", 90, 11, 16, 82, 53, 171),
  P("City", "Hoegaarden (boiled)", 60, 11, 16, 82, 53, 80),
  P("City", "Willebroek", 68, 8, 33, 70, 60, 143),
  P("City", "Willebroek (boiled)", 48, 8, 33, 70, 60, 80),
  P("City", "Antwerpen/Anvers", 65, 7, 16, 48, 30, 159),
  P("City", "Antwerpen/Anvers (boiled)", 39, 7, 16, 48, 30, 80),
  P("City", "Brabant", 111, 12, 14, 74, 40, 270),
  P("City", "Brabant (boiled)", 49, 12, 14, 74, 40, 80),
  P("City", "Henegouwen/Hainaut", 113, 17, 15, 65, 41, 315),
  P("City", "Henegouwen/Hainaut (boiled)", 36, 17, 15, 65, 41, 80),
  P("City", "Achouffe", 29, 4, 12, 12, 35, 70),
  P("City", "Orval", 96, 4, 5, 25, 13, 270),
  P("City", "Orval (boiled)", 34, 4, 5, 25, 13, 80),
  P("City", "Rochefort", 82, 10, 6, 32, 17, 245),
  P("City", "Rochefort (boiled)", 28, 10, 6, 32, 17, 80),
  P("City", "Chimay", 70, 7, 7, 21, 21, 205),
  P("City", "Chimay (boiled)", 29, 7, 7, 21, 21, 80),
  P("City", "Luik/Liege", 60, 15, 11, 28, 24, 210),
  P("City", "Luik/Liege (boiled)", 18, 15, 11, 28, 24, 80),
  P("City", "East Flanders", 134, 22, 52, 76, 47, 475),
  P("City", "East Flanders (boiled)", 4, 22, 52, 76, 47, 80),
  P("City", "West Flanders", 114, 10, 125, 145, 139, 305),
  P("City", "West Flanders (boiled)", 40, 10, 125, 145, 139, 80),
  P("City", "Ardennes", 60, 13, 11, 25, 24, 200),
  P("City", "Ardennes (boiled)", 20, 13, 11, 25, 24, 80),
];

/** Bru'n's starting point for a beer's color: Yellow under 6 SRM, Amber 7–17, Brown 18–30, Black over 30 */
export const colorFamily = (srm: number) => (srm < 6.5 ? "Yellow" : srm < 17.5 ? "Amber" : srm < 30.5 ? "Brown" : "Black");
/** Bru'n's suggested mash pH: 5.3–5.4 for lighter beers, 5.4–5.6 for darker */
export const suggestedPh = (srm: number) => (srm < 17.5 ? 5.35 : 5.45);

// ---------- grain acidity (Grain Bill Input) ----------
export type GrainKind = "base" | "wheat" | "crystal" | "roast" | "acid";
/**
 * Bru'n's five grain types, read from the malt's name and color by Bru'n's own notes: base is pilsner, lager, 2-row,
 * pale, Munich, Vienna, mild and flaked barley; wheat/oat is any non-barley grain, malted or flaked; crystal is cara-
 * and crystal malts (Carapils, CaraMunich, Special B) plus aromatic, biscuit and melanoidin (kilned specialties: honey
 * and victory with them); roast is Carafa, roast barley, chocolate and black (usually over 180 °L) and Crisp's amber
 * malt; acid malt is acid malt. Rice hulls aren't grist.
 */
export function grainKind(f: Pick<RFerm, "name" | "color" | "acidPct">): GrainKind {
  const n = f.name.toLowerCase();
  if (f.acidPct || /\b(acid|acidulated|sauer)/.test(n)) return "acid";
  if (/carafa|roast(ed)? barley|chocolate|black|\bpatent\b|midnight|de-?bittered|\bamber malt\b|coffee malt/.test(n) && !/crystal|caramel/.test(n)) return "roast";
  if (f.color >= 180 && !/crystal|caramel|special b|\bcara/.test(n)) return "roast";
  if (/crystal|caramel|\bcara|special b|\bdrc\b|dextrin|aromatic|biscuit|melanoid|\bhoney\b|victory|brumalt/.test(n)) return "crystal";
  if (/flaked barley|torrified barley/.test(n)) return "base";
  if (/wheat|\boats?\b|\brye\b|spelt|flaked|triticale/.test(n)) return "wheat";
  return "base";
}
/** a pound of the grain's acidity, as the sheet's acidity table works it out (mEq) */
export function grainAcidity(f: Pick<RFerm, "name" | "color" | "acidPct"> & { kind?: GrainKind }) {
  const L = f.color || 0;
  switch (f.kind || grainKind(f)) {
    case "base": return 0.28 * L;
    case "wheat": return 0.28 * L - 2.7;
    case "crystal": return 0.21 * L + 2.5;
    case "roast": return 38;
    case "acid": return 95; // Bru'n's acid malt strength setting 1, "the typical" 2–3% acid malt
  }
}

// ---------- salts (Water Adjustment) ----------
export type BrunSalt = "gypsum" | "cacl2" | "epsom" | "bakingSoda";
export type CaCl2Form = "dihydrate" | "anhydrous";
/** ppm each salt adds per gram in a gallon (the sheet's numbers) */
export const brunSaltPpm = (form: CaCl2Form = "dihydrate"): Record<BrunSalt, Partial<Record<"ca" | "mg" | "na" | "so4" | "cl" | "hco3", number>>> => ({
  gypsum: { ca: 61.5, so4: 147.43 },
  cacl2: form === "anhydrous" ? { ca: 95.4, cl: 168.79 } : { ca: 72.05, cl: 127.42 },
  epsom: { mg: 26.05, so4: 102.96 },
  bakingSoda: { na: 72.31, hco3: 191.88 },
});
/** in the mash, baking soda's bicarbonate counts by how much of it stays bicarbonate at the mash pH (the sheet's curve) */
const sodaShare = (phIn: number) => { const ph = Math.min(6, Math.max(5, phIn)); return Math.min(1, Math.max(0, 2 - (0.0349 * ph ** 4 - 0.5697 * ph ** 3 + 3.4089 * ph ** 2 - 8.7207 * ph + 8.8231))); };

// ---------- acids ----------
export type AcidKind = "lactic" | "phosphoric";
const ACID = {
  lactic: { pk: [3.86, 20, 20], mw: 90.08, density: (s: number) => 1000 * (-5.311e-8 * s ** 3 + 5.1587e-6 * s ** 2 + 2.32499e-3 * s + 0.9986) },
  phosphoric: { pk: [2.12, 7.2, 12.44], mw: 98, density: (s: number) => 1000 * (-8.333e-10 * s ** 4 + 2.6448e-7 * s ** 3 + 1.4442e-5 * s ** 2 + 5.4705e-3 * s + 0.9958) },
};
/** how much of the acid gives up its hydrogen at pH 5.4 (the sheet works it at 5.4) */
function charge(pk: number[], ph = 5.4) {
  const r1 = 10 ** (ph - pk[0]), r2 = 10 ** (ph - pk[1]), r3 = 10 ** (ph - pk[2]);
  const f0 = 1 / (1 + r1 + r1 * r2 + r1 * r2 * r3);
  return f0 * r1 + 2 * (r1 * r2 * f0) + 3 * (r1 * r2 * r3 * f0);
}
/** ppm of bicarbonate a ml of acid per gallon of mash water takes out (the sheet works it per liter: ÷ 3.785) */
export const acidHco3PerMlGal = (kind: AcidKind, strengthPct: number) => {
  const a = ACID[kind];
  return ((strengthPct / 100) * ((a.density(strengthPct) * charge(a.pk) * 61) / a.mw)) / 3.785;
};
export const ACID_DEFAULT_STRENGTH: Record<AcidKind, number> = { lactic: 88, phosphoric: 10 };

// ---------- the mash ----------
export type MashWaterIn = { ca: number; mg: number; na: number; so4: number; cl: number; hco3: number };
export type BrunInputs = {
  ferms: RFerm[]; /** grains in the mash (not late, not sugars, not hulls) */
  mashGal: number; /** all the water the salts go into */ waterGal: number;
  source: MashWaterIn; salts: Partial<Record<BrunSalt, number>>; /** grams, for all the water */
  acid: AcidKind; acidStrength: number; acidMl: number; /** ml, into the mash */
  smbPpm: number; cacl2Form: CaCl2Form;
};
export type BrunResult = { ph: number; water: MashWaterIn; ra: number; grainLb: number; ratio: number };

/** the mash pH and the mash water, as Bru'n Water works them out */
export function brunMash(x: BrunInputs): BrunResult {
  const mashed = x.ferms.filter((f) => f.lb > 0);
  const lb = mashed.reduce((a, f) => a + f.lb, 0);
  const gal = Math.max(x.waterGal, 0.01), mashGal = Math.max(x.mashGal, 0.00001);
  const ppm = brunSaltPpm(x.cacl2Form);
  const w: MashWaterIn = { ...x.source };
  let sodaHco3 = 0;
  for (const s of Object.keys(ppm) as BrunSalt[]) {
    const gpg = (x.salts[s] || 0) / gal;
    for (const [ion, v] of Object.entries(ppm[s])) {
      if (s === "bakingSoda" && ion === "hco3") { sodaHco3 = gpg * (v as number); continue; }
      w[ion as keyof MashWaterIn] += gpg * (v as number);
    }
  }
  // SMB: sodium and sulfate (the sheet's 0.24 and 1.01 per ppm)
  w.na += x.smbPpm * 0.24; w.so4 += x.smbPpm * 1.01;
  // the acid only goes in the mash; what it takes out of the bicarbonate
  const acidOut = acidHco3PerMlGal(x.acid, x.acidStrength) * (x.acidMl / mashGal);
  const grainAcid = mashed.reduce((a, f) => a + f.lb * grainAcidity(f), 0);
  const ratio = lb ? (mashGal * 4) / lb : 0;
  const liters = 3.785 * mashGal;
  const phAt = (hco3: number) => {
    const ra = hco3 * (50 / 61) * (1 + 2e-4) - (w.ca * 0.7143 + w.mg * 0.5879);
    const alkMeq = (liters * ra) / 50;
    const z = (grainAcid - (alkMeq * ratio) / 1.5) / liters;
    const p = 5.76 - 0.17 * z;
    return { ph: p < 0 ? 0.1 : p - (x.smbPpm / 100) * 0.1, ra };
  };
  // baking soda's bicarbonate depends on the mash pH it lands at: settle it in a few rounds
  let ph = 5.4, out = phAt(w.hco3 - acidOut);
  for (let i = 0; i < 8; i++) { out = phAt(w.hco3 + sodaHco3 * sodaShare(ph) - acidOut); ph = out.ph; }
  w.hco3 = w.hco3 + sodaHco3 * sodaShare(ph) - acidOut; // can go below zero, as the sheet shows it
  return { ph: lb ? out.ph : 0, water: w, ra: out.ra, grainLb: lb, ratio };
}

/**
 * The salts that bring the water to a target profile: Epsom for the magnesium, calcium chloride for the chloride,
 * gypsum for the rest of the sulfate (Bru'n: match the profile's flavor ions and let calcium fall where it falls, but at
 * least 40 ppm: below that, gypsum and calcium chloride go up together, the sulfate-to-chloride balance kept).
 * Grams for all the water, to 0.1 g.
 */
export function brunSalts(target: MashWaterIn, source: MashWaterIn, waterGal: number, smbPpm: number, form: CaCl2Form = "dihydrate"): Record<"gypsum" | "cacl2" | "epsom", number> {
  // Nick's rule (Dec 6 2026: "always preference gypsum and calcium chloride first, and then Epsom and baking soda"):
  // calcium chloride for the chloride, gypsum for the sulfate (at least half of what's needed, so it's always in a mash
  // that wants sulfate), Epsom only for the magnesium and only as far as the sulfate has room, baking soda (brunToPh)
  // only if the mash pH needs raising. The metabisulfite's own sulfate counts.
  const ppm = brunSaltPpm(form);
  const need = (ion: "mg" | "so4" | "cl", have: number) => Math.max(0, target[ion] - have);
  const cacl2 = need("cl", source.cl) / ppm.cacl2.cl!;
  const so4 = Math.max(0, target.so4 - source.so4 - smbPpm * 1.01);
  const gypMin = (so4 * 0.5) / ppm.gypsum.so4!;
  const epsom = Math.min(need("mg", source.mg) / ppm.epsom.mg!, Math.max(0, so4 - gypMin * ppm.gypsum.so4!) / ppm.epsom.so4!);
  let gypsum = Math.max(gypMin, (so4 - epsom * ppm.epsom.so4!) / ppm.gypsum.so4!);
  let cacl2b = cacl2;
  const ca = source.ca + gypsum * ppm.gypsum.ca! + cacl2 * ppm.cacl2.ca!;
  const caFloor = Math.min(40, target.ca);
  if (ca < caFloor && gypsum + cacl2 > 0) { const k = (caFloor - source.ca) / (ca - source.ca || 1); gypsum *= k; cacl2b *= k; }
  const g = (gpg: number) => Math.round(gpg * waterGal * 10) / 10;
  return { gypsum: g(gypsum), cacl2: g(cacl2b), epsom: g(epsom) };
}

/**
 * How close is close enough: Bru'n's green range, a tenth either side of the target (Nick, Dec 6 2026: "wouldn't have
 * adjusted any acid if it's within its little green scale"). Inside it nothing is added; outside it, acid or baking soda
 * brings it back to the target.
 */
export const PH_BAND = 0.1;
export const phInBand = (ph: number, targetPh: number) => Math.abs(ph - targetPh) <= PH_BAND + 0.005;
/** acid (ml) to bring the mash down to the target pH, or baking soda (g) to bring it up; to 0.1; none inside the green range */
export function brunToPh(base: BrunInputs, targetPh: number): { acidMl: number; bakingSoda: number; ph: number } {
  const at = (acidMl: number, soda: number) => brunMash({ ...base, acidMl, salts: { ...base.salts, bakingSoda: soda } }).ph;
  const p0 = at(0, 0);
  if (!p0) return { acidMl: 0, bakingSoda: 0, ph: 0 };
  if (phInBand(p0, targetPh)) return { acidMl: 0, bakingSoda: 0, ph: p0 };
  const solve = (f: (v: number) => number, hi: number) => { let lo = 0; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; } return (lo + hi) / 2; };
  if (p0 > targetPh + 0.005) {
    const ml = Math.round(solve((m) => at(m, 0) - targetPh, 200) * 10) / 10;
    return { acidMl: ml, bakingSoda: 0, ph: at(ml, 0) };
  }
  if (p0 < targetPh - 0.005) {
    const g = Math.round(solve((s) => targetPh - at(0, s), 200) * 10) / 10;
    return { acidMl: 0, bakingSoda: g, ph: at(0, g) };
  }
  return { acidMl: 0, bakingSoda: 0, ph: p0 };
}

// ---------- the plan: what to aim for, worked out from the beer (Nick, Dec 6 2026: "I'm just ok at water. You should be
// able to do better") ----------
/** Bru'n's RO water, the base Nick's sheets use (not pure zero: a little sodium and bicarbonate) */
export const BRUN_RO: MashWaterIn & { name: string } = { name: "RO Water", ca: 1, mg: 0, na: 8, so4: 1, cl: 4, hco3: 16 };

type Beer = { srm: number; buGu: number; ibu: number; style?: string };
const has = (s: string | undefined, re: RegExp) => !!s && re.test(s.toLowerCase());
const HAZY = /hazy|neipa|new england|juicy/;
const SOFT_PALE = /pils|pilsner|helles|kölsch|kolsch|light lager|lite|cream ale/;
const CRISP = /witbier|\bwit\b|saison|berliner|gose|lambic|gueuze|kriek|sour|tart|grisette|kölsch|kolsch|pils/;
const MALTY = /stout|porter|scotch|wee heavy|bock|dunkel|brown|barleywine|old ale|mild|quad|dubbel|schwarz|marzen|märzen|oktoberfest|festbier|amber lager|vienna/;
const HOPPY = /ipa|pale ale|bitter|esb|\bapa\b|double ipa|imperial ipa|west coast/;

/** the profile that suits the beer: its color family by SRM, then Full / Balanced / Dry by how hop- or malt-led it is */
export function pickProfile(b: Beer): BrunProfile {
  const by = (n: string) => BRUN_PROFILES.find((p) => p.name === n)!;
  if (has(b.style, HAZY)) return by("NEIPA");
  if (has(b.style, SOFT_PALE) && b.srm < 6.5) return by("PseudoBohPils");
  const fam = colorFamily(b.srm);
  const hoppy = has(b.style, HOPPY) || b.buGu >= 0.75;
  const malty = !hoppy && (has(b.style, MALTY) || b.buGu <= 0.4);
  return by(`${fam} ${hoppy ? "Dry" : malty ? "Full" : "Balanced"}`);
}
/** the mash pH to aim for: crisp and tart styles low, pale 5.3–5.4, darker higher (Bru'n's ranges) */
export function pickPh(b: Beer): number {
  if (has(b.style, CRISP)) return 5.25;
  if (b.srm >= 30) return 5.5;
  if (b.srm >= 17.5) return 5.45;
  if (b.srm >= 7) return 5.4;
  return 5.35;
}

/** what a finished mash water says about the beer: things worth fixing or knowing */
export function waterFlags(w: MashWaterIn, b: Beer, ph: number, targetPh: number): string[] {
  const out: string[] = [];
  const ratio = w.cl > 0 ? w.so4 / w.cl : 99;
  if (has(b.style, HAZY) && ratio > 1) out.push(`Sulfate is over chloride (${r(ratio, 1)}:1); a hazy, juicy beer usually wants chloride ahead.`);
  if ((has(b.style, HOPPY) || b.buGu >= 0.75) && !has(b.style, HAZY) && ratio < 0.8) out.push(`Chloride is ahead of sulfate (${r(ratio, 1)}:1); a hop-forward beer usually finishes crisper with sulfate ahead.`);
  if (w.ca < 39.5 && !has(b.style, SOFT_PALE)) out.push(`Calcium is ${r(w.ca, 0)} ppm; ales do better with at least 40 (yeast, clarity, oxalate).`);
  if (w.mg > 30) out.push(`Magnesium is ${r(w.mg, 0)} ppm; over 30 can taste sour or bitter.`);
  if (w.na > 100) out.push(`Sodium is ${r(w.na, 0)} ppm; over 100 can taste salty or harsh.`);
  if (w.so4 > 400) out.push(`Sulfate is ${r(w.so4, 0)} ppm; that's very high, even for an IPA.`);
  if (ph && !phInBand(ph, targetPh)) out.push(`Mash pH ${ph.toFixed(2)} is outside ${(targetPh - PH_BAND).toFixed(2)}–${(targetPh + PH_BAND).toFixed(2)} (aiming ${targetPh.toFixed(2)}).`);
  return out;
}
const r = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

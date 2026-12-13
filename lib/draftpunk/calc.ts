/**
 * DraftPunk's brewing math: the same calculations BeerSmith does (gravity, bitterness, color, alcohol, volumes, mash,
 * water and pH, yeast, carbonation, and the brewing tools), in US units. Pure functions, no database, so the recipe
 * builder can run them on every keystroke and the server can check them.
 */
import type { Calc, Equipment, Fermentable, IbuMethod, Recipe, RFerm, RHop, Salts, WaterProfile, Weather } from "./types";
import { GEAR_KEYS } from "./types";
import type { WaterPlan } from "./types";
import { BRUN_PROFILES, BRUN_RO, brunMash, brunSalts, brunToPh, grainKind, waterFlags, ACID_DEFAULT_STRENGTH } from "./brunwater";
import { centerProfile, rangeFlags, waterFamily } from "./waterStyles";
import { styleById } from "./styles";
export type { Salts };

export const r1 = (n: number, d = 1) => { const p = 10 ** d; return Math.round((Number.isFinite(n) ? n : 0) * p) / p; };
export const sgFmt = (g: number) => (Number.isFinite(g) && g > 0 ? g.toFixed(3) : "-.---");
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// ---------- gravity units ----------
/** °Plato from specific gravity */
export const plato = (sg: number) => -616.868 + 1111.14 * sg - 630.272 * sg * sg + 135.997 * sg * sg * sg;
/** specific gravity from °Plato */
export const sgFromPlato = (p: number) => 1 + p / (258.6 - (p / 258.2) * 227.1);
/** Brix and Plato are close enough for brewing */
export const brix = plato;

// ---------- fermentables ----------
/** fermentables that go through the mash (their sugar is limited by efficiency); the rest give all of theirs */
export const isMashed = (f: Pick<Fermentable, "type">) => f.type === "grain" || f.type === "adjunct";
/**
 * A process aid in the grain bill: rice or oat hulls, anything that gives no sugar (Nick, Nov 24 2026: "it's a tool to
 * make sure the mash doesn't get stuck… I shouldn't see it as part of the percentage"). Added by weight; never part of
 * the grist's percents, so the recipe's percents stay the same with or without it.
 */
export const isAid = (f: Pick<Fermentable, "name" | "potential">) => f.potential <= 1.001 || /\bhulls?\b/i.test(f.name);
/** the pH a malt gives on its own in distilled water, from what it is when the library doesn't say */
export function diPh(f: Fermentable): number {
  if (f.diPh) return f.diPh;
  const n = f.name.toLowerCase();
  if (/acid/.test(n)) return 4.2;
  if (/crystal|caramel|cara(?!fa)|special b/.test(n)) return 5.22 - 0.00504 * f.color;
  if (f.color >= 200 || /roast|black|chocolate|carafa|patent/.test(n)) return 4.7;
  if (/flaked|torrified|rice|corn|oats|unmalted|raw/.test(n) || f.type === "adjunct") return 6.0;
  if (/wheat|rye/.test(n)) return 6.04;
  if (f.color <= 3) return 5.75;
  return clamp(5.72 - 0.0066 * (f.color - 3), 5.2, 5.75);
}

// ---------- weather ----------
/**
 * How much faster or slower an outdoor kettle boils off than on a calm 70°F, 50% humidity day. Cool air pulls more heat
 * and steam off the kettle, dry air takes up more vapor, and wind does both; hot humid days slow it down. Kept gentle
 * (about ±15% across normal brewing weather) and corrected by each brewer's own logs (learnedBoilOff).
 */
export function weatherFactor(w?: Weather) {
  if (!w) return 1;
  const t = clamp(w.tempF, 0, 110), rh = clamp(w.rh, 0, 100), wind = clamp(w.windMph, 0, 40);
  return clamp(1 + 0.004 * (70 - t) + 0.0015 * (50 - rh) + 0.008 * wind, 0.7, 1.5);
}
/** the equipment's calm-day boil-off worked out from a brew day's real one and its weather */
export const calmBoilOff = (actualGalHr: number, w?: Weather) => actualGalHr / weatherFactor(w);

// ---------- volumes ----------
export function volumes(e: Equipment, w?: Weather) {
  const intoFerm = e.batchGal;
  const postBoilCold = intoFerm + e.trubGal;
  const postBoilHot = postBoilCold / (1 - (e.shrinkPct || 0) / 100);
  const boilOff = e.boilOffGal * weatherFactor(e.indoors ? undefined : w);
  const preBoil = postBoilHot + (boilOff * e.boilMin) / 60;
  return { intoFerm, postBoilCold, postBoilHot, preBoil, boilOff, bottled: Math.max(0, intoFerm - e.fermLossGal) };
}

/** the boiling point at an elevation, °F (about 1°F lower for every 500 ft) */
export const boilPointF = (ft: number) => 212 - (ft || 0) / 500;

// ---------- hops ----------
/** how much faster or slower alpha acids turn bitter at a temperature than at 212°F (Arrhenius, Malowicki's 98.6 kJ/mol) */
export function tempFactor(tempF: number) {
  const k = (f: number) => (f - 32) * (5 / 9) + 273.15;
  return Math.exp(-(98600 / 8.314) * (1 / k(tempF) - 1 / k(212)));
}
const tinsethUtil = (g: number, min: number) => 1.65 * Math.pow(0.000125, g - 1) * ((1 - Math.exp(-0.04 * min)) / 4.15);
const ragerUtil = (min: number) => Math.max(0, (18.11 + 13.86 * Math.tanh((min - 31.32) / 18.27)) / 100);
const GARETZ: [number, number][] = [[0, 0], [10, 0], [15, 2], [20, 5], [25, 8], [30, 11], [35, 14], [40, 16], [45, 18], [50, 19], [60, 20], [70, 21], [80, 22], [90, 23], [300, 23]];
const garetzUtil = (min: number) => {
  for (let i = 1; i < GARETZ.length; i++) {
    const [t1, u1] = GARETZ[i - 1], [t2, u2] = GARETZ[i];
    if (min <= t2) return (u1 + ((u2 - u1) * (min - t1)) / (t2 - t1)) / 100;
  }
  return 0.23;
};

/** the minutes a hop addition counts for, and at what temperature */
function hopTime(h: RHop, e: Equipment): { min: number; scale: number } {
  const bp = boilPointF(e.elevationFt);
  const elev = tempFactor(bp);
  switch (h.use) {
    case "boil": return { min: Math.min(h.min, e.boilMin), scale: elev };
    case "first_wort": return { min: e.boilMin, scale: elev * 1.1 };
    case "mash": return { min: e.boilMin, scale: elev * 0.2 };
    case "whirlpool": return { min: h.min, scale: tempFactor(Math.min(h.tempF || 180, bp)) };
    default: return { min: 0, scale: 0 };
  }
}

/** IBUs from each hop addition, by the chosen formula */
export function hopIbus(hops: RHop[], e: Equipment, boilGravity: number, method: IbuMethod, w?: Weather): Record<string, number> {
  const v = volumes(e, w).postBoilCold;
  const out: Record<string, number> = {};
  const util = (e.hopUtilPct || 100) / 100;
  const formBonus = (h: RHop) => (h.form === "pellet" || !h.form ? 1.1 : h.form === "extract" ? 1.2 : 1);
  if (method === "garetz") {
    // Garetz depends on the beer's own bitterness (hopping rate): settle it by going round a few times
    let total = 0;
    for (let pass = 0; pass < 6; pass++) {
      const gf = boilGravity > 1.05 ? (boilGravity - 1.05) / 0.2 + 1 : 1;
      const hf = (volumes(e, w).postBoilHot / v) * (total / 260) + 1;
      const tf = ((e.elevationFt || 0) / 550) * 0.02 + 1;
      let sum = 0;
      for (const h of hops) {
        const t = hopTime(h, e);
        const ibu = t.min > 0 ? (garetzUtil(t.min) * t.scale * util * (h.alpha / 100) * h.oz * 7490 * formBonus(h)) / (v * gf * hf * tf) : 0;
        out[h.lid] = ibu; sum += ibu;
      }
      total = sum;
    }
    return out;
  }
  for (const h of hops) {
    const t = hopTime(h, e);
    if (t.min <= 0 || t.scale <= 0) { out[h.lid] = 0; continue; }
    let u: number;
    if (method === "rager") {
      const ga = boilGravity > 1.05 ? (boilGravity - 1.05) / 0.2 : 0;
      u = ragerUtil(t.min) / (1 + ga);
    } else u = tinsethUtil(boilGravity, t.min);
    out[h.lid] = (u * t.scale * util * formBonus(h) * (h.alpha / 100) * h.oz * 7490) / v;
  }
  return out;
}

// ---------- color ----------
/** Morey's formula: SRM from malt color units */
export const moreySrm = (mcu: number) => (mcu > 0 ? 1.4922 * Math.pow(mcu, 0.6859) : 0);
const SRM_RGB = ["#FFE699", "#FFD878", "#FFCA5A", "#FFBF42", "#FBB123", "#F8A600", "#F39C00", "#EA8F00", "#E58500", "#DE7C00", "#D77200", "#CF6900", "#CB6200", "#C35900", "#BB5100", "#B54C00", "#B04500", "#A63E00", "#A13700", "#9B3200", "#952D00", "#8E2900", "#882300", "#821E00", "#7B1A00", "#771900", "#701400", "#6A0E00", "#660D00", "#5E0B00", "#5A0A02", "#600903", "#520907", "#4C0505", "#470606", "#440607", "#3F0708", "#3B0607", "#3A070B", "#36080A"];
/** the beer's color on screen for an SRM */
export const srmColor = (srm: number) => (srm <= 0 ? "#FFF4C2" : SRM_RGB[clamp(Math.round(srm), 1, 40) - 1]);

// ---------- alcohol ----------
export const abvOf = (og: number, fg: number) => Math.max(0, (og - fg) * 131.25);
/** the "alternate" formula, closer for big beers */
export const abvAlt = (og: number, fg: number) => Math.max(0, ((76.08 * (og - fg)) / (1.775 - og)) * (fg / 0.794));
/** calories in 12 oz */
export function calories(og: number, fg: number) {
  const oe = plato(og), ae = plato(fg);
  const re = 0.1808 * oe + 0.8192 * ae;
  const abw = (oe - re) / (2.0665 - 0.010665 * oe);
  return Math.max(0, (6.9 * abw + 4.0 * (re - 0.1)) * fg * 3.55);
}
/** carbohydrates in 12 oz, grams (the real extract left in the beer; Nick, Dec 12 2026, for his health tracker) */
export function carbs(og: number, fg: number) {
  const re = 0.1808 * plato(og) + 0.8192 * plato(fg);
  return Math.max(0, (re - 0.1) * fg * 3.55);
}

// ---------- water ----------
/** ppm each salt adds per gram in a gallon */
export const SALT_PPM: Record<keyof Omit<Salts, "lacticMl" | "phosphoricMl">, Partial<Record<keyof WaterProfile, number>>> = {
  gypsum: { ca: 61.5, so4: 147.4 },
  cacl2: { ca: 72.0, cl: 127.4 },
  epsom: { mg: 26.1, so4: 102.9 },
  nacl: { na: 103.9, cl: 160.3 },
  bakingSoda: { na: 72.3, hco3: 191.9 },
  chalk: { ca: 105.8, hco3: 321.8 },
  // sodium metabisulfite (LODO): sodium, and sulfate once it has scavenged the oxygen
  smb: { na: 63.9, so4: 267.0 },
};
export const SALT_LABEL: Record<keyof typeof SALT_PPM, string> = { gypsum: "Gypsum (CaSO4)", cacl2: "Calcium chloride", epsom: "Epsom salt (MgSO4)", nacl: "Table salt (NaCl)", bakingSoda: "Baking soda", chalk: "Chalk (CaCO3)", smb: "Sodium metabisulfite (SMB)" };

/** the water after salts are added to `gal` of it */
export function treatWater(src: WaterProfile, salts: Salts, gal: number): WaterProfile {
  const w = { ...src, name: `${src.name} + salts` };
  if (gal <= 0) return w;
  for (const k of Object.keys(SALT_PPM) as (keyof typeof SALT_PPM)[]) {
    const g = salts[k] || 0;
    for (const [ion, ppm] of Object.entries(SALT_PPM[k])) (w as Record<string, number | string>)[ion] = (w[ion as keyof WaterProfile] as number) + (g * (ppm as number)) / gal;
  }
  return w;
}
/** grams of sodium metabisulfite for a LODO dose (mg per liter) in `gal` of water */
export const smbGrams = (mgL: number, gal: number) => (mgL * gal * 3.785) / 1000;
/** residual alkalinity, ppm as CaCO3 (Kolbach) */
export const residualAlk = (w: WaterProfile) => w.hco3 * (50 / 61) - w.ca * 0.713 - w.mg * 0.588;
/** chloride to sulfate: below 0.77 hoppy and dry, over 1.3 malty and full */
export const clSo4 = (w: WaterProfile) => (w.so4 > 0 ? w.cl / w.so4 : 0);

const BUFFER = 40; // mEq per kg of grain per pH unit
const LACTIC_MEQ_ML = 11.8; // 88% lactic acid
const PHOSPHORIC_MEQ_ML = 1.1; // 10% phosphoric acid

/** the mash pH: each malt's own pH in distilled water, moved by the water's alkalinity and any acid */
export function mashPh(ferms: RFerm[], mashWater: WaterProfile, mashGal: number, salts: Salts): number {
  const mashed = ferms.filter((f) => isMashed(f) && !f.late && f.lb > 0);
  const lb = mashed.reduce((a, f) => a + f.lb, 0);
  if (!lb) return 0;
  const di = mashed.reduce((a, f) => a + diPh(f) * f.lb, 0) / lb;
  const kg = lb * 0.4536, liters = mashGal * 3.785;
  const alkMeq = (residualAlk(mashWater) / 50) * liters;
  const acidMalt = mashed.reduce((a, f) => a + (f.acidPct ? ((f.lb * 453.6 * f.acidPct) / 100 / 90.08) * 1000 : 0), 0);
  const acidMeq = (salts.lacticMl || 0) * LACTIC_MEQ_ML + (salts.phosphoricMl || 0) * PHOSPHORIC_MEQ_ML + acidMalt;
  return di + (alkMeq - acidMeq) / (BUFFER * kg);
}
/** ml of 88% lactic acid to bring the mash from one pH to another */
export const lacticFor = (fromPh: number, toPh: number, grainLb: number) => Math.max(0, ((fromPh - toPh) * BUFFER * grainLb * 0.4536) / LACTIC_MEQ_ML);

// ---------- mash ----------
/** strike water temperature for a first rest (Palmer: Tw = (0.2/r)(T1 − Tg) + T1) */
export const strikeTemp = (ratioQtLb: number, grainF: number, targetF: number) => (0.2 / Math.max(0.5, ratioQtLb)) * (targetF - grainF) + targetF;
/** quarts of near-boiling water to raise the mash from one rest to the next */
export const infusionQt = (fromF: number, toF: number, grainLb: number, waterQt: number, hotF = 210) => ((toF - fromF) * (0.2 * grainLb + waterQt)) / Math.max(1, hotF - toF);

/** a full-volume mash (no-sparge, BIAB): all the water is in from the start, so a later step is heated, never infused
 *  (Dec 5 2026: a no-sparge 5 gal batch read 15.2 gal of water, the 168° mash-out "infused" with 5 gal of boiling water) */
export const fullVolume = (r: Pick<Recipe, "type" | "mash">) => r.type === "biab" || r.mash.sparge === "none";
export function mashWater(r: Recipe, preBoilGal: number) {
  const e = r.equipment;
  const lb = r.ferms.filter((f) => isMashed(f) && !f.late).reduce((a, f) => a + f.lb, 0);
  // recirculating mashes lose a little to evaporation over the whole mash
  const mashMin = r.mash.steps.reduce((a, s) => a + (s.min || 0), 0);
  const total = preBoilGal + lb * e.absorbGalPerLb + e.tunDeadGal + ((e.mashEvapGalPerHr || 0) * mashMin) / 60;
  const steps = r.mash.steps;
  const first = steps[0];
  let mashQt = (r.mash.ratio || 1.5) * lb;
  if (fullVolume(r)) mashQt = total * 4;
  const strike = first ? strikeTemp(mashQt / Math.max(lb, 0.01), r.mash.grainTempF, first.tempF) : 0;
  let water = mashQt;
  for (let i = 1; i < steps.length; i++) {
    const s = steps[i];
    if (s.kind === "infusion" && !fullVolume(r)) water += s.addQt ?? infusionQt(steps[i - 1].tempF, s.tempF, lb, water);
  }
  const mashGal = water / 4;
  return { grainLb: lb, totalGal: total, mashGal, strikeGal: mashQt / 4, spargeGal: Math.max(0, total - mashGal), strikeF: strike };
}

// ---------- yeast ----------
/** billions of cells a batch wants: 0.75 million per ml per °Plato for ales, 1.5 for lagers (doubled over 1.060 is in the rate) */
export function cellsNeeded(og: number, gal: number, lager: boolean) {
  const rate = (lager ? 1.5 : 0.75) * (og > 1.06 && !lager ? 1.33 : 1);
  return (rate * gal * 3785.4 * plato(og)) / 1000;
}
/** how much of a liquid pack is still alive (about 0.7% a day from packing) */
export const viability = (packDate?: string) => {
  if (!packDate) return 0.9;
  const days = (Date.now() - new Date(packDate).getTime()) / 86400000;
  return clamp(0.97 - 0.007 * Math.max(0, days), 0.1, 0.97);
};
/** a starter's new cells (Braukaiser's growth model on a stir plate; about 60% of that without one) */
export function starterGrowth(startB: number, liters: number, stir: boolean) {
  const extractG = liters * 100; // 1.036 starter wort is about 100 g of extract a liter
  const inoc = startB / Math.max(extractG, 1);
  const perG = inoc < 1.4 ? 1.4 : Math.max(0, 2.33 - 0.67 * inoc);
  const grown = perG * extractG * (stir ? 1 : 0.6);
  return { endB: startB + grown, grownB: grown, inoc };
}

// ---------- carbonation ----------
/** CO2 left in the beer after fermenting at its warmest temperature, volumes */
export const residualCo2 = (tempF: number) => 3.0378 - 0.050062 * tempF + 0.00026555 * tempF * tempF;
/** ounces of priming sugar for a batch */
export function primingOz(gal: number, vols: number, tempF: number, kind: "corn_sugar" | "table_sugar" | "dme" | "honey" = "corn_sugar") {
  const grams = 15.195 * gal * Math.max(0, vols - residualCo2(tempF));
  const f = { corn_sugar: 1, table_sugar: 0.91, dme: 1.47, honey: 1.25 }[kind];
  return (grams * f) / 28.35;
}
/** keg regulator PSI for a CO2 level at a serving temperature */
export const kegPsi = (vols: number, tempF: number) => Math.max(0, -16.6999 - 0.0101059 * tempF + 0.00116512 * tempF * tempF + 0.173354 * tempF * vols + 4.24267 * vols - 0.0684226 * vols * vols);

/**
 * Spunding: the gravity to cap the fermenter at (a few points above FG, so the yeast's last sugar makes the CO2) and the
 * valve's PSI to hold the CO2 target at the fermenting temperature. Each gravity point left makes about 0.5 g/L of CO2,
 * about 0.25 volumes: 3 points covers a beer that starts near 1 volume going to 2.4–2.6.
 */
/** what the spunding valve can be set to on this gear: under the fermenter's rating (60% of it) and the valve's own top */
export function valvePsi(want: number, e: { fermenterMaxPsi?: number; valveMaxPsi?: number }) {
  let p = want;
  if (e.fermenterMaxPsi) p = Math.min(p, Math.round(e.fermenterMaxPsi * 0.6));
  if (e.valveMaxPsi) p = Math.min(p, e.valveMaxPsi);
  return p;
}

export function spundPlan(fg: number, vols: number, fermF: number, pts?: number) {
  const residual = residualCo2(fermF);
  const needPts = pts ?? Math.max(2, Math.ceil((vols - residual) / 0.25));
  return { capSg: fg + needPts / 1000, psi: kegPsi(vols, fermF), pts: needPts, residual };
}

/**
 * Fermentation CO2 for purging kegs (Nick, Nov 24 2026: "I harvest CO2 for transfers"). Fermentation makes about as much
 * CO2 by weight as alcohol (0.96 g per g of ethanol); a liter of CO2 weighs about 1.84 g at room temperature. Only what
 * comes off before the spunding valve goes on can be harvested, and the first ~10% pushes the headspace air out, so it's
 * left out. A 5 gal (19 L) corny filled with sanitizer and pushed empty takes about 19 L to fill with pure CO2.
 */
export function co2Harvest(og: number, fg: number, gal: number, capSg?: number) {
  const liters = gal * 3.785;
  const ethanolG = (sg1: number, sg2: number) => (abvOf(sg1, sg2) / 100) * liters * 1000 * 0.789;
  const total = (ethanolG(og, fg) * 0.96) / 1.84;
  const before = capSg && capSg > fg ? (ethanolG(og, capSg) * 0.96) / 1.84 : total;
  const usable = before * 0.9;
  return { totalL: total, usableL: usable, kegs: Math.floor(usable / 19) };
}

// ---------- tools ----------
/** a hydrometer reading taken warm, corrected to its calibration temperature */
export function hydroCorrect(sg: number, tempF: number, calF = 60) {
  const f = (t: number) => 1.00130346 - 0.000134722124 * t + 0.00000204052596 * t * t - 0.00000000232820948 * t * t * t;
  return sg * (f(tempF) / f(calF));
}
/** refractometer before fermenting: Brix to SG (wort correction factor 1.04) */
export const refracOg = (brixReading: number, wcf = 1.04) => sgFromPlato(brixReading / wcf);
/** refractometer after fermenting (Sean Terrill's cubic), from the starting and current Brix */
export function refracFg(bi: number, bf: number, wcf = 1.04) {
  const i = bi / wcf, f = bf / wcf;
  return 1 - 0.0044993 * i + 0.011774 * f + 0.00027581 * i * i - 0.0012717 * f * f - 0.0000072800 * i * i * i + 0.000063293 * f * f * f;
}
/** water to add (gal) to bring a wort down to a gravity, or the gravity after boiling down */
export const dilute = (gal: number, sg: number, targetSg: number) => (gal * (sg - 1)) / Math.max(targetSg - 1, 0.0001) - gal;
export const afterBoil = (gal: number, sg: number, newGal: number) => 1 + (gal * (sg - 1)) / Math.max(newGal, 0.01);
/** the mash efficiency reached on brew day, from the pre-boil gravity and volume (extracts and late sugars left out) */
export function mashEffReached(r: Recipe, preBoilSg: number, preBoilGal: number) {
  let pts = 0, extractPts = 0;
  for (const f of r.ferms) { if (f.late) continue; const p = (f.potential - 1) * 1000 * f.lb; if (isMashed(f)) pts += p; else extractPts += p; }
  if (!pts) return 0;
  return clamp((((preBoilSg - 1) * 1000 * preBoilGal - extractPts) / pts) * 100, 0, 120);
}
/** the boil-off rate reached on brew day, gal per hour */
export const boilOffReached = (preBoilGal: number, postBoilGal: number, minutes: number) => Math.max(0, ((preBoilGal - postBoilGal) * 60) / Math.max(minutes, 1));
/** brewhouse efficiency on brew day, for the record */
export function brewhouseReached(r: Recipe, og: number, galIntoFerm: number) {
  let pts = 0, extractPts = 0;
  for (const f of r.ferms) { const p = (f.potential - 1) * 1000 * f.lb; if (isMashed(f)) pts += p; else extractPts += p; }
  if (!pts) return 0;
  return clamp((((og - 1) * 1000 * galIntoFerm - extractPts) / pts) * 100, 0, 120);
}

// ---------- the whole recipe ----------
export function calcRecipe(r: Recipe): Calc {
  const e = r.equipment;
  const v = volumes(e, r.weather);
  const eff = (e.mashEff || 75) / 100;
  const notes: string[] = [];
  // Sugar is followed through the brewery: the mash puts grain sugar in the kettle at the mash efficiency; extracts and
  // sugars add all of theirs; the boil only takes water away; losses (trub, dead space) take wort at the same gravity.
  let kettlePts = 0, latePts = 0, simplePts = 0, unfermPts = 0, maxGrainPts = 0, mcu = 0;
  // the grist the percents are of: process aids (rice hulls) aren't part of it
  const totalLb = r.ferms.filter((f) => !isAid(f)).reduce((a, f) => a + (f.lb || 0), 0);
  const fermPct: Record<string, number> = {};
  for (const f of r.ferms) {
    const ppg = (f.potential - 1) * 1000 * (f.lb || 0);
    const pts = isMashed(f) ? ppg * eff : ppg;
    if (isMashed(f)) maxGrainPts += ppg;
    if (f.late) latePts += pts; else kettlePts += pts;
    if (/lactose|maltodextrin/i.test(f.name)) unfermPts += pts;
    // sugars, honey and juice ferment out all the way
    else if (["sugar", "honey", "juice", "fruit"].includes(f.type)) simplePts += pts;
    mcu += (f.color * (f.lb || 0)) / Math.max(e.batchGal, 0.1);
    fermPct[f.lid] = totalLb && !isAid(f) ? (f.lb / totalLb) * 100 : 0;
    if (f.maxPct && fermPct[f.lid] > f.maxPct + 0.5) notes.push(`${f.name} is ${r1(fermPct[f.lid])}% of the grain bill; most recipes keep it under ${f.maxPct}%.`);
  }
  const allPts = kettlePts + latePts;
  const og = 1 + allPts / Math.max(v.postBoilCold, 0.1) / 1000;
  const preBoilGravity = 1 + kettlePts / Math.max(v.preBoil, 0.1) / 1000;
  const postBoilGravity = 1 + kettlePts / Math.max(v.postBoilCold, 0.1) / 1000;
  // how much of the possible sugar ended up in the fermenter: grain potential plus extracts and sugars
  const brewhouseEff = maxGrainPts ? (((og - 1) * 1000 * e.batchGal - (allPts - maxGrainPts * eff)) / maxGrainPts) * 100 : 0;
  const boilGravity = (preBoilGravity + postBoilGravity) / 2;

  const ibus = hopIbus(r.hops, e, boilGravity, r.ibuMethod, r.weather);
  const ibu = Object.values(ibus).reduce((a, b) => a + b, 0);

  const att = Math.max(0, ...r.yeasts.map((y) => y.attenuation || 0)) / 100 || 0.75;
  const ogPts = (og - 1) * 1000;
  const share = (p: number) => (allPts ? p / allPts : 0);
  const simpleShare = share(simplePts), unfermShare = share(unfermPts);
  // simple sugars ferment completely; the rest by the yeast's attenuation; a hotter mash leaves a little more sweetness
  // the sugar rest that sets the body: the longest rest between 140 and 162°F (mash out doesn't count)
  const rests = r.mash.steps.filter((s) => s.tempF >= 140 && s.tempF <= 162).sort((a, b) => b.min - a.min);
  const mashF = rests[0]?.tempF ?? 152;
  const mashAdj = r.type === "extract" ? 0 : clamp((mashF - 152) * 0.006, -0.05, 0.08);
  const effAtt = clamp(att - mashAdj, 0.3, 1);
  // malt sugar by the yeast's attenuation, simple sugars all the way, lactose not at all
  // no yeast picked yet: a typical ale yeast (75%), as BeerSmith does, so FG and ABV still mean something
  const fg = 1 + (ogPts * (1 - simpleShare - unfermShare) * (1 - effAtt) + ogPts * unfermShare) / 1000;
  if (!r.yeasts.length && ogPts > 0) notes.push("No yeast picked: FG and ABV assume a typical yeast (75% attenuation).");

  const srm = moreySrm(mcu);
  const mw = mashWater(r, v.preBoil);
  const waterPlan = planWater(r, mw, { srm, buGu: ogPts ? ibu / ogPts : 0, ibu });
  const ph = waterPlan.ph;
  const treated: WaterProfile = { ...waterPlan.source, ...brunWaterOf(r, waterPlan), name: `${waterPlan.source.name} + salts` };

  if (e.kettleGal && v.preBoil > e.kettleGal) notes.push(`The pre-boil volume (${r1(v.preBoil, 2)} gal) is more than the kettle holds (${e.kettleGal} gal).`);
  const maxPsi = e.fermenterMaxPsi;
  const spundPsi = r.carb.method === "spund" ? kegPsi(r.carb.vols, Math.max(...r.ferment.map((s) => s.tempF), 60)) : 0;
  const stepPsi = Math.max(0, ...r.ferment.map((s) => s.psi || 0));
  if (maxPsi && Math.max(spundPsi, stepPsi) > maxPsi * 0.85) notes.push(`${r1(Math.max(spundPsi, stepPsi), 0)} PSI is close to or over the ${e.fermenterName || "fermenter"}'s ${maxPsi} PSI rating; carbonate the rest in the keg.`);
  if (e.fermenterGal && e.batchGal > e.fermenterGal * 0.85) notes.push(`The batch leaves little headspace in a ${e.fermenterGal} gal fermenter.`);
  if (r.type !== "extract") notes.push(...waterPlan.flags);
  if (r.type === "biab" || r.mash.sparge === "none") { /* full-volume mash: no sparge */ }

  return {
    og, fg, abv: abvOf(og, fg), ibu, srm, buGu: ogPts ? ibu / ogPts : 0, calories: calories(og, fg),
    preBoilGal: v.preBoil, preBoilGravity, postBoilGal: v.postBoilHot,
    totalGrainLb: mw.grainLb, mashWaterGal: mw.mashGal, spargeWaterGal: mw.spargeGal, strikeTempF: mw.strikeF,
    mashPh: ph, water: treated, color: srmColor(srm), hopIbus: ibus, fermPct, attenuation: effAtt * 100,
    brewhouseEff: clamp(brewhouseEff, 0, 100), boilOffGal: v.boilOff, intoFermGal: v.intoFerm, packagedGal: v.bottled, postBoilColdGal: v.postBoilCold, notes,
    waterPlan,
  };
}

/** the numbers kept in dp_recipes.calc (for the recipe list and the club page, without loading the whole recipe) */
export const calcSummary = (c: Calc) => ({ og: r1(c.og, 3), fg: r1(c.fg, 3), abv: r1(c.abv, 1), ibu: r1(c.ibu, 0), srm: r1(c.srm, 1), buGu: r1(c.buGu, 2), color: c.color });

// ---------- designing by percentages ----------
/**
 * The pounds for a grain bill given as percentages by weight and a target OG: the sugar the batch needs (target points
 * × the end-of-boil volume) split by each fermentable's share, mashed grain at the mash efficiency, the rest whole.
 * Percentages that don't add to 100 are taken as parts of the whole.
 */
export function fromPercents(r: Recipe): Recipe {
  if (!r.byPercent?.on) return r;
  const v = volumes(r.equipment, r.weather);
  const need = (r.byPercent.targetOg - 1) * 1000 * v.postBoilCold;
  const eff = (r.equipment.mashEff || 75) / 100;
  const total = r.ferms.filter((f) => !isAid(f)).reduce((a, f) => a + (f.pct || 0), 0);
  if (!total || need <= 0) return r;
  const perLbOfBill = r.ferms.filter((f) => !isAid(f)).reduce((a, f) => a + ((f.pct || 0) / total) * (f.potential - 1) * 1000 * (isMashed(f) ? eff : 1), 0);
  const billLb = perLbOfBill > 0 ? need / perLbOfBill : 0;
  // process aids keep the weight they were given
  return { ...r, ferms: r.ferms.map((f) => (isAid(f) ? { ...f, pct: undefined } : { ...f, lb: Math.round(((f.pct || 0) / total) * billLb * 100) / 100 })) };
}
/**
 * The same beer at another gravity (Nick, Nov 24 2026: "make same beer by percentages but scale from 1.050 to 1.055",
 * BeerSmith's scale gravity): the grain bill keeps its percentages and is sized to hit `og`; process aids keep their
 * weight. With `keepBitterness`, the hops are scaled so the bitterness keeps the same ratio to the gravity (BU:GU),
 * worked out against the recipe's own IBU method (a couple of passes, since a bigger beer uses hops less well).
 */
export function scaleGravity(r: Recipe, og: number, keepBitterness = true): Recipe {
  const before = calcRecipe(r);
  if (!(og > 1) || !(before.og > 1)) return r;
  const wasPct = r.byPercent;
  let out = fromPercents({ ...toPercents(r), byPercent: { on: true, targetOg: og } });
  out = { ...out, byPercent: wasPct?.on ? { on: true, targetOg: og } : wasPct ? { ...wasPct, on: false } : undefined };
  if (keepBitterness && r.hops.length && before.ibu > 0) {
    const want = (before.ibu / ((before.og - 1) * 1000)) * ((og - 1) * 1000);
    for (let i = 0; i < 3; i++) {
      const now = calcRecipe(out).ibu;
      if (!(now > 0)) break;
      const k = want / now;
      if (Math.abs(k - 1) < 0.002) break;
      out = { ...out, hops: out.hops.map((h) => (h.use === "dry_hop" ? h : { ...h, oz: Math.round(h.oz * k * 1000) / 1000 })) };
    }
  }
  return out;
}
/** the percentages of a bill given in pounds (to switch a recipe to designing by percentages) */
export function toPercents(r: Recipe): Recipe {
  const lb = r.ferms.filter((f) => !isAid(f)).reduce((a, f) => a + f.lb, 0);
  // round shares, never 44.3 / 47.5 (Nick, Dec 6 2026: "I want the percentages to be round… at least half"): each to the
  // nearest half percent, and the biggest takes up what rounding leaves so they still add to 100
  const pcts = r.ferms.map((f) => (isAid(f) || !lb ? 0 : Math.round((f.lb / lb) * 200) / 2));
  const off = 100 - pcts.reduce((a, x) => a + x, 0);
  const big = pcts.indexOf(Math.max(...pcts));
  if (lb && big >= 0 && Math.abs(off) > 0.001) pcts[big] = Math.round((pcts[big] + off) * 2) / 2;
  return { ...r, ferms: r.ferms.map((f, i) => (isAid(f) ? { ...f, pct: undefined } : { ...f, pct: pcts[i] })) };
}

// ---------- scaling ----------
/**
 * The recipe on other equipment or at another size: grain is scaled by volume and by the difference in efficiency,
 * extracts and sugars by volume, hops so the beer keeps the same bitterness, misc by volume.
 */
/** a system at one of its batch sizes: the batch is the size's, what's left in the kettle grows with it */
export function atSize(e: Equipment, batchGal: number): Equipment {
  const k = batchGal / Math.max(e.batchGal, 0.01);
  const size = e.sizes?.find((s) => Math.abs(s.batchGal - batchGal) < 0.05);
  // a size brewed on its own gear takes that gear's numbers whole; otherwise the system's, losses scaled to the size
  if (size?.gear) {
    const own: Partial<Equipment> = {};
    for (const key of GEAR_KEYS) if (size.gear[key] != null) (own as Record<string, unknown>)[key] = size.gear[key];
    return { ...e, ...own, batchGal, gear: size.gear.name, aidLb: size.aidLb ?? e.aidLb };
  }
  return { ...e, batchGal, gear: undefined, trubGal: Math.round(e.trubGal * k * 100) / 100, aidLb: size?.aidLb ?? e.aidLb };
}
/** an addition's rate: per gallon of wort at the end of the boil for what goes in the kettle, per gallon in the
 *  fermenter for what goes in the fermenter (Nick, Nov 24 2026: "a measurement per gallon… just like a percentage") */
export function perGallon(e: Equipment, use?: string) {
  const v = volumes(e);
  return use === "primary" || use === "secondary" || use === "bottling" || use === "dry_hop" ? v.intoFerm : v.postBoilCold;
}

export function scaleRecipe(r: Recipe, to: Equipment): Recipe {
  const from = r.equipment;
  // Two volumes, not one (Nick, Nov 24 2026: BeerSmith's 7 gal batch with no trub is his 5 gal batch, 5.5 into the
  // fermenter and 1.5 left in the kettle: the same 7 gal of wort). What goes in the kettle (grain, boil hops, boil and
  // mash additions, salts) scales with the wort at the end of the boil; what goes in the fermenter (dry hops, primary,
  // secondary and bottling additions) with the beer in the fermenter.
  const vf = volumes(from), vt = volumes(to);
  const kettle = vt.postBoilCold / Math.max(vf.postBoilCold, 0.01), ferm = vt.intoFerm / Math.max(vf.intoFerm, 0.01);
  const effR = (from.mashEff || 75) / (to.mashEff || 75);
  const inFerm = (use?: string) => use === "primary" || use === "secondary" || use === "bottling" || use === "dry_hop";
  const before = calcRecipe(r);
  const out: Recipe = {
    ...r, equipment: { ...to },
    ferms: r.ferms.map((f) => ({ ...f, lb: f.lb * kettle * (isMashed(f) ? effR : 1) })),
    hops: r.hops.map((h) => ({ ...h, oz: h.oz * (inFerm(h.use) ? ferm : kettle) })),
    miscs: r.miscs.map((m) => ({ ...m, amount: m.amount * (inFerm(m.use) ? ferm : kettle) })),
    yeasts: r.yeasts.map((y) => ({ ...y, packs: Math.max(1, Math.round(y.packs * ferm)) })),
    water: { ...r.water, salts: Object.fromEntries(Object.entries(r.water.salts).map(([k, g]) => [k, (g || 0) * kettle])) as Salts },
    // the gear decides the sparge: the small cooler batch sparges, the no-sparge RIMS doesn't
    // and the mash thickness: its own, else a thin no-sparge mash going to a sparged one thickens to 1.5 qt/lb so there's
    // water left to sparge with (and it fits a cooler)
    // LODO follows the gear it's brewed on (on for the 5 gal RIMS, off on the small cooler until it's worked out there)
    ...(to.lodo != null && r.water.lodo ? { water: { ...r.water, salts: Object.fromEntries(Object.entries(r.water.salts).map(([k, g]) => [k, (g || 0) * kettle])) as Salts, lodo: { ...r.water.lodo, on: to.lodo } } } : {}),
    mash: { ...r.mash, ...(to.sparge ? { sparge: to.sparge } : {}),
      ...(to.mashRatio ? { ratio: to.mashRatio } : to.sparge && to.sparge !== "none" && r.mash.sparge === "none" && r.mash.ratio > 2 ? { ratio: 1.5 } : {}) },
  };
  // rice hulls: the amount this system uses at this size, when it says (shared out if there's more than one aid)
  if (to.aidLb != null) {
    const aids = out.ferms.filter(isAid), was = aids.reduce((s, f) => s + f.lb, 0);
    if (aids.length) out.ferms = out.ferms.map((f) => (isAid(f) ? { ...f, lb: Math.round((was ? (f.lb / was) * to.aidLb! : to.aidLb! / aids.length) * 100) / 100 } : f));
  }
  // a recipe designed by percent works its pounds out again for the new system (its target OG) before the hops
  if (out.byPercent?.on) Object.assign(out, fromPercents(out));
  // bitterness: the new kettle size, boil time and gravity change utilization, so match the old IBU
  let after = calcRecipe(out);
  const boilIbu = (c: Calc) => Object.entries(c.hopIbus).reduce((a, [, v]) => a + v, 0);
  // (a couple of passes: more hops in the boil barely changes the gravity, but Garetz feeds back on itself)
  for (let pass = 0; pass < 3 && boilIbu(after) > 0; pass++) {
    const k = boilIbu(before) / boilIbu(after);
    if (Math.abs(k - 1) < 0.002) break;
    out.hops = out.hops.map((h) => (h.use === "dry_hop" ? h : { ...h, oz: h.oz * k }));
    after = calcRecipe(out);
  }
  return out;
}

/** a style's range check: where a number sits (below, in, above) */
export function inRange(v: number, lo?: number, hi?: number): "low" | "ok" | "high" | "none" {
  if (lo == null || hi == null) return "none";
  return v < lo ? "low" : v > hi ? "high" : "ok";
}

// ---------- water plan (Nick, Nov 23 2026: water is part of the recipe; the club always starts from 100% RO) ----------
export const RO_WATER: WaterProfile = { name: "RO Water", ca: 0, mg: 0, na: 0, so4: 0, cl: 0, hco3: 0 };
const SOLVE_SALTS = ["gypsum", "cacl2", "epsom", "nacl", "bakingSoda"] as const;
/**
 * The salts (grams for `gal` of water) that bring a source water closest to a target profile. Non-negative least
 * squares by coordinate descent over gypsum, calcium chloride, Epsom, table salt and baking soda; each ion is weighed
 * by how big it is in the target so calcium and sulfate don't drown out sodium. Baking soda only when the target asks
 * for alkalinity.
 */
export function saltsFor(target: WaterProfile, gal: number, src: WaterProfile = RO_WATER): Salts {
  const ions = ["ca", "mg", "na", "so4", "cl", "hco3"] as const;
  const want = ions.map((i) => Math.max(0, target[i] - src[i]));
  const w = ions.map((i, k) => 1 / Math.max(20, want[k]));
  const use = SOLVE_SALTS.filter((s) => s !== "bakingSoda" || target.hco3 - src.hco3 > 60);
  const col = (s: (typeof SOLVE_SALTS)[number]) => ions.map((i) => (SALT_PPM[s][i] || 0) / Math.max(gal, 0.01));
  const cols = use.map(col);
  const x = use.map(() => 0);
  for (let it = 0; it < 400; it++) {
    for (let j = 0; j < use.length; j++) {
      // the best amount of salt j with the others held, kept at or above zero
      let num = 0, den = 0;
      for (let k = 0; k < ions.length; k++) {
        const others = cols.reduce((a, c, jj) => (jj === j ? a : a + c[k] * x[jj]), 0);
        num += w[k] * w[k] * cols[j][k] * (want[k] - others);
        den += w[k] * w[k] * cols[j][k] * cols[j][k];
      }
      x[j] = den ? Math.max(0, num / den) : 0;
    }
  }
  const out: Salts = { gypsum: 0, cacl2: 0, epsom: 0, nacl: 0, bakingSoda: 0, chalk: 0, lacticMl: 0 };
  use.forEach((s, j) => { out[s] = Math.round(x[j] * 10) / 10; });
  return out;
}

/** how the recipe's salts and acid split between the mash water and the sparge water (the water plan's amounts) */
export function waterSplit(r: Recipe, c: Calc) {
  const p = c.waterPlan;
  const total = c.mashWaterGal + c.spargeWaterGal;
  const share = r.water.spargeSalts === false || !total ? 1 : c.mashWaterGal / total;
  const salts: Record<string, number> = { ...p.salts, smb: p.smbG };
  const part = (k: number) => Object.fromEntries(Object.entries(salts).map(([key, g]) => [key, (g || 0) * k])) as Record<string, number>;
  return { mash: part(share), sparge: part(1 - share), mashGal: c.mashWaterGal, spargeGal: c.spargeWaterGal,
    lacticMl: p.acid === "lactic" ? p.acidMl : 0, phosphoricMl: p.acid === "phosphoric" ? p.acidMl : 0, acidStrength: p.acidStrength };
}

// ---------- the water plan (Bru'n Water's math, lib/draftpunk/brunwater.ts) ----------
/** the source water: RO / distilled with nothing in it reads as Bru'n's RO (a little sodium and bicarbonate) */
const sourceOf = (r: Recipe): WaterProfile => {
  const s = r.water.source;
  const empty = !s || (s.ca + s.mg + s.na + s.so4 + s.cl + s.hco3 === 0);
  return empty && (!s || /\bro\b|reverse|distilled/i.test(s.name || "RO")) ? { ...BRUN_RO } : s;
};
const mashedGrist = (r: Recipe) => r.ferms.filter((f) => isMashed(f) && !f.late && f.lb > 0 && !isAid(f));
function brunInputs(r: Recipe, p: Pick<WaterPlan, "source" | "salts" | "acid" | "acidStrength" | "acidMl" | "smbPpm" | "cacl2Form" | "mashGal" | "waterGal">) {
  return { ferms: mashedGrist(r), mashGal: p.mashGal, waterGal: p.waterGal, source: p.source, salts: p.salts, acid: p.acid, acidStrength: p.acidStrength, acidMl: p.acidMl, smbPpm: p.smbPpm, cacl2Form: p.cacl2Form };
}
/** the mash water's ions after salts, SMB and acid */
export const brunWaterOf = (r: Recipe, p: WaterPlan) => brunMash(brunInputs(r, p)).water;
/**
 * The water plan: a profile (picked by hand, else the one that suits the beer), a target mash pH (same), the salts that
 * reach the profile, and the acid or baking soda that brings the mash to the target pH, all with Bru'n Water's math.
 * With auto off, the salts and acid are the ones typed in, and the pH is what they give.
 */
export function planWater(r: Recipe, mw: { mashGal: number; spargeGal: number }, beer: { srm: number; buGu: number; ibu: number }): WaterPlan {
  const style = styleById(r.styleId);
  const b = { ...beer, style: style ? `${style.name} ${style.cat}` : r.name };
  const auto = r.water.auto !== false;
  const byName = r.water.profile ? BRUN_PROFILES.find((x) => x.name === r.water.profile) : undefined;
  // the style's consensus water (lib/draftpunk/waterStyles.ts): its dead center unless a profile is picked by hand
  const family = waterFamily(style?.id || r.styleId, beer);
  const famName = style?.name || family.label;
  const profile: WaterProfile = byName || (r.water.profile && r.water.target ? r.water.target : centerProfile(family, famName));
  const targetPh = r.water.targetPh || family.ph[1];
  const source = sourceOf(r);
  const mashGal = mw.mashGal, waterGal = r.water.spargeSalts === false ? mw.mashGal : mw.mashGal + mw.spargeGal;
  const smbPpm = r.water.lodo?.on ? r.water.lodo.smbMgL : r.water.salts.smb ? (r.water.salts.smb * 1000) / Math.max(waterGal * 3.785, 0.01) : 0;
  const smbG = smbGrams(smbPpm, waterGal);
  const acid = r.water.acid || (r.water.salts.lacticMl && !r.water.salts.phosphoricMl ? "lactic" : "phosphoric");
  const acidStrength = r.water.acidStrength || ACID_DEFAULT_STRENGTH[acid];
  const cacl2Form = r.water.cacl2Form || "anhydrous";
  const base = { source, mashGal, waterGal, smbPpm, acid, acidStrength, cacl2Form } as const;
  let salts: WaterPlan["salts"], acidMl: number;
  if (auto && mashedGrist(r).length) {
    const s = brunSalts(profile, source, waterGal, smbPpm, cacl2Form);
    const fix = brunToPh(brunInputs(r, { ...base, salts: { ...s, bakingSoda: 0 }, acidMl: 0 }), targetPh);
    salts = { ...s, bakingSoda: fix.bakingSoda }; acidMl = fix.acidMl;
  } else {
    const x = r.water.salts;
    salts = { gypsum: x.gypsum || 0, cacl2: x.cacl2 || 0, epsom: x.epsom || 0, bakingSoda: x.bakingSoda || 0 };
    acidMl = acid === "lactic" ? x.lacticMl || 0 : x.phosphoricMl || 0;
  }
  const res = brunMash(brunInputs(r, { ...base, salts, acidMl }));
  // out of the style's consensus range first; the general checks after, minus any mineral the range already named
  const ranged = mashedGrist(r).length ? rangeFlags(res.water, family, famName) : [];
  const named = new Set(ranged.map((f) => f.split(" ")[0]));
  const flags = mashedGrist(r).length ? [...ranged, ...waterFlags(res.water, b, res.ph, targetPh).filter((f) => !named.has(f.split(" ")[0]))] : [];
  return { auto, profile, pickedProfile: !r.water.profile, targetPh, pickedPh: !r.water.targetPh, ph: res.ph, salts, acid, acidStrength, acidMl, smbG, smbPpm, cacl2Form, waterGal, mashGal, source, flags, family, familyFor: famName };
}
export { grainKind };

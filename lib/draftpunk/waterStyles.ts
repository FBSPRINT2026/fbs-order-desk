/**
 * Water by style: the consensus of every water source Nick uses, as a range and a dead-center recommendation for each
 * BJCP style (Nick, Dec 9 2026: "here's what I suggest and here's the consensus range on each individual style… dead
 * center, which is what I recommend… on IPA… people go as high as 300 on sulfates… build that into the water tool").
 *
 * Sources, agreed and weighed (Project doc claude/brewing-knowledge/water-by-style.md has the full reasoning and a
 * Bru'n Water run of Jamil's recipe for every style):
 * - Palmer & Kaminski, *Water*, Ch. 7's style-family windows (calcium floor 50; sulfate up to 400 in hoppy beers;
 *   chloride 200 max; sodium 100 max; magnesium low, ~30 in porters and stouts).
 * - Bru'n Water's profiles and pH targets (crisp/tart 5.25, pale 5.3–5.35, amber 5.4, dark 5.45–5.5; NEIPA chloride-led).
 * - Braukaiser: calcium 50–150 (delicate beers low), sulfate under ~90 in German beers, magnesium low, sodium under
 *   ~30–40, fermentability best at mash pH 5.4–5.5, acid malt for pale lagers.
 * - Gordon Strong, *Brewing Better Beer*: calcium ≥50, mash 5.2–5.5, sulfate:chloride even for balanced, 2:1 bitters,
 *   1:2 milds, 1:3 stouts and porters; overadjusted water tastes minerally; dark grains at vorlauf.
 * - Brewing Classic Styles (Palmer's water section; Jamil's notes, e.g. soft water for Bohemian pils, a little gypsum
 *   for German pils).
 * Where they disagree (residual alkalinity), the mash pH wins: the alkalinity isn't a target.
 *
 * One table, used everywhere the water plan is worked out (lib/draftpunk/calc.ts planWater): a style with no entry
 * here (historical, specialty, fruit, smoked, wood) takes the family its color and bitterness ratio point to.
 */
import type { WaterProfile } from "./types";

export type Span = [lo: number, center: number, hi: number];
export type WaterFamily = {
  key: string; label: string;
  ca: Span; mg: Span; na: Span; so4: Span; cl: Span; ph: Span;
  /** why: which sources set the range, in a line */
  why: string;
};

const F = (key: string, label: string, ca: Span, so4: Span, cl: Span, ph: Span, why: string, mg: Span = [0, 0, 15], na: Span = [0, 10, 50]): WaterFamily =>
  ({ key, label, ca, mg, na, so4, cl, ph, why });

export const WATER_FAMILIES: Record<string, WaterFamily> = Object.fromEntries([
  F("softLager", "Soft pale lager", [40, 50, 75], [25, 50, 75], [50, 75, 100], [5.2, 5.3, 5.4],
    "Water book light pale lager (SO4 0–50, Cl 50–100); Braukaiser's very soft and Pilsner waters, Edel Hell; Jamil: soft, low-carbonate, never pure RO"),
  F("crispLager", "Crisp pale lager", [50, 60, 75], [50, 90, 120], [40, 60, 80], [5.2, 5.3, 5.4],
    "Water book medium pale lager; Braukaiser's Pilsner water (SO4 ~90, his ceiling for German beers); Jamil: a little gypsum sharpens a German pils"),
  F("dortmunder", "Dortmunder / export", [60, 75, 150], [75, 100, 150], [50, 75, 100], [5.25, 5.35, 5.45],
    "Water book: Dortmunder runs higher in calcium (75–150) and sulfate than other pale lagers"),
  F("amberLager", "Amber lager", [50, 60, 75], [25, 75, 100], [50, 75, 150], [5.3, 5.4, 5.5],
    "Water book medium amber lager (SO4 0–100, Cl 50–150); Braukaiser between his Weihenstephan and moderately alkaline waters; Bru'n amber 5.4"),
  F("paleStrongLager", "Pale strong lager", [50, 60, 75], [25, 60, 100], [50, 80, 150], [5.25, 5.35, 5.45],
    "Water book strong amber lager, pale end; Braukaiser sulfate low for German beers"),
  F("darkLager", "Dark lager", [50, 60, 100], [0, 50, 75], [50, 100, 150], [5.35, 5.45, 5.55],
    "Water book brown/black lager (SO4 0–50, Cl 50–150); Braukaiser keeps sulfate low; Bru'n dark 5.45"),
  F("softAle", "Soft pale ale / wheat", [50, 50, 75], [25, 50, 75], [50, 75, 100], [5.2, 5.3, 5.4],
    "Water book medium pale ale, soft (weizen, Kölsch, cream, blonde: SO4 0–50, Cl 0–100); Bru'n yellow full/balanced"),
  F("tart", "Very pale, tart or spiced", [50, 50, 75], [25, 50, 75], [50, 75, 100], [5.15, 5.25, 5.35],
    "Water book soft pale window; Bru'n crisp/tart 5.25 (wit, Berliner, gose, lambic)"),
  F("paleAle", "Hoppy pale ale", [75, 100, 150], [150, 200, 300], [40, 55, 100], [5.2, 5.3, 5.4],
    "Water book medium pale hoppy (SO4 100–400, Cl 0–100); Bru'n Pale Ale profile; Gordon: past ~300 starts to read minerally in a pale ale"),
  F("ipa", "IPA / double IPA", [75, 120, 150], [200, 275, 350], [40, 55, 100], [5.2, 5.3, 5.4],
    "Water book up to 400; Bru'n Pale Ale profile (SO4 300, Cl 55: Nick's proven IPA water); Gordon caps it short of minerally; the consensus center 275, 300 common"),
  F("hazy", "Hazy / NEIPA", [75, 100, 150], [50, 75, 150], [100, 150, 200], [5.3, 5.4, 5.5],
    "Bru'n NEIPA profile (Cl 150, SO4 75); Water book chloride ceiling 200; chloride ahead for a soft, juicy body"),
  F("english", "English bitter / IPA", [60, 75, 150], [100, 150, 250], [50, 75, 100], [5.25, 5.35, 5.45],
    "Gordon 2:1 sulfate to chloride for bitters; Water book light/medium amber ale (SO4 100–300); Bru'n amber dry"),
  F("amberAle", "Amber ale", [50, 60, 100], [75, 100, 150], [50, 75, 100], [5.3, 5.4, 5.5],
    "Water book medium amber ale (alt, common, Irish red, American amber, Belgian pale); Bru'n amber balanced"),
  F("saison", "Dry pale Belgian", [50, 60, 100], [75, 100, 150], [40, 60, 80], [5.2, 5.3, 5.4],
    "Water book puts saison with the hoppy pale ales; Jamil and Brew Like a Monk: it must finish very dry"),
  F("belgianPale", "Pale Belgian strong", [50, 50, 75], [25, 50, 75], [50, 75, 100], [5.2, 5.3, 5.4],
    "Water book strong pale ale (SO4 50–100); Brew Like a Monk: low alkalinity, acidified, Westmalle-soft"),
  F("malty", "Malty amber / strong", [50, 60, 100], [40, 60, 100], [75, 100, 150], [5.3, 5.4, 5.5],
    "Water book strong amber ale (Scotch, bière de garde, dubbel, old ale, barleywine); Gordon 1:2 for malty beers"),
  F("brown", "Brown / dark ale", [50, 60, 100], [40, 60, 100], [75, 100, 150], [5.35, 5.45, 5.55],
    "Water book light/medium brown ale; Gordon 1:2 for milds; Bru'n brown 5.45", [0, 0, 20], [0, 15, 75]),
  F("stout", "Roasty black", [50, 75, 100], [25, 50, 100], [75, 120, 175], [5.4, 5.5, 5.6],
    "Water book medium/strong black ale; Gordon 1:3 for stouts and porters, dark grains at vorlauf; Kaminski likes ~30 Mg in porters/stouts", [0, 0, 30], [0, 25, 75]),
  F("hoppyDark", "Hoppy dark ale", [60, 75, 120], [100, 125, 200], [50, 75, 100], [5.35, 5.45, 5.55],
    "Water book brown ale, hoppy side (American brown, black IPA); Bru'n brown dry", [0, 0, 20], [0, 15, 75]),
].map((f) => [f.key, f]));

/** BJCP 2021 style → its water family (DraftPunk's style ids, lib/draftpunk/styles.ts) */
const BY_STYLE: Record<string, string> = {
  "1A": "softLager", "1B": "softLager", "1C": "softAle", "1D": "softAle",
  "2A": "crispLager", "2B": "amberLager", "2C": "darkLager",
  "3A": "softLager", "3B": "softLager", "3C": "amberLager", "3D": "darkLager",
  "4A": "softLager", "4B": "softLager", "4C": "paleStrongLager",
  "5A": "softLager", "5B": "softAle", "5C": "dortmunder", "5D": "crispLager",
  "6A": "amberLager", "6B": "amberLager", "6C": "darkLager",
  "7A": "amberLager", "7B": "amberAle",
  "8A": "darkLager", "8B": "darkLager",
  "9A": "darkLager", "9B": "amberLager", "9C": "darkLager",
  "10A": "softAle", "10B": "malty", "10C": "brown",
  "11A": "english", "11B": "english", "11C": "english",
  "12A": "english", "12B": "amberAle", "12C": "english",
  "13A": "brown", "13B": "brown", "13C": "brown",
  "14A": "malty", "14B": "malty", "14C": "malty",
  "15A": "amberAle", "15B": "stout", "15C": "stout",
  "16A": "stout", "16B": "stout", "16C": "stout", "16D": "stout",
  "17A": "malty", "17B": "malty", "17C": "malty", "17D": "malty",
  "18A": "softAle", "18B": "paleAle",
  "19A": "amberAle", "19B": "amberAle", "19C": "hoppyDark",
  "20A": "stout", "20B": "stout", "20C": "stout",
  "21A": "ipa", "21B-BL": "ipa", "21B-BK": "hoppyDark", "21B-BR": "hoppyDark", "21B-RD": "ipa", "21B-RY": "ipa", "21B-WH": "paleAle", "21B-BT": "ipa",
  "21C": "hazy", "22A": "ipa", "22B": "amberAle", "22C": "paleAle", "22D": "malty",
  "23A": "tart", "23B": "malty", "23C": "brown", "23D": "tart", "23E": "tart", "23F": "tart", "23G": "tart",
  "24A": "tart", "24B": "amberAle", "24C": "malty",
  "25A": "belgianPale", "25B": "saison", "25C": "belgianPale",
  "26A": "belgianPale", "26B": "malty", "26C": "belgianPale", "26D": "malty",
  "27-KE": "softLager", "27-PB": "crispLager", "27-PP": "stout", "27-LH": "tart", "27-PI": "softAle",
};

/** a style with no entry: the family its color and bitterness point to (the same shape every family above has) */
function byBeer(srm: number, buGu: number): string {
  const hoppy = buGu >= 0.75, malty = buGu <= 0.4;
  if (srm >= 30) return hoppy ? "hoppyDark" : "stout";
  if (srm >= 17.5) return hoppy ? "hoppyDark" : "brown";
  if (srm >= 6.5) return hoppy ? "english" : malty ? "malty" : "amberAle";
  return buGu >= 1 ? "ipa" : hoppy ? "paleAle" : "softAle";
}

export function waterFamily(styleId: string | undefined, beer: { srm: number; buGu: number }): WaterFamily {
  return WATER_FAMILIES[(styleId && BY_STYLE[styleId]) || byBeer(beer.srm, beer.buGu)];
}

/** the dead-center water of a family, as a profile the salts aim for (bicarbonate isn't aimed at: the pH is) */
export const centerProfile = (f: WaterFamily, styleName?: string): WaterProfile =>
  ({ name: `${styleName || f.label} · consensus`, ca: f.ca[1], mg: f.mg[1], na: f.na[1], so4: f.so4[1], cl: f.cl[1], hco3: 0, notes: f.why });

const ION = { ca: "Calcium", mg: "Magnesium", na: "Sodium", so4: "Sulfate", cl: "Chloride" } as const;
/** where the finished mash water sits outside the consensus range for its style */
export function rangeFlags(w: Record<keyof typeof ION, number>, f: WaterFamily, styleName: string): string[] {
  const out: string[] = [];
  for (const k of Object.keys(ION) as (keyof typeof ION)[]) {
    const [lo, , hi] = f[k], v = Math.round(w[k]);
    if (v > hi + 0.5) out.push(`${ION[k]} ${v} ppm is above the consensus range for ${styleName} (${lo}–${hi}).`);
    else if (v < lo - 0.5) out.push(`${ION[k]} ${v} ppm is below the consensus range for ${styleName} (${lo}–${hi}).`);
  }
  return out;
}

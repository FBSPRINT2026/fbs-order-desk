import { FERMENTABLES, HOPS, YEASTS, DEFAULT_EQUIPMENT } from "./library";
import { newRecipe, asFerm, asHop, asYeast } from "./defaults";
import { calcRecipe } from "./calc";
import type { RefRecipe } from "./refScale";
import type { Recipe, RHop } from "./types";

/**
 * A book recipe as the book printed it (Nick, Dec 10 2026: "a book recipe section… all the recipes we've gotten from…
 * the point of me scanning"): the grist as shares, the hops by when they go in, the yeast, mash and the book's numbers.
 * Kept this short in the Recipe database (dp_refs.data.bookSpec) and built into a full DraftPunk recipe when it's opened:
 * grain sized to the book's OG, bittering sized to its IBU, late hops as printed. Any book, any style.
 */
export type BookSpec = {
  n: string; s: string; p?: number | string; og: number; fg?: number; ibu?: number; srm?: number; abv?: number;
  /** [name, share (lb or %), °L if the library's is wrong] */ g: [string, number, number?][];
  /** [name, minutes | "fwh" | "wp" | "dh", oz if printed, alpha if printed] */ h?: [string, number | string, number?, number?][];
  y?: string; m?: number | [number, number][]; f?: number; lager?: boolean; note?: string; gal?: number;
};

let warn: string[] = [];
const F = (n: string) => FERMENTABLES.find((f) => f.name === n)!;
function ferm(name: string, color?: number) {
  const s = name.toLowerCase();
  const xl = (n: number) => { const opts = [10, 20, 40, 60, 80, 120]; const c = opts.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)); return F(`Caramel/Crystal Malt ${c}L`); };
  const num = Number((s.match(/(\d+)\s*l?\b/) || [])[1]);
  let f: (typeof FERMENTABLES)[number] | undefined =
    /acid/.test(s) ? F("Acidulated (Acid) Malt") :
    /rice hull/.test(s) ? F("Rice Hulls") :
    /carapils|dextrin|carafoam|carahell|cara-?pils/.test(s) ? F("Carapils (Dextrine Malt)") :
    /caramunich|cara ?45|cara ?60/.test(s) ? F("CaraMunich II") :
    /carared/.test(s) ? F("CaraRed") :
    /caraaroma|cara ?aroma/.test(s) ? F("CaraAroma") :
    /caravienne|cara ?20/.test(s) ? F("Caramel/Crystal Malt 20L") :
    /special ?b/.test(s) ? F("Special B Malt") :
    /pale chocolate/.test(s) ? F("Pale Chocolate Malt") :
    /chocolate/.test(s) ? F("Chocolate Malt") :
    /carafa|dehusked|debittered/.test(s) ? F("Carafa Special II (Dehusked)") :
    /midnight/.test(s) ? F("Midnight Wheat") :
    /special roast/.test(s) ? { ...F("Amber Malt"), name: "Special Roast", color: 50 } :
    /black/.test(s) ? F("Black (Patent) Malt") :
    /roast/.test(s) ? F("Roasted Barley") :
    /crystal|caramel|^c-?\d/.test(s) ? (num ? xl(num) : F("Crystal Malt (UK, 55L)")) :
    /smoked|rauch|beech/.test(s) ? F("Smoked Malt (Beech)") :
    /cherry/.test(s) ? F("Cherrywood Smoked Malt") :
    /melanoid/.test(s) ? F("Melanoidin Malt") :
    /aromatic/.test(s) ? F("Aromatic Malt") :
    /biscuit/.test(s) ? F("Biscuit Malt") :
    /victory/.test(s) ? F("Victory Malt") :
    /honey malt/.test(s) ? F("Honey Malt") :
    /amber malt|^amber$/.test(s) ? F("Amber Malt") :
    /brown malt|^brown$/.test(s) ? F("Brown Malt") :
    /flaked oat|^oats?$|oatmeal|rolled oat/.test(s) ? F("Flaked Oats") :
    /oat malt|malted oat/.test(s) ? F("Oat Malt") :
    /torrified/.test(s) ? F("Torrified Wheat") :
    /flaked wheat|unmalted wheat|raw wheat/.test(s) ? F("Flaked Wheat") :
    /flaked barley|raw barley/.test(s) ? F("Flaked Barley") :
    /corn|maize/.test(s) && !/sugar/.test(s) ? F("Flaked Corn (Maize)") :
    /rice/.test(s) ? F("Flaked Rice") :
    /rye/.test(s) ? F("Rye Malt") :
    /wheat/.test(s) ? F("Wheat Malt (German)") :
    /munich/.test(s) ? (/dark|ii\b|20/.test(s) ? F("Munich Malt (Dark, 20L)") : F("Munich Malt (Light, 10L)")) :
    /vienna/.test(s) ? F("Vienna Malt") :
    /maris|english pale|uk pale|golden promise|mild/.test(s) ? (/golden/.test(s) ? F("Golden Promise") : F("Maris Otter Pale Malt")) :
    /6-?row|six/.test(s) ? F("Pale Malt (6 Row) US") :
    /pils/.test(s) ? (/belg/.test(s) ? F("Pilsner Malt (Belgium)") : F("Pilsner (2 Row) Germany")) :
    /belgian pale|pale ale/.test(s) ? F("Pale Ale Malt") :
    /2-?row|two-?row|pale|base/.test(s) ? F("Pale Malt (2 Row) US") :
    /dextrose|corn sugar|glucose/.test(s) ? F("Corn Sugar (Dextrose)") :
    /candi.*(dark|d-?1[0-9]0|d-?90|d-?45|d2|d-2|amber)|d-?180|d-?90/.test(s) ? F("Candi Syrup, Dark (D-180)") :
    /candi|sugar|turbinado|beet|cane|golden syrup/.test(s) ? (/brown/.test(s) ? F("Brown Sugar, Light") : F("Cane (Beet) Sugar")) :
    /molasses/.test(s) ? F("Molasses") :
    /honey/.test(s) ? F("Honey (Wildflower)") :
    /lactose/.test(s) ? F("Lactose (Milk Sugar)") :
    /dme|dry extract/.test(s) ? F("Light Dry Extract (DME)") :
    /lme|extract/.test(s) ? F("Pale Liquid Extract (LME)") : undefined;
  if (!f) { warn.push(`grain? ${name}`); f = { ...F("Pale Malt (2 Row) US"), name, color: color ?? 3 }; }
  const r = asFerm(f!, 1);
  if (color != null) r.color = color;
  if (!/^(pils|pale|munich|vienna)/i.test(name) && name.length > 3 && f!.name.toLowerCase() !== name.toLowerCase()) r.name = `${name}`;
  return r;
}
const HA: [RegExp, string][] = [[/hallertau(er)? ?(mittel|$)|^hallertau$/i, "Hallertau Mittelfrueh"], [/goldings?|ekg|kent/i, "East Kent Goldings"], [/styrian|celeia/i, "Styrian Golding (Celeia)"], [/spalt/i, "Spalter Select"], [/hersbruck/i, "Hersbrucker"], [/tettnan/i, "Tettnang"], [/saaz|sladek|zatec|premiant/i, "Saaz"], [/columbus|ctz|tomahawk|zeus/i, "Columbus (CTZ)"], [/mt\.? ?hood/i, "Mt. Hood"]];
function hop(name: string, alpha?: number) {
  const al = HA.find(([re]) => re.test(name))?.[1];
  let h: (typeof HOPS)[number] | undefined = HOPS.find((x) => x.name.toLowerCase() === (al || name).toLowerCase()) || HOPS.find((x) => x.name.toLowerCase().startsWith(name.toLowerCase().split(" ")[0]));
  if (!h) { warn.push(`hop? ${name}`); h = { ...HOPS[0], name, alpha: alpha ?? 5, substitutes: undefined }; }
  const r = { ...h! }; if (alpha) r.alpha = alpha; if (al && !/hallertau$/i.test(name) && name.toLowerCase() !== al.toLowerCase()) r.name = name;
  return r;
}
function yeast(code: string, lager: boolean, att: number) {
  const c = code.trim();
  const lib = YEASTS.find((y) => (y.code || "").toLowerCase() === c.toLowerCase() || (y.code || "").toLowerCase().replace(/[^a-z0-9]/g, "") === c.toLowerCase().replace(/[^a-z0-9]/g, "")) || (/34\/?70/.test(c) ? YEASTS.find((y) => y.code === "W-34/70") : undefined);
  const y = asYeast(lib ? { ...lib } : { name: c, lab: /^wlp/i.test(c) ? "White Labs" : /^\d{4}/.test(c) ? "Wyeast" : /^[st]-|us-05|be-|wb-/i.test(c) ? "Fermentis" : "", code: c, form: /^[stu][sb]?-|^us-05|nottingham|windsor/i.test(c) ? "dry" : "liquid", kind: lager ? "lager" : "ale", attenuation: att, tempLow: lager ? 48 : 62, tempHigh: lager ? 56 : 72, flocculation: "medium" } as never);
  y.attenuation = att || y.attenuation;
  return y;
}

/** the full recipe from a book spec, as the book's batch (the Workshop scales it to the brewer's system) */
export function buildFromSpec(s: BookSpec, book: string): RefRecipe {
  warn = [];
  const eq = { ...DEFAULT_EQUIPMENT[0], name: `As published (${book})`, batchGal: s.gal || 5, mashEff: 70, lodo: false } as Recipe["equipment"];

  const lager = s.lager ?? (/^[1-9][A-D]$/.test(s.s) && !/^(1C|1D|5B|7B)$/.test(s.s));
  const r = newRecipe(eq);
  r.name = s.n; r.styleId = s.s;
  r.ferms = s.g.map(([n, pct, color]) => { const f = ferm(n, color); f.lb = pct; return f; });
  const fg = s.fg || +(1 + (s.og - 1) * 0.25).toFixed(3);
  // grain: same shares, sized to the book's OG on this batch
  const lb0 = r.ferms.map((f) => f.lb); let lo = 0.001, hi = 5;
  const size = (k: number) => { r.ferms = r.ferms.map((f, i) => ({ ...f, lb: lb0[i] * k })); };
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; size(m); if (calcRecipe(r).og > s.og) hi = m; else lo = m; }
  size((lo + hi) / 2); r.ferms = r.ferms.map((f) => ({ ...f, lb: Math.round(f.lb * 100) / 100 }));
  r.hops = (s.h || []).map(([n, when, oz, alpha]) => {
    const use: RHop["use"] = when === "fwh" ? "first_wort" : when === "wp" ? "whirlpool" : when === "dh" ? "dry_hop" : "boil";
    const min = typeof when === "number" ? when : use === "first_wort" ? 60 : 0;
    return asHop(hop(n, alpha), oz ?? (use === "boil" && min >= 30 || use === "first_wort" ? 1 : 0.5), use, min);
  });
  // bittering sized to the book's IBU, keeping its split; late additions keep their ounces
  if (s.ibu && r.hops.length && !s.h!.every((h) => h[2] != null)) {
    const early = r.hops.filter((h) => (h.use === "boil" && h.min >= 30) || h.use === "first_wort");
    const grp = early.length ? early : r.hops.filter((h) => h.use !== "dry_hop");
    const base = new Map(grp.map((h) => [h.lid, h.oz]));
    let a = 0.01, b = 20;
    const set = (k: number) => { r.hops = r.hops.map((h) => (base.has(h.lid) ? { ...h, oz: base.get(h.lid)! * k } : h)); };
    for (let i = 0; i < 50; i++) { const m = (a + b) / 2; set(m); if (calcRecipe(r).ibu > s.ibu) b = m; else a = m; }
    set((a + b) / 2);
  }
  r.hops = r.hops.map((h) => ({ ...h, oz: Math.round(h.oz * 100) / 100 }));
  const att = Math.round(((s.og - fg) / (s.og - 1)) * 100);
  r.yeasts = s.y ? [yeast(s.y, lager, att)] : [];
  const steps = s.m == null ? [] : typeof s.m === "number" ? [[s.m, 60] as [number, number]] : s.m;
  if (steps.length) r.mash = { ...r.mash, name: steps.map(([t]) => `${t}°F`).join(" / "), steps: [...steps.map(([t, min], i) => ({ name: i === steps.length - 1 && steps.length > 1 ? "Saccharification" : i === 0 ? (steps.length > 1 ? "Rest" : "Saccharification") : "Rest", kind: (i === 0 ? "infusion" : "temperature") as "infusion", tempF: t, min })), { name: "Mash out", kind: "temperature", tempF: 168, min: 10 }] };
  const ft = s.f || (lager ? 50 : 66);
  r.ferment = lager ? [{ name: "Primary", days: 14, tempF: ft }, { name: "Diacetyl rest", days: 3, tempF: 60 }, { name: "Lager", days: 35, tempF: 34 }] : [{ name: "Primary", days: 14, tempF: ft }];
  r.notes = [`From ${book}${s.p ? `, p. ${s.p}` : ""}. Grain by the book's percentages and hops sized to its IBU on a ${s.gal || 5}-gallon batch; open it on the Workshop to scale it to your system.`, s.note || ""].filter(Boolean).join("\n\n");
  r.notes = [`From ${book}${s.p ? `, p. ${s.p}` : ""}. Grain by the book's shares sized to its OG and bittering sized to its IBU on a ${s.gal || 5}-gallon batch.`, s.note || "", warn.length ? `Matched loosely: ${[...new Set(warn)].join("; ")}` : ""].filter(Boolean).join("\n\n");
  return { ...r, award: { comp: book, year: 0, medal: "", source: s.p ? `p. ${s.p}` : "", og: s.og, fg, ibu: s.ibu, srm: s.srm, abv: s.abv ?? Math.round((s.og - fg) * 131.25 * 10) / 10, entered: s.s } };
}

const built = new Map<string, RefRecipe>();
/** a Recipe database entry's recipe: a full recipe as stored, or one built from its book spec */
export function refRecipe(data: unknown, collection = ""): RefRecipe {
  const d = data as RefRecipe & { bookSpec?: BookSpec };
  if (!d?.bookSpec) return d;
  const k = `${collection}|${d.bookSpec.n}|${d.bookSpec.p ?? ""}`;
  if (!built.has(k)) built.set(k, buildFromSpec(d.bookSpec, collection));
  return built.get(k)!;
}

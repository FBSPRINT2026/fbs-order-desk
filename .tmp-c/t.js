"use strict";

// lib/draftpunk/brunwater.ts
var P = (group, name, ca, mg, na, so4, cl, hco3, notes) => ({ group, name, ca, mg, na, so4, cl, hco3, ...notes ? { notes } : {} });
var BRUN_PROFILES = [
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
  P("City", "Ardennes (boiled)", 20, 13, 11, 25, 24, 80)
];
var colorFamily = (srm) => srm < 6.5 ? "Yellow" : srm < 17.5 ? "Amber" : srm < 30.5 ? "Brown" : "Black";
function grainKind(f) {
  const n = f.name.toLowerCase();
  if (f.acidPct || /\b(acid|acidulated|sauer)/.test(n)) return "acid";
  if (/carafa|roast(ed)? barley|chocolate|black|\bpatent\b|midnight|de-?bittered|\bamber malt\b|coffee malt/.test(n) && !/crystal|caramel/.test(n)) return "roast";
  if (f.color >= 180 && !/crystal|caramel|special b|\bcara/.test(n)) return "roast";
  if (/crystal|caramel|\bcara|special b|\bdrc\b|dextrin|aromatic|biscuit|melanoid|\bhoney\b|victory|brumalt/.test(n)) return "crystal";
  if (/flaked barley|torrified barley/.test(n)) return "base";
  if (/wheat|\boats?\b|\brye\b|spelt|flaked|triticale/.test(n)) return "wheat";
  return "base";
}
function grainAcidity(f) {
  const L = f.color || 0;
  switch (f.kind || grainKind(f)) {
    case "base":
      return 0.28 * L;
    case "wheat":
      return 0.28 * L - 2.7;
    case "crystal":
      return 0.21 * L + 2.5;
    case "roast":
      return 38;
    case "acid":
      return 95;
  }
}
var brunSaltPpm = (form = "dihydrate") => ({
  gypsum: { ca: 61.5, so4: 147.43 },
  cacl2: form === "anhydrous" ? { ca: 95.4, cl: 168.79 } : { ca: 72.05, cl: 127.42 },
  epsom: { mg: 26.05, so4: 102.96 },
  bakingSoda: { na: 72.31, hco3: 191.88 }
});
var sodaShare = (phIn) => {
  const ph = Math.min(6, Math.max(5, phIn));
  return Math.min(1, Math.max(0, 2 - (0.0349 * ph ** 4 - 0.5697 * ph ** 3 + 3.4089 * ph ** 2 - 8.7207 * ph + 8.8231)));
};
var ACID = {
  lactic: { pk: [3.86, 20, 20], mw: 90.08, density: (s) => 1e3 * (-5311e-11 * s ** 3 + 51587e-10 * s ** 2 + 232499e-8 * s + 0.9986) },
  phosphoric: { pk: [2.12, 7.2, 12.44], mw: 98, density: (s) => 1e3 * (-8333e-13 * s ** 4 + 26448e-11 * s ** 3 + 14442e-9 * s ** 2 + 54705e-7 * s + 0.9958) }
};
function charge(pk, ph = 5.4) {
  const r12 = 10 ** (ph - pk[0]), r2 = 10 ** (ph - pk[1]), r3 = 10 ** (ph - pk[2]);
  const f0 = 1 / (1 + r12 + r12 * r2 + r12 * r2 * r3);
  return f0 * r12 + 2 * (r12 * r2 * f0) + 3 * (r12 * r2 * r3 * f0);
}
var acidHco3PerMlGal = (kind, strengthPct) => {
  const a = ACID[kind];
  return strengthPct / 100 * (a.density(strengthPct) * charge(a.pk) * 61 / a.mw) / 3.785;
};
var ACID_DEFAULT_STRENGTH = { lactic: 88, phosphoric: 10 };
function brunMash(x) {
  const mashed = x.ferms.filter((f) => f.lb > 0);
  const lb = mashed.reduce((a, f) => a + f.lb, 0);
  const gal = Math.max(x.waterGal, 0.01), mashGal = Math.max(x.mashGal, 1e-5);
  const ppm = brunSaltPpm(x.cacl2Form);
  const w = { ...x.source };
  let sodaHco3 = 0;
  for (const s of Object.keys(ppm)) {
    const gpg = (x.salts[s] || 0) / gal;
    for (const [ion, v] of Object.entries(ppm[s])) {
      if (s === "bakingSoda" && ion === "hco3") {
        sodaHco3 = gpg * v;
        continue;
      }
      w[ion] += gpg * v;
    }
  }
  w.na += x.smbPpm * 0.24;
  w.so4 += x.smbPpm * 1.01;
  const acidOut = acidHco3PerMlGal(x.acid, x.acidStrength) * (x.acidMl / mashGal);
  const grainAcid = mashed.reduce((a, f) => a + f.lb * grainAcidity(f), 0);
  const ratio = lb ? mashGal * 4 / lb : 0;
  const liters = 3.785 * mashGal;
  const phAt = (hco3) => {
    const ra = hco3 * (50 / 61) * (1 + 2e-4) - (w.ca * 0.7143 + w.mg * 0.5879);
    const alkMeq = liters * ra / 50;
    const z = (grainAcid - alkMeq * ratio / 1.5) / liters;
    const p = 5.76 - 0.17 * z;
    return { ph: p < 0 ? 0.1 : p - x.smbPpm / 100 * 0.1, ra };
  };
  let ph = 5.4, out = phAt(w.hco3 - acidOut);
  for (let i = 0; i < 8; i++) {
    out = phAt(w.hco3 + sodaHco3 * sodaShare(ph) - acidOut);
    ph = out.ph;
  }
  w.hco3 = w.hco3 + sodaHco3 * sodaShare(ph) - acidOut;
  return { ph: lb ? out.ph : 0, water: w, ra: out.ra, grainLb: lb, ratio };
}
function brunSalts(target, source, waterGal, smbPpm, form = "dihydrate") {
  const ppm = brunSaltPpm(form);
  const need = (ion, have) => Math.max(0, target[ion] - have);
  const epsom = need("mg", source.mg) / ppm.epsom.mg;
  const cacl2 = need("cl", source.cl) / ppm.cacl2.cl;
  let gypsum = Math.max(0, target.so4 - source.so4 - smbPpm * 1.01 - epsom * ppm.epsom.so4) / ppm.gypsum.so4;
  let cacl2b = cacl2;
  const ca = source.ca + gypsum * ppm.gypsum.ca + cacl2 * ppm.cacl2.ca;
  const caFloor = Math.min(40, target.ca);
  if (ca < caFloor && gypsum + cacl2 > 0) {
    const k = (caFloor - source.ca) / (ca - source.ca || 1);
    gypsum *= k;
    cacl2b *= k;
  }
  const g = (gpg) => Math.round(gpg * waterGal * 10) / 10;
  return { gypsum: g(gypsum), cacl2: g(cacl2b), epsom: g(epsom) };
}
function brunToPh(base, targetPh) {
  const at = (acidMl, soda) => brunMash({ ...base, acidMl, salts: { ...base.salts, bakingSoda: soda } }).ph;
  const p0 = at(0, 0);
  if (!p0) return { acidMl: 0, bakingSoda: 0, ph: 0 };
  const solve = (f, hi) => {
    let lo = 0;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) > 0) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  if (p0 > targetPh + 5e-3) {
    const ml = Math.round(solve((m) => at(m, 0) - targetPh, 200) * 10) / 10;
    return { acidMl: ml, bakingSoda: 0, ph: at(ml, 0) };
  }
  if (p0 < targetPh - 5e-3) {
    const g = Math.round(solve((s) => targetPh - at(0, s), 200) * 10) / 10;
    return { acidMl: 0, bakingSoda: g, ph: at(0, g) };
  }
  return { acidMl: 0, bakingSoda: 0, ph: p0 };
}
var BRUN_RO = { name: "RO Water", ca: 1, mg: 0, na: 8, so4: 1, cl: 4, hco3: 16 };
var has = (s, re) => !!s && re.test(s.toLowerCase());
var HAZY = /hazy|neipa|new england|juicy/;
var SOFT_PALE = /pils|pilsner|helles|kölsch|kolsch|light lager|lite|cream ale/;
var CRISP = /witbier|\bwit\b|saison|berliner|gose|lambic|gueuze|kriek|sour|tart|grisette|kölsch|kolsch|pils/;
var MALTY = /stout|porter|scotch|wee heavy|bock|dunkel|brown|barleywine|old ale|mild|quad|dubbel|schwarz|marzen|märzen|oktoberfest|festbier|amber lager|vienna/;
var HOPPY = /ipa|pale ale|bitter|esb|\bapa\b|double ipa|imperial ipa|west coast/;
function pickProfile(b) {
  const by = (n) => BRUN_PROFILES.find((p) => p.name === n);
  if (has(b.style, HAZY)) return by("NEIPA");
  if (has(b.style, SOFT_PALE) && b.srm < 6.5) return by("PseudoBohPils");
  const fam = colorFamily(b.srm);
  const hoppy = has(b.style, HOPPY) || b.buGu >= 0.75;
  const malty = !hoppy && (has(b.style, MALTY) || b.buGu <= 0.4);
  return by(`${fam} ${hoppy ? "Dry" : malty ? "Full" : "Balanced"}`);
}
function pickPh(b) {
  if (has(b.style, CRISP)) return 5.25;
  if (b.srm >= 30) return 5.5;
  if (b.srm >= 17.5) return 5.45;
  if (b.srm >= 7) return 5.4;
  return 5.35;
}
function waterFlags(w, b, ph, targetPh) {
  const out = [];
  const ratio = w.cl > 0 ? w.so4 / w.cl : 99;
  if (has(b.style, HAZY) && ratio > 1) out.push(`Sulfate is over chloride (${r(ratio, 1)}:1); a hazy, juicy beer usually wants chloride ahead.`);
  if ((has(b.style, HOPPY) || b.buGu >= 0.75) && !has(b.style, HAZY) && ratio < 0.8) out.push(`Chloride is ahead of sulfate (${r(ratio, 1)}:1); a hop-forward beer usually finishes crisper with sulfate ahead.`);
  if (w.ca < 39.5 && !has(b.style, SOFT_PALE)) out.push(`Calcium is ${r(w.ca, 0)} ppm; ales do better with at least 40 (yeast, clarity, oxalate).`);
  if (w.mg > 30) out.push(`Magnesium is ${r(w.mg, 0)} ppm; over 30 can taste sour or bitter.`);
  if (w.na > 100) out.push(`Sodium is ${r(w.na, 0)} ppm; over 100 can taste salty or harsh.`);
  if (w.so4 > 400) out.push(`Sulfate is ${r(w.so4, 0)} ppm; that's very high, even for an IPA.`);
  if (ph && Math.abs(ph - targetPh) > 0.05) out.push(`Mash pH ${ph.toFixed(2)} is off the ${targetPh.toFixed(2)} target.`);
  return out;
}
var r = (x, d2) => Math.round(x * 10 ** d2) / 10 ** d2;

// lib/draftpunk/styles.ts
var ROWS = [
  ["1A", "American Light Lager", "Standard American Beer", 1.028, 1.04, 0.998, 1.008, 8, 12, 2, 3, 2.8, 4.2],
  ["1B", "American Lager", "Standard American Beer", 1.04, 1.05, 1.004, 1.01, 8, 18, 2, 3.5, 4.2, 5.3],
  ["1C", "Cream Ale", "Standard American Beer", 1.042, 1.055, 1.006, 1.012, 8, 20, 2, 5, 4.2, 5.6],
  ["1D", "American Wheat Beer", "Standard American Beer", 1.04, 1.055, 1.008, 1.013, 15, 30, 3, 6, 4, 5.5],
  ["2A", "International Pale Lager", "International Lager", 1.042, 1.05, 1.008, 1.012, 18, 25, 2, 6, 4.6, 6],
  ["2B", "International Amber Lager", "International Lager", 1.042, 1.055, 1.008, 1.014, 8, 25, 7, 14, 4.6, 6],
  ["2C", "International Dark Lager", "International Lager", 1.044, 1.056, 1.008, 1.012, 8, 20, 14, 30, 4.2, 6],
  ["3A", "Czech Pale Lager", "Czech Lager", 1.028, 1.044, 1.008, 1.014, 20, 35, 3, 6, 3, 4.1],
  ["3B", "Czech Premium Pale Lager", "Czech Lager", 1.044, 1.06, 1.013, 1.017, 30, 45, 3.5, 6, 4.2, 5.8],
  ["3C", "Czech Amber Lager", "Czech Lager", 1.044, 1.06, 1.013, 1.017, 20, 35, 10, 16, 4.4, 5.8],
  ["3D", "Czech Dark Lager", "Czech Lager", 1.044, 1.06, 1.013, 1.017, 18, 34, 17, 35, 4.4, 5.8],
  ["4A", "Munich Helles", "Pale Malty European Lager", 1.044, 1.048, 1.006, 1.012, 16, 22, 3, 5, 4.7, 5.4],
  ["4B", "Festbier", "Pale Malty European Lager", 1.054, 1.057, 1.01, 1.012, 18, 25, 4, 6, 5.8, 6.3],
  ["4C", "Helles Bock", "Pale Malty European Lager", 1.064, 1.072, 1.011, 1.018, 23, 35, 6, 9, 6.3, 7.4],
  ["5A", "German Leichtbier", "Pale Bitter European Beer", 1.026, 1.034, 1.006, 1.01, 15, 28, 1.5, 4, 2.4, 3.6],
  ["5B", "K\xF6lsch", "Pale Bitter European Beer", 1.044, 1.05, 1.007, 1.011, 18, 30, 3.5, 5, 4.4, 5.2],
  ["5C", "German Helles Exportbier", "Pale Bitter European Beer", 1.05, 1.058, 1.008, 1.015, 20, 30, 4, 6, 5, 6],
  ["5D", "German Pils", "Pale Bitter European Beer", 1.044, 1.05, 1.008, 1.013, 22, 40, 2, 4, 4.4, 5.2],
  ["6A", "M\xE4rzen", "Amber Malty European Lager", 1.054, 1.06, 1.01, 1.014, 18, 24, 8, 17, 5.6, 6.3],
  ["6B", "Rauchbier", "Amber Malty European Lager", 1.05, 1.057, 1.012, 1.016, 20, 30, 12, 22, 4.8, 6],
  ["6C", "Dunkles Bock", "Amber Malty European Lager", 1.064, 1.072, 1.013, 1.019, 20, 27, 14, 22, 6.3, 7.2],
  ["7A", "Vienna Lager", "Amber Bitter European Beer", 1.048, 1.055, 1.01, 1.014, 18, 30, 9, 15, 4.7, 5.5],
  ["7B", "Altbier", "Amber Bitter European Beer", 1.044, 1.052, 1.008, 1.014, 25, 50, 9, 17, 4.3, 5.5],
  ["8A", "Munich Dunkel", "Dark European Lager", 1.048, 1.056, 1.01, 1.016, 18, 28, 17, 28, 4.5, 5.6],
  ["8B", "Schwarzbier", "Dark European Lager", 1.046, 1.052, 1.01, 1.016, 20, 35, 19, 30, 4.4, 5.4],
  ["9A", "Doppelbock", "Strong European Beer", 1.072, 1.112, 1.016, 1.024, 16, 26, 6, 25, 7, 10],
  ["9B", "Eisbock", "Strong European Beer", 1.078, 1.12, 1.02, 1.035, 25, 35, 17, 30, 9, 14],
  ["9C", "Baltic Porter", "Strong European Beer", 1.06, 1.09, 1.016, 1.024, 20, 40, 17, 30, 6.5, 9.5],
  ["10A", "Weissbier", "German Wheat Beer", 1.044, 1.053, 1.008, 1.014, 8, 15, 2, 6, 4.3, 5.6],
  ["10B", "Dunkles Weissbier", "German Wheat Beer", 1.044, 1.057, 1.008, 1.014, 10, 18, 14, 23, 4.3, 5.6],
  ["10C", "Weizenbock", "German Wheat Beer", 1.064, 1.09, 1.015, 1.022, 15, 30, 6, 25, 6.5, 9],
  ["11A", "Ordinary Bitter", "British Bitter", 1.03, 1.039, 1.007, 1.011, 25, 35, 8, 14, 3.2, 3.8],
  ["11B", "Best Bitter", "British Bitter", 1.04, 1.048, 1.008, 1.012, 25, 40, 8, 16, 3.8, 4.6],
  ["11C", "Strong Bitter", "British Bitter", 1.048, 1.06, 1.01, 1.016, 30, 50, 8, 18, 4.6, 6.2],
  ["12A", "British Golden Ale", "Pale Commonwealth Beer", 1.038, 1.053, 1.006, 1.012, 20, 45, 2, 5, 3.8, 5],
  ["12B", "Australian Sparkling Ale", "Pale Commonwealth Beer", 1.038, 1.05, 1.004, 1.006, 20, 35, 4, 7, 4.5, 6],
  ["12C", "English IPA", "Pale Commonwealth Beer", 1.05, 1.07, 1.01, 1.015, 40, 60, 6, 14, 5, 7.5],
  ["13A", "Dark Mild", "Brown British Beer", 1.03, 1.038, 1.008, 1.013, 10, 25, 14, 25, 3, 3.8],
  ["13B", "British Brown Ale", "Brown British Beer", 1.04, 1.052, 1.008, 1.013, 20, 30, 12, 22, 4.2, 5.4],
  ["13C", "English Porter", "Brown British Beer", 1.04, 1.052, 1.008, 1.014, 18, 35, 20, 30, 4, 5.4],
  ["14A", "Scottish Light", "Scottish Ale", 1.03, 1.035, 1.01, 1.013, 10, 20, 17, 25, 2.5, 3.3],
  ["14B", "Scottish Heavy", "Scottish Ale", 1.035, 1.04, 1.01, 1.015, 10, 20, 12, 20, 3.3, 3.9],
  ["14C", "Scottish Export", "Scottish Ale", 1.04, 1.06, 1.01, 1.016, 15, 30, 12, 20, 3.9, 6],
  ["15A", "Irish Red Ale", "Irish Beer", 1.036, 1.046, 1.01, 1.014, 18, 28, 9, 14, 3.8, 5],
  ["15B", "Irish Stout", "Irish Beer", 1.036, 1.044, 1.007, 1.011, 25, 45, 25, 40, 3.8, 5],
  ["15C", "Irish Extra Stout", "Irish Beer", 1.052, 1.062, 1.01, 1.014, 35, 50, 30, 40, 5.5, 6.5],
  ["16A", "Sweet Stout", "Dark British Beer", 1.044, 1.06, 1.012, 1.024, 20, 40, 30, 40, 4, 6],
  ["16B", "Oatmeal Stout", "Dark British Beer", 1.045, 1.065, 1.01, 1.018, 25, 40, 22, 40, 4.2, 5.9],
  ["16C", "Tropical Stout", "Dark British Beer", 1.056, 1.075, 1.01, 1.018, 30, 50, 30, 40, 5.5, 8],
  ["16D", "Foreign Extra Stout", "Dark British Beer", 1.056, 1.075, 1.01, 1.018, 50, 70, 30, 40, 6.3, 8],
  ["17A", "British Strong Ale", "Strong British Ale", 1.055, 1.08, 1.015, 1.022, 30, 60, 8, 22, 5.5, 8],
  ["17B", "Old Ale", "Strong British Ale", 1.055, 1.088, 1.015, 1.022, 30, 60, 10, 22, 5.5, 9],
  ["17C", "Wee Heavy", "Strong British Ale", 1.07, 1.13, 1.018, 1.04, 17, 35, 14, 25, 6.5, 10],
  ["17D", "English Barley Wine", "Strong British Ale", 1.08, 1.12, 1.018, 1.03, 35, 70, 8, 22, 8, 12],
  ["18A", "Blonde Ale", "Pale American Ale", 1.038, 1.054, 1.008, 1.013, 15, 28, 3, 6, 3.8, 5.5],
  ["18B", "American Pale Ale", "Pale American Ale", 1.045, 1.06, 1.01, 1.015, 30, 50, 5, 10, 4.5, 6.2],
  ["19A", "American Amber Ale", "Amber and Brown American Beer", 1.045, 1.06, 1.01, 1.015, 25, 40, 10, 17, 4.5, 6.2],
  ["19B", "California Common", "Amber and Brown American Beer", 1.048, 1.054, 1.011, 1.014, 30, 45, 9, 14, 4.5, 5.5],
  ["19C", "American Brown Ale", "Amber and Brown American Beer", 1.045, 1.06, 1.01, 1.016, 20, 30, 18, 35, 4.3, 6.2],
  ["20A", "American Porter", "American Porter and Stout", 1.05, 1.07, 1.012, 1.018, 25, 50, 22, 40, 4.8, 6.5],
  ["20B", "American Stout", "American Porter and Stout", 1.05, 1.075, 1.01, 1.022, 35, 75, 30, 40, 5, 7],
  ["20C", "Imperial Stout", "American Porter and Stout", 1.075, 1.115, 1.018, 1.03, 50, 90, 30, 40, 8, 12],
  ["21A", "American IPA", "IPA", 1.056, 1.07, 1.008, 1.014, 40, 70, 6, 14, 5.5, 7.5],
  ["21B-BL", "Belgian IPA", "IPA", 1.058, 1.08, 1.008, 1.016, 50, 100, 5, 15, 6.2, 9.5],
  ["21B-BK", "Black IPA", "IPA", 1.05, 1.085, 1.01, 1.018, 50, 90, 25, 40, 5.5, 9],
  ["21B-BR", "Brown IPA", "IPA", 1.056, 1.07, 1.008, 1.016, 40, 70, 11, 19, 5.5, 7.5],
  ["21B-RD", "Red IPA", "IPA", 1.056, 1.07, 1.008, 1.016, 40, 70, 11, 17, 5.5, 7.5],
  ["21B-RY", "Rye IPA", "IPA", 1.056, 1.075, 1.008, 1.014, 50, 75, 6, 14, 5.5, 8],
  ["21B-WH", "White IPA", "IPA", 1.056, 1.065, 1.01, 1.016, 40, 70, 5, 6, 5.5, 7],
  ["21B-BT", "Brut IPA", "IPA", 1.046, 1.057, 0.99, 1.004, 20, 30, 2, 4, 6, 7.5],
  ["21C", "Hazy IPA", "IPA", 1.06, 1.085, 1.01, 1.015, 25, 60, 3, 7, 6, 9],
  ["22A", "Double IPA", "Strong American Ale", 1.065, 1.085, 1.008, 1.018, 60, 100, 6, 14, 7.5, 10],
  ["22B", "American Strong Ale", "Strong American Ale", 1.062, 1.09, 1.014, 1.024, 50, 100, 7, 18, 6.3, 10],
  ["22C", "American Barleywine", "Strong American Ale", 1.08, 1.12, 1.016, 1.03, 50, 100, 9, 18, 8, 12],
  ["22D", "Wheatwine", "Strong American Ale", 1.08, 1.12, 1.016, 1.03, 30, 60, 6, 14, 8, 12],
  ["23A", "Berliner Weisse", "European Sour Ale", 1.028, 1.032, 1.003, 1.006, 3, 8, 2, 3, 2.8, 3.8],
  ["23B", "Flanders Red Ale", "European Sour Ale", 1.048, 1.057, 1.002, 1.012, 10, 25, 10, 17, 4.6, 6.5],
  ["23C", "Oud Bruin", "European Sour Ale", 1.04, 1.074, 1.008, 1.012, 20, 25, 17, 22, 4, 8],
  ["23D", "Lambic", "European Sour Ale", 1.04, 1.054, 1.001, 1.01, 0, 10, 3, 6, 5, 6.5],
  ["23E", "Gueuze", "European Sour Ale", 1.04, 1.06, 1, 1.006, 0, 10, 5, 6, 5, 8],
  ["23F", "Fruit Lambic", "European Sour Ale", 1.04, 1.06, 1, 1.01, 0, 10, 3, 7, 5, 7],
  ["23G", "Gose", "European Sour Ale", 1.036, 1.056, 1.006, 1.01, 5, 12, 3, 4, 4.2, 4.8],
  ["24A", "Witbier", "Belgian Ale", 1.044, 1.052, 1.008, 1.012, 8, 20, 2, 4, 4.5, 5.5],
  ["24B", "Belgian Pale Ale", "Belgian Ale", 1.048, 1.054, 1.01, 1.014, 20, 30, 8, 14, 4.8, 5.5],
  ["24C", "Bi\xE8re de Garde", "Belgian Ale", 1.06, 1.08, 1.008, 1.016, 18, 28, 6, 19, 6, 8.5],
  ["25A", "Belgian Blond Ale", "Strong Belgian Ale", 1.062, 1.075, 1.008, 1.018, 15, 30, 4, 6, 6, 7.5],
  ["25B", "Saison", "Strong Belgian Ale", 1.048, 1.065, 1.002, 1.008, 20, 35, 5, 14, 5, 7],
  ["25C", "Belgian Golden Strong Ale", "Strong Belgian Ale", 1.07, 1.095, 1.005, 1.016, 22, 35, 3, 6, 7.5, 10.5],
  ["26A", "Belgian Single", "Monastic Ale", 1.044, 1.054, 1.004, 1.01, 25, 45, 3, 5, 4.8, 6],
  ["26B", "Belgian Dubbel", "Monastic Ale", 1.062, 1.075, 1.008, 1.018, 15, 25, 10, 17, 6, 7.6],
  ["26C", "Belgian Tripel", "Monastic Ale", 1.075, 1.085, 1.008, 1.014, 20, 40, 4.5, 7, 7.5, 9.5],
  ["26D", "Belgian Dark Strong Ale", "Monastic Ale", 1.075, 1.11, 1.01, 1.024, 20, 35, 12, 22, 8, 12],
  ["27-KE", "Kellerbier", "Historical Beer", 1.045, 1.051, 1.008, 1.012, 20, 35, 3, 17, 4.7, 5.4],
  ["27-PB", "Pre-Prohibition Lager", "Historical Beer", 1.044, 1.06, 1.01, 1.015, 25, 40, 3, 6, 4.5, 6],
  ["27-PP", "Pre-Prohibition Porter", "Historical Beer", 1.046, 1.06, 1.01, 1.016, 20, 30, 18, 30, 4.5, 6],
  ["27-LH", "Lichtenhainer", "Historical Beer", 1.032, 1.04, 1.004, 1.008, 5, 12, 3, 6, 3.5, 4.7],
  ["27-PI", "Piwo Grodziskie", "Historical Beer", 1.028, 1.032, 1.006, 1.012, 20, 35, 3, 6, 2.5, 3.3],
  ["28A", "Brett Beer", "American Wild Ale", 1.04, 1.09, 1, 1.01, 0, 50, 2, 40, 4, 10],
  ["28B", "Mixed-Fermentation Sour Beer", "American Wild Ale", 1.04, 1.09, 1, 1.01, 0, 30, 2, 40, 4, 10],
  ["29A", "Fruit Beer", "Fruit Beer", 1.03, 1.11, 1, 1.03, 0, 70, 2, 40, 2.5, 12],
  ["30A", "Spice, Herb, or Vegetable Beer", "Spiced Beer", 1.03, 1.11, 1, 1.03, 0, 70, 2, 40, 2.5, 12],
  ["30C", "Winter Seasonal Beer", "Spiced Beer", 1.05, 1.11, 1.01, 1.03, 5, 60, 6, 40, 5, 12],
  ["33B", "Specialty Wood-Aged Beer", "Wood Beer", 1.05, 1.12, 1.01, 1.03, 10, 80, 5, 40, 5, 14],
  ["34B", "Mixed-Style Beer", "Specialty Beer", 1.03, 1.11, 1, 1.03, 0, 100, 2, 40, 2.5, 12],
  ["M1A", "Dry Mead", "Traditional Mead", 1.08, 1.12, 0.99, 1.01, 0, 0, 1, 16, 7.5, 14],
  ["M1B", "Semi-Sweet Mead", "Traditional Mead", 1.08, 1.12, 1.01, 1.025, 0, 0, 1, 16, 7.5, 14],
  ["M1C", "Sweet Mead", "Traditional Mead", 1.08, 1.12, 1.025, 1.05, 0, 0, 1, 16, 7.5, 14],
  ["M2C", "Berry Mead (Melomel)", "Fruit Mead", 1.08, 1.13, 0.99, 1.05, 0, 0, 1, 40, 7.5, 15],
  ["C1A", "New World Cider", "Standard Cider", 1.045, 1.065, 0.995, 1.02, 0, 0, 1, 7, 5, 8],
  ["C1B", "English Cider", "Standard Cider", 1.05, 1.075, 0.995, 1.015, 0, 0, 1, 10, 6, 9],
  ["C2A", "New England Cider", "Specialty Cider", 1.06, 1.1, 0.995, 1.02, 0, 0, 1, 10, 7, 13]
];
var STYLES = ROWS.map(([id, name, cat, og1, og2, fg1, fg2, i1, i2, s1, s2, a1, a2]) => ({ id, name, cat, og: [og1, og2], fg: [fg1, fg2], ibu: [i1, i2], srm: [s1, s2], abv: [a1, a2], guide: id.startsWith("M") ? "BJCP 2015 Mead" : id.startsWith("C") ? "BJCP 2015 Cider" : "BJCP 2021" }));
var styleById = (id) => STYLES.find((s) => s.id === id);
var groupKey = (id) => /^[MC]/.test(id) ? id.slice(0, 2) : id.replace(/[A-Z].*$|-.*$/, "");
var order = (k) => (k[0] === "M" ? 100 : k[0] === "C" ? 200 : 0) + parseInt(k.replace(/^[MC]/, ""));
var STYLE_GROUPS = [...new Set(STYLES.map((s) => groupKey(s.id)))].sort((a, b) => order(a) - order(b)).map((key) => {
  const styles = STYLES.filter((s) => groupKey(s.id) === key).sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
  const guide = key[0] === "M" ? "Mead " : key[0] === "C" ? "Cider " : "";
  return { key, label: `${guide}${key} \xB7 ${styles[0].cat}`, styles };
});

// lib/draftpunk/calc.ts
var r1 = (n, d2 = 1) => {
  const p = 10 ** d2;
  return Math.round((Number.isFinite(n) ? n : 0) * p) / p;
};
var sgFmt = (g) => Number.isFinite(g) && g > 0 ? g.toFixed(3) : "-.---";
var clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
var plato = (sg) => -616.868 + 1111.14 * sg - 630.272 * sg * sg + 135.997 * sg * sg * sg;
var isMashed = (f) => f.type === "grain" || f.type === "adjunct";
var isAid = (f) => f.potential <= 1.001 || /\bhulls?\b/i.test(f.name);
function weatherFactor(w) {
  if (!w) return 1;
  const t = clamp(w.tempF, 0, 110), rh = clamp(w.rh, 0, 100), wind = clamp(w.windMph, 0, 40);
  return clamp(1 + 4e-3 * (70 - t) + 15e-4 * (50 - rh) + 8e-3 * wind, 0.7, 1.5);
}
function volumes(e, w) {
  const intoFerm = e.batchGal;
  const postBoilCold = intoFerm + e.trubGal;
  const postBoilHot = postBoilCold / (1 - (e.shrinkPct || 0) / 100);
  const boilOff = e.boilOffGal * weatherFactor(e.indoors ? void 0 : w);
  const preBoil = postBoilHot + boilOff * e.boilMin / 60;
  return { intoFerm, postBoilCold, postBoilHot, preBoil, boilOff, bottled: Math.max(0, intoFerm - e.fermLossGal) };
}
var boilPointF = (ft) => 212 - (ft || 0) / 500;
function tempFactor(tempF) {
  const k = (f) => (f - 32) * (5 / 9) + 273.15;
  return Math.exp(-(98600 / 8.314) * (1 / k(tempF) - 1 / k(212)));
}
var tinsethUtil = (g, min) => 1.65 * Math.pow(125e-6, g - 1) * ((1 - Math.exp(-0.04 * min)) / 4.15);
var ragerUtil = (min) => Math.max(0, (18.11 + 13.86 * Math.tanh((min - 31.32) / 18.27)) / 100);
var GARETZ = [[0, 0], [10, 0], [15, 2], [20, 5], [25, 8], [30, 11], [35, 14], [40, 16], [45, 18], [50, 19], [60, 20], [70, 21], [80, 22], [90, 23], [300, 23]];
var garetzUtil = (min) => {
  for (let i = 1; i < GARETZ.length; i++) {
    const [t1, u1] = GARETZ[i - 1], [t2, u2] = GARETZ[i];
    if (min <= t2) return (u1 + (u2 - u1) * (min - t1) / (t2 - t1)) / 100;
  }
  return 0.23;
};
function hopTime(h, e) {
  const bp = boilPointF(e.elevationFt);
  const elev = tempFactor(bp);
  switch (h.use) {
    case "boil":
      return { min: Math.min(h.min, e.boilMin), scale: elev };
    case "first_wort":
      return { min: e.boilMin, scale: elev * 1.1 };
    case "mash":
      return { min: e.boilMin, scale: elev * 0.2 };
    case "whirlpool":
      return { min: h.min, scale: tempFactor(Math.min(h.tempF || 180, bp)) };
    default:
      return { min: 0, scale: 0 };
  }
}
function hopIbus(hops, e, boilGravity, method, w) {
  const v = volumes(e, w).postBoilCold;
  const out = {};
  const util = (e.hopUtilPct || 100) / 100;
  const formBonus = (h) => h.form === "pellet" || !h.form ? 1.1 : h.form === "extract" ? 1.2 : 1;
  if (method === "garetz") {
    let total = 0;
    for (let pass = 0; pass < 6; pass++) {
      const gf = boilGravity > 1.05 ? (boilGravity - 1.05) / 0.2 + 1 : 1;
      const hf = volumes(e, w).postBoilHot / v * (total / 260) + 1;
      const tf = (e.elevationFt || 0) / 550 * 0.02 + 1;
      let sum = 0;
      for (const h of hops) {
        const t = hopTime(h, e);
        const ibu = t.min > 0 ? garetzUtil(t.min) * t.scale * util * (h.alpha / 100) * h.oz * 7490 * formBonus(h) / (v * gf * hf * tf) : 0;
        out[h.lid] = ibu;
        sum += ibu;
      }
      total = sum;
    }
    return out;
  }
  for (const h of hops) {
    const t = hopTime(h, e);
    if (t.min <= 0 || t.scale <= 0) {
      out[h.lid] = 0;
      continue;
    }
    let u;
    if (method === "rager") {
      const ga = boilGravity > 1.05 ? (boilGravity - 1.05) / 0.2 : 0;
      u = ragerUtil(t.min) / (1 + ga);
    } else u = tinsethUtil(boilGravity, t.min);
    out[h.lid] = u * t.scale * util * formBonus(h) * (h.alpha / 100) * h.oz * 7490 / v;
  }
  return out;
}
var moreySrm = (mcu) => mcu > 0 ? 1.4922 * Math.pow(mcu, 0.6859) : 0;
var SRM_RGB = ["#FFE699", "#FFD878", "#FFCA5A", "#FFBF42", "#FBB123", "#F8A600", "#F39C00", "#EA8F00", "#E58500", "#DE7C00", "#D77200", "#CF6900", "#CB6200", "#C35900", "#BB5100", "#B54C00", "#B04500", "#A63E00", "#A13700", "#9B3200", "#952D00", "#8E2900", "#882300", "#821E00", "#7B1A00", "#771900", "#701400", "#6A0E00", "#660D00", "#5E0B00", "#5A0A02", "#600903", "#520907", "#4C0505", "#470606", "#440607", "#3F0708", "#3B0607", "#3A070B", "#36080A"];
var srmColor = (srm) => srm <= 0 ? "#FFF4C2" : SRM_RGB[clamp(Math.round(srm), 1, 40) - 1];
var abvOf = (og, fg) => Math.max(0, (og - fg) * 131.25);
function calories(og, fg) {
  const oe = plato(og), ae = plato(fg);
  const re = 0.1808 * oe + 0.8192 * ae;
  const abw = (oe - re) / (2.0665 - 0.010665 * oe);
  return Math.max(0, (6.9 * abw + 4 * (re - 0.1)) * fg * 3.55);
}
var SALT_LABEL = { gypsum: "Gypsum (CaSO4)", cacl2: "Calcium chloride", epsom: "Epsom salt (MgSO4)", nacl: "Table salt (NaCl)", bakingSoda: "Baking soda", chalk: "Chalk (CaCO3)", smb: "Sodium metabisulfite (SMB)" };
var smbGrams = (mgL, gal) => mgL * gal * 3.785 / 1e3;
var strikeTemp = (ratioQtLb, grainF, targetF) => 0.2 / Math.max(0.5, ratioQtLb) * (targetF - grainF) + targetF;
var infusionQt = (fromF, toF, grainLb, waterQt, hotF = 210) => (toF - fromF) * (0.2 * grainLb + waterQt) / Math.max(1, hotF - toF);
var fullVolume = (r2) => r2.type === "biab" || r2.mash.sparge === "none";
function mashWater(r2, preBoilGal) {
  const e = r2.equipment;
  const lb = r2.ferms.filter((f) => isMashed(f) && !f.late).reduce((a, f) => a + f.lb, 0);
  const mashMin = r2.mash.steps.reduce((a, s) => a + (s.min || 0), 0);
  const total = preBoilGal + lb * e.absorbGalPerLb + e.tunDeadGal + (e.mashEvapGalPerHr || 0) * mashMin / 60;
  const steps = r2.mash.steps;
  const first = steps[0];
  let mashQt = (r2.mash.ratio || 1.5) * lb;
  if (fullVolume(r2)) mashQt = total * 4;
  const strike = first ? strikeTemp(mashQt / Math.max(lb, 0.01), r2.mash.grainTempF, first.tempF) : 0;
  let water = mashQt;
  for (let i = 1; i < steps.length; i++) {
    const s = steps[i];
    if (s.kind === "infusion" && !fullVolume(r2)) water += s.addQt ?? infusionQt(steps[i - 1].tempF, s.tempF, lb, water);
  }
  const mashGal = water / 4;
  return { grainLb: lb, totalGal: total, mashGal, strikeGal: mashQt / 4, spargeGal: Math.max(0, total - mashGal), strikeF: strike };
}
var residualCo2 = (tempF) => 3.0378 - 0.050062 * tempF + 26555e-8 * tempF * tempF;
function primingOz(gal, vols, tempF, kind = "corn_sugar") {
  const grams = 15.195 * gal * Math.max(0, vols - residualCo2(tempF));
  const f = { corn_sugar: 1, table_sugar: 0.91, dme: 1.47, honey: 1.25 }[kind];
  return grams * f / 28.35;
}
var kegPsi = (vols, tempF) => Math.max(0, -16.6999 - 0.0101059 * tempF + 116512e-8 * tempF * tempF + 0.173354 * tempF * vols + 4.24267 * vols - 0.0684226 * vols * vols);
function spundPlan(fg, vols, fermF, pts) {
  const residual = residualCo2(fermF);
  const needPts = pts ?? Math.max(2, Math.ceil((vols - residual) / 0.25));
  return { capSg: fg + needPts / 1e3, psi: kegPsi(vols, fermF), pts: needPts, residual };
}
function co2Harvest(og, fg, gal, capSg) {
  const liters = gal * 3.785;
  const ethanolG = (sg1, sg2) => abvOf(sg1, sg2) / 100 * liters * 1e3 * 0.789;
  const total = ethanolG(og, fg) * 0.96 / 1.84;
  const before = capSg && capSg > fg ? ethanolG(og, capSg) * 0.96 / 1.84 : total;
  const usable = before * 0.9;
  return { totalL: total, usableL: usable, kegs: Math.floor(usable / 19) };
}
function calcRecipe(r2) {
  const e = r2.equipment;
  const v = volumes(e, r2.weather);
  const eff = (e.mashEff || 75) / 100;
  const notes = [];
  let kettlePts = 0, latePts = 0, simplePts = 0, unfermPts = 0, maxGrainPts = 0, mcu = 0;
  const totalLb = r2.ferms.filter((f) => !isAid(f)).reduce((a, f) => a + (f.lb || 0), 0);
  const fermPct = {};
  for (const f of r2.ferms) {
    const ppg = (f.potential - 1) * 1e3 * (f.lb || 0);
    const pts = isMashed(f) ? ppg * eff : ppg;
    if (isMashed(f)) maxGrainPts += ppg;
    if (f.late) latePts += pts;
    else kettlePts += pts;
    if (/lactose|maltodextrin/i.test(f.name)) unfermPts += pts;
    else if (["sugar", "honey", "juice", "fruit"].includes(f.type)) simplePts += pts;
    mcu += f.color * (f.lb || 0) / Math.max(e.batchGal, 0.1);
    fermPct[f.lid] = totalLb && !isAid(f) ? f.lb / totalLb * 100 : 0;
    if (f.maxPct && fermPct[f.lid] > f.maxPct + 0.5) notes.push(`${f.name} is ${r1(fermPct[f.lid])}% of the grain bill; most recipes keep it under ${f.maxPct}%.`);
  }
  const allPts = kettlePts + latePts;
  const og = 1 + allPts / Math.max(v.postBoilCold, 0.1) / 1e3;
  const preBoilGravity = 1 + kettlePts / Math.max(v.preBoil, 0.1) / 1e3;
  const postBoilGravity = 1 + kettlePts / Math.max(v.postBoilCold, 0.1) / 1e3;
  const brewhouseEff = maxGrainPts ? ((og - 1) * 1e3 * e.batchGal - (allPts - maxGrainPts * eff)) / maxGrainPts * 100 : 0;
  const boilGravity = (preBoilGravity + postBoilGravity) / 2;
  const ibus = hopIbus(r2.hops, e, boilGravity, r2.ibuMethod, r2.weather);
  const ibu = Object.values(ibus).reduce((a, b) => a + b, 0);
  const att = Math.max(0, ...r2.yeasts.map((y) => y.attenuation || 0)) / 100 || 0.75;
  const ogPts = (og - 1) * 1e3;
  const share = (p) => allPts ? p / allPts : 0;
  const simpleShare = share(simplePts), unfermShare = share(unfermPts);
  const rests = r2.mash.steps.filter((s) => s.tempF >= 140 && s.tempF <= 162).sort((a, b) => b.min - a.min);
  const mashF = rests[0]?.tempF ?? 152;
  const mashAdj = r2.type === "extract" ? 0 : clamp((mashF - 152) * 6e-3, -0.05, 0.08);
  const effAtt = clamp(att - mashAdj, 0.3, 1);
  const fg = 1 + (ogPts * (1 - simpleShare - unfermShare) * (1 - effAtt) + ogPts * unfermShare) / 1e3;
  if (!r2.yeasts.length && ogPts > 0) notes.push("No yeast picked: FG and ABV assume a typical yeast (75% attenuation).");
  const srm = moreySrm(mcu);
  const mw = mashWater(r2, v.preBoil);
  const waterPlan = planWater(r2, mw, { srm, buGu: ogPts ? ibu / ogPts : 0, ibu });
  const ph = waterPlan.ph;
  const treated = { ...waterPlan.source, ...brunWaterOf(r2, waterPlan), name: `${waterPlan.source.name} + salts` };
  if (e.kettleGal && v.preBoil > e.kettleGal) notes.push(`The pre-boil volume (${r1(v.preBoil, 2)} gal) is more than the kettle holds (${e.kettleGal} gal).`);
  const maxPsi = e.fermenterMaxPsi;
  const spundPsi = r2.carb.method === "spund" ? kegPsi(r2.carb.vols, Math.max(...r2.ferment.map((s) => s.tempF), 60)) : 0;
  const stepPsi = Math.max(0, ...r2.ferment.map((s) => s.psi || 0));
  if (maxPsi && Math.max(spundPsi, stepPsi) > maxPsi * 0.85) notes.push(`${r1(Math.max(spundPsi, stepPsi), 0)} PSI is close to or over the ${e.fermenterName || "fermenter"}'s ${maxPsi} PSI rating; carbonate the rest in the keg.`);
  if (e.fermenterGal && e.batchGal > e.fermenterGal * 0.85) notes.push(`The batch leaves little headspace in a ${e.fermenterGal} gal fermenter.`);
  if (r2.type !== "extract") notes.push(...waterPlan.flags);
  if (r2.type === "biab" || r2.mash.sparge === "none") {
  }
  return {
    og,
    fg,
    abv: abvOf(og, fg),
    ibu,
    srm,
    buGu: ogPts ? ibu / ogPts : 0,
    calories: calories(og, fg),
    preBoilGal: v.preBoil,
    preBoilGravity,
    postBoilGal: v.postBoilHot,
    totalGrainLb: mw.grainLb,
    mashWaterGal: mw.mashGal,
    spargeWaterGal: mw.spargeGal,
    strikeTempF: mw.strikeF,
    mashPh: ph,
    water: treated,
    color: srmColor(srm),
    hopIbus: ibus,
    fermPct,
    attenuation: effAtt * 100,
    brewhouseEff: clamp(brewhouseEff, 0, 100),
    boilOffGal: v.boilOff,
    intoFermGal: v.intoFerm,
    packagedGal: v.bottled,
    postBoilColdGal: v.postBoilCold,
    notes,
    waterPlan
  };
}
var RO_WATER = { name: "RO Water", ca: 0, mg: 0, na: 0, so4: 0, cl: 0, hco3: 0 };
function waterSplit(r2, c) {
  const p = c.waterPlan;
  const total = c.mashWaterGal + c.spargeWaterGal;
  const share = r2.water.spargeSalts === false || !total ? 1 : c.mashWaterGal / total;
  const salts = { ...p.salts, smb: p.smbG };
  const part = (k) => Object.fromEntries(Object.entries(salts).map(([key, g]) => [key, (g || 0) * k]));
  return {
    mash: part(share),
    sparge: part(1 - share),
    mashGal: c.mashWaterGal,
    spargeGal: c.spargeWaterGal,
    lacticMl: p.acid === "lactic" ? p.acidMl : 0,
    phosphoricMl: p.acid === "phosphoric" ? p.acidMl : 0,
    acidStrength: p.acidStrength
  };
}
var sourceOf = (r2) => {
  const s = r2.water.source;
  const empty = !s || s.ca + s.mg + s.na + s.so4 + s.cl + s.hco3 === 0;
  return empty && (!s || /\bro\b|reverse|distilled/i.test(s.name || "RO")) ? { ...BRUN_RO } : s;
};
var mashedGrist = (r2) => r2.ferms.filter((f) => isMashed(f) && !f.late && f.lb > 0 && !isAid(f));
function brunInputs(r2, p) {
  return { ferms: mashedGrist(r2), mashGal: p.mashGal, waterGal: p.waterGal, source: p.source, salts: p.salts, acid: p.acid, acidStrength: p.acidStrength, acidMl: p.acidMl, smbPpm: p.smbPpm, cacl2Form: p.cacl2Form };
}
var brunWaterOf = (r2, p) => brunMash(brunInputs(r2, p)).water;
function planWater(r2, mw, beer) {
  const style = styleById(r2.styleId);
  const b = { ...beer, style: style ? `${style.name} ${style.cat}` : r2.name };
  const auto = r2.water.auto !== false;
  const byName = r2.water.profile ? BRUN_PROFILES.find((x) => x.name === r2.water.profile) : void 0;
  const profile = byName || (r2.water.profile && r2.water.target ? r2.water.target : pickProfile(b));
  const targetPh = r2.water.targetPh || pickPh(b);
  const source = sourceOf(r2);
  const mashGal = mw.mashGal, waterGal = r2.water.spargeSalts === false ? mw.mashGal : mw.mashGal + mw.spargeGal;
  const smbPpm = r2.water.lodo?.on ? r2.water.lodo.smbMgL : r2.water.salts.smb ? r2.water.salts.smb * 1e3 / Math.max(waterGal * 3.785, 0.01) : 0;
  const smbG = smbGrams(smbPpm, waterGal);
  const acid = r2.water.acid || (r2.water.salts.lacticMl && !r2.water.salts.phosphoricMl ? "lactic" : "phosphoric");
  const acidStrength = r2.water.acidStrength || ACID_DEFAULT_STRENGTH[acid];
  const cacl2Form = r2.water.cacl2Form || "anhydrous";
  const base = { source, mashGal, waterGal, smbPpm, acid, acidStrength, cacl2Form };
  let salts, acidMl;
  if (auto && mashedGrist(r2).length) {
    const s = brunSalts(profile, source, waterGal, smbPpm, cacl2Form);
    const fix = brunToPh(brunInputs(r2, { ...base, salts: { ...s, bakingSoda: 0 }, acidMl: 0 }), targetPh);
    salts = { ...s, bakingSoda: fix.bakingSoda };
    acidMl = fix.acidMl;
  } else {
    const x = r2.water.salts;
    salts = { gypsum: x.gypsum || 0, cacl2: x.cacl2 || 0, epsom: x.epsom || 0, bakingSoda: x.bakingSoda || 0 };
    acidMl = acid === "lactic" ? x.lacticMl || 0 : x.phosphoricMl || 0;
  }
  const res = brunMash(brunInputs(r2, { ...base, salts, acidMl }));
  const flags = mashedGrist(r2).length ? waterFlags(res.water, b, res.ph, targetPh) : [];
  return { auto, profile, pickedProfile: !r2.water.profile, targetPh, pickedPh: !r2.water.targetPh, ph: res.ph, salts, acid, acidStrength, acidMl, smbG, smbPpm, cacl2Form, waterGal, mashGal, source, flags };
}

// lib/draftpunk/library.ts
var slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
var withIds = (kind, xs) => xs.map((x) => ({ ...x, id: `${kind}:${slug(x.name)}` }));
var F = (name, potential, color, maxPct, origin, type = "grain", extra = {}) => ({ name, potential, color, maxPct, origin, type, ...extra });
var FERMENTABLES = withIds("fermentable", [
  F("Pale Malt (2 Row) US", 1.037, 2, 100, "US", "grain", { diPh: 5.72 }),
  F("Pale Malt (6 Row) US", 1.035, 1.8, 100, "US", "grain", { diPh: 5.79 }),
  F("Pilsner (2 Row) Germany", 1.037, 1.6, 100, "Germany", "grain", { diPh: 5.75 }),
  F("Pilsner Malt (Belgium)", 1.037, 1.5, 100, "Belgium", "grain", { diPh: 5.76 }),
  F("Maris Otter Pale Malt", 1.038, 3, 100, "UK", "grain", { diPh: 5.77 }),
  F("Golden Promise", 1.038, 2.4, 100, "UK", "grain", { diPh: 5.74 }),
  F("Pale Ale Malt", 1.037, 3.5, 100, "US", "grain", { diPh: 5.71 }),
  F("Vienna Malt", 1.036, 3.5, 90, "Germany", "grain", { diPh: 5.65 }),
  F("Munich Malt (Light, 10L)", 1.035, 10, 80, "US", "grain", { diPh: 5.53 }),
  F("Munich Malt (Dark, 20L)", 1.034, 20, 80, "Germany", "grain", { diPh: 5.43 }),
  F("Wheat Malt (White)", 1.039, 2, 60, "US", "grain", { diPh: 6.04 }),
  F("Wheat Malt (German)", 1.039, 2, 60, "Germany", "grain", { diPh: 6.04 }),
  F("Rye Malt", 1.029, 3.5, 50, "Germany", "grain", { diPh: 5.83 }),
  F("Oat Malt", 1.034, 2, 30, "UK", "grain", { diPh: 5.9 }),
  F("Victory Malt", 1.034, 28, 15, "US", "grain", { diPh: 5.3 }),
  F("Biscuit Malt", 1.036, 23, 10, "Belgium", "grain", { diPh: 5.35 }),
  F("Aromatic Malt", 1.036, 26, 10, "Belgium", "grain", { diPh: 5.4 }),
  F("Melanoidin Malt", 1.037, 20, 15, "Germany", "grain", { diPh: 5.4 }),
  F("Honey Malt", 1.037, 25, 10, "Canada", "grain", { diPh: 5.2 }),
  F("Amber Malt", 1.035, 22, 20, "UK", "grain", { diPh: 5.2 }),
  F("Brown Malt", 1.032, 65, 10, "UK", "grain", { diPh: 5 }),
  F("Smoked Malt (Beech)", 1.037, 2, 100, "Germany", "grain", { diPh: 5.7 }),
  F("Cherrywood Smoked Malt", 1.037, 5, 60, "US", "grain", { diPh: 5.6 }),
  F("Carapils (Dextrine Malt)", 1.033, 1.5, 20, "US", "grain", { diPh: 5.9 }),
  F("Carafoam", 1.033, 2, 20, "Germany", "grain", { diPh: 5.9 }),
  F("Caramel/Crystal Malt 10L", 1.035, 10, 20, "US"),
  F("Caramel/Crystal Malt 20L", 1.035, 20, 20, "US"),
  F("Caramel/Crystal Malt 40L", 1.034, 40, 20, "US"),
  F("Caramel/Crystal Malt 60L", 1.034, 60, 20, "US"),
  F("Caramel/Crystal Malt 80L", 1.034, 80, 20, "US"),
  F("Caramel/Crystal Malt 120L", 1.033, 120, 10, "US"),
  F("Crystal Malt (UK, 55L)", 1.034, 55, 20, "UK"),
  F("CaraMunich II", 1.035, 46, 15, "Germany"),
  F("CaraRed", 1.035, 20, 25, "Germany"),
  F("CaraAroma", 1.034, 130, 15, "Germany"),
  F("Special B Malt", 1.03, 180, 10, "Belgium", "grain", { diPh: 4.85 }),
  F("Pale Chocolate Malt", 1.033, 200, 10, "UK", "grain", { diPh: 4.75 }),
  F("Chocolate Malt", 1.034, 350, 10, "US", "grain", { diPh: 4.6 }),
  F("Carafa Special II (Dehusked)", 1.032, 430, 5, "Germany", "grain", { diPh: 4.7 }),
  F("Black (Patent) Malt", 1.025, 500, 10, "US", "grain", { diPh: 4.5 }),
  F("Roasted Barley", 1.025, 300, 10, "US", "grain", { diPh: 4.6 }),
  F("Midnight Wheat", 1.033, 550, 5, "US", "grain", { diPh: 4.7 }),
  F("Acidulated (Acid) Malt", 1.027, 1.8, 10, "Germany", "grain", { diPh: 4.2, acidPct: 2.5 }),
  F("Flaked Oats", 1.033, 1, 30, "US", "adjunct", { diPh: 6 }),
  F("Flaked Wheat", 1.035, 2, 40, "US", "adjunct", { diPh: 6 }),
  F("Flaked Barley", 1.032, 1.7, 20, "US", "adjunct", { diPh: 5.9 }),
  F("Flaked Corn (Maize)", 1.037, 0.5, 40, "US", "adjunct", { diPh: 6 }),
  F("Flaked Rice", 1.032, 1, 25, "US", "adjunct", { diPh: 6 }),
  F("Torrified Wheat", 1.036, 1.5, 40, "UK", "adjunct", { diPh: 6 }),
  F("Rice Hulls", 1, 0, 5, "US", "adjunct", { diPh: 6 }),
  F("Light Dry Extract (DME)", 1.044, 4, 100, "US", "dry_extract"),
  F("Extra Light Dry Extract", 1.044, 2.5, 100, "US", "dry_extract"),
  F("Amber Dry Extract", 1.044, 12.5, 100, "US", "dry_extract"),
  F("Dark Dry Extract", 1.044, 30, 100, "US", "dry_extract"),
  F("Wheat Dry Extract", 1.044, 3, 100, "US", "dry_extract"),
  F("Pale Liquid Extract (LME)", 1.036, 4, 100, "US", "extract"),
  F("Pilsen Light Liquid Extract", 1.036, 2.3, 100, "US", "extract"),
  F("Amber Liquid Extract", 1.036, 10, 100, "US", "extract"),
  F("Wheat Liquid Extract", 1.036, 4, 100, "US", "extract"),
  F("Corn Sugar (Dextrose)", 1.046, 0, 20, "US", "sugar"),
  F("Cane (Beet) Sugar", 1.046, 0, 20, "US", "sugar"),
  F("Candi Sugar, Clear", 1.036, 0.5, 20, "Belgium", "sugar"),
  F("Candi Syrup, Dark (D-180)", 1.032, 180, 20, "Belgium", "sugar"),
  F("Brown Sugar, Light", 1.046, 8, 10, "US", "sugar"),
  F("Molasses", 1.036, 80, 5, "US", "sugar"),
  F("Maple Syrup", 1.03, 35, 20, "US", "sugar"),
  F("Lactose (Milk Sugar)", 1.035, 0, 15, "US", "sugar", { notes: "Doesn't ferment: adds body and sweetness" }),
  F("Honey (Wildflower)", 1.035, 1, 100, "US", "honey"),
  F("Honey (Orange Blossom)", 1.035, 1, 100, "US", "honey"),
  F("Apple Juice", 1.012, 1, 100, "US", "juice"),
  F("Grape Juice Concentrate", 1.068, 2, 100, "US", "juice"),
  F("Raspberries", 1.004, 2, 30, "US", "fruit"),
  F("Cherries (Tart)", 1.006, 3, 30, "US", "fruit"),
  F("Blueberries", 1.006, 3, 30, "US", "fruit"),
  F("Pumpkin (Puree)", 1.003, 2, 30, "US", "fruit")
]);
var H = (name, alpha, origin, use, beta, substitutes) => ({ name, alpha, origin, use, beta, form: "pellet", substitutes });
var HOPS = withIds("hop", [
  H("Amarillo", 9.2, "US", "Aroma", 6, "Cascade, Centennial"),
  H("Apollo", 18, "US", "Bittering", 7, "Columbus, Nugget"),
  H("Azacca", 15, "US", "Dual", 4.5),
  H("Bravo", 15.5, "US", "Bittering", 3.5),
  H("Cascade", 5.5, "US", "Aroma", 6, "Centennial, Amarillo"),
  H("Centennial", 10, "US", "Dual", 4, "Cascade, Columbus"),
  H("Chinook", 13, "US", "Dual", 3.5, "Columbus, Nugget"),
  H("Citra", 12, "US", "Aroma", 4, "Mosaic, Simcoe"),
  H("Cluster", 7, "US", "Dual", 5),
  H("Columbus (CTZ)", 15, "US", "Bittering", 4.5, "Zeus, Tomahawk"),
  H("Comet", 9.5, "US", "Dual", 4),
  H("Crystal", 4.5, "US", "Aroma", 5.5, "Hallertau, Mt. Hood"),
  H("El Dorado", 15, "US", "Dual", 7.5),
  H("Ekuanot", 14.5, "US", "Dual", 4.5),
  H("Galena", 13, "US", "Bittering", 8, "Nugget, Cluster"),
  H("Idaho 7", 13, "US", "Dual", 4.5),
  H("Liberty", 4.5, "US", "Aroma", 3.5, "Hallertau"),
  H("Magnum", 14, "Germany", "Bittering", 6, "Horizon, Nugget"),
  H("Mosaic", 12.5, "US", "Aroma", 3.5, "Citra, Simcoe"),
  H("Mt. Hood", 5, "US", "Aroma", 6, "Hallertau, Liberty"),
  H("Northern Brewer", 8.5, "Germany", "Dual", 4, "Chinook"),
  H("Nugget", 13, "US", "Bittering", 4.5, "Galena, Magnum"),
  H("Sabro", 14, "US", "Aroma", 6),
  H("Simcoe", 13, "US", "Dual", 4.5, "Mosaic, Summit"),
  H("Strata", 12, "US", "Aroma", 5),
  H("Summit", 17, "US", "Bittering", 4.5),
  H("Talus", 9, "US", "Aroma", 4.5),
  H("Warrior", 16, "US", "Bittering", 5, "Columbus, Nugget"),
  H("Willamette", 5, "US", "Aroma", 3.5, "Fuggle, Styrian Golding"),
  H("East Kent Goldings", 5, "UK", "Aroma", 2.5, "Fuggle"),
  H("Fuggle", 4.5, "UK", "Aroma", 2.5, "Willamette, EKG"),
  H("Challenger", 7.5, "UK", "Dual", 4),
  H("Target", 11, "UK", "Bittering", 5),
  H("Admiral", 14.5, "UK", "Bittering", 5.5),
  H("Hallertau Mittelfrueh", 4, "Germany", "Aroma", 4, "Liberty, Hersbrucker"),
  H("Hallertau Blanc", 9.5, "Germany", "Aroma", 5),
  H("Hersbrucker", 3, "Germany", "Aroma", 5, "Hallertau"),
  H("Perle", 8, "Germany", "Dual", 4, "Northern Brewer"),
  H("Spalter Select", 4.8, "Germany", "Aroma", 4),
  H("Tettnang", 4.5, "Germany", "Aroma", 4, "Saaz, Hallertau"),
  H("Saaz", 3.5, "Czech", "Aroma", 4, "Tettnang, Sterling"),
  H("Styrian Golding (Celeia)", 4.5, "Slovenia", "Aroma", 2.8, "Fuggle"),
  H("Galaxy", 14, "Australia", "Aroma", 6, "Citra"),
  H("Vic Secret", 16, "Australia", "Dual", 6.5),
  H("Nelson Sauvin", 12, "New Zealand", "Dual", 7),
  H("Motueka", 7, "New Zealand", "Aroma", 5.5, "Saaz"),
  H("Riwaka", 5.5, "New Zealand", "Aroma", 4.5),
  H("Nectaron", 11, "New Zealand", "Aroma", 4)
]);
var Y = (name, lab, code, form, kind, attenuation, tempLow, tempHigh, flocculation) => ({ name, lab, code, form, kind, attenuation, tempLow, tempHigh, flocculation, cells: form === "dry" ? 200 : 100 });
var YEASTS = withIds("yeast", [
  Y("SafAle US-05", "Fermentis", "US-05", "dry", "ale", 78, 59, 75, "medium"),
  Y("SafAle S-04", "Fermentis", "S-04", "dry", "ale", 75, 59, 68, "high"),
  Y("SafAle T-58", "Fermentis", "T-58", "dry", "ale", 72, 59, 75, "medium"),
  Y("SafAle WB-06", "Fermentis", "WB-06", "dry", "wheat", 80, 59, 75, "low"),
  Y("SafAle BE-256", "Fermentis", "BE-256", "dry", "ale", 84, 59, 77, "high"),
  Y("SafLager W-34/70", "Fermentis", "W-34/70", "dry", "lager", 82, 48, 59, "high"),
  Y("SafLager S-23", "Fermentis", "S-23", "dry", "lager", 80, 48, 59, "high"),
  Y("Nottingham", "Lallemand", "Nottingham", "dry", "ale", 80, 50, 72, "high"),
  Y("Windsor", "Lallemand", "Windsor", "dry", "ale", 68, 59, 72, "high"),
  Y("Verdant IPA", "Lallemand", "Verdant", "dry", "ale", 77, 64, 72, "medium"),
  Y("Voss Kveik", "Lallemand", "Voss", "dry", "kveik", 80, 77, 104, "high"),
  Y("Diamond Lager", "Lallemand", "Diamond", "dry", "lager", 80, 50, 59, "high"),
  Y("BRY-97", "Lallemand", "BRY-97", "dry", "ale", 80, 59, 72, "high"),
  Y("American Ale", "Wyeast", "1056", "liquid", "ale", 75, 60, 72, "medium"),
  Y("London Ale III", "Wyeast", "1318", "liquid", "ale", 73, 64, 74, "high"),
  Y("Irish Ale", "Wyeast", "1084", "liquid", "ale", 73, 62, 72, "medium"),
  Y("London ESB Ale", "Wyeast", "1968", "liquid", "ale", 69, 64, 72, "very high"),
  Y("Belgian Ardennes", "Wyeast", "3522", "liquid", "ale", 74, 65, 85, "high"),
  Y("Belgian Saison", "Wyeast", "3724", "liquid", "ale", 80, 70, 95, "low"),
  Y("Weihenstephan Weizen", "Wyeast", "3068", "liquid", "wheat", 75, 64, 75, "low"),
  Y("Bohemian Lager", "Wyeast", "2124", "liquid", "lager", 75, 48, 58, "medium"),
  Y("California Lager", "Wyeast", "2112", "liquid", "lager", 69, 58, 68, "high"),
  Y("Kolsch", "Wyeast", "2565", "liquid", "ale", 75, 56, 70, "low"),
  Y("California Ale", "White Labs", "WLP001", "liquid", "ale", 76, 64, 73, "medium"),
  Y("English Ale", "White Labs", "WLP002", "liquid", "ale", 67, 65, 68, "very high"),
  Y("Irish Ale", "White Labs", "WLP004", "liquid", "ale", 72, 65, 68, "medium"),
  Y("Hefeweizen Ale", "White Labs", "WLP300", "liquid", "wheat", 74, 68, 72, "low"),
  Y("Belgian Golden Ale", "White Labs", "WLP570", "liquid", "ale", 78, 68, 75, "low"),
  Y("Trappist Ale", "White Labs", "WLP500", "liquid", "ale", 77, 65, 72, "medium"),
  Y("German Lager", "White Labs", "WLP830", "liquid", "lager", 76, 50, 55, "medium"),
  Y("Mexican Lager", "White Labs", "WLP940", "liquid", "lager", 74, 50, 55, "medium"),
  Y("Chico", "Imperial", "A07 Flagship", "liquid", "ale", 77, 64, 72, "medium"),
  Y("Juice", "Imperial", "A38", "liquid", "ale", 74, 64, 72, "medium"),
  Y("Barbarian", "Imperial", "A24 Dry Hop", "liquid", "ale", 77, 64, 74, "medium"),
  Y("Harvest", "Imperial", "L17", "liquid", "lager", 74, 50, 60, "high"),
  Y("Lalvin EC-1118", "Lallemand", "EC-1118", "dry", "champagne", 98, 50, 86, "high"),
  Y("Lalvin 71B", "Lallemand", "71B", "dry", "wine", 95, 59, 86, "high"),
  Y("Lalvin D-47", "Lallemand", "D-47", "dry", "wine", 95, 59, 68, "high"),
  Y("SafCider AB-1", "Fermentis", "AB-1", "dry", "wine", 95, 50, 86, "high")
]);
var M = (name, type, use, notes) => ({ name, type, use, notes });
var MISCS = withIds("misc", [
  M("Whirlfloc Tablet", "fining", "boil", "1 tablet per 5\u201310 gal, 15 minutes before the end"),
  M("Irish Moss", "fining", "boil", "1 tsp per 5 gal, 15 minutes"),
  M("Yeast Nutrient", "other", "boil", "1/2 tsp per 5 gal, 10 minutes"),
  M("Fermaid O", "other", "primary", "Staggered nutrient for mead and cider"),
  M("Gelatin", "fining", "secondary", "1 tsp in 1/2 cup water, cold crash"),
  M("Campden Tablet", "water_agent", "mash", "1 tablet per 20 gal removes chlorine and chloramine"),
  M("Coriander Seed", "spice", "boil", "0.5\u20131 oz per 5 gal, 5 minutes"),
  M("Sweet Orange Peel", "spice", "boil", "0.5\u20131 oz per 5 gal, 5 minutes"),
  M("Bitter Orange Peel", "spice", "boil", "0.25\u20130.5 oz per 5 gal"),
  M("Cinnamon Stick", "spice", "boil"),
  M("Vanilla Bean", "flavor", "secondary", "1\u20132 beans, split, 1\u20132 weeks"),
  M("Cacao Nibs", "flavor", "secondary", "4\u20138 oz per 5 gal"),
  M("Coffee (Cold Brew)", "flavor", "bottling"),
  M("Pumpkin Pie Spice", "spice", "boil", "1\u20132 tsp per 5 gal, 5 minutes"),
  M("Pectic Enzyme", "other", "primary", "Clears fruit, cider and wine"),
  M("Oak Cubes (Medium Toast)", "flavor", "secondary", "1\u20132 oz per 5 gal, taste weekly")
]);
var W = (name, ca, mg, na, so4, cl, hco3, notes) => ({ name, ca, mg, na, so4, cl, hco3, notes });
var WATERS = withIds("water", [
  W("Distilled / RO Water", 0, 0, 0, 0, 0, 0, "Start from scratch and build with salts"),
  W("Chicago (Lake Michigan)", 35, 12, 9, 26, 16, 120, "Typical city tap water around Chicago"),
  W("Average US Tap Water", 40, 10, 20, 40, 30, 100),
  W("Pilsen", 7, 2, 2, 5, 5, 15, "Very soft: pale lagers"),
  W("Burton on Trent", 295, 45, 55, 725, 25, 300, "Very hard, high sulfate: English pale ales"),
  W("Dublin", 118, 4, 12, 55, 19, 160, "Alkaline: stouts"),
  W("London", 90, 5, 15, 40, 60, 125),
  W("Munich", 75, 18, 2, 10, 2, 150, "Darker lagers"),
  W("Vienna", 75, 15, 10, 60, 10, 225),
  W("Edinburgh", 120, 25, 55, 140, 65, 225),
  W("Balanced Profile", 80, 5, 25, 80, 75, 100, "A good all-purpose target"),
  W("Hoppy (Pale Ale / IPA)", 110, 18, 15, 250, 55, 30, "Sulfate forward: crisp bitterness"),
  W("Malty (Amber / Brown)", 80, 5, 25, 50, 100, 80, "Chloride forward: fuller malt"),
  W("Juicy (NEIPA)", 100, 10, 20, 100, 175, 30, "Chloride heavy: soft, round"),
  W("Light Lager", 50, 5, 10, 50, 60, 15),
  W("Black / Roasty", 50, 10, 30, 60, 60, 160, "Alkalinity to balance roasted malts")
]);
var SYSTEM_SIZES = [{ label: "2.5 gal", batchGal: 2.75, aidLb: 0.5 }, { label: "5 gal", batchGal: 5.5, aidLb: 1 }, { label: "10 gal", batchGal: 11, aidLb: 1.5 }];
var DEFAULT_EQUIPMENT = [
  // Nick's and Jeff's systems (Nick, Nov 23 2026): BrewBuilt 20 gal stainless mash tun and 15 gal kettle, no-sparge
  // (full-volume mash), immersion chiller, propane burner; Nick recirculates through a RIMS tube, Jeff through a HERMS
  // coil. 5 gal batches, but they end the boil with about 6.5 gal so a gallon of trub stays in the kettle: 5.5 into the
  // fermenter, 5 packaged. They brew low oxygen (LODO): a gentle boil, so boil-off is low. Starting numbers; the brew
  // log fills in what they really get. Nick's are his BeerSmith "5G LODO Setup (Adjusted)" (Nov 24 2026): 7 gal at the end
  // of the boil (cold; 5.5 into the fermenter, 1.5 left behind), 1.0 gal/hr boil-off, 0.5 gal mash dead space, 4%
  // shrink, 62% (BeerSmith counted all 7 gal as the batch, so its 62% brewhouse is 62% mash efficiency here).
  { name: "BrewBuilt No-Sparge, RIMS (Nick)", sizes: SYSTEM_SIZES, batchGal: 5.5, boilMin: 60, boilOffGal: 1, trubGal: 1.5, fermLossGal: 0.5, tunDeadGal: 0.5, absorbGalPerLb: 0.1, mashEff: 62, hopUtilPct: 100, mashEvapGalPerHr: 0.05, shrinkPct: 4, elevationFt: 570, place: { name: "Sachse, TX 75048", lat: 32.976, lon: -96.595 }, kettleGal: 15, fermenterGal: 7.1, fermenterName: "Fermzilla All Rounder", fermenterMaxPsi: 35, lodo: true, notes: "BrewBuilt 20 gal mash tun, 15 gal kettle; RIMS tube recirculation; immersion chiller; propane. Fermzilla All Rounders for pressure fermentation and oxygen-free dry hopping; stir-plate starters. LODO: gentle, low-vigor boil, so a low boil-off. Dead space counts the RIMS tube and hoses." },
  { name: "BrewBuilt No-Sparge, HERMS (Jeff)", sizes: SYSTEM_SIZES, batchGal: 5.5, boilMin: 60, boilOffGal: 0.6, trubGal: 1, fermLossGal: 0.5, tunDeadGal: 0.6, absorbGalPerLb: 0.1, mashEff: 72, hopUtilPct: 100, mashEvapGalPerHr: 0.05, shrinkPct: 4, elevationFt: 700, place: { name: "Fort Worth, TX 76123", lat: 32.62, lon: -97.39 }, kettleGal: 15, fermenterGal: 7.1, fermenterName: "Fermzilla All Rounder", fermenterMaxPsi: 35, lodo: true, notes: "BrewBuilt 20 gal mash tun, 15 gal kettle; HERMS coil recirculation; immersion chiller; propane. Fermzilla All Rounders for pressure fermentation and oxygen-free dry hopping; stir-plate starters. LODO: gentle, low-vigor boil, so a low boil-off. Dead space counts the pump and hoses." },
  { name: "5 gal All Grain (Cooler Mash Tun)", batchGal: 5.5, boilMin: 60, boilOffGal: 1.25, trubGal: 0.5, fermLossGal: 0.25, tunDeadGal: 0.25, absorbGalPerLb: 0.12, mashEff: 80, hopUtilPct: 100, shrinkPct: 4, elevationFt: 600, kettleGal: 10, fermenterGal: 6.5 },
  { name: "5 gal BIAB", batchGal: 5.5, boilMin: 60, boilOffGal: 1, trubGal: 0.5, fermLossGal: 0.25, tunDeadGal: 0, absorbGalPerLb: 0.08, mashEff: 75, hopUtilPct: 100, shrinkPct: 4, elevationFt: 600, kettleGal: 10, fermenterGal: 6.5 },
  { name: "10 gal All Grain", batchGal: 11, boilMin: 60, boilOffGal: 1.5, trubGal: 0.75, fermLossGal: 0.5, tunDeadGal: 0.5, absorbGalPerLb: 0.12, mashEff: 82, hopUtilPct: 100, shrinkPct: 4, elevationFt: 600, kettleGal: 20, fermenterGal: 14 },
  { name: "5 gal Extract (Partial Boil)", batchGal: 5, boilMin: 60, boilOffGal: 0.75, trubGal: 0.25, fermLossGal: 0.25, tunDeadGal: 0, absorbGalPerLb: 0.12, mashEff: 80, hopUtilPct: 100, shrinkPct: 4, elevationFt: 600, kettleGal: 5, fermenterGal: 6.5 },
  { name: "1 gal Stovetop", batchGal: 1.1, boilMin: 60, boilOffGal: 0.5, trubGal: 0.1, fermLossGal: 0.1, tunDeadGal: 0, absorbGalPerLb: 0.08, mashEff: 75, hopUtilPct: 100, shrinkPct: 4, elevationFt: 600, kettleGal: 2, fermenterGal: 1.25 }
];
var MASH_PROFILES = [
  // recirculating no-sparge (RIMS or HERMS): all the water goes in at the start, the system heats each rest
  { name: "No Sparge, Recirculating, Medium Body", grainTempF: 68, ratio: 3, spargeTempF: 168, sparge: "none", steps: [{ name: "Saccharification", kind: "temperature", tempF: 152, min: 60 }, { name: "Mash Out", kind: "temperature", tempF: 168, min: 10 }] },
  { name: "No Sparge, Recirculating, Dry/Crisp", grainTempF: 68, ratio: 3, spargeTempF: 168, sparge: "none", steps: [{ name: "Saccharification", kind: "temperature", tempF: 148, min: 75 }, { name: "Mash Out", kind: "temperature", tempF: 168, min: 10 }] },
  { name: "No Sparge, Recirculating, Full Body", grainTempF: 68, ratio: 3, spargeTempF: 168, sparge: "none", steps: [{ name: "Saccharification", kind: "temperature", tempF: 156, min: 45 }, { name: "Mash Out", kind: "temperature", tempF: 168, min: 10 }] },
  { name: "No Sparge, Recirculating, Step (Beta/Alpha)", grainTempF: 68, ratio: 3, spargeTempF: 168, sparge: "none", steps: [{ name: "Beta Rest", kind: "temperature", tempF: 146, min: 40 }, { name: "Alpha Rest", kind: "temperature", tempF: 158, min: 20 }, { name: "Mash Out", kind: "temperature", tempF: 168, min: 10 }] },
  { name: "Single Infusion, Medium Body", grainTempF: 68, ratio: 1.5, spargeTempF: 168, sparge: "batch", steps: [{ name: "Saccharification", kind: "infusion", tempF: 152, min: 60 }, { name: "Mash Out", kind: "infusion", tempF: 168, min: 10 }] },
  { name: "Single Infusion, Light Body", grainTempF: 68, ratio: 1.5, spargeTempF: 168, sparge: "batch", steps: [{ name: "Saccharification", kind: "infusion", tempF: 148, min: 75 }] },
  { name: "Single Infusion, Full Body", grainTempF: 68, ratio: 1.25, spargeTempF: 168, sparge: "batch", steps: [{ name: "Saccharification", kind: "infusion", tempF: 156, min: 45 }] },
  { name: "BIAB, Medium Body", grainTempF: 68, ratio: 3, spargeTempF: 168, sparge: "none", steps: [{ name: "Saccharification", kind: "infusion", tempF: 152, min: 60 }, { name: "Mash Out", kind: "temperature", tempF: 168, min: 10 }] },
  { name: "Step Mash (Protein Rest)", grainTempF: 68, ratio: 1.25, spargeTempF: 168, sparge: "fly", steps: [{ name: "Protein Rest", kind: "infusion", tempF: 122, min: 20 }, { name: "Saccharification", kind: "infusion", tempF: 152, min: 45 }, { name: "Mash Out", kind: "infusion", tempF: 168, min: 10 }] },
  { name: "Hochkurz (Two Step)", grainTempF: 68, ratio: 1.5, spargeTempF: 168, sparge: "fly", steps: [{ name: "Beta Rest", kind: "temperature", tempF: 145, min: 30 }, { name: "Alpha Rest", kind: "temperature", tempF: 160, min: 30 }, { name: "Mash Out", kind: "temperature", tempF: 168, min: 10 }] },
  { name: "Single Decoction", grainTempF: 68, ratio: 1.5, spargeTempF: 168, sparge: "fly", steps: [{ name: "Saccharification", kind: "infusion", tempF: 150, min: 45 }, { name: "Decoction to Mash Out", kind: "decoction", tempF: 168, min: 10 }] },
  { name: "None (Extract)", grainTempF: 68, ratio: 1.5, spargeTempF: 168, sparge: "none", steps: [] }
];

// lib/draftpunk/defaults.ts
function newRecipe(equipment, brewer) {
  const e = equipment || DEFAULT_EQUIPMENT[0];
  const noSparge = /no.?sparge|biab/i.test(e.name);
  return {
    version: 1,
    name: "Untitled Brew",
    brewer,
    type: /biab/i.test(e.name) ? "biab" : "all_grain",
    equipment: { ...e },
    ferms: [],
    hops: [],
    yeasts: [],
    miscs: [],
    ibuMethod: "tinseth",
    mash: structuredClone(noSparge ? MASH_PROFILES[0] : MASH_PROFILES.find((m) => m.name.startsWith("Single Infusion, Medium"))),
    water: { source: { ...RO_WATER }, target: { ...WATERS.find((w) => w.name.startsWith("Balanced")) }, salts: { gypsum: 0, cacl2: 0, epsom: 0, nacl: 0, bakingSoda: 0, chalk: 0, lacticMl: 0 }, spargeSalts: true, lodo: e.lodo ? { on: true, smbMgL: 50 } : void 0 },
    ferment: [{ name: "Primary", days: 14, tempF: 66 }],
    carb: { vols: 2.4, method: e.lodo ? "spund" : "keg", tempF: 38, harvest: !!e.lodo },
    starter: { liters: 2, stir: true }
  };
}
function normalize(r2) {
  const base = newRecipe(r2.equipment);
  const e = { ...base.equipment, ...r2.equipment || {} };
  if (!e.mashEff && e.efficiency) e.mashEff = e.efficiency;
  return { ...base, ...r2, equipment: e, water: { ...base.water, ...r2.water || {}, salts: { ...base.water.salts, ...r2.water?.salts || {} } }, carb: { ...base.carb, ...r2.carb || {} } };
}

// lib/draftpunk/steps.ts
var amt = (n, unit) => `${r1(n, n < 1 ? 2 : 1)} ${unit}`;
function brewSteps(r2) {
  const c = calcRecipe(r2), e = r2.equipment;
  const out = [];
  let n = 0;
  const add = (s) => out.push({ ...s, id: `s${++n}` });
  const mashed = r2.ferms.filter((f) => isMashed(f) && !f.late);
  const split = waterSplit(r2, c);
  const saltList = (g) => Object.entries(g).filter(([, v]) => v >= 0.05).map(([k, v]) => `${r1(v, 1)} g ${SALT_LABEL[k] || k}`);
  add({ phase: "prep", title: "Gather and weigh ingredients", detail: [...r2.ferms.map((f) => `${amt(f.lb, "lb")} ${f.name}`), ...r2.hops.map((h) => `${amt(h.oz, "oz")} ${h.name}`), ...r2.yeasts.map((y) => `${y.packs} \xD7 ${y.name}`)].join(" \xB7 ") });
  if (r2.yeasts.some((y) => y.starter)) {
    const L = r2.starter?.liters || 2;
    add({ phase: "prep", title: `Make a ${L} L yeast starter (24\u201348 hours ahead)`, detail: `${Math.round(L * 100)} g dry malt extract in ${L} L water (about 1.036), boil 10 min, chill, pitch${r2.starter?.stir !== false ? ", on the stir plate" : ""}; cold-crash and decant the night before if you like` });
  }
  const lodo = r2.water.lodo?.on;
  if (mashed.length && r2.type !== "extract") {
    const first = r2.mash.steps[0];
    const intoMash = r2.mash.sparge === "none" || r2.type === "biab" ? c.mashWaterGal : r2.mash.ratio * c.totalGrainLb / 4;
    const lost = e.transferGal || 0, fill = intoMash + lost, pot = e.heatPot || "pot";
    if (lodo && e.deox === "yeast") add({ phase: "mash", title: `LODO: fill the ${pot} with ${amt(fill, "gal")} of water (measured in the ${pot}) and warm it to 95\u2013100\xB0F`, detail: "Add a pinch of bread yeast and a little dextrose, stir gently and rest 30 minutes: the yeast eats the oxygen. Then heat it without splashing (the heat kills the yeast)" });
    else if (lodo) add({ phase: "mash", title: `LODO: boil the ${amt(fill, "gal")} of strike water 5 minutes to drive out oxygen, then chill it to strike temperature`, detail: "Add the metabisulfite (and salts) once it's cooled; stir gently, no splashing" });
    add({
      phase: "mash",
      title: `Heat ${amt(fill, "gal")} of strike water in the ${pot} to ${r1(c.strikeTempF, 0)}\xB0F`,
      detail: [`measured in the ${pot}`, lost ? `about ${amt(lost, "gal")} stays in the ${pot}, hoses and pump on the way, so ${amt(intoMash, "gal")} reaches the mash` : "", r2.water.source.name, ...saltList(split.mash), split.lacticMl ? `${r1(split.lacticMl, 1)} ml lactic acid (${split.acidStrength}%)` : "", split.phosphoricMl ? `${r1(split.phosphoricMl, 1)} ml phosphoric acid (${split.acidStrength}%)` : "", lodo ? "metabisulfite last, right before it goes in" : ""].filter(Boolean).join(" \xB7 ")
    });
    add({ phase: "mash", title: lodo ? `Underlet: pump the water up through ${amt(c.totalGrainLb, "lb")} of grain` : `Mash in ${amt(c.totalGrainLb, "lb")} of grain`, detail: `Aim for ${first ? first.tempF : 152}\xB0F \xB7 expected mash pH ${r1(c.mashPh, 2)}${lodo ? " \xB7 mash cap on, recirculate gently below the surface" : ""}` });
    let waterQt = r2.mash.ratio * c.totalGrainLb;
    r2.mash.steps.forEach((s, i) => {
      if (i > 0 && s.kind === "infusion" && !fullVolume(r2)) {
        const q = s.addQt ?? infusionQt(r2.mash.steps[i - 1].tempF, s.tempF, c.totalGrainLb, waterQt);
        waterQt += q;
        add({ phase: "mash", title: `Add ${amt(q, "qt")} of boiling water to reach ${s.tempF}\xB0F` });
      } else if (i > 0 && s.kind === "decoction") add({ phase: "mash", title: `Pull a thick decoction, boil it, and return it to reach ${s.tempF}\xB0F` });
      else if (i > 0) add({ phase: "mash", title: `Heat the mash to ${s.tempF}\xB0F` });
      add({ phase: "mash", title: `${s.name}: hold ${s.tempF}\xB0F`, min: s.min });
    });
    if (r2.mash.sparge !== "none" && c.spargeWaterGal > 0) add({ phase: "mash", title: `${r2.mash.sparge === "fly" ? "Fly" : "Batch"} sparge with ${amt(c.spargeWaterGal, "gal")} at ${r2.mash.spargeTempF}\xB0F`, detail: saltList(split.sparge).length ? [r2.water.source.name, ...saltList(split.sparge)].join(" + ") : void 0 });
  }
  add({ phase: "boil", title: `Collect ${amt(c.preBoilGal, "gal")} of wort in the kettle`, detail: `Measured in the kettle, hot, before the boil${e.tunDeadGal ? ` (about ${amt(e.tunDeadGal, "gal")} stays in the mash tun)` : ""} \xB7 pre-boil gravity about ${sgFmt(c.preBoilGravity)}` });
  if (r2.type === "extract" || r2.type === "partial_mash") {
    const ext = r2.ferms.filter((f) => !isMashed(f) && !f.late);
    if (ext.length) add({ phase: "boil", title: "Off the heat, stir in the extract", detail: ext.map((f) => `${amt(f.lb, "lb")} ${f.name}`).join(" \xB7 ") });
  }
  add({ phase: "boil", title: `Boil for ${e.boilMin} minutes`, min: e.boilMin, detail: `${lodo ? "Gentle boil \xB7 " : ""}boil-off about ${r1(c.boilOffGal, 2)} gal/hr${r2.weather ? ` for ${r2.weather.tempF}\xB0F, ${r2.weather.rh}% humidity, ${r2.weather.windMph} mph wind` : ""}` });
  const boilAdds = [];
  for (const h of r2.hops) {
    if (h.use === "first_wort") add({ phase: "boil", title: `First wort hops: ${amt(h.oz, "oz")} ${h.name} as the wort collects` });
    else if (h.use === "boil") boilAdds.push({ at: Math.min(h.min, e.boilMin), text: `${amt(h.oz, "oz")} ${h.name} (${r1(c.hopIbus[h.lid] || 0, 0)} IBU)` });
  }
  for (const m of r2.miscs.filter((m2) => m2.use === "boil")) boilAdds.push({ at: m.min ?? 15, text: `${r1(m.amount, 2)} ${m.unit} ${m.name}` });
  for (const f of r2.ferms.filter((f2) => f2.late)) boilAdds.push({ at: 15, text: `${amt(f.lb, "lb")} ${f.name} (late addition)` });
  for (const at of [...new Set(boilAdds.map((b) => b.at))].sort((a, b) => b - a)) add({ phase: "boil", title: at === 0 ? "At flameout, add" : `With ${at} min left, add`, detail: boilAdds.filter((b) => b.at === at).map((b) => b.text).join(" \xB7 "), at });
  const wp = r2.hops.filter((h) => h.use === "whirlpool");
  if (wp.length) add({ phase: "chill", title: `Whirlpool at ${wp[0].tempF || 180}\xB0F`, detail: wp.map((h) => `${amt(h.oz, "oz")} ${h.name} for ${h.min} min`).join(" \xB7 "), min: Math.max(...wp.map((h) => h.min)) });
  const ft = r2.ferment[0]?.tempF || r2.yeasts[0]?.tempLow || 66;
  add({ phase: "chill", title: `Chill to ${ft}\xB0F and transfer ${amt(e.batchGal, "gal")} to the fermenter`, detail: `Measured in the fermenter${e.trubGal ? ` \xB7 about ${amt(e.trubGal, "gal")} of trub and hops stays in the kettle` : ""} \xB7 OG should be ${sgFmt(c.og)}${lodo ? " \xB7 closed transfer, no splashing" : ""}` });
  add({ phase: "chill", title: "Aerate and pitch the yeast", detail: r2.yeasts.map((y) => `${y.packs} \xD7 ${y.lab ? y.lab + " " : ""}${y.name}`).join(" \xB7 ") });
  for (const s of r2.ferment) add({ phase: "ferment", title: `${s.name}: ${s.tempF}\xB0F${s.psi ? ` at ${s.psi} PSI on the spunding valve` : ""}`, detail: !s.until || s.until === "days" ? `${s.days} days` : void 0 });
  const closed = !!(lodo || e.fermenterMaxPsi);
  for (const h of r2.hops.filter((h2) => h2.use === "dry_hop")) add({ phase: "ferment", title: `Dry hop ${amt(h.oz, "oz")} ${h.name}${closed ? " (oxygen-free)" : ""}`, detail: closed ? `${h.days || 3} days \xB7 load the hop jar, purge it with CO2 3 times, then open the valve into the fermenter under pressure` : `${h.days || 3} days` });
  for (const m of r2.miscs.filter((m2) => m2.use === "primary" || m2.use === "secondary")) add({ phase: "ferment", title: `Add ${r1(m.amount, 2)} ${m.unit} ${m.name} (${m.use})` });
  const warm = Math.max(...r2.ferment.map((s) => s.tempF), ft);
  if (r2.carb.harvest) {
    const cap = r2.carb.method === "spund" ? spundPlan(c.fg, r2.carb.vols, warm, r2.carb.spundPts).capSg : void 0;
    const h = co2Harvest(c.og, c.fg, e.batchGal, cap);
    add({ phase: "ferment", title: `Harvest CO2: run the blow-off into sanitizer-filled kegs to push them out (about ${h.kegs} kegs)`, detail: `About ${r1(h.usableL, 0)} L of CO2 comes off before ${cap ? "the spunding valve goes on" : "fermentation ends"}; most of it in the first 2\u20133 days` });
  }
  if (r2.carb.method === "spund") {
    const sp = spundPlan(c.fg, r2.carb.vols, warm, r2.carb.spundPts);
    add({ phase: "ferment", title: `At ${sgFmt(sp.capSg)} (${sp.pts} points above FG), put the spunding valve on at ${r1(sp.psi, 1)} PSI`, detail: `Holds ${r2.carb.vols} volumes at ${warm}\xB0F; the Tilt log warns you when it's time` });
  }
  add({ phase: "package", title: `Final gravity should be about ${sgFmt(c.fg)} (${r1(c.abv, 1)}% ABV)` });
  if (r2.carb.method === "keg" || r2.carb.method === "spund") add({ phase: "package", title: "Purge the keg with CO2 and closed-transfer the beer", detail: "Fermenter to keg under pressure, liquid post to liquid post; no open racking" });
  if (r2.carb.method === "spund") add({ phase: "package", title: `Check the carbonation; if it's short, force carb at ${r1(kegPsi(r2.carb.vols, r2.carb.tempF), 1)} PSI at ${r2.carb.tempF}\xB0F`, detail: `${r2.carb.vols} volumes of CO2` });
  else if (r2.carb.method === "keg") add({ phase: "package", title: `Keg and carbonate at ${r1(kegPsi(r2.carb.vols, r2.carb.tempF), 1)} PSI at ${r2.carb.tempF}\xB0F`, detail: `${r2.carb.vols} volumes of CO2` });
  else add({ phase: "package", title: `Bottle with ${r1(primingOz(c.packagedGal, r2.carb.vols, warm, r2.carb.method), 1)} oz of ${r2.carb.method.replace("_", " ")}`, detail: `${r2.carb.vols} volumes of CO2 for ${amt(c.packagedGal, "gal")}` });
  return out;
}

// .tmp-c/t.ts
var eq = { "deox": "yeast", "lodo": true, "name": "BrewBuilt No-Sparge, RIMS (Nick)", "aidLb": 1, "heats": "RIMS tube", "notes": "BrewBuilt 20 gal mash tun, 15 gal kettle; RIMS tube recirculation", "place": { "lat": 32.976, "lon": -96.595, "name": "Sachse, TX 75048" }, "sparge": "none", "boilMin": 60, "mashEff": 62, "trubGal": 1.5, "batchGal": 5.5, "kettleGal": 15, "shrinkPct": 4, "boilOffGal": 1, "hopUtilPct": 100, "tunDeadGal": 0.5, "elevationFt": 570, "fermLossGal": 0.5, "fermenterGal": 7.1, "fermenterName": "Fermzilla All Rounder", "absorbGalPerLb": 0.1, "fermenterMaxPsi": 35, "mashEvapGalPerHr": 0.05 };
var d = { "carb": { "vols": 2.6, "tempF": 38, "method": "spund", "harvest": true }, "hops": [{ "oz": 3.25, "lid": "saaz60aa", "min": 60, "use": "boil", "beta": 3.75, "form": "pellet", "name": "Saaz", "alpha": 2.4 }, { "oz": 1, "lid": "saaaaaaa", "min": 15, "use": "boil", "beta": 3.75, "form": "pellet", "name": "Saaz", "alpha": 2.4 }], "mash": { "name": "Single infusion", "ratio": 1.5, "steps": [{ "min": 60, "kind": "infusion", "name": "Saccharification", "tempF": 150 }, { "min": 10, "kind": "infusion", "name": "Mash Out", "tempF": 168 }], "sparge": "none", "grainTempF": 72, "spargeTempF": 168 }, "name": "Antwerp Pale", "type": "all_grain", "ferms": [{ "lb": 1, "lid": "m578vi22", "name": "Rice Hulls", "type": "adjunct", "color": 0, "maxPct": 5, "potential": 1, "diastaticPower": 120 }, { "lb": 6.83, "lid": "q2zdn53h", "name": "Pilsner (Weyermann)", "type": "grain", "color": 1.7, "maxPct": 100, "potential": 1.037998483 }, { "lb": 7.15, "lid": "4xpqz665", "name": "Munich I (Weyermann)", "type": "grain", "color": 7.1, "maxPct": 100, "potential": 1.037998483 }, { "lb": 0.5, "lid": "honaaaaa", "name": "Honey Malt (Gambrinus)", "type": "grain", "color": 25, "maxPct": 10, "potential": 1.034 }, { "lb": 0.75, "lid": "d180aaaa", "late": true, "name": "Candi Syrup, D-180", "type": "extract", "color": 180, "maxPct": 20, "potential": 1.03214608696054 }], "miscs": [], "water": { "lodo": { "on": true, "smbMgL": 50 }, "salts": { "nacl": 0, "cacl2": 0, "chalk": 0, "epsom": 0, "gypsum": 0, "lacticMl": 0, "bakingSoda": 0 }, "source": { "ca": 0, "cl": 0, "mg": 0, "na": 0, "so4": 0, "hco3": 0, "name": "RO Water" }, "target": { "ca": 80, "cl": 75, "mg": 5, "na": 25, "so4": 80, "hco3": 100, "name": "Balanced Profile" }, "profile": "Amber Dry", "spargeSalts": true }, "yeasts": [{ "lab": "DCL/Fermentis", "lid": "tb6vc2ft", "code": "T-58", "form": "dry", "kind": "ale", "name": "SafBrew Specialty Ale", "cells": 200, "packs": 2, "tempLow": 60, "tempHigh": 72, "attenuation": 73 }], "ferment": [{ "days": 4, "name": "Primary", "tempF": 63 }, { "days": 8, "name": "Free rise", "tempF": 68 }, { "days": 2, "name": "Cold crash", "tempF": 34 }], "ibuMethod": "tinseth" };
for (const [lab, rr] of [["recipe now", { ...d, equipment: eq }], ["brew snapshot (ratio 3.14, older equipment)", { ...d, mash: { ...d.mash, ratio: 3.14 }, water: void 0, equipment: { ...eq, deox: void 0, heats: void 0, place: void 0 } }]]) {
  const r2 = normalize(rr);
  const c = calcRecipe(r2);
  console.log("\n==", lab);
  console.log({ og: sgFmt(c.og), pre: r1(c.preBoilGal, 2), preSg: sgFmt(c.preBoilGravity), post: r1(c.postBoilGal, 2), into: r1(c.intoFermGal, 2), mashWater: r1(c.mashWaterGal, 2), sparge: r1(c.spargeWaterGal, 2), strikeF: r1(c.strikeTempF, 0), grain: r1(c.totalGrainLb, 2), ph: r1(c.mashPh, 2), boilOff: r1(c.boilOffGal, 2) });
  const w = waterSplit(r2, c);
  console.log("salts mash", JSON.stringify(w.mash), "lactic", w.lacticMl);
  brewSteps(r2).slice(0, 12).forEach((s) => console.log("-", s.title, s.detail ? `[${s.detail}]` : "", s.min || ""));
}

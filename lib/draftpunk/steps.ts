/**
 * The brew day sheet: a recipe turned into step-by-step instructions with the numbers filled in (water, temperatures,
 * hop times), the way BeerSmith prints them. The brew day page runs a timer on the steps that have minutes.
 */
import { calcRecipe, co2Harvest, fullVolume, infusionQt, isMashed, kegPsi, primingOz, r1, sgFmt, SALT_LABEL, spundPlan, waterSplit } from "./calc";
import type { Recipe } from "./types";

export type BrewStep = { id: string; phase: "prep" | "mash" | "boil" | "chill" | "ferment" | "package"; title: string; detail?: string; min?: number; /** minutes left on a timed step (the boil, unless `of` says which) when this happens */ at?: number; /** the timed step this addition counts down within (the boil when not set) */ of?: string;
  /** what to put in or do, short, for the brew-day bar (Nick, Dec 6 2026: "add that to the brew timer") */ brief?: string };

const amt = (n: number, unit: string) => `${r1(n, n < 1 ? 2 : 1)} ${unit}`;

export function brewSteps(r: Recipe): BrewStep[] {
  const c = calcRecipe(r), e = r.equipment;
  const out: BrewStep[] = [];
  let n = 0;
  const add = (s: Omit<BrewStep, "id">) => out.push({ ...s, id: `s${++n}` });
  const mashed = r.ferms.filter((f) => isMashed(f) && !f.late);
  const split = waterSplit(r, c);
  const saltList = (g: Record<string, number>) => Object.entries(g).filter(([, v]) => v >= 0.05).map(([k, v]) => `${r1(v, 1)} g ${SALT_LABEL[k as keyof typeof SALT_LABEL] || k}`);

  add({ phase: "prep", title: "Gather and weigh ingredients", detail: [...r.ferms.map((f) => `${amt(f.lb, "lb")} ${f.name}`), ...r.hops.map((h) => `${amt(h.oz, "oz")} ${h.name}`), ...r.yeasts.map((y) => `${y.packs} × ${y.name}`)].join(" · ") });
  if (r.yeasts.some((y) => y.starter)) {
    const L = r.starter?.liters || 2;
    add({ phase: "prep", title: `Make a ${L} L yeast starter (24–48 hours ahead)`, detail: `${Math.round(L * 100)} g dry malt extract in ${L} L water (about 1.036), boil 10 min, chill, pitch${r.starter?.stir !== false ? ", on the stir plate" : ""}; cold-crash and decant the night before if you like` });
  }

  const lodo = r.water.lodo?.on;
  if (mashed.length && r.type !== "extract") {
    const first = r.mash.steps[0];
    // every volume says where it's measured: the strike water in the pot it's heated in, counting what stays behind in
    // the pot, hoses, pump or RIMS tube on the way to the mash (Nick, Dec 2 2026)
    const intoMash = r.mash.sparge === "none" || r.type === "biab" ? c.mashWaterGal : (r.mash.ratio * c.totalGrainLb) / 4;
    const lost = e.transferGal || 0, fill = intoMash + lost, pot = e.heatPot || "pot";
    if (lodo && e.deox === "yeast") add({ phase: "mash", title: `LODO: fill the ${pot} with ${amt(fill, "gal")} of water, warm it to 95–100°F and add ${Math.round(fill * 2)} g bread yeast`, brief: "Stir gently, lid on, rest 30 min", detail: `Add ${Math.round(fill * 2)} g bread yeast (2 g a gallon, the low-oxygen brewers' dose for a 30-minute scavenge; the same weight of sugar, if you use any, gets it working faster), stir gently and rest 30 minutes: the yeast eats the oxygen. Then heat it without splashing (the heat kills the yeast)`, min: 30 });
    else if (lodo) add({ phase: "mash", title: `LODO: boil the ${amt(fill, "gal")} of strike water 5 minutes to drive out oxygen, then chill it to strike temperature`, detail: "Add the metabisulfite (and salts) once it's cooled; stir gently, no splashing" });
    add({ phase: "mash", title: `${saltList(split.mash).length || split.lacticMl || split.phosphoricMl ? "Add the salts, then raise" : "Raise"} the ${amt(fill, "gal")} in the ${pot} to ${r1(c.strikeTempF, 0)}°F`,
      brief: [...saltList(Object.fromEntries(Object.entries(split.mash).filter(([k]) => k !== "smb"))).map((x) => x.replace(/ \(.*?\)/, "")), split.lacticMl ? `${r1(split.lacticMl, 1)} ml lactic` : "", split.phosphoricMl ? `${r1(split.phosphoricMl, 1)} ml phosphoric` : "", lodo && c.waterPlan.smbG > 0 ? `${r1(c.waterPlan.smbG, 1)} g SMB last` : ""].filter(Boolean).join(" · ") || undefined,
      detail: [`measured in the ${pot}`, lost ? `about ${amt(lost, "gal")} stays in the ${pot}, hoses and pump on the way, so ${amt(intoMash, "gal")} reaches the mash` : "", r.water.source.name, ...saltList(split.mash), split.lacticMl ? `${r1(split.lacticMl, 1)} ml lactic acid (${split.acidStrength}%)` : "", split.phosphoricMl ? `${r1(split.phosphoricMl, 1)} ml phosphoric acid (${split.acidStrength}%)` : "", lodo ? "metabisulfite last, right before it goes in" : ""].filter(Boolean).join(" · ") });
    add({ phase: "mash", title: lodo ? `Underlet: pump the water up through ${amt(c.totalGrainLb, "lb")} of grain` : `Mash in ${amt(c.totalGrainLb, "lb")} of grain`, brief: `Aim for ${first ? first.tempF : 152}°F`, detail: `Aim for ${first ? first.tempF : 152}°F · expected mash pH ${r1(c.mashPh, 2)}${lodo ? " · mash cap on, recirculate gently below the surface" : ""}` });
    let waterQt = r.mash.ratio * c.totalGrainLb;
    r.mash.steps.forEach((s, i) => {
      if (i > 0 && s.kind === "infusion" && !fullVolume(r)) {
        const q = s.addQt ?? infusionQt(r.mash.steps[i - 1].tempF, s.tempF, c.totalGrainLb, waterQt);
        waterQt += q;
        add({ phase: "mash", title: `Add ${amt(q, "qt")} of boiling water to reach ${s.tempF}°F` });
      } else if (i > 0 && s.kind === "decoction") add({ phase: "mash", title: `Pull a thick decoction, boil it, and return it to reach ${s.tempF}°F` });
      else if (i > 0) add({ phase: "mash", title: `Heat the mash to ${s.tempF}°F` });
      add({ phase: "mash", title: `${s.name}: hold ${s.tempF}°F`, min: s.min });
    });
    if (r.mash.sparge !== "none" && c.spargeWaterGal > 0) add({ phase: "mash", title: `${r.mash.sparge === "fly" ? "Fly" : "Batch"} sparge with ${amt(c.spargeWaterGal, "gal")} at ${r.mash.spargeTempF}°F`, detail: saltList(split.sparge).length ? [r.water.source.name, ...saltList(split.sparge)].join(" + ") : undefined });
  }
  if (!r.miscs.some((m) => /ferm ?cap|anti-?foam|foam control/i.test(m.name))) add({ phase: "boil", title: `Fermcap-S in the kettle as the wort starts to run in: ${Math.max(2, Math.round(c.preBoilGal))} drops`, detail: "About a drop a gallon of what will be in the kettle (up to 2 a gallon if it still foams); keeps the hot break from boiling over. Light the kettle as it fills" });
  add({ phase: "boil", title: `Collect ${amt(c.preBoilGal, "gal")} of wort in the kettle`, detail: `Measured in the kettle, hot, before the boil${e.tunDeadGal ? ` (about ${amt(e.tunDeadGal, "gal")} stays in the mash tun)` : ""} · pre-boil gravity about ${sgFmt(c.preBoilGravity)}` });
  if (r.type === "extract" || r.type === "partial_mash") {
    const ext = r.ferms.filter((f) => !isMashed(f) && !f.late);
    if (ext.length) add({ phase: "boil", title: "Off the heat, stir in the extract", detail: ext.map((f) => `${amt(f.lb, "lb")} ${f.name}`).join(" · ") });
  }
  // the house additions (Nick, Dec 6 2026: Whirlfloc "on any beer we want to clear… in with the wort chiller", Brewtan B
  // "when I put in the copper wort chiller", Fermcap-S "at the start of the boil to keep the boil-overs from happening"),
  // timed and dosed from the makers: Fermcap-S as it comes to a boil, about a drop a gallon (up to 2) of what's in the
  // kettle; an immersion chiller in at 15 min to sanitize, Brewtan B (2–5 g/hL, dissolved) a minute before it, since
  // copper in hot wort feeds oxidation on a low-oxygen brew; Whirlfloc at 10 min (any longer and it loses its punch),
  // ½ tablet per 5 gal, skipped on a black beer. A recipe that lists one of them itself keeps its own.
  const has = (re: RegExp) => r.miscs.some((m) => re.test(m.name));
  const plateChiller = /plate (wort )?chiller|counter-?flow|\bcfc\b/i.test(`${e.notes || ""} ${e.name || ""}`);

  add({ phase: "boil", title: `Boil for ${e.boilMin} minutes`, min: e.boilMin, detail: `${lodo ? "Gentle boil · " : ""}boil-off about ${r1(c.boilOffGal, 2)} gal/hr${r.weather ? ` for ${r.weather.tempF}°F, ${r.weather.rh}% humidity, ${r.weather.windMph} mph wind` : ""}` });
  // boil additions by time left
  const boilAdds: { at: number; text: string }[] = [];
  for (const h of r.hops) {
    if (h.use === "first_wort") add({ phase: "boil", title: `First wort hops: ${amt(h.oz, "oz")} ${h.name} ${r1(h.alpha, 1)}% AA as the wort collects` });
    else if (h.use === "boil") boilAdds.push({ at: Math.min(h.min, e.boilMin), text: `${amt(h.oz, "oz")} ${h.name} ${r1(h.alpha, 1)}% AA (${r1(c.hopIbus[h.lid] || 0, 0)} IBU)` });
  }
  for (const m of r.miscs.filter((m) => m.use === "boil")) boilAdds.push({ at: m.min ?? 15, text: `${r1(m.amount, 2)} ${m.unit} ${m.name}` });
  const boilAt = (m: number) => Math.min(m, e.boilMin);
  if (!plateChiller) boilAdds.push({ at: boilAt(15), text: "the wort chiller (to sanitize it)" });
  if (lodo && !plateChiller && !has(/brew ?tan|tanal/i)) boilAdds.push({ at: boilAt(16), text: `Brewtan B ${r1(Math.max(0.3, c.postBoilGal * 3.785 * 0.03), 1)} g, dissolved in a little warm water (a minute before the copper chiller goes in)` });
  if (c.srm < 30 && !has(/whirl ?floc|irish moss|protafloc|kettle fin/i)) boilAdds.push({ at: boilAt(10), text: `Whirlfloc ${wfTab(e.batchGal)} (for clear beer)` });
  for (const f of r.ferms.filter((f) => f.late)) boilAdds.push({ at: Math.min(f.lateMin ?? 15, e.boilMin), text: `${amt(f.lb, "lb")} ${f.name} (late addition)` });
  const boilId = out.find((x) => x.phase === "boil" && /^Boil for/.test(x.title))?.id;
  for (const at of [...new Set(boilAdds.map((b) => b.at))].sort((a, b) => b - a)) add({ phase: "boil", title: at === 0 ? "At flameout, add" : `With ${at} min left, add`, detail: boilAdds.filter((b) => b.at === at).map((b) => b.text).join(" · "), at, of: boilId });
  // the whirlpool counts down like the boil (Nick, Dec 13 2026: "it's like a countdown… a 25-minute whirlpool and then a
  // 15-minute, you'd add your second round of hops after 10 minutes"): each hop's minutes are how long it steeps, all
  // ending together, so one timer as long as the longest, and each later set called out with its minutes left and its
  // temperature
  const wp = r.hops.filter((h) => h.use === "whirlpool");
  if (wp.length) {
    const longest = Math.max(...wp.map((h) => h.min));
    const hopTxt = (h: Recipe["hops"][number]) => `${amt(h.oz, "oz")} ${h.name} ${r1(h.alpha, 1)}% AA`;
    const first = wp.filter((h) => h.min === longest), t0 = first[0].tempF || 180;
    const later = [...new Set(wp.filter((h) => h.min < longest).map((h) => h.min))].sort((a, b) => b - a);
    add({ phase: "chill", title: `Whirlpool for ${longest} min, starting at ${t0}°F`, min: longest,
      detail: [...first.map(hopTxt), ...later.map((m) => { const g = wp.filter((h) => h.min === m), tf = g[0].tempF; return `with ${m} min left${tf && tf !== t0 ? `, at ${tf}°F` : ""}: ${g.map(hopTxt).join(", ")}`; })].join(" · "),
      brief: first.map((h) => `${amt(h.oz, "oz")} ${h.name}`).join(" + ") });
    const wpId = out[out.length - 1].id;
    for (const m of later) {
      const g = wp.filter((h) => h.min === m), tf = g[0].tempF;
      add({ phase: "chill", title: `With ${m} min left in the whirlpool${tf && tf !== t0 ? `, chill to ${tf}°F and` : ","} add`, detail: g.map(hopTxt).join(" · "), at: m, of: wpId });
    }
  }
  const ft = r.ferment[0]?.tempF || r.yeasts[0]?.tempLow || 66;
  add({ phase: "chill", title: `Chill to ${ft}°F and transfer ${amt(e.batchGal, "gal")} to the fermenter`, detail: `Measured in the fermenter${e.trubGal ? ` · about ${amt(e.trubGal, "gal")} of trub and hops stays in the kettle` : ""} · OG should be ${sgFmt(c.og)}${lodo ? " · closed transfer, no splashing" : ""}` });
  add({ phase: "chill", title: "Aerate and pitch the yeast", detail: r.yeasts.map((y) => `${y.packs} × ${y.lab ? y.lab + " " : ""}${y.name}`).join(" · ") });
  for (const s of r.ferment) add({ phase: "ferment", title: `${s.name}: ${s.tempF}°F${s.psi ? ` at ${s.psi} PSI on the spunding valve` : ""}`, detail: !s.until || s.until === "days" ? `${s.days} days` : undefined });
  const closed = !!(lodo || e.fermenterMaxPsi);
  for (const h of r.hops.filter((h) => h.use === "dry_hop")) add({ phase: "ferment", title: `Dry hop ${amt(h.oz, "oz")} ${h.name} ${r1(h.alpha, 1)}% AA${closed ? " (oxygen-free)" : ""}`, detail: closed ? `${h.days || 3} days · load the hop jar, purge it with CO2 3 times, then open the valve into the fermenter under pressure` : `${h.days || 3} days` });
  for (const m of r.miscs.filter((m) => m.use === "primary" || m.use === "secondary")) add({ phase: "ferment", title: `Add ${r1(m.amount, 2)} ${m.unit} ${m.name} (${m.use})` });
  const warm = Math.max(...r.ferment.map((s) => s.tempF), ft);
  if (r.carb.harvest) {
    const cap = r.carb.method === "spund" ? spundPlan(c.fg, r.carb.vols, warm, r.carb.spundPts).capSg : undefined;
    const h = co2Harvest(c.og, c.fg, e.batchGal, cap);
    add({ phase: "ferment", title: `Harvest CO2: run the blow-off into sanitizer-filled kegs to push them out (about ${h.kegs} kegs)`, detail: `About ${r1(h.usableL, 0)} L of CO2 comes off before ${cap ? "the spunding valve goes on" : "fermentation ends"}; most of it in the first 2–3 days` });
  }
  if (r.carb.method === "spund") {
    const sp = spundPlan(c.fg, r.carb.vols, warm, r.carb.spundPts);
    add({ phase: "ferment", title: `At ${sgFmt(sp.capSg)} (${sp.pts} points above FG), put the spunding valve on at ${r1(sp.psi, 1)} PSI`, detail: `Holds ${r.carb.vols} volumes at ${warm}°F; the Tilt log warns you when it's time` });
  }
  add({ phase: "package", title: `Final gravity should be about ${sgFmt(c.fg)} (${r1(c.abv, 1)}% ABV)` });
  if (r.carb.method === "keg" || r.carb.method === "spund") add({ phase: "package", title: "Purge the keg with CO2 and closed-transfer the beer", detail: "Fermenter to keg under pressure, liquid post to liquid post; no open racking" });
  if (r.carb.method === "spund") add({ phase: "package", title: `Check the carbonation; if it's short, force carb at ${r1(kegPsi(r.carb.vols, r.carb.tempF), 1)} PSI at ${r.carb.tempF}°F`, detail: `${r.carb.vols} volumes of CO2` });
  else if (r.carb.method === "keg") add({ phase: "package", title: `Keg and carbonate at ${r1(kegPsi(r.carb.vols, r.carb.tempF), 1)} PSI at ${r.carb.tempF}°F`, detail: `${r.carb.vols} volumes of CO2` });
  else add({ phase: "package", title: `Bottle with ${r1(primingOz(c.packagedGal, r.carb.vols, warm, r.carb.method), 1)} oz of ${r.carb.method.replace("_", " ")}`, detail: `${r.carb.vols} volumes of CO2 for ${amt(c.packagedGal, "gal")}` });
  return out;
}

/** Whirlfloc: half a tablet per 5 gal, to the nearest quarter */
function wfTab(gal: number) {
  const q = Math.max(1, Math.round((gal / 10) * 4));
  const whole = Math.floor(q / 4), part = ["", "¼", "½", "¾"][q % 4];
  return `${whole ? whole : ""}${whole && part ? " " : ""}${part} tablet${q > 4 ? "s" : ""}`;
}

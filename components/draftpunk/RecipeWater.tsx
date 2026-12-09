"use client";
import { phInBand } from "@/lib/draftpunk/brunwater";
import { r1 } from "@/lib/draftpunk/calc";
import { BRUN_PROFILES, colorFamily, type BrunProfile } from "@/lib/draftpunk/brunwater";
import type { Calc, Recipe } from "@/lib/draftpunk/types";

/**
 * The recipe's Water tab (Nick, Dec 6 2026, Bru'n Water built in): pick a target profile (by color and body, by style or
 * by city; blank = the app's pick for the beer) and a target mash pH; the salts, acid and SMB are worked out with
 * Bru'n Water's math (lib/draftpunk/brunwater.ts) unless "Work it out" is off; the mash water against the profile; and
 * where the water goes, vessel by vessel.
 */
const IONS = [["ca", "Ca"], ["mg", "Mg"], ["na", "Na"], ["so4", "SO₄"], ["cl", "Cl"]] as const;
const FAMS = ["Yellow", "Amber", "Brown", "Black"] as const;
const BODIES = ["Full", "Balanced", "Dry"] as const;

/**
 * The mash water against its profile (Nick, Dec 6 2026, option C): a bar per mineral for this water, the profile's
 * number printed under its tick, every mineral on ONE ppm scale ("calcium should be more, magnesium should be less"),
 * stretched to fit the biggest; then sulfate to chloride.
 */
const ION_NAMES: Record<(typeof IONS)[number][0], string> = { ca: "Calcium", mg: "Magnesium", na: "Sodium", so4: "Sulfate", cl: "Chloride" };
export function WaterIons({ c }: { c: Calc }) {
  const p = c.waterPlan;
  const fam = p.family;
  const top = Math.max(...IONS.flatMap(([k]) => [p.profile[k], c.water[k], fam?.[k][2] || 0]), 1) * 1.1;
  const step = top <= 60 ? 10 : top <= 120 ? 25 : top <= 250 ? 50 : 100;
  const scale = Math.ceil(top / step) * step;
  const at = (v: number) => `${Math.min(100, (Math.max(0, v) / scale) * 100)}%`;
  const ticks = Array.from({ length: Math.round(scale / step) + 1 }, (_, i) => i * step);
  const so4 = c.water.so4, cl = c.water.cl;
  return (
    <div className="dp-rw-sc">
      {IONS.map(([k, label]) => {
        const want = p.profile[k], got = Math.round(c.water[k]);
        return (
          <div key={k} className="dp-rw-scr">
            <span>{ION_NAMES[k]} <small>{label}</small></span>
            <span className="dp-rw-sct">{fam && <s className="dp-rw-rng" style={{ left: at(fam[k][0]), width: `calc(${at(fam[k][2])} - ${at(fam[k][0])})` }} title={`Consensus for ${p.familyFor}: ${fam[k][0]}–${fam[k][2]} ppm, center ${fam[k][1]}`} />}<i style={{ width: at(got) }} /><u style={{ left: at(want) }} /><em style={{ left: at(want) }}>{want}</em></span>
            <b>{got} <small>ppm</small></b>
          </div>
        );
      })}
      <div className="dp-rw-scr dp-rw-scax"><span /><span className="dp-rw-sca">{ticks.map((t) => <em key={t} style={{ left: at(t) }}>{t}</em>)}</span><span>ppm</span></div>
      <p className="dp-rw-sck"><i /> This water {fam && <><s className="dp-rw-rng" /> Consensus range for {p.familyFor} </>}<u /> {p.profile.name}, its number under the tick · Sulfate : chloride {cl > 0 ? r1(so4 / cl, 1) : "-"}{p.profile.cl ? ` (aim ${r1(p.profile.so4 / p.profile.cl, 1)})` : ""}</p>
    </div>
  );
}

/**
 * The style's consensus water (Nick, Dec 9 2026: "here's what I suggest and here's the consensus range… dead center,
 * which is what I recommend"): each mineral's range across all the water sources, the dead center (what the salts aim
 * for unless a profile is picked by hand), and the mash pH range; then which sources set it.
 */
const ROWS = [["ca", "Calcium"], ["mg", "Magnesium"], ["na", "Sodium"], ["so4", "Sulfate"], ["cl", "Chloride"]] as const;
export function WaterConsensus({ c }: { c: Calc }) {
  const p = c.waterPlan, f = p.family;
  if (!f) return null;
  return (
    <section className="dp-rs-card">
      <h2 className="dp-rw-h"><span>Consensus for {p.familyFor}</span><small>{f.label}</small></h2>
      <div className="dp-rw-cons">
        <span className="dp-rw-consh" /><b className="dp-rw-consh">Range</b><b className="dp-rw-consh">Recommend</b><b className="dp-rw-consh">This water</b>
        {ROWS.map(([k, label]) => {
          const got = Math.round(c.water[k]), out = got < f[k][0] - 0.5 || got > f[k][2] + 0.5;
          return [<span key={k}>{label}</span>, <span key={`${k}r`}>{f[k][0]}–{f[k][2]}</span>, <b key={`${k}c`}>{f[k][1]}</b>, <span key={`${k}g`} className={out ? "off" : ""}>{got}</span>];
        })}
        <span>Mash pH</span><span>{f.ph[0].toFixed(2)}–{f.ph[2].toFixed(2)}</span><b>{f.ph[1].toFixed(2)}</b><span className={p.ph && (p.ph < f.ph[0] - 0.005 || p.ph > f.ph[2] + 0.005) ? "off" : ""}>{p.ph ? p.ph.toFixed(2) : "-"}</span>
      </div>
      <p className="dp-rw-note">ppm · {f.why}</p>
    </section>
  );
}

export default function RecipeWater({ r, c, ro, apply, part }: { r: Recipe; c: Calc; ro: boolean; apply: (next: Recipe) => void;
  /** only the controls (the Change panel) or only where the water goes (under the summary card) */ part?: "edit" | "flow" }) {
  const edit = part !== "flow", flow = part !== "edit";
  const p = c.waterPlan;
  const setW = (w: Partial<Recipe["water"]>) => !ro && apply({ ...r, water: { ...r.water, ...w } });
  const name = p.profile.name;
  const m = /^(Yellow|Amber|Brown|Black) (Full|Balanced|Dry)$/.exec(name);
  const fam = m?.[1] || colorFamily(c.srm), body = m?.[2];
  const pick = (n?: string) => setW({ profile: n });
  const groups: [string, BrunProfile[]][] = [["By style", BRUN_PROFILES.filter((x) => x.group === "Style")], ["By city", BRUN_PROFILES.filter((x) => x.group === "City")]];
  const ratio = c.water.cl > 0 ? c.water.so4 / c.water.cl : 0;
  const off = !phInBand(p.ph, p.targetPh);
  const setSalt = (k: "gypsum" | "cacl2" | "epsom" | "bakingSoda", g: number) => setW({ auto: false, salts: { ...r.water.salts, ...p.salts, [k]: g, [p.acid === "lactic" ? "lacticMl" : "phosphoricMl"]: p.acidMl } });
  const setAcid = (ml: number) => setW({ auto: false, salts: { ...r.water.salts, ...p.salts, [p.acid === "lactic" ? "lacticMl" : "phosphoricMl"]: ml } });
  const e = r.equipment;
  const absorbed = c.totalGrainLb * (e.absorbGalPerLb || 0);
  const kettle = c.mashWaterGal + c.spargeWaterGal;
  const shrink = c.postBoilGal - c.postBoilColdGal;
  const trub = Math.max(0, c.postBoilColdGal - c.intoFermGal);
  const fermLoss = Math.max(0, c.intoFermGal - c.packagedGal);

  return (
    <div className="dp-rw">
      {edit && <>
      <section className="dp-rs-card">
        <h2 className="dp-rw-h"><span>Target profile</span><small>Bru&apos;n Water</small></h2>
        {p.pickedProfile && <p className="dp-rw-note">Picked for this beer: {c.srm < 6.5 ? "pale" : `${r1(c.srm, 0)} SRM`}{p.profile.notes ? ` · ${p.profile.notes}` : ""}</p>}
        <div className="dp-rw-fam" role="group" aria-label="Color">
          {FAMS.map((f) => <button key={f} type="button" disabled={ro} className={m && f === fam ? "on" : ""} onClick={() => pick(`${f} ${body || "Balanced"}`)}>{f}</button>)}
        </div>
        <div className="dp-rs-seg dp-rw-body" role="group" aria-label="Body" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
          {BODIES.map((b) => <button key={b} type="button" disabled={ro} className={m && b === body ? "on" : ""} onClick={() => pick(`${fam} ${b}`)}>{b}</button>)}
        </div>
        <p className="dp-rw-note">Full is rounder (more chloride) · Dry is crisper (more sulfate)</p>
        <select className="dp-rw-sel" value={m ? "" : name} disabled={ro} onChange={(ev) => pick(ev.target.value || undefined)} aria-label="Profile by style or city">
          <option value="">{m ? "Or pick by style or city…" : "Pick by color and body above"}</option>
          {groups.map(([g, list]) => <optgroup key={g} label={g}>{list.map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}</optgroup>)}
        </select>
        {!p.pickedProfile && !ro && <button type="button" className="dp-linkbtn dp-rw-reset" onClick={() => pick(undefined)}>Use the pick for this beer</button>}
      </section>

      <WaterConsensus c={c} />

      <section className="dp-rs-card">
        <h2 className="dp-rw-h"><span>Target mash pH</span><b>{p.targetPh.toFixed(2)}</b></h2>
        <input type="range" className="dp-rw-ph" min={5.2} max={5.6} step={0.05} value={p.targetPh} disabled={ro} onChange={(ev) => setW({ targetPh: Number(ev.target.value) })} aria-label="Target mash pH" />
        <div className="dp-rw-ticks"><span>5.2</span><span>5.3</span><span>5.4</span><span>5.5</span><span>5.6</span></div>
        <div className="dp-rw-ticks dp-rw-words"><span>drier, more fermentable</span><span>fuller body</span></div>
        {p.pickedPh ? <p className="dp-rw-note">Picked for this beer: {p.targetPh <= 5.3 ? "crisp or tart style" : c.srm >= 17.5 ? "darker beer, 5.4–5.6" : "lighter beer, 5.3–5.4"}</p>
          : !ro && <button type="button" className="dp-linkbtn dp-rw-reset" onClick={() => setW({ targetPh: undefined })}>Use the pick for this beer</button>}
        <div className="dp-rw-result"><span>Mash pH</span><b className={off ? "off" : ""}>{p.ph ? p.ph.toFixed(2) : "-"}</b></div>
      </section>

      <section className="dp-rs-card">
        <h2 className="dp-rw-h"><span>Additions</span>
          <label className="dp-rw-auto"><input type="checkbox" checked={p.auto} disabled={ro} onChange={(ev) => setW(ev.target.checked ? { auto: true } : { auto: false, salts: { ...r.water.salts, ...p.salts, [p.acid === "lactic" ? "lacticMl" : "phosphoricMl"]: p.acidMl } })} /> Work it out</label>
        </h2>
        <p className="dp-rw-note">All in the mash · {r1(p.waterGal, 1)} gal of {p.source.name}</p>
        {([["gypsum", "Gypsum"], ["cacl2", `Calcium chloride (${p.cacl2Form})`], ["epsom", "Epsom salt"], ["bakingSoda", "Baking soda"]] as const).map(([k, label]) => (
          <div key={k} className="dp-rs-row dp-rw-add">
            <span>{label}</span>
            {p.auto || ro ? <span>{r1(p.salts[k], 1)} g</span> : <span><input type="number" step={0.1} min={0} value={p.salts[k]} onChange={(ev) => setSalt(k, Number(ev.target.value) || 0)} aria-label={label} /> g</span>}
          </div>
        ))}
        <div className="dp-rs-row dp-rw-add">
          <span className="dp-rw-acid">
            <select value={p.acid} disabled={ro} onChange={(ev) => setW({ acid: ev.target.value as "lactic" | "phosphoric", acidStrength: undefined })} aria-label="Acid">
              <option value="phosphoric">Phosphoric</option><option value="lactic">Lactic</option>
            </select>
            <input type="number" className="dp-rw-pct" step={1} min={1} max={100} value={p.acidStrength} disabled={ro} onChange={(ev) => setW({ acidStrength: Number(ev.target.value) || undefined })} aria-label="Acid strength %" />%
          </span>
          {p.auto || ro ? <span>{r1(p.acidMl, 1)} ml</span> : <span><input type="number" step={0.1} min={0} value={p.acidMl} onChange={(ev) => setAcid(Number(ev.target.value) || 0)} aria-label="Acid ml" /> ml</span>}
        </div>
        <div className="dp-rs-row dp-rw-add"><span>SMB (LODO)</span><span>{p.smbG ? `${r1(p.smbG, 1)} g · ${r1(p.smbPpm, 0)} ppm` : "none"}</span></div>
        <div className="dp-rs-row dp-rw-add"><span>CaCl₂ is</span>
          <span><select value={p.cacl2Form} disabled={ro} onChange={(ev) => setW({ cacl2Form: ev.target.value as "dihydrate" | "anhydrous" })} aria-label="Calcium chloride form"><option value="anhydrous">anhydrous</option><option value="dihydrate">dihydrate</option></select></span></div>
      </section>

      </>}
      {!part && <>
      <section className="dp-rs-card">
        <h2 className="dp-rw-h"><span>Mash water vs {p.profile.name}</span><small>SO₄:Cl {ratio ? r1(ratio, 1) : "-"}</small></h2>
        <WaterIons c={c} />
        {p.flags.length > 0 && <ul className="dp-rw-flags">{p.flags.map((f) => <li key={f}>{f}</li>)}</ul>}
      </section>

      </>}
      {flow && <>
      <section className="dp-rs-card">
        <h2 className="dp-rw-h"><span>Where the water goes</span><small>{p.source.name}</small></h2>
        <div className="dp-rw-v"><b>Kettle, heat</b><span>{r1(kettle, 1)} gal</span></div>
        {e.tunDeadGal ? <div className="dp-rw-loss"><span>stays in the RIMS, pump and hoses</span><span>−{r1(e.tunDeadGal, 1)}</span></div> : null}
        <div className="dp-rw-loss"><span>soaked up by the grain</span><span>−{r1(absorbed, 1)}</span></div>
        <div className="dp-rw-v"><b>Kettle, pre-boil</b><span>{r1(c.preBoilGal, 1)} gal</span></div>
        <div className="dp-rw-loss"><span>boiled off, {r.equipment.boilMin} min</span><span>−{r1(c.preBoilGal - c.postBoilGal, 1)}</span></div>
        {shrink > 0.05 && <div className="dp-rw-loss"><span>shrinks as it cools</span><span>−{r1(shrink, 1)}</span></div>}
        <div className="dp-rw-v"><b>Kettle, chilled</b><span>{r1(c.postBoilColdGal, 1)} gal</span></div>
        <div className="dp-rw-loss"><span>trub, hops, chiller</span><span>−{r1(trub, 1)}</span></div>
        <div className="dp-rw-v"><b>Fermenter</b><span>{r1(c.intoFermGal, 1)} gal</span></div>
        <div className="dp-rw-loss"><span>yeast cake</span><span>−{r1(fermLoss, 1)}</span></div>
        <div className="dp-rw-v"><b>Keg</b><span>{r1(c.packagedGal, 1)} gal</span></div>
      </section>
      </>}
    </div>
  );
}

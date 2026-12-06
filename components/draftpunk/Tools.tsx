"use client";
import { useState } from "react";
import { useSticky } from "@/lib/useSticky";
import { abvAlt, abvOf, afterBoil, dilute, hydroCorrect, kegPsi, plato, primingOz, r1, refracFg, refracOg, residualCo2, sgFmt, sgFromPlato, starterGrowth, strikeTemp } from "@/lib/draftpunk/calc";
import { F, Num, Win } from "./ui";

/** the brewing calculators, each on its own little screen */
export default function Tools() {
  const [h, setH] = useState({ sg: 1.05, t: 100, cal: 60 });
  const [rf, setRf] = useState({ bi: 12, bf: 6.5, wcf: 1.04 });
  const [ab, setAb] = useState({ og: 1.06, fg: 1.012 });
  const [dl, setDl] = useState({ gal: 6.5, sg: 1.07, target: 1.06, newGal: 5.5 });
  const [st, setSt] = useState({ lb: 12, gal: 4.5, grain: 68, target: 152 });
  const [cb, setCb] = useState({ vols: 2.5, gal: 5, beerF: 66, kegF: 38 });
  // the four he uses most, first (Nick, Dec 6 2026: Brix to SG "should be the first thing", then mash temperature up or
  // down, dilution, and a yeast pitch and starter calculator like Brewer's Friend's)
  const YEAR = 365 * 86400000;
  const [bx, setBx] = useState({ now: 12.5, start: 12.5, ferm: false });
  const [wcf, setWcf] = useSticky<number>("dp.tools.wcf", 1.04, YEAR);
  const [mt, setMt] = useState({ now: 146, want: 150, lb: 15, gal: 5.6 });
  const [hot, setHot] = useSticky<number>("dp.tools.hotF", 210, YEAR);
  const [cold, setCold] = useSticky<number>("dp.tools.coldF", 60, YEAR);
  const [ys, setYs] = useState({ og: 1.052, gal: 5.5, rate: 0.75, form: "liquid" as "liquid" | "dry" | "slurry", packs: 1, made: "", grams: 11.5, slurryMl: 200, liters: 1.5, growth: "stir" as "stir" | "shaken" | "none" });
  const [bPerG, setBPerG] = useSticky<number>("dp.tools.dryBperG", 10, YEAR);
  const [bPerMl, setBPerMl] = useSticky<number>("dp.tools.slurryBperMl", 1, YEAR);
  const [pl, setPl] = useState({ sg: 1.05, p: 12 });
  const ratio = (st.gal * 4) / Math.max(st.lb, 0.1);
  // Brix to SG: straight off the refractometer, or corrected for alcohol once it's fermenting
  const bxSg = bx.ferm ? refracFg(bx.start, bx.now, wcf) : refracOg(bx.now, wcf);
  // mash too low or too high: quarts of hot or cold water, (T2 - T1)(0.2 G + W) / (Tw - T2)
  const up = mt.want >= mt.now;
  const addT = up ? hot : cold;
  const mashQt = Math.abs(addT - mt.want) > 0.5 ? ((mt.want - mt.now) * (0.2 * mt.lb + mt.gal * 4)) / (addT - mt.want) : 0;
  // yeast, the way Brewer's Friend works it: cells needed at a pitch rate (million per ml per °Plato), cells you have
  const need = (ys.rate * ys.gal * 3785.4 * plato(ys.og)) / 1000;
  const days = ys.made ? Math.max(0, (Date.now() - Date.parse(ys.made)) / 86400000) : 0;
  const viab = ys.form === "liquid" ? (ys.made ? Math.max(0.1, Math.min(0.97, 0.97 - 0.007 * days)) : 0.9) : 1;
  const have = ys.form === "liquid" ? ys.packs * 100 * viab : ys.form === "dry" ? ys.grams * bPerG : ys.slurryMl * bPerMl;
  const grownBy = (l: number) => { const g = starterGrowth(have, l, ys.growth !== "none"); return have + (g.endB - have) * (ys.growth === "shaken" ? 0.6 / 0.6 : ys.growth === "none" ? 0.35 / 0.6 : 1); };
  const pitched = ys.liters > 0 ? grownBy(ys.liters) : have;
  const litersFor = (() => { if (have >= need) return 0; for (let l = 0.5; l <= 8; l += 0.25) if (grownBy(l) >= need) return l; return null; })();
  return (
    <>
      <h1 className="dp-h1">Brewing tools</h1>
      <div className="dp-grid">
        <Win title="Brix to SG">
          <div className="dp-row">
            <F label={bx.ferm ? "Now °Bx" : "Refractometer °Bx"}><Num value={bx.now} onChange={(n) => setBx({ ...bx, now: n })} /></F>
            {bx.ferm && <F label="Original °Bx"><Num value={bx.start} onChange={(n) => setBx({ ...bx, start: n })} /></F>}
            <F label="Wort factor"><Num value={wcf} onChange={(n) => setWcf(n || 1.04)} /></F>
          </div>
          <p className="dp-tl-big">{sgFmt(bxSg)}{bx.ferm && <small> · {r1(abvOf(refracOg(bx.start, wcf), bxSg), 1)}% ABV so far</small>}</p>
          <label className="dp-row"><input type="checkbox" checked={bx.ferm} onChange={(e) => setBx({ ...bx, ferm: e.target.checked, start: e.target.checked && bx.start === bx.now ? bx.now : bx.start })} /> It&apos;s fermenting (alcohol in it): correct with the original reading</label>
        </Win>
        <Win title="Mash temperature: too low or too high">
          <div className="dp-row">
            <F label="Mash °F now"><Num value={mt.now} onChange={(n) => setMt({ ...mt, now: n })} /></F>
            <F label="Want °F"><Num value={mt.want} onChange={(n) => setMt({ ...mt, want: n })} /></F>
            <F label="Grain lb"><Num value={mt.lb} onChange={(n) => setMt({ ...mt, lb: n })} /></F>
            <F label="Water in it, gal"><Num value={mt.gal} onChange={(n) => setMt({ ...mt, gal: n })} /></F>
            <F label={up ? "Hot water °F" : "Cold water °F"}><Num value={addT} onChange={(n) => (up ? setHot(n) : setCold(n))} /></F>
          </div>
          {Math.abs(mt.want - mt.now) < 0.5 ? <p className="dp-tl-big">Right where you want it</p>
            : <p className="dp-tl-big">Add {r1(mashQt, 1)} qt <small>({r1(mashQt / 4, 2)} gal) of {up ? "hot" : "cold"} water at {addT}°F</small></p>}
          <p className="dp-dim">{up ? "Too low" : "Too high"} by {r1(Math.abs(mt.want - mt.now), 1)}°. Stir it in and read again. The mash ends up {r1(mt.gal + mashQt / 4, 2)} gal of water ({r1(((mt.gal + mashQt / 4) * 4) / Math.max(mt.lb, 0.1), 2)} qt/lb). For the cooler; on the RIMS just set the controller.</p>
        </Win>
        <Win title="Dilution and boil-down">
          <div className="dp-row">
            <F label="Gal now"><Num value={dl.gal} onChange={(n) => setDl({ ...dl, gal: n })} /></F>
            <F label="Sg now"><Num className="dp-nw" value={dl.sg} onChange={(n) => setDl({ ...dl, sg: n })} /></F>
            <F label="Want sg"><Num className="dp-nw" value={dl.target} onChange={(n) => setDl({ ...dl, target: n })} /></F>
            <F label="Boil to gal"><Num value={dl.newGal} onChange={(n) => setDl({ ...dl, newGal: n })} /></F>
          </div>
          <p>{dl.target < dl.sg ? `ADD ${r1(dilute(dl.gal, dl.sg, dl.target), 2)} gal water` : `boil off ${r1(dl.gal - (dl.gal * (dl.sg - 1)) / (dl.target - 1), 2)} GAL`} to hit {sgFmt(dl.target)} · boiled to {dl.newGal} gal = {sgFmt(afterBoil(dl.gal, dl.sg, dl.newGal))}</p>
        </Win>
        <Win title="Yeast pitch and starter">
          <div className="dp-row">
            <F label="OG"><Num className="dp-nw" value={ys.og} onChange={(n) => setYs({ ...ys, og: n })} /></F>
            <F label="Into the fermenter, gal"><Num value={ys.gal} onChange={(n) => setYs({ ...ys, gal: n })} /></F>
            <F label="Pitch rate"><select value={ys.rate} onChange={(e) => setYs({ ...ys, rate: Number(e.target.value) })}>
              <option value={0.35}>0.35 · maker&apos;s rate, ale</option><option value={0.5}>0.5 · light ale</option><option value={0.75}>0.75 · ale (pro)</option><option value={1}>1.0 · strong ale</option><option value={1.5}>1.5 · lager (pro)</option><option value={2}>2.0 · strong lager</option>
            </select></F>
          </div>
          <div className="dp-row">
            <F label="Yeast"><select value={ys.form} onChange={(e) => setYs({ ...ys, form: e.target.value as typeof ys.form })}><option value="liquid">Liquid packs</option><option value="dry">Dry</option><option value="slurry">Slurry</option></select></F>
            {ys.form === "liquid" && <><F label="Packs"><Num value={ys.packs} onChange={(n) => setYs({ ...ys, packs: n })} /></F><F label="Made on"><input type="date" value={ys.made} onChange={(e) => setYs({ ...ys, made: e.target.value })} /></F></>}
            {ys.form === "dry" && <><F label="Grams"><Num value={ys.grams} onChange={(n) => setYs({ ...ys, grams: n })} /></F><F label="B cells / g"><Num value={bPerG} onChange={(n) => setBPerG(n || 10)} /></F></>}
            {ys.form === "slurry" && <><F label="Slurry ml"><Num value={ys.slurryMl} onChange={(n) => setYs({ ...ys, slurryMl: n })} /></F><F label="B cells / ml"><Num value={bPerMl} onChange={(n) => setBPerMl(n || 1)} /></F></>}
          </div>
          <div className="dp-row">
            <F label="Starter L (0 for none)"><Num value={ys.liters} onChange={(n) => setYs({ ...ys, liters: n })} /></F>
            <F label="Starter"><select value={ys.growth} onChange={(e) => setYs({ ...ys, growth: e.target.value as typeof ys.growth })}><option value="stir">Stir plate</option><option value="shaken">Shaken now and then</option><option value="none">Left alone</option></select></F>
          </div>
          <p className="dp-tl-big">{pitched >= need ? "Enough" : `Short ${r1(need - pitched, 0)} B`}<small> · need {r1(need, 0)} B · pitching {r1(pitched, 0)} B ({r1((pitched * 1000) / (ys.gal * 3785.4 * plato(ys.og)), 2)} M/ml/°P)</small></p>
          <p className="dp-dim">You have {r1(have, 0)} B{ys.form === "liquid" ? ` (${Math.round(viab * 100)}% alive${ys.made ? `, ${Math.round(days)} days old` : ", no date: 90%"})` : ""}.{ys.liters > 0 ? ` A ${ys.liters} L starter (${Math.round(ys.liters * 100)} g DME, about 1.036) grows it to ${r1(pitched, 0)} B.` : ""} {litersFor === 0 ? "No starter needed." : litersFor ? `Smallest starter that gets there: ${litersFor} L (${Math.round(litersFor * 100)} g DME).` : "Even 8 L won't get there: add a pack or step it up."}</p>
        </Win>
        <Win title="Hydrometer temp correction">
          <div className="dp-row">
            <F label="Reading"><Num className="dp-nw" value={h.sg} onChange={(n) => setH({ ...h, sg: n })} /></F>
            <F label="Sample °F"><Num value={h.t} onChange={(n) => setH({ ...h, t: n })} /></F>
            <F label="Calibrated °F"><Num value={h.cal} onChange={(n) => setH({ ...h, cal: n })} /></F>
          </div>
          <p className="dp-v">= {sgFmt(hydroCorrect(h.sg, h.t, h.cal))}</p>
        </Win>
        <Win title="Alcohol and attenuation">
          <div className="dp-row">
            <F label="OG"><Num className="dp-nw" value={ab.og} onChange={(n) => setAb({ ...ab, og: n })} /></F>
            <F label="FG"><Num className="dp-nw" value={ab.fg} onChange={(n) => setAb({ ...ab, fg: n })} /></F>
          </div>
          <p>{r1(abvOf(ab.og, ab.fg), 2)}% ABV · {r1(abvAlt(ab.og, ab.fg), 2)}% (big-beer formula) · {r1(((ab.og - ab.fg) / (ab.og - 1)) * 100, 1)}% apparent attenuation</p>
        </Win>
        <Win title="Strike water">
          <div className="dp-row">
            <F label="Grain lb"><Num value={st.lb} onChange={(n) => setSt({ ...st, lb: n })} /></F>
            <F label="Water gal"><Num value={st.gal} onChange={(n) => setSt({ ...st, gal: n })} /></F>
            <F label="Grain °F"><Num value={st.grain} onChange={(n) => setSt({ ...st, grain: n })} /></F>
            <F label="Mash °F"><Num value={st.target} onChange={(n) => setSt({ ...st, target: n })} /></F>
          </div>
          <p>Heat to {r1(strikeTemp(ratio, st.grain, st.target), 1)}°F ({r1(ratio, 2)} QT/LB)</p>
        </Win>
        <Win title="Carbonation">
          <div className="dp-row">
            <F label="CO2 vols"><Num value={cb.vols} onChange={(n) => setCb({ ...cb, vols: n })} /></F>
            <F label="Gal"><Num value={cb.gal} onChange={(n) => setCb({ ...cb, gal: n })} /></F>
            <F label="Warmest ferm °F"><Num value={cb.beerF} onChange={(n) => setCb({ ...cb, beerF: n })} /></F>
            <F label="Keg °F"><Num value={cb.kegF} onChange={(n) => setCb({ ...cb, kegF: n })} /></F>
          </div>
          <p>Keg: {r1(kegPsi(cb.vols, cb.kegF), 1)} PSI · corn sugar {r1(primingOz(cb.gal, cb.vols, cb.beerF), 2)} oz · table sugar {r1(primingOz(cb.gal, cb.vols, cb.beerF, "table_sugar"), 2)} oz · DME {r1(primingOz(cb.gal, cb.vols, cb.beerF, "dme"), 2)} OZ</p>
          <p className="dp-dim">Already in the beer: {r1(residualCo2(cb.beerF), 2)} vols</p>
        </Win>
        <Win title="Sg ↔ plato / brix">
          <div className="dp-row">
            <F label="SG"><Num className="dp-nw" value={pl.sg} onChange={(n) => setPl({ ...pl, sg: n })} /></F>
            <span>= {r1(plato(pl.sg), 2)} °P</span>
            <F label="°P / °BX"><Num value={pl.p} onChange={(n) => setPl({ ...pl, p: n })} /></F>
            <span>= {sgFmt(sgFromPlato(pl.p))}</span>
          </div>
        </Win>
      </div>
    </>
  );
}

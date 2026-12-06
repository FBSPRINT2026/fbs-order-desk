"use client";
import { panelBg, runActions, useDock } from "./RecipeSheet";
import { useMemo, useState } from "react";
import { calcRecipe, fromPercents, isAid, r1, scaleGravity, sgFmt, toPercents } from "@/lib/draftpunk/calc";
import { hitIbu } from "@/lib/draftpunk/proposal";
import type { Style } from "@/lib/draftpunk/styles";
import type { Equipment } from "@/lib/draftpunk/types";
import type { HopUse, Recipe } from "@/lib/draftpunk/types";
import { useSticky } from "@/lib/useSticky";
import { useAddIngredient, type MineItem } from "./RecipeTabs";
import RecipeWater from "./RecipeWater";
import { Num } from "./ui";

type Set = (fn: (x: Recipe) => Recipe) => void;
const WHEN: [string, string][] = [["first_wort", "First wort"], ["b:90", "90 min"], ["b:60", "60 min"], ["b:45", "45 min"], ["b:30", "30 min"], ["b:20", "20 min"], ["b:15", "15 min"], ["b:10", "10 min"], ["b:5", "5 min"], ["b:0", "Flameout"], ["whirlpool", "Whirlpool"], ["dry_hop", "Dry hop"]];

/**
 * Edit, as a panel beside the recipe (Nick, Dec 6 2026: "when you click edit… a right panel… edit version 1… make a new
 * version… grains, substitute, swap, add by percentages… hops, add, swap… yeast change… mash and water… select those
 * tabs and go oh, quick, I want to just adjust the mash"). First the choice: change the current version (a small fix)
 * or keep it and make the next one; then Grain / Hops / Yeast / Mash / Water. Every change shows on the recipe behind it
 * as it's made; Undo puts back what was there when the panel opened.
 */
export default function RecipeEditPanel({ r, set, mine, verNum, onClose, onSave, onUndo, wide, style, equip }: {
  r: Recipe; set: Set; mine: MineItem[]; style?: Style | null; equip: { e: Equipment }[];
  /** the version being edited (null: never locked in) */ verNum: number | null;
  onClose: () => void;
  /** keep the changes: on this version, or as the next one */ onSave: (as: "current" | "new") => Promise<void> | void;
  /** put the recipe back the way it was when the panel opened */ onUndo: (back: Recipe) => void;
  wide: boolean;
}) {
  useDock(!!wide);
  const [start] = useState(() => structuredClone(r));
  const [as, setAs] = useState<"current" | "new">("current");
  const [tab, setTab] = useSticky<"grain" | "hops" | "yeast" | "mash" | "water">("dp.editTab", "grain");
  const [busy, setBusy] = useState(false);
  const [og, setOg] = useState("");
  const [ibuT, setIbuT] = useState("");
  const [keepIbu, setKeepIbu] = useState(true);
  const { open, node } = useAddIngredient(r, set, mine);
  const c = useMemo(() => calcRecipe(r), [r]);
  const c0 = useMemo(() => calcRecipe(start), [start]);
  const changed = JSON.stringify(start) !== JSON.stringify(r);
  const moved = [Math.abs(c0.og - c.og) > 0.0005 ? `OG ${sgFmt(c0.og)} → ${sgFmt(c.og)}` : "", Math.round(c0.ibu) !== Math.round(c.ibu) ? `IBU ${r1(c0.ibu, 0)} → ${r1(c.ibu, 0)}` : "", Math.round(c0.srm) !== Math.round(c.srm) ? `SRM ${r1(c0.srm, 0)} → ${r1(c.srm, 0)}` : ""].filter(Boolean);
  const pct = !!r.byPercent?.on;
  const up = <K extends "ferms" | "hops" | "yeasts">(k: K, i: number, patch: Partial<Recipe[K][number]>) => set((x) => { (x[k] as unknown[])[i] = { ...x[k][i], ...patch }; return x; });
  const del = (k: "ferms" | "hops" | "yeasts", i: number) => set((x) => { (x[k] as unknown[]).splice(i, 1); return x; });
  const setPct = (on: boolean) => set((x) => (on ? fromPercents({ ...toPercents(x), byPercent: { on: true, targetOg: x.byPercent?.targetOg || r1(c.og, 3) || 1.05 } }) : { ...x, byPercent: x.byPercent ? { ...x.byPercent, on: false } : undefined }));
  const steps = r.mash.steps || [];
  const sys = equip.find((q) => q.e.name === r.equipment.name && q.e.sizes?.length) || equip.find((q) => q.e.sizes?.length);
  const sizes = sys?.e.sizes || [];
  const pctSum = pct ? r.ferms.filter((f) => !isAid(f)).reduce((a, f) => a + (f.pct || 0), 0) : r.ferms.filter((f) => !isAid(f)).reduce((a, f) => a + (c.fermPct[f.lid] || 0), 0);
  // the grain bill is set by percent (Nick, Dec 6 2026: "I just think in percentages"): the first change turns the bill
  // to percents at today's OG, then the pounds follow
  const setFermPct = (i: number, n: number) => set((x) => { const y = x.byPercent?.on ? x : fromPercents({ ...toPercents(x), byPercent: { on: true, targetOg: r1(c.og, 3) } }); y.ferms[i] = { ...y.ferms[i], pct: n }; return y; });
  const whenKey = (h: Recipe["hops"][number]) => (h.use === "boil" ? `b:${h.min}` : h.use);
  const setWhen = (i: number, k: string) => { if (k.startsWith("b:")) up("hops", i, { use: "boil", min: Number(k.slice(2)) }); else { const use = k as HopUse; up("hops", i, { use, min: use === "whirlpool" ? 20 : use === "dry_hop" ? 0 : r.hops[i].min, days: use === "dry_hop" ? r.hops[i].days || 4 : r.hops[i].days, tempF: use === "whirlpool" ? r.hops[i].tempF || 180 : r.hops[i].tempF }); } };
  const upStep = (i: number, patch: Partial<Recipe["mash"]["steps"][number]>) => set((x) => { x.mash.steps[i] = { ...x.mash.steps[i], ...patch }; return x; });
  const save = async () => { setBusy(true); try { await onSave(verNum == null ? "new" : as); } finally { setBusy(false); } };
  const saveLabel = verNum == null ? "Lock it in as v1" : as === "current" ? `Save to v${verNum}` : `Save as v${verNum + 1}`;

  return (
    <div className={panelBg(!!wide)} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dp-rs-sheet dp-ep" role="dialog" aria-label="Edit the recipe">
        <div className="dp-ep-h"><b>{verNum == null ? "Edit the draft" : `Edit v${verNum}`}</b><button type="button" className="dp-linkbtn" onClick={onClose}>Done</button></div>
        <div className="dp-ep-body">
          {verNum != null && (
            <div className="dp-rs-seg" role="group" aria-label="Where the changes go" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
              <button type="button" className={as === "current" ? "on" : ""} onClick={() => setAs("current")}>Edit v{verNum} (small fix)</button>
              <button type="button" className={as === "new" ? "on" : ""} onClick={() => setAs("new")}>Make v{verNum + 1}</button>
            </div>
          )}
          <h3 className="dp-rw-h"><span>Scale it</span></h3>
          <div className="dp-ep-box">
            {sizes.length > 0 && <div className="dp-ep-line"><span>Batch size</span>
              <div className="dp-rs-seg" style={{ gridTemplateColumns: `repeat(${sizes.length},minmax(0,1fr))`, width: 230, margin: 0 }}>
                {sizes.map((x) => <button key={x.label} type="button" className={Math.abs(r.equipment.batchGal - x.batchGal) < 0.05 && sys?.e.name === r.equipment.name ? "on" : ""} onClick={() => set((y) => runActions(y, [{ kind: "size", gal: x.batchGal }], equip))}>{x.label}</button>)}
              </div></div>}
            <form className="dp-ep-line" onSubmit={(e) => { e.preventDefault(); const n = parseFloat(og); if (n > 1 && n < 1.2) { set((x) => scaleGravity(x, n, keepIbu)); setOg(""); } }}>
              <span>Hit an OG</span><input className="dp-ep-in" inputMode="decimal" placeholder={sgFmt(c.og)} value={og} onChange={(e) => setOg(e.target.value)} aria-label="Hit an OG" /><button type="submit" className="dp-rs-ib">Apply</button></form>
            <label className="dp-ep-chk"><input type="checkbox" checked={keepIbu} onChange={(e) => setKeepIbu(e.target.checked)} />Keep the bitterness the same ({r1(c.ibu, 0)} IBU)</label>
            <form className="dp-ep-line" onSubmit={(e) => { e.preventDefault(); const n = parseFloat(ibuT); if (n > 0 && n < 200) { set((x) => hitIbu(x, n)); setIbuT(""); } }}>
              <span>Hit an IBU</span><input className="dp-ep-in" inputMode="decimal" placeholder={String(r1(c.ibu, 0))} value={ibuT} onChange={(e) => setIbuT(e.target.value)} aria-label="Hit an IBU" /><button type="submit" className="dp-rs-ib">Apply</button></form>
            <p className="dp-rw-note" style={{ margin: 0 }}>Grain keeps its percentages; hops keep their timing.</p>
          </div>
          <div className="dp-rs-seg dp-ep-tabs" role="tablist" style={{ gridTemplateColumns: "repeat(5,minmax(0,1fr))" }}>
            {(["grain", "hops", "yeast", "mash", "water"] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
          </div>

          {tab === "grain" && <>
            <h3 className="dp-rw-h"><span>Grain · by percent</span><small>OG {sgFmt(c.og)} · {r1(c.totalGrainLb, 2)} lb</small></h3>
            {r.ferms.map((f, i) => (
              <div key={f.lid} className="dp-ep-g">
                <span className="dp-ep-n">{f.name}{f.late ? ` · last ${f.lateMin ?? 15} min` : ""}<small>{r1(f.lb, 2)} lb{isAid(f) ? " · mash aid" : ""}</small></span>
                {isAid(f) ? <><Num className="dp-ep-num" value={f.lb} digits={2} onChange={(n) => up("ferms", i, { lb: n })} /><span className="dp-ep-u">lb</span></>
                  : <><Num className="dp-ep-num" value={pct ? f.pct : r1(c.fermPct[f.lid] || 0, 1)} digits={1} onChange={(n) => setFermPct(i, n)} /><span className="dp-ep-u">%</span></>}
                <span className="dp-ep-links">{!isAid(f) && <button type="button" onClick={() => open("ferm", i)}>Swap</button>}<button type="button" onClick={() => del("ferms", i)}>Remove</button></span>
              </div>
            ))}
            <div className="dp-ep-acts"><button type="button" onClick={() => open("ferm")}>+ Add a grain</button>
              <span className={Math.abs(pctSum - 100) > 0.05 ? "dp-rw-warn" : "dp-rd-okc"} style={{ marginLeft: "auto", fontSize: 13 }}>Total {r1(pctSum, 1)}%</span></div>
          </>}

          {tab === "hops" && <>
            <h3 className="dp-rw-h"><span>Hops</span><small>{r1(c.ibu, 0)} IBU · BU:GU {r1(c.buGu, 2)}</small></h3>
            {r.hops.map((h, i) => {
              const ibu = c.hopIbus[h.lid] || 0;
              const bitter = h.use === "boil" || h.use === "first_wort" || h.use === "whirlpool";
              return (
                <div key={h.lid} className="dp-ep-g dp-ep-h4">
                  <span className="dp-ep-n">{h.name} {h.alpha}%<small>{r1(h.oz, 2)} oz</small></span>
                  <select className="dp-ep-sel" aria-label="When" value={whenKey(h)} onChange={(e) => setWhen(i, e.target.value)}>
                    {WHEN.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    {!WHEN.some(([k]) => k === whenKey(h)) && <option value={whenKey(h)}>{h.min} min</option>}
                  </select>
                  {bitter && ibu > 0.05
                    ? <><Num className="dp-ep-num" value={r1(ibu, 1)} digits={1} onChange={(n) => n > 0 && up("hops", i, { oz: (h.oz * n) / ibu })} /><span className="dp-ep-u">IBU</span></>
                    : <><Num className="dp-ep-num" value={h.oz} digits={2} onChange={(n) => up("hops", i, { oz: n })} /><span className="dp-ep-u">oz</span></>}
                  <span className="dp-ep-links"><button type="button" onClick={() => open("hop", i)}>Swap</button><button type="button" onClick={() => del("hops", i)}>Remove</button></span>
                </div>
              );
            })}
            <p className="dp-rw-note" style={{ margin: 0 }}>Type the IBUs you want; the ounces follow. Dry hops are by the ounce.</p>
            <div className="dp-ep-acts">
              <button type="button" onClick={() => open("hop", undefined, { use: "boil", min: 60 })}>+ Bittering</button>
              <button type="button" onClick={() => open("hop", undefined, { use: "boil", min: 15 })}>+ Flavor</button>
              <button type="button" onClick={() => open("hop", undefined, { use: "whirlpool", min: 20 })}>+ Whirlpool</button>
              <button type="button" onClick={() => open("hop", undefined, { use: "dry_hop", min: 0, days: 4 })}>+ Dry hop</button>
            </div>
          </>}

          {tab === "yeast" && <>
            <h3 className="dp-rw-h"><span>Yeast</span><small>{r1(c.attenuation, 0)}% attenuation</small></h3>
            {r.yeasts.map((y, i) => (
              <div key={y.lid} className="dp-ep-row">
                <span className="dp-ep-n">{[y.code, y.name].filter(Boolean).join(" ")}<small>{[y.lab, y.form].filter(Boolean).join(" · ")}</small></span>
                <button type="button" className="dp-ep-ic" title="Change the yeast" aria-label={`Change ${y.name}`} onClick={() => open("yeast", i)}>⇄</button>
                <button type="button" className="dp-ep-ic" aria-label={`Take out ${y.name}`} onClick={() => del("yeasts", i)}>✕</button>
              </div>
            ))}
            <div className="dp-ep-row">
              <span className="dp-ep-n">Starter</span>
              <Num className="dp-ep-num" value={r.starter?.liters || 0} digits={1} onChange={(n) => set((x) => ({ ...x, starter: n > 0 ? { stir: true, ...(x.starter || {}), liters: n } : undefined }))} /><span className="dp-ep-u">L</span>
            </div>
            <div className="dp-ep-acts"><button type="button" onClick={() => open("yeast")}>{r.yeasts.length ? "+ Add another yeast" : "+ Add yeast"}</button></div>
          </>}

          {tab === "mash" && <>
            <h3 className="dp-rw-h"><span>Mash</span><small>strike {r1(c.strikeTempF, 0)}° · {r1(c.mashWaterGal, 1)} gal</small></h3>
            {steps.map((st, i) => (
              <div key={i} className="dp-ep-row">
                <span className="dp-ep-n">{i === 0 ? "Rest" : `Step ${i + 1}`}</span>
                <Num className="dp-ep-num" value={st.tempF} onChange={(n) => upStep(i, { tempF: n })} /><span className="dp-ep-u">°F</span>
                <Num className="dp-ep-num" value={st.min} onChange={(n) => upStep(i, { min: n })} /><span className="dp-ep-u">min</span>
                <button type="button" className="dp-ep-ic" aria-label="Take out this step" onClick={() => set((x) => { x.mash.steps.splice(i, 1); return x; })}>✕</button>
              </div>
            ))}
            <div className="dp-ep-row">
              <span className="dp-ep-n">Grain at</span>
              <Num className="dp-ep-num" value={r.mash.grainTempF} onChange={(n) => set((x) => ({ ...x, mash: { ...x.mash, grainTempF: n } }))} /><span className="dp-ep-u">°F</span>
            </div>
            <div className="dp-ep-acts"><button type="button" onClick={() => set((x) => { const last = x.mash.steps[x.mash.steps.length - 1]; x.mash.steps.push({ name: "Rest", kind: "infusion", tempF: last ? Math.min(last.tempF + 10, 168) : 152, min: last ? 10 : 60 }); return x; })}>+ Add a step</button></div>
          </>}

          {tab === "water" && <RecipeWater r={r} c={c} ro={false} apply={(next) => set(() => next)} part="edit" />}

          <h3 className="dp-rw-h"><span>Reference{style ? ` · ${style.name}` : ""}</span></h3>
          <div className="dp-ep-ref">
            {style ? ([["OG", c.og, style.og, 3], ["FG", c.fg, style.fg, 3], ["IBU", c.ibu, style.ibu, 0], ["SRM", c.srm, style.srm, 0], ["ABV", c.abv, style.abv, 1]] as [string, number, [number, number], number][]).map(([k, v, rg, d]) => {
              const pad = (rg[1] - rg[0]) * 0.6 || 1, lo = rg[0] - pad, hi = rg[1] + pad, at = (x: number) => Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100));
              const out = v < rg[0] - 1e-9 || v > rg[1] + 1e-9, f = (x: number) => (d === 3 ? x.toFixed(3) : String(r1(x, d)));
              return <div key={k} className="dp-ep-sty"><span className={out ? "dp-rw-warn" : ""}><b>{k}</b> {f(v)}</span><small>{f(rg[0])}–{f(rg[1])}</small><span className={`dp-rs-bar${out ? " out" : ""}`}><i style={{ left: `${at(rg[0])}%`, right: `${100 - at(rg[1])}%` }} /><u style={{ left: `${at(v)}%` }} /></span></div>;
            }) : <p style={{ margin: 0 }}>No style picked: pick one under ⋯ → Full editor to see its ranges here.</p>}
            {(tab === "hops" || tab === "grain") && <div className="dp-ep-tips">
              {tab === "hops" ? <><b>Hop timing</b><span>60 min · bitterness, little flavor</span><span>15–20 min · flavor, some bitterness</span><span>0–5 min, flameout · aroma</span><span>Whirlpool 170–180° · aroma, smooth bitterness</span><span>Dry hop · aroma only, 3–5 days</span></>
                : <><b>Grain</b><span>Base malt carries the beer; specialty malts are usually 3–15%</span><span>Crystal adds sweetness and color; roast adds dryness and color fast</span><span>Sugar (candi, dextrose) in the boil dries it out and lifts the ABV</span></>}
            </div>}
            {style?.guide && <p style={{ margin: "6px 0 0" }}>{style.guide}</p>}
          </div>
        </div>
        <div className="dp-ep-foot">
          <span>{changed ? (moved.length ? moved.join(" · ") : "Changed") : "No changes yet"}</span>
          {changed && <button type="button" className="dp-rs-ib" onClick={() => onUndo(structuredClone(start))}>Undo</button>}
          <button type="button" className="dp-btn dp-go" disabled={busy || (!changed && verNum != null)} onClick={save}>{busy ? "Saving…" : saveLabel}</button>
        </div>
      </div>
      {node}
    </div>
  );
}

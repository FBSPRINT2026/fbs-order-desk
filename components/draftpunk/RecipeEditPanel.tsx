"use client";
import { panelBg, useDock } from "./RecipeSheet";
import { useMemo, useState } from "react";
import { calcRecipe, fromPercents, isAid, r1, scaleGravity, sgFmt, toPercents } from "@/lib/draftpunk/calc";
import type { HopUse, Recipe } from "@/lib/draftpunk/types";
import { useSticky } from "@/lib/useSticky";
import { useAddIngredient, type MineItem } from "./RecipeTabs";
import RecipeWater from "./RecipeWater";
import { Num } from "./ui";

type Set = (fn: (x: Recipe) => Recipe) => void;
const USES: [HopUse, string][] = [["boil", "Boil"], ["first_wort", "First wort"], ["whirlpool", "Whirlpool"], ["dry_hop", "Dry hop"], ["mash", "Mash"]];

/**
 * Edit, as a panel beside the recipe (Nick, Dec 6 2026: "when you click edit… a right panel… edit version 1… make a new
 * version… grains, substitute, swap, add by percentages… hops, add, swap… yeast change… mash and water… select those
 * tabs and go oh, quick, I want to just adjust the mash"). First the choice: change the current version (a small fix)
 * or keep it and make the next one; then Grain / Hops / Yeast / Mash / Water. Every change shows on the recipe behind it
 * as it's made; Undo puts back what was there when the panel opened.
 */
export default function RecipeEditPanel({ r, set, mine, verNum, onClose, onSave, onUndo, wide }: {
  r: Recipe; set: Set; mine: MineItem[];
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
  const upStep = (i: number, patch: Partial<Recipe["mash"]["steps"][number]>) => set((x) => { x.mash.steps[i] = { ...x.mash.steps[i], ...patch }; return x; });
  const save = async () => { setBusy(true); try { await onSave(verNum == null ? "new" : as); } finally { setBusy(false); } };
  const saveLabel = verNum == null ? "Lock it in as v1" : as === "current" ? `Save to v${verNum}` : `Save as v${verNum + 1}`;

  return (
    <div className={panelBg(!!wide)} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dp-rs-sheet dp-ep" role="dialog" aria-label="Edit the recipe">
        <div className="dp-ep-h"><b>{verNum == null ? "Edit the draft" : `Edit v${verNum}`}</b><button type="button" className="dp-linkbtn" onClick={onClose}>Done</button></div>
        <div className="dp-ep-body">
          {verNum != null && (
            <div className="dp-ep-rad" role="radiogroup" aria-label="Where the changes go">
              <label className={as === "current" ? "on" : ""}><input type="radio" checked={as === "current"} onChange={() => setAs("current")} /><span><b>Edit the current version</b><small>A small fix, it stays v{verNum}</small></span></label>
              <label className={as === "new" ? "on" : ""}><input type="radio" checked={as === "new"} onChange={() => setAs("new")} /><span><b>Make v{verNum + 1}</b><small>v{verNum} stays as it was</small></span></label>
            </div>
          )}
          <div className="dp-rs-seg dp-ep-tabs" role="tablist" style={{ gridTemplateColumns: "repeat(5,minmax(0,1fr))" }}>
            {(["grain", "hops", "yeast", "mash", "water"] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
          </div>

          {tab === "grain" && <>
            <h3 className="dp-rw-h"><span>Grain</span>
              <span className="dp-ep-mode"><button type="button" className={!pct ? "on" : ""} onClick={() => setPct(false)}>lb</button><button type="button" className={pct ? "on" : ""} onClick={() => setPct(true)}>%</button></span></h3>
            {r.ferms.map((f, i) => (
              <div key={f.lid} className="dp-ep-row">
                <span className="dp-ep-n">{f.name}{f.late ? <small>late</small> : isAid(f) ? <small>mash aid</small> : null}</span>
                {pct && !isAid(f) ? <><Num className="dp-ep-num" value={f.pct} digits={1} onChange={(n) => up("ferms", i, { pct: n })} /><span className="dp-ep-u">% · {r1(f.lb, 2)} lb</span></>
                  : <><Num className="dp-ep-num" value={f.lb} digits={2} onChange={(n) => up("ferms", i, { lb: n })} /><span className="dp-ep-u">lb{isAid(f) ? "" : ` · ${r1(c.fermPct[f.lid] || 0, 0)}%`}</span></>}
                <button type="button" className="dp-ep-ic" title="Swap for another" aria-label={`Swap ${f.name}`} onClick={() => open("ferm", i)}>⇄</button>
                <button type="button" className="dp-ep-ic" aria-label={`Take out ${f.name}`} onClick={() => del("ferms", i)}>✕</button>
              </div>
            ))}
            <div className="dp-ep-acts">
              <button type="button" onClick={() => open("ferm")}>+ Add a grain</button>
              <form onSubmit={(e) => { e.preventDefault(); const n = parseFloat(og); if (n > 1 && n < 1.2) { set((x) => scaleGravity(x, n, true)); setOg(""); } }}>
                <input className="dp-ep-og" inputMode="decimal" placeholder={`Hit an OG · ${sgFmt(c.og)}`} value={og} onChange={(e) => setOg(e.target.value)} aria-label="Hit an OG" />
              </form>
            </div>
            {pct && <p className="dp-rw-note">By percent: target OG {sgFmt(r.byPercent?.targetOg || c.og)}; the pounds follow.</p>}
          </>}

          {tab === "hops" && <>
            <h3 className="dp-rw-h"><span>Hops</span><small>{r1(c.ibu, 0)} IBU</small></h3>
            {r.hops.map((h, i) => (
              <div key={h.lid} className="dp-ep-row dp-ep-hop">
                <span className="dp-ep-n">{h.name}<small>{h.alpha}% · {r1(c.hopIbus[h.lid] || 0, 0)} IBU</small></span>
                <Num className="dp-ep-num" value={h.oz} digits={2} onChange={(n) => up("hops", i, { oz: n })} /><span className="dp-ep-u">oz</span>
                <button type="button" className="dp-ep-ic" title="Swap for another" aria-label={`Swap ${h.name}`} onClick={() => open("hop", i)}>⇄</button>
                <button type="button" className="dp-ep-ic" aria-label={`Take out ${h.name}`} onClick={() => del("hops", i)}>✕</button>
                <span className="dp-ep-when">
                  <select value={h.use} aria-label="When" onChange={(e) => { const use = e.target.value as HopUse; up("hops", i, { use, min: use === "whirlpool" ? 20 : use === "dry_hop" ? 0 : h.min, days: use === "dry_hop" ? h.days || 4 : h.days, tempF: use === "whirlpool" ? h.tempF || 180 : h.tempF }); }}>{USES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                  {h.use === "dry_hop" ? <><Num className="dp-ep-num" value={h.days} onChange={(n) => up("hops", i, { days: n })} /><span className="dp-ep-u">days</span></>
                    : h.use === "boil" || h.use === "whirlpool" ? <><Num className="dp-ep-num" value={h.min} onChange={(n) => up("hops", i, { min: n })} /><span className="dp-ep-u">min</span></> : null}
                </span>
              </div>
            ))}
            <div className="dp-ep-acts"><button type="button" onClick={() => open("hop")}>+ Add hops</button></div>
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

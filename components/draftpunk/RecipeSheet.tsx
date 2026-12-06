"use client";
import { useRef, useState, type ReactNode } from "react";
import { atSize, isAid, r1, scaleGravity, scaleRecipe, sgFmt } from "@/lib/draftpunk/calc";
import { applyProposal, hitIbu } from "@/lib/draftpunk/proposal";
import type { Calc, Equipment, Recipe } from "@/lib/draftpunk/types";
import type { Style } from "@/lib/draftpunk/styles";
import type { EditReply, RecipeAction } from "@/app/api/draftpunk/assistant/route";
import Icon from "./icons";
import RecipeMash from "./RecipeMash";
import RecipeWater from "./RecipeWater";
import { useSticky } from "@/lib/useSticky";

/**
 * A recipe as you read it (Nick, Dec 4 2026: "the recipe view on the phone and on the main screen are very poor…
 * I think we're just gonna talk most of the time… get the recipe to 1060… keep the percentages all the same and it just
 * do it"): the numbers on one line, an ask box that changes the recipe (Keep or Undo), and the recipe as a short list
 * like a printed one. The full editor is one tap away (Edit). Layout (Nick, Dec 5 2026, the fourth mockup): the name on
 * its own line, ✦ (the ask box, a sheet from the bottom), Edit and ⋯ under it; a recap card (OG, FG, ABV, IBU and the
 * color block at the right, each against the style's range when there is one, then mash, ferment, yeast, water); the
 * recipe with the 2.5 / 5 / 10 switch right above the grain; the checks folded at the bottom. Wide screen: the recap and the recipe side by side.
 */
type Turn = { q: string; a: string; changes: string[]; before: Recipe | null; undone?: boolean; err?: boolean };
type Sys = { e: Equipment };

/** the assistant's changes done with the app's own math, in order */
export function runActions(r: Recipe, acts: RecipeAction[], equip: Sys[]): Recipe {
  for (const a of acts) {
    if (a.kind === "gravity" && a.og > 1) r = scaleGravity(r, a.og, a.keepIbu !== false);
    else if (a.kind === "ibu" && a.ibu > 0) r = hitIbu(r, a.ibu);
    else if (a.kind === "size" && a.gal > 0) {
      const sys = equip.find((q) => q.e.name === r.equipment.name && q.e.sizes?.length) || equip.find((q) => q.e.sizes?.length);
      if (sys) r = scaleRecipe(r, atSize(sys.e, a.gal));
    } else if (a.kind === "recipe" && a.proposal) r = applyProposal(r, a.proposal);
  }
  return r;
}

const when = (h: Recipe["hops"][number]) =>
  h.use === "dry_hop" ? `dry hop${h.days ? ` ${h.days} d` : ""}` : h.use === "whirlpool" ? `whirlpool ${h.min} min${h.tempF ? ` at ${h.tempF}°` : ""}` : h.use === "first_wort" ? "first wort" : h.use === "mash" ? "mash" : `${h.min} min`;
const amt = (n: number, d = 2) => String(r1(n, d));

export default function RecipeSheet({ r, c, style, equip, ro, sub, goal, apply, restore, onEdit, onBrewDay, menu, banner }: {
  r: Recipe; c: Calc; style?: Style | null; equip: Sys[]; ro: boolean; sub: string; goal: "house" | "competition";
  /** put a changed recipe on the working copy */ apply: (next: Recipe) => void;
  /** put an earlier recipe back (Undo) */ restore: (prev: Recipe) => void;
  onEdit?: () => void; onBrewDay: () => void; menu: { label: string; icon: string; on: () => void }[]; banner?: ReactNode;
}) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [more, setMore] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [checks, setChecks] = useState(false);
  // Recipe / Mash / Water (Nick, Dec 6 2026, option 6), remembered like every view switch
  const [tab, setTab] = useSticky<"recipe" | "mash" | "water">("dp.recipeTab", "recipe");
  const box = useRef<HTMLTextAreaElement>(null);
  const sys = equip.find((x) => x.e.name === r.equipment.name && x.e.sizes?.length) || equip.find((x) => x.e.sizes?.length);
  const sizes = sys?.e.sizes || [];
  const onSize = (gal: number) => !!sys && r.equipment.name === sys.e.name && Math.abs(r.equipment.batchGal - gal) < 0.05;

  const ask = async () => {
    const question = q.trim();
    if (!question || busy) return;
    setBusy(true); setQ("");
    try {
      const res = await fetch("/api/draftpunk/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "edit", question, recipe: r, goal, sizes: sizes.map((s) => s.batchGal), history: turns.filter((t) => !t.err).map((t) => ({ q: t.q, a: t.a })) }) });
      const j = (await res.json()) as EditReply & { error?: string };
      if (!res.ok) setTurns((t) => [...t, { q: question, a: j.error || "Couldn't answer that", changes: [], before: null, err: true }]);
      else {
        const acts = (j.actions || []).filter(Boolean);
        let before: Recipe | null = null;
        if (acts.length && !ro) { before = structuredClone(r); apply(runActions(structuredClone(r), acts, equip)); }
        setTurns((t) => [...t, { q: question, a: j.answer + (acts.length && ro ? " (Read only: copy it to make changes.)" : ""), changes: j.changes || [], before }]);
      }
    } catch { setTurns((t) => [...t, { q: question, a: "The assistant couldn't be reached", changes: [], before: null, err: true }]); }
    setBusy(false);
  };
  const undo = (i: number) => { const t = turns[i]; if (!t.before) return; restore(t.before); setTurns((all) => all.map((x, k) => (k === i ? { ...x, undone: true } : x))); };

  const grain = r.ferms.filter((f) => !isAid(f)), aids = r.ferms.filter((f) => isAid(f));
  const totalLb = grain.reduce((a, f) => a + (f.lb || 0), 0);
  const hopOz = r.hops.reduce((a, h) => a + (h.oz || 0), 0);
  const ferment = r.ferment || [];
  const steps = r.mash.steps || [];

  // each number against the style's range: where the range sits on a bar a bit wider than it, and a tick for the recipe
  const stat = (key: "og" | "fg" | "abv" | "ibu" | "srm", v: number) => {
    const rg = style?.[key];
    if (!rg) return null;
    const pad = (rg[1] - rg[0]) * 0.6 || 1, lo = rg[0] - pad, hi = rg[1] + pad, at = (x: number) => Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100));
    const out = v < rg[0] - 1e-9 || v > rg[1] + 1e-9;
    const range = key === "og" || key === "fg" ? `${rg[0].toFixed(3)}–${rg[1].toFixed(3).slice(3)}` : `${r1(rg[0], key === "abv" ? 1 : 0)}–${r1(rg[1], key === "abv" ? 1 : 0)}`;
    return { out, low: v < rg[0], bar: <span className={`dp-rs-bar${out ? " out" : ""}`}><i style={{ left: `${at(rg[0])}%`, right: `${100 - at(rg[1])}%` }} /><u style={{ left: `${at(v)}%` }} /></span>, range };
  };
  const cols: { key: "og" | "fg" | "abv" | "ibu"; label: string; v: number; show: string }[] = [
    { key: "og", label: "OG", v: c.og, show: sgFmt(c.og) }, { key: "fg", label: "FG", v: c.fg, show: sgFmt(c.fg) },
    { key: "abv", label: "ABV", v: c.abv, show: `${r1(c.abv, 1)}%` }, { key: "ibu", label: "IBU", v: c.ibu, show: String(r1(c.ibu, 0)) },
  ];
  const srm = stat("srm", c.srm);
  const outs = [...cols.map((x) => ({ x, s: stat(x.key, x.v) })), { x: { key: "srm", label: "SRM" }, s: srm }].filter((o) => o.s?.out);
  const word: Record<string, [string, string]> = { og: ["low on gravity", "too strong"], fg: ["too dry", "too sweet"], abv: ["low on alcohol", "too strong"], ibu: ["low on bitterness", "too bitter"], srm: ["too pale", "too dark"] };
  const outLine = outs.map((o) => word[o.x.key][o.s!.low ? 0 : 1]);
  const mashLine = [steps.map((x) => `${x.tempF}° ${x.min} min`).join(", "), r.mash.sparge === "none" ? "no-sparge" : `${r.mash.sparge} sparge`].filter(Boolean).join(" · ");
  const yeastLine = r.yeasts.map((y) => [y.code, y.name].filter(Boolean).join(" ")).join(", ") + (r.starter?.liters ? ` · ${r.starter.liters} L starter` : r.yeasts[0] ? ` · ${r.yeasts[0].packs} pack${r.yeasts[0].packs === 1 ? "" : "s"}` : "");

  return (
    <div className="dp-rs">
      <header className="dp-rs-head">
        <h1>{r.name || "Untitled"}</h1>
        <div className="dp-rs-line">
          <span className="dp-rs-sub">{sub}</span>
          <span className="dp-rs-more">
            <button type="button" className="dp-rs-ib" aria-label="More" aria-expanded={more} onClick={() => setMore((v) => !v)}><Icon name="more" /></button>
            {more && (
              <span className="dp-rs-menu" role="menu">
                {[...(onEdit ? [{ label: "Edit", icon: "recipes", on: onEdit }] : []), { label: "Brew day plan", icon: "brewday", on: onBrewDay }, ...menu].map((m) => <button key={m.label} type="button" role="menuitem" onClick={() => { setMore(false); m.on(); }}><Icon name={m.icon} />{m.label}</button>)}
              </span>
            )}
          </span>
        </div>
        <div className="dp-rs-seg dp-rs-tabs" role="tablist" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
          {(["recipe", "mash", "water"] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
        </div>
      </header>
      {banner}

      {tab === "mash" && <div className="dp-rs-full"><RecipeMash r={r} c={c} /></div>}
      {tab === "water" && <div className="dp-rs-full"><RecipeWater r={r} c={c} ro={ro} apply={apply} /></div>}
      {tab === "recipe" && <>
      <section className="dp-rs-card dp-rs-recap">
        <div className="dp-rs-kv">
          {cols.map((x) => { const s = stat(x.key, x.v); return (
            <div key={x.key}><b className={s?.out ? "out" : ""}>{x.show}</b>{x.label}{s && <>{s.bar}<small>{s.range}</small></>}</div>
          ); })}
          <div><span className="dp-rs-srm" style={{ background: c.color, color: c.srm > 9 ? "#fff" : "#2a1a05" }} title="Color, SRM">{r1(c.srm, 0)}</span>{srm && <>{srm.bar}<small>{srm.range}</small></>}</div>
        </div>
        {style && <div className={`dp-rs-fit${outLine.length ? " out" : ""}`}>{outLine.length ? `${style.name}: ${outLine.join(" and ")}` : `In range for ${style.name}`}</div>}
        <dl className="dp-rs-pr">
          <dt>Mash</dt><dd>{mashLine || "No mash steps"}</dd>
          {ferment.length > 0 && <><dt>Ferment</dt><dd>{ferment.map((x) => `${x.tempF}° ${x.days}d`).join(" → ")}</dd></>}
          {r.yeasts.length > 0 && <><dt>Yeast</dt><dd>{yeastLine}</dd></>}
          <dt>Water</dt><dd>{amt(c.mashWaterGal + c.spargeWaterGal, 1)} gal · pre-boil {amt(c.preBoilGal, 1)} at {sgFmt(c.preBoilGravity)}</dd>
        </dl>
      </section>

      <section className="dp-rs-card dp-rs-list">
        {sizes.length > 0 && (
          <div className="dp-rs-seg" role="group" aria-label="Batch size" style={{ gridTemplateColumns: `repeat(${sizes.length},minmax(0,1fr))` }}>
            {sizes.map((x) => (
              <button key={x.label} type="button" className={onSize(x.batchGal) ? "on" : ""} disabled={ro && !onSize(x.batchGal)}
                onClick={() => !onSize(x.batchGal) && !ro && apply(runActions(structuredClone(r), [{ kind: "size", gal: x.batchGal }], equip))}>{x.label}</button>
            ))}
          </div>
        )}
        <h2>Grain<small>{amt(totalLb)} lb</small></h2>
        {grain.map((f) => <div key={f.lid} className="dp-rs-row"><span>{amt(f.lb)} lb {f.name}{f.late ? " · late boil" : ""}</span><span>{r1(c.fermPct[f.lid] || 0, 0)}%</span></div>)}
        {aids.map((f) => <div key={f.lid} className="dp-rs-row dp-rs-faint"><span>{amt(f.lb)} lb {f.name}</span><span>mash aid</span></div>)}
        <h2>Hops<small>{amt(hopOz)} oz</small></h2>
        {r.hops.map((h) => <div key={h.lid} className="dp-rs-row"><span>{amt(h.oz)} oz {h.name} {h.alpha}% · {when(h)}</span><span>{h.use === "dry_hop" ? "" : `${r1(c.hopIbus[h.lid] || 0, 0)} IBU`}</span></div>)}
        {r.miscs.length > 0 && <><h2>Other</h2>{r.miscs.map((m) => <div key={m.lid} className="dp-rs-row"><span>{amt(m.amount)} {m.unit} {m.name}</span><span>{m.use}{m.min ? ` ${m.min} min` : ""}</span></div>)}</>}
      </section>

      <div className="dp-rs-foot">
        {c.notes.length > 0 && (
          <div className="dp-rs-card dp-rs-checks">
            <button type="button" onClick={() => setChecks((v) => !v)} aria-expanded={checks}><span>{c.notes.length} thing{c.notes.length === 1 ? "" : "s"} to check</span><span aria-hidden="true">{checks ? "▴" : "▾"}</span></button>
            {checks && <ul>{c.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          </div>
        )}
        <button type="button" className="dp-btn dp-go dp-rs-plan" onClick={onBrewDay}><Icon name="brewday" />Brew day plan</button>
      </div>

      </>}

      <button type="button" className="dp-rs-fab" aria-label="Ask about this recipe" onClick={() => { setAskOpen(true); setTimeout(() => box.current?.focus(), 50); }}><Icon name="spark" /></button>
      {askOpen && (
        <div className="dp-rs-sheet-bg" onClick={(e) => { if (e.target === e.currentTarget) setAskOpen(false); }}>
          <div className="dp-rs-sheet" role="dialog" aria-label="Ask about this recipe">
            <div className="dp-rs-sheet-h"><span><Icon name="spark" /> Ask about this recipe</span><button type="button" className="dp-linkbtn" onClick={() => setAskOpen(false)}>Done</button></div>
            <div className="dp-rs-turns">
              {turns.map((t, i) => (
                <div key={i} className="dp-rs-turn">
                  <div className="dp-rs-q">{t.q}</div>
                  <div className={`dp-rs-a${t.err ? " err" : ""}${t.undone ? " undone" : ""}`}>
                    {t.a}
                    {t.changes.length > 0 && <ul>{t.changes.map((x) => <li key={x}>{x}</li>)}</ul>}
                    {t.before && !t.undone && i === turns.length - 1 && <div className="dp-rs-ku"><button type="button" className="dp-linkbtn" onClick={() => undo(i)}>Undo</button></div>}
                    {t.undone && <div className="dp-rs-ku">Undone</div>}
                  </div>
                </div>
              ))}
              {busy && <div className="dp-rs-a dp-dim">Working on it…</div>}
              {!turns.length && !busy && <div className="dp-rs-hint">Try: get it to 1.060, keep the percentages · make it 10 gallons · fix the water</div>}
            </div>
            <form className="dp-rs-in" onSubmit={(e) => { e.preventDefault(); ask(); }}>
              <textarea ref={box} rows={1} value={q} placeholder={ro ? "Ask about this recipe" : "Tell it what to change"} aria-label="Ask about this recipe"
                onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); } }} />
              <button type="submit" className="dp-rs-send" aria-label="Send" disabled={busy || !q.trim()}>↑</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

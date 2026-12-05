"use client";
import { useRef, useState, type ReactNode } from "react";
import { atSize, isAid, r1, scaleGravity, scaleRecipe, sgFmt } from "@/lib/draftpunk/calc";
import { applyProposal, hitIbu } from "@/lib/draftpunk/proposal";
import type { Calc, Equipment, Recipe } from "@/lib/draftpunk/types";
import type { EditReply, RecipeAction } from "@/app/api/draftpunk/assistant/route";
import Icon from "./icons";

/**
 * A recipe as you read it (Nick, Dec 4 2026: "the recipe view on the phone and on the main screen are very poor…
 * I think we're just gonna talk most of the time… get the recipe to 1060… keep the percentages all the same and it just
 * do it"): the numbers on one line, an ask box that changes the recipe (Keep or Undo), and the recipe as a short list
 * like a printed one. The full editor is one tap away (Edit). Phone: one column; wide screen: the recipe on the left,
 * the numbers and the ask box on the right.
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

export default function RecipeSheet({ r, c, equip, ro, sub, goal, apply, restore, onEdit, onBrewDay, menu, banner }: {
  r: Recipe; c: Calc; equip: Sys[]; ro: boolean; sub: string; goal: "house" | "competition";
  /** put a changed recipe on the working copy */ apply: (next: Recipe) => void;
  /** put an earlier recipe back (Undo) */ restore: (prev: Recipe) => void;
  onEdit?: () => void; onBrewDay: () => void; menu: { label: string; icon: string; on: () => void }[]; banner?: ReactNode;
}) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [more, setMore] = useState(false);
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
        setTurns((t) => [...t, { q: question, a: j.answer + (acts.length && ro ? " (Read only: press Edit or copy it to make changes.)" : ""), changes: j.changes || [], before }]);
      }
    } catch { setTurns((t) => [...t, { q: question, a: "The assistant couldn't be reached", changes: [], before: null, err: true }]); }
    setBusy(false);
  };
  const undo = (i: number) => { const t = turns[i]; if (!t.before) return; restore(t.before); setTurns((all) => all.map((x, k) => (k >= i ? { ...x, undone: k === i ? true : x.undone } : x))); };

  const grain = r.ferms.filter((f) => !isAid(f)), aids = r.ferms.filter((f) => isAid(f));
  const totalLb = grain.reduce((a, f) => a + (f.lb || 0), 0);
  const hopOz = r.hops.reduce((a, h) => a + (h.oz || 0), 0);
  const ferment = r.ferment || [];
  const fermDays = ferment.reduce((a, s) => a + (s.days || 0), 0);
  const steps = r.mash.steps || [];

  return (
    <div className="dp-rs">
      <header className="dp-rs-head">
        <span className="dp-rs-glass" style={{ background: c.color }} aria-hidden="true" />
        <div className="dp-rs-name">
          <h1>{r.name || "Untitled"}</h1>
          <div className="dp-rs-sub">{sub}</div>
        </div>
        {sizes.length > 0 && (
          <div className="dp-rs-seg" role="group" aria-label="Batch size" style={{ gridTemplateColumns: `repeat(${sizes.length},minmax(0,1fr))` }}>
            {sizes.map((s) => (
              <button key={s.label} type="button" className={onSize(s.batchGal) ? "on" : ""} disabled={ro && !onSize(s.batchGal)}
                onClick={() => !onSize(s.batchGal) && !ro && apply(runActions(structuredClone(r), [{ kind: "size", gal: s.batchGal }], equip))}>{s.label}</button>
            ))}
          </div>
        )}
        <div className="dp-rs-acts">
          <button type="button" className="dp-btn dp-go" onClick={onBrewDay}><Icon name="brewday" />Brew day</button>
          {onEdit && <button type="button" className="dp-btn" onClick={onEdit}>Edit</button>}
          <span className="dp-rs-more">
            <button type="button" className="dp-btn" aria-label="More" aria-expanded={more} onClick={() => setMore((v) => !v)}><Icon name="more" /></button>
            {more && (
              <span className="dp-rs-menu" role="menu">
                {menu.map((m) => <button key={m.label} type="button" role="menuitem" onClick={() => { setMore(false); m.on(); }}><Icon name={m.icon} />{m.label}</button>)}
              </span>
            )}
          </span>
        </div>
      </header>
      {banner}

      <aside className="dp-rs-side">
        <div className="dp-rs-stats">
          <div><b>{sgFmt(c.og)}</b>OG</div><div><b>{sgFmt(c.fg)}</b>FG</div><div><b>{r1(c.abv, 1)}%</b>ABV</div>
          <div><b>{r1(c.ibu, 0)}</b>IBU</div><div><b>{r1(c.srm, 0)}</b>SRM</div><div><b>{r1(c.buGu, 2)}</b>BU:GU</div>
        </div>
        {c.notes.map((n) => <div key={n} className="dp-rs-warn">{n}</div>)}
        <div className="dp-rs-ask">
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
          <form className="dp-rs-in" onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <Icon name="spark" />
            <textarea ref={box} rows={1} value={q} placeholder={ro ? "Ask about this recipe" : "Tell it what to change"} aria-label="Ask about this recipe"
              onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); } }} />
            <button type="submit" className="dp-rs-send" aria-label="Send" disabled={busy || !q.trim()}>↑</button>
          </form>
          {!turns.length && !busy && <div className="dp-rs-hint">Try: get it to 1.060, keep the percentages · make it 10 gallons · fix the water</div>}
        </div>
      </aside>

      <section className="dp-rs-list">
        <h2>Grain<small>{amt(totalLb)} lb</small></h2>
        {grain.map((f) => <div key={f.lid} className="dp-rs-row"><span>{amt(f.lb)} lb {f.name}{f.late ? " · late in the boil" : ""}</span><span>{r1(c.fermPct[f.lid] || 0, 0)}%</span></div>)}
        {aids.map((f) => <div key={f.lid} className="dp-rs-row dp-rs-faint"><span>{amt(f.lb)} lb {f.name}</span><span>mash aid</span></div>)}

        <h2>Hops<small>{amt(hopOz)} oz</small></h2>
        {r.hops.map((h) => <div key={h.lid} className="dp-rs-row"><span>{amt(h.oz)} oz {h.name} {h.alpha}% · {when(h)}</span><span>{h.use === "dry_hop" ? "" : `${r1(c.hopIbus[h.lid] || 0, 0)} IBU`}</span></div>)}

        <h2>Yeast</h2>
        {r.yeasts.map((y) => <div key={y.lid} className="dp-rs-row"><span>{[y.code, y.name].filter(Boolean).join(" ")}{r.starter?.liters ? ` · ${r.starter.liters} L starter` : ` · ${y.packs} pack${y.packs === 1 ? "" : "s"}`}</span><span>{ferment[0] ? `${ferment[0].tempF}°` : ""}</span></div>)}

        {r.miscs.length > 0 && <><h2>Other</h2>{r.miscs.map((m) => <div key={m.lid} className="dp-rs-row"><span>{amt(m.amount)} {m.unit} {m.name}</span><span>{m.use}{m.min ? ` ${m.min} min` : ""}</span></div>)}</>}

        <h2>Mash and ferment</h2>
        <div className="dp-rs-row"><span>{steps.map((s) => `${s.tempF}° ${s.min} min`).join(", ") || "No mash steps"}</span><span>{r.mash.sparge === "none" ? "no-sparge" : `${r.mash.sparge} sparge`}</span></div>
        {ferment.length > 0 && <div className="dp-rs-row"><span>{ferment.map((s) => `${s.tempF}° ${s.days}d`).join(" → ")}</span><span>{fermDays} days</span></div>}

        <h2>Water and volumes</h2>
        <div className="dp-rs-row"><span>{amt(c.mashWaterGal + c.spargeWaterGal)} gal water · pre-boil {amt(c.preBoilGal)} gal at {sgFmt(c.preBoilGravity)}</span><span>{amt(c.intoFermGal)} gal in</span></div>
        <div className="dp-rs-row"><span>Mash pH {c.mashPh ? r1(c.mashPh, 2).toFixed(2) : "-"} · {r.equipment.mashEff}% mash efficiency</span><span>{r.water?.target?.name || ""}</span></div>
      </section>
    </div>
  );
}

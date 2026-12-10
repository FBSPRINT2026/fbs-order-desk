"use client";
import { phInBand, PH_BAND } from "@/lib/draftpunk/brunwater";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { atSize, calcRecipe, isAid, r1, scaleGravity, scaleRecipe, sgFmt } from "@/lib/draftpunk/calc";
import { normalize } from "@/lib/draftpunk/defaults";
import type { Version } from "@/lib/draftpunk/recipeStore";
import { applyProposal, hitIbu } from "@/lib/draftpunk/proposal";
import type { Calc, Equipment, Recipe } from "@/lib/draftpunk/types";
import type { Style } from "@/lib/draftpunk/styles";
import type { EditReply, RecipeAction } from "@/app/api/draftpunk/assistant/route";
import Icon from "./icons";
import RecipeMash, { MashLine, useWidth } from "./RecipeMash";
import RecipeWater, { WaterIons } from "./RecipeWater";
import { useVersions, VerChip, VerList, type VerState } from "./RecipeVersions";
import { shoppingList, type ShelfItem } from "@/lib/draftpunk/brewPlan";
import { useSticky } from "@/lib/useSticky";

/**
 * A recipe as you read it (Nick, Dec 4 2026: "the recipe view on the phone and on the main screen are very poor…
 * I think we're just gonna talk most of the time… get the recipe to 1060… keep the percentages all the same and it just
 * do it"): the numbers on one line, an ask box that changes the recipe (Keep or Undo), and the recipe as a short list
 * like a printed one. The full editor is one tap away (Edit). Layout (Nick, Dec 5 2026, the fourth mockup): the name on
 * its own line, ✦ (the ask box, a sheet from the bottom), Edit and ⋯ under it; a recap card (OG, FG, ABV, IBU and the
 * color block at the right, each against the style's range when there is one, then mash, ferment, yeast, water); the
 * recipe with the 2.5 / 5 / 10 switch right above the grain; the checks folded at the bottom.
 * Two layouts (Nick, Dec 6 2026: "there should be a full version of the recipe and then the mobile version"): a phone
 * (or a narrow window) gets Recipe / Mash / Water tabs; a computer gets everything on one page, Layout A: the recipe down
 * the left (numbers, the size switch over the grain, hops, yeast, the mash line beside the water, ferment) and on the
 * right the style's ranges, the water against its profile and the versions. Both have the version chip by the name.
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

/** when a hop goes in, worded the same everywhere a recipe's hops are listed */
export const when = (h: Recipe["hops"][number]) =>
  h.use === "dry_hop" ? `dry hop${h.days ? ` ${h.days} d` : ""}` : h.use === "whirlpool" ? `whirlpool ${h.min} min${h.tempF ? ` at ${h.tempF}°` : ""}` : h.use === "first_wort" ? "first wort" : h.use === "mash" ? "mash" : `${h.min} min`;
const amt = (n: number, d = 2) => String(r1(n, d));

/** a panel docked at the right on a computer (Nick, Dec 6 2026: "everything should push to the right… I should still
 * see everything"): while it's open the page squeezes over for it instead of being covered */
export function useDock(on: boolean) {
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".dp-app");
    if (!el || !on) return;
    el.classList.add("dp-docked");
    return () => el.classList.remove("dp-docked");
  }, [on]);
}
/** the overlay class for a panel: from the bottom on a phone, docked beside the page on a computer */
export const panelBg = (wide: boolean) => `dp-rs-sheet-bg${wide ? " dp-rs-side dp-rs-dock" : ""}`;

/** a computer screen wide enough for the one-page layout (the left menu takes 264px of it) */
export function useWide() {
  const [w, setW] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1180px)");
    const on = () => setW(m.matches);
    on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return w;
}

/** the ferment schedule as a line with each step's temperature and days under it (Nick, Dec 6 2026, option B: the
 * numbers never sit on the line) */
function FermentLine({ steps }: { steps: { tempF: number; days: number }[] }) {
  const [ref, W] = useWidth(340);
  const total = Math.max(1, steps.reduce((a, s) => a + (s.days || 0), 0));
  const temps = steps.map((s) => s.tempF), lo = Math.min(...temps) - 3, hi = Math.max(...temps) + 3;
  const H = 54, P = 6, x = (d: number) => P + (d / total) * (W - 2 * P), y = (f: number) => 8 + (1 - (f - lo) / (hi - lo || 1)) * (H - 18);
  const pts: string[] = []; const dots: [number, number, string][] = []; let d = 0;
  const col = (f: number) => (f <= 45 ? "#5b8fc2" : f >= 66 ? "#c8641a" : "#d08a3a");
  steps.forEach((s, i) => { const x0 = x(d) + (i ? 6 : 0); pts.push(`${x0},${y(s.tempF)}`); dots.push([x0, y(s.tempF), col(s.tempF)]); d += s.days || 0; pts.push(`${x(d)},${y(s.tempF)}`); });
  return (
    <div>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" className="dp-rm-chart">
        <title>Fermentation temperatures over time</title>
        <line x1={0} y1={H - 2} x2={W} y2={H - 2} className="dp-rm-axis" />
        <polyline points={pts.join(" ")} fill="none" stroke="#c8641a" strokeWidth={2.5} strokeLinejoin="round" />
        {dots.map(([cx, cy, c], i) => <circle key={i} cx={cx} cy={cy} r={4} fill={c} />)}
      </svg>
      <div className="dp-fl-lab" style={{ gridTemplateColumns: steps.map((s) => `${Math.max(1, s.days || 0)}fr`).join(" ") }}>
        {steps.map((s, i) => <span key={i}><b>{s.tempF}°</b> {s.days} d</span>)}
      </div>
    </div>
  );
}

export default function RecipeSheet({ r: cur, c: curC, style, equip, ro: roCur, sub, goal, apply, restore, onEdit, onBrewDay, menu, banner, recipeId, ver, verKey, onLock, onPutBack, verActs, shelf, onBrewIt }: {
  r: Recipe; c: Calc; style?: Style | null; equip: Sys[]; ro: boolean; sub: string; goal: "house" | "competition";
  /** put a changed recipe on the working copy */ apply: (next: Recipe) => void;
  /** put an earlier recipe back (Undo) */ restore: (prev: Recipe) => void;
  onEdit?: () => void; onBrewDay: () => void; /** plan or start a brew (the Brew it panel) */ onBrewIt?: () => void; menu: { label: string; icon: string; on: () => void }[]; banner?: ReactNode;
  /** the recipe's versions (owner only): where it stands, reload key, lock in, put an old one back */
  recipeId?: string; ver?: VerState; verKey?: unknown; onLock?: () => void; onPutBack?: (data: Recipe, num: number) => void;
  /** what the version chip offers right now (unlock, lock in as v2, discard…); All versions is added */ verActs?: { label: string; on: () => void }[];
  /** the brewer's own ingredients, for what's on hand beside each line (browser page) */ shelf?: ShelfItem[];
}) {
  const wide = useWide();
  const { vers, brews } = useVersions(ver ? recipeId : undefined, verKey);
  // looking at an older version: the page shows it, read only, until you go back or put it back
  const [viewing, setViewing] = useState<Version | null>(null);
  const [verOpen, setVerOpen] = useState(false);
  const [verMenu, setVerMenu] = useState(false);
  const r = useMemo(() => (viewing ? normalize(viewing.data) : cur), [viewing, cur]);
  const c = useMemo(() => (viewing ? calcRecipe(r) : curC), [viewing, r, curC]);
  const ro = roCur || !!viewing;
  const pick = (v: Version | null) => { setViewing(v); setVerOpen(false); };
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [more, setMore] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [checks, setChecks] = useState(false);
  const [waterEdit, setWaterEdit] = useState(false);
  useDock(wide && (waterEdit || verOpen));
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
  // what's on the shelf for each line (Nick, Dec 6 2026, layout B): ✓ have it, or how much is short
  const shop = useMemo(() => (shelf && wide && !viewing ? shoppingList(r, shelf) : null), [shelf, wide, viewing, r]);
  const [shortOpen, setShortOpen] = useState(false);
  const short = shop?.filter((l) => l.buy > 0) || [];
  // a dot in front of each line (Nick, Dec 6 2026: "just put a little symbol"): green have it, amber short, hollow none
  const onHand = (kind: string, name: string) => {
    const l = shop?.find((x) => x.kind === kind && x.name.toLowerCase() === name.toLowerCase());
    if (!l) return null;
    const st = l.buy <= 0 ? "ok" : l.have > 0 ? "sh" : "no";
    const say = st === "ok" ? `Have ${r1(l.have, 2)} ${l.unit}` : st === "sh" ? `Have ${r1(l.have, 2)} ${l.unit}, short ${r1(l.buy, 2)}` : "None on hand";
    return <i className={`dp-inv ${st}`} title={say} aria-label={say} />;
  };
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
  const mashLine = [steps.map((x) => `${x.kind === "decoction" ? "decoct to " : ""}${x.tempF}° ${x.min} min`).join(", "), r.mash.sparge === "none" ? "no-sparge" : `${r.mash.sparge} sparge`].filter(Boolean).join(" · ");
  const yeastLine = r.yeasts.map((y) => [y.code, y.name].filter(Boolean).join(" ")).join(", ") + (r.starter?.liters ? ` · ${r.starter.liters} L starter` : r.yeasts[0] ? ` · ${r.yeasts[0].packs} pack${r.yeasts[0].packs === 1 ? "" : "s"}` : "");

  const menuItems = [...(onEdit && !viewing && !wide ? [{ label: "Edit", icon: "recipes", on: onEdit }] : []), ...(onBrewIt && !wide ? [{ label: "Brew it", icon: "brews", on: onBrewIt }] : []), { label: "Brew day plan", icon: "brewday", on: onBrewDay }, ...menu];
  const moreMenu = (
    <span className="dp-rs-more">
      <button type="button" className="dp-rs-ib" aria-label="More" aria-expanded={more} onClick={() => setMore((v) => !v)}><Icon name="more" /></button>
      {more && (
        <span className="dp-rs-menu" role="menu">
          {menuItems.map((m) => <button key={m.label} type="button" role="menuitem" onClick={() => { setMore(false); m.on(); }}><Icon name={m.icon} />{m.label}</button>)}
        </span>
      )}
    </span>
  );
  // the chip: tap for what you can do with this version (Nick, Dec 6 2026: "unlock or make new version or edit")
  const chipActs = viewing ? [{ label: "Back to the recipe", on: () => setViewing(null) }] : verActs || [];
  const chip = ver ? (
    <span className="dp-rs-more">
      <VerChip st={ver} viewing={viewing} onClick={() => setVerMenu((v) => !v)} />
      {verMenu && (
        <span className="dp-rs-menu" role="menu">
          <span className="dp-vc-say">{viewing ? `Looking at v${viewing.num}` : ver.num == null ? "Not locked in yet" : ver.locked ? `v${ver.num} is locked` : ver.pending ? `${ver.pending} change${ver.pending === 1 ? "" : "s"} to v${ver.num}` : `v${ver.num}, unlocked`}</span>
          {chipActs.map((m) => <button key={m.label} type="button" role="menuitem" onClick={() => { setVerMenu(false); m.on(); }}>{m.label}</button>)}
          <button type="button" role="menuitem" onClick={() => { setVerMenu(false); setVerOpen(true); }}>All versions</button>
        </span>
      )}
    </span>
  ) : null;
  const verList = ver ? <VerList vers={vers} brews={brews} st={ver} viewing={viewing} onPick={pick} onLock={!viewing && onLock && !ver.locked ? onLock : undefined} /> : null;
  const viewBar = viewing && (
    <div className="dp-rs-viewing">
      <span><Icon name="lock" />Looking at v{viewing.num}{viewing.note ? ` · ${viewing.note}` : ""}</span>
      {onPutBack && <button type="button" className="dp-linkbtn" onClick={() => { onPutBack(viewing.data, viewing.num); setViewing(null); }}>Put this one back</button>}
      <button type="button" className="dp-linkbtn dp-rs-ver-x" onClick={() => setViewing(null)}>Back to the recipe</button>
    </div>
  );
  const nums = (
    <div className="dp-rs-kv">
      {cols.map((x) => { const s = stat(x.key, x.v); return (
        <div key={x.key}><b className={s?.out ? "out" : ""}>{x.show}</b>{x.label}{!wide && s && <>{s.bar}<small>{s.range}</small></>}</div>
      ); })}
      {wide && <><div><b>{r1(c.buGu, 2)}</b>BU:GU</div><div><b>{r1(c.brewhouseEff, 0)}%</b>Eff</div></>}
      <div><span className="dp-rs-srm" style={{ background: c.color, color: c.srm > 9 ? "#fff" : "#2a1a05" }} title="Color, SRM">{r1(c.srm, 0)}</span>{!wide && srm && <>{srm.bar}<small>{srm.range}</small></>}</div>
    </div>
  );
  const sizeSwitch = sizes.length > 0 && (
    <div className="dp-rs-seg dp-rs-size" role="group" aria-label="Batch size" style={{ gridTemplateColumns: `repeat(${sizes.length},minmax(0,1fr))` }}>
      {sizes.map((x) => (
        <button key={x.label} type="button" className={onSize(x.batchGal) ? "on" : ""} disabled={ro && !onSize(x.batchGal)}
          onClick={() => !onSize(x.batchGal) && !ro && apply(runActions(structuredClone(r), [{ kind: "size", gal: x.batchGal }], equip))}>{x.label}</button>
      ))}
    </div>
  );
  const list = (
    <section className="dp-rs-card dp-rs-list">
      {sizeSwitch}
      <h2>Grain<b className="dp-rs-tot">{amt(totalLb)} lb</b></h2>
      {grain.map((f) => <div key={f.lid} className="dp-rs-row"><span>{onHand("fermentable", f.name)}{amt(f.lb)} lb {f.name}<small className="dp-rs-lov">{r1(f.color || 0, f.color < 10 ? 1 : 0)}°L</small>{f.late ? ` · last ${f.lateMin ?? 15} min of the boil` : ""}</span><span>{r1(c.fermPct[f.lid] || 0, 0)}%</span></div>)}
      {aids.map((f) => <div key={f.lid} className="dp-rs-row dp-rs-faint"><span>{onHand("fermentable", f.name)}{amt(f.lb)} lb {f.name}</span><span>mash aid</span></div>)}
      <h2>Hops<b className="dp-rs-tot">{amt(hopOz)} oz · {r1(c.ibu, 0)} IBU</b></h2>
      {r.hops.map((h) => <div key={h.lid} className="dp-rs-row"><span>{onHand("hop", h.name)}{amt(h.oz)} oz {h.name} {h.alpha}% · {when(h)}</span><span>{h.use === "dry_hop" ? "" : `${r1(c.hopIbus[h.lid] || 0, 0)} IBU`}</span></div>)}
      {r.miscs.length > 0 && <><h2>Other</h2>{r.miscs.map((m) => <div key={m.lid} className="dp-rs-row"><span>{amt(m.amount)} {m.unit} {m.name}</span><span>{m.use}{m.min ? ` ${m.min} min` : ""}</span></div>)}</>}
      {wide && r.yeasts.length > 0 && <><h2>Yeast<b className="dp-rs-tot">{[r.yeasts[0].code || r.yeasts[0].name, r.starter?.liters ? `${r.starter.liters} L starter` : `${r.yeasts[0].packs || 1} pack${(r.yeasts[0].packs || 1) === 1 ? "" : "s"}`].join(" · ")}</b></h2><div className="dp-rs-row"><span>{r.yeasts[0] && onHand("yeast", r.yeasts[0].name)}{yeastLine}</span><span>{ferment.length ? `${ferment[0].tempF}°${ferment.length > 1 ? ` → ${Math.max(...ferment.map((x) => x.tempF))}°` : ""}` : ""}</span></div></>}
    </section>
  );
  const foot = (
    <div className="dp-rs-foot">
      {c.notes.length > 0 && (
        <div className="dp-rs-card dp-rs-checks">
          <button type="button" onClick={() => setChecks((v) => !v)} aria-expanded={checks}><span>{c.notes.length} thing{c.notes.length === 1 ? "" : "s"} to check</span><span aria-hidden="true">{checks ? "▴" : "▾"}</span></button>
          {checks && <ul>{c.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </div>
      )}
      {!wide && (onBrewIt && !viewing ? <button type="button" className="dp-btn dp-go dp-rs-plan" onClick={onBrewIt}><Icon name="brews" />Brew it</button> : <button type="button" className="dp-btn dp-go dp-rs-plan" onClick={onBrewDay}><Icon name="brewday" />Brew day plan</button>)}
    </div>
  );
  const wp = c.waterPlan;
  // what goes in the water and when (Nick, Dec 6 2026: "additions, list them out… and when they go")
  const heatWord = r.equipment.deox === "boil" ? "after boiling the water" : "before heating";
  // a column each (Nick, Dec 6 2026: "tab them all so… the amounts all line up even kind of in the center")
  const adds: [string, string, string][] = [
    ...(([["gypsum", "Gypsum"], ["cacl2", "Calcium chloride"], ["epsom", "Epsom salt"], ["bakingSoda", "Baking soda"]] as const).filter(([k]) => wp.salts[k] > 0).map(([k, n]) => [n, `${r1(wp.salts[k], 1)} g`, heatWord] as [string, string, string])),
    ...(wp.smbG > 0 ? [["SMB", `${r1(wp.smbG, 1)} g`, "just before mash in"] as [string, string, string]] : []),
    ...(wp.acidMl > 0 ? [[`${wp.acid === "lactic" ? "Lactic" : "Phosphoric"} ${wp.acidStrength}%`, `${r1(wp.acidMl, 1)} ml`, "at mash in"] as [string, string, string]] : []),
  ];
  // the water at a glance, phone and browser alike (Nick, Dec 6 2026): what we aim for, where it lands, what goes in when
  const waterCard = (
    <section className="dp-rs-card">
                  <h2 className="dp-rw-h"><span>Water</span>{!ro && <button type="button" className="dp-linkbtn" onClick={() => setWaterEdit(true)}>Change</button>}</h2>
                  <div className="dp-rd-tgt">
                    <div><small>Target profile</small><b>{wp.profile.name}</b></div>
                    <div><small>Target pH</small><b>{wp.targetPh.toFixed(2)} <span className={!phInBand(wp.ph, wp.targetPh) ? "dp-rw-warn" : "dp-rd-okc"}>· mash {wp.ph ? wp.ph.toFixed(2) : "-"}{!phInBand(wp.ph, wp.targetPh) ? "" : " ✓"}</span></b></div>
                  </div>
                  <WaterIons c={c} />
                  {wp.flags.length > 0 && <ul className="dp-rw-flags">{wp.flags.map((f) => <li key={f}>{f}</li>)}</ul>}
                  <h2 className="dp-rw-h dp-rd-sec"><span>Additions</span><small>{r1(c.mashWaterGal + c.spargeWaterGal, 1)} gal {wp.source.name}{c.spargeWaterGal > 0.05 ? "" : " · no sparge"}</small></h2>
                  {adds.length ? adds.map((x) => <div key={x[0]} className="dp-rd-add"><span>{x[0]}</span><b>{x[1]}</b><span>{x[2]}</span></div>) : <p className="dp-rw-note">No additions</p>}
                  {/* acid or not, said outright (Nick, Dec 6 2026: "let me know… no acid needed… if there is acid, have it below") */}
                  {wp.ph > 0 && wp.acidMl <= 0 && !(wp.salts.bakingSoda > 0) && (phInBand(wp.ph, wp.targetPh)
                    ? <p className="dp-rd-noacid">✓ No acid needed: the mash should land at {wp.ph.toFixed(2)}, inside {(wp.targetPh - PH_BAND).toFixed(2)}–{(wp.targetPh + PH_BAND).toFixed(2)}.</p>
                    : <p className="dp-rd-noacid dp-rw-warn">Mash pH {wp.ph.toFixed(2)} is outside {(wp.targetPh - PH_BAND).toFixed(2)}–{(wp.targetPh + PH_BAND).toFixed(2)}; turn on Work it out under Change for the acid.</p>)}
                </section>
  );
  // the browser's top (Nick, Dec 6 2026): the name big, the tools in one row just over the recipe card, the right
  // column starting level with the name
  // laid out like the dashboard (Nick, Dec 8 2026, on his iPad): the name big at the top with the style and size on
  // the right where the dashboard has the date, then the buttons in a box under it like "No brew day planned", and the
  // right panel starting level with that box
  const wideHead = (
    <div className="dp-dash-hi dp-rd-hi">
      <h1 className="dp-h1">{r.name || "Untitled"}</h1>
      <span className="dp-dim">{sub}</span>
    </div>
  );
  const actBox = (
    <div className="dp-card dp-rd-actbox">
      <div className="dp-rd-acts">
        {chip}
        {onEdit && !viewing && <button type="button" className="dp-rs-ib" onClick={onEdit}>Edit</button>}
        {moreMenu}
      </div>
      {onBrewIt && !viewing ? <button type="button" className="dp-btn dp-go" onClick={onBrewIt}><Icon name="brews" />Brew it</button>
        : <button type="button" className="dp-btn dp-go" onClick={onBrewDay}><Icon name="brewday" />Brew day plan</button>}
    </div>
  );
  const sizeName = sizes.find((x) => onSize(x.batchGal))?.label || `${r1(r.equipment.batchGal, 1)} gal`;
  const openAsk = () => { setAskOpen(true); setTimeout(() => box.current?.focus(), 50); };

  return (
    <div className={`dp-rs${wide ? " dp-rs-wide" : ""}`}>
      {!wide && (
        <header className="dp-rs-head dp-rs-head-ph">
          <h1>{r.name || "Untitled"}</h1>
          <div className="dp-rs-line">
            <span className="dp-rs-sub">{sub}</span>
            {chip}
            {moreMenu}
          </div>
        </header>
      )}
      {!wide && (viewBar || (ver ? null : banner))}
      {!wide && (
        <div className="dp-rs-seg dp-rs-tabs" role="tablist" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
          {(["recipe", "mash", "water"] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
        </div>
      )}

      {wide ? (
        <>
        {wideHead}
        <div className="dp-rd dp-rd-lay">
          <div className="dp-rd-col">
            {actBox}
            {viewBar || (ver ? null : banner)}
            {list}
            <div className="dp-rd-two">
              <section className="dp-rs-card">
                <h2 className="dp-rw-h"><span>Mash</span><small>{r.mash.sparge === "none" ? "no-sparge" : `${r.mash.sparge} sparge`}</small></h2>
                <MashLine r={r} c={c} />
                <div className="dp-rs-row"><span>Strike {r1(c.mashWaterGal, 1)} gal at {r1(c.strikeTempF, 0)}°</span><span>{c.totalGrainLb ? r1((c.mashWaterGal * 4) / c.totalGrainLb, 1) : "-"} qt/lb</span></div>
                {steps.map((x, i) => <div key={i} className="dp-rs-row"><span>{i === 0 ? "Rest" : x.kind === "decoction" ? "Decoct to" : "Then"} {x.tempF}°</span><span>{x.min} min</span></div>)}
                <div className="dp-rs-row"><span>Mash pH {wp.ph ? wp.ph.toFixed(2) : "-"}</span><span className={!phInBand(wp.ph, wp.targetPh) ? "dp-rw-warn" : ""}>aim {wp.targetPh.toFixed(2)}</span></div>
              </section>
              {waterCard}
            </div>
            {foot}
          </div>
          <aside className="dp-rd-side">
            <section className="dp-rs-card dp-rd-glass">
              <div className="dp-rd-gtop">
                <span className="dp-rd-pint" style={{ background: c.color }} aria-label={`Color ${r1(c.srm, 0)} SRM`} />
                <div>
                  <div className="dp-rs-sub">{[style?.name || "No style", sizeName].join(" · ")}</div>
                  {style && <div className={`dp-rd-fit${outLine.length ? " out" : ""}`}>{outLine.length ? `Out of style: ${outLine.join(" and ")}` : "In style"}</div>}
                </div>
              </div>
              <div className="dp-rd-big">
                {[[sgFmt(c.og), "OG"], [sgFmt(c.fg), "FG"], [`${r1(c.abv, 1)}%`, "ABV"], [String(r1(c.ibu, 0)), "IBU"], [String(r1(c.srm, 0)), "SRM"]].map(([v, k]) => <div key={k}><b>{v}</b><small>{k}</small></div>)}
              </div>
              <h2 className="dp-rw-h dp-rd-sec"><span>The numbers</span></h2>
              <div className="dp-rs-row"><span>Mash water</span><span>{r1(c.mashWaterGal, 1)} gal at {r1(c.strikeTempF, 0)}°</span></div>
              {c.spargeWaterGal > 0.05 && <div className="dp-rs-row"><span>Sparge water</span><span>{r1(c.spargeWaterGal, 1)} gal</span></div>}
              <div className="dp-rs-row"><span>Pre-boil</span><span>{r1(c.preBoilGal, 1)} gal at {sgFmt(c.preBoilGravity)}</span></div>
              <div className="dp-rs-row"><span>Boil</span><span>{r.equipment.boilMin} min · {r1(c.preBoilGal - c.postBoilGal, 1)} gal off</span></div>
              <div className="dp-rs-row"><span>End of boil</span><span>{r1(c.postBoilGal, 1)} gal</span></div>
              <div className="dp-rs-row"><span>Into the fermenter</span><span>{r1(c.intoFermGal, 1)} gal</span></div>
              <div className="dp-rs-row"><span>Into the keg</span><span>{r1(c.packagedGal, 1)} gal</span></div>
              <div className="dp-rs-row"><span>Efficiency · BU:GU</span><span>{r1(c.brewhouseEff, 0)}% · {r1(c.buGu, 2)}</span></div>
              {r.carb?.vols ? <div className="dp-rs-row"><span>Carbonation</span><span>{r1(r.carb.vols, 1)} vol{r.carb.method ? ` · ${r.carb.method}` : ""}</span></div> : null}
            </section>
            <section className="dp-rs-card">
              <h2 className="dp-rw-h"><span>{style ? `Style · ${style.name}` : "Style"}</span></h2>
              {style ? (["og", "fg", "ibu", "srm", "abv"] as const).map((k) => {
                const v = k === "srm" ? c.srm : cols.find((x) => x.key === k)!.v;
                const s2 = stat(k, v);
                if (!s2) return null;
                const show = k === "srm" ? String(r1(c.srm, 0)) : cols.find((x) => x.key === k)!.show;
                return <div key={k} className="dp-rd-sty"><span className={s2.out ? "out" : ""}>{k.toUpperCase()} {show}</span><small>{s2.range}</small>{s2.bar}</div>;
              }) : <p className="dp-rw-note">No style picked{onEdit ? " · Edit to pick one" : ""}</p>}
              {style && <div className={`dp-rs-fit${outLine.length ? " out" : ""}`}>{outLine.length ? outLine.join(" and ") : "In range"}</div>}
            </section>
            {ferment.length > 0 && (
              <section className="dp-rs-card">
                <h2 className="dp-rw-h"><span>Ferment</span><small>{ferment.reduce((x, f) => x + (f.days || 0), 0)} days{r.carb?.vols ? ` · ${r1(r.carb.vols, 1)} vol` : ""}</small></h2>
                <FermentLine steps={ferment} />
              </section>
            )}
            {verList && <section className="dp-rs-card"><h2 className="dp-rw-h"><span>Versions</span></h2>{verList}</section>}
          </aside>
        </div>
        </>
      ) : <>
      {tab === "mash" && <div className="dp-rs-full"><RecipeMash r={r} c={c} /></div>}
      {tab === "water" && <div className="dp-rs-full dp-rw">{waterCard}<RecipeWater r={r} c={c} ro={ro} apply={apply} part="flow" /></div>}
      {tab === "recipe" && <>
      <section className="dp-rs-card dp-rs-recap">
        {nums}
        {style && <div className={`dp-rs-fit${outLine.length ? " out" : ""}`}>{outLine.length ? `${style.name}: ${outLine.join(" and ")}` : `In range for ${style.name}`}</div>}
        <dl className="dp-rs-pr">
          <dt>Mash</dt><dd>{mashLine || "No mash steps"}</dd>
          {ferment.length > 0 && <><dt>Ferment</dt><dd>{ferment.map((x) => `${x.tempF}° ${x.days}d`).join(" → ")}</dd></>}
          {r.yeasts.length > 0 && <><dt>Yeast</dt><dd>{yeastLine}</dd></>}
          <dt>Water</dt><dd>{amt(c.mashWaterGal + c.spargeWaterGal, 1)} gal · pre-boil {amt(c.preBoilGal, 1)} at {sgFmt(c.preBoilGravity)}</dd>
        </dl>
      </section>
      {list}
      {foot}
      </>}
      </>}

      {waterEdit && (
        <div className={panelBg(wide)} onClick={(e) => { if (e.target === e.currentTarget) setWaterEdit(false); }}>
          <div className="dp-rs-sheet dp-rw-sheet" role="dialog" aria-label="Change the water">
            <div className="dp-rs-sheet-h"><span>Change the water</span><button type="button" className="dp-linkbtn" onClick={() => setWaterEdit(false)}>Done</button></div>
            <div className="dp-rs-turns"><RecipeWater r={r} c={c} ro={ro} apply={apply} part="edit" /></div>
          </div>
        </div>
      )}
      {verOpen && (
        <div className={panelBg(wide)} onClick={(e) => { if (e.target === e.currentTarget) setVerOpen(false); }}>
          <div className="dp-rs-sheet" role="dialog" aria-label="Versions">
            <div className="dp-rs-sheet-h"><span><Icon name="lock" /> Versions</span><button type="button" className="dp-linkbtn" onClick={() => setVerOpen(false)}>Done</button></div>
            <div className="dp-rs-turns">{verList}</div>
          </div>
        </div>
      )}

      {/* no Ask on the recipe (Nick, Dec 6 2026: "that's part of the workshop") */}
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

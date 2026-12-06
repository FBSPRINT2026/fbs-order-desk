"use client";
import { panelBg, useDock } from "./RecipeSheet";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { atSize, calcRecipe, cellsNeeded, fromPercents, r1, scaleRecipe, sgFmt } from "@/lib/draftpunk/calc";
import { normalize } from "@/lib/draftpunk/defaults";
import { applySubs, quickNums, shoppingList, shoppingText, subText, type BrewPlan, type ShelfItem, type Sub } from "@/lib/draftpunk/brewPlan";
import { versionsOf, type Version } from "@/lib/draftpunk/recipeStore";
import type { Equipment, Recipe } from "@/lib/draftpunk/types";
import SwapPicker from "./SwapPicker";

type PastBrew = { id: string; brewed_on: string; version_id: string | null; status: string; plan: BrewPlan };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (s: string, n: number) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
const nextDow = (dow: number) => { const d = new Date(); d.setDate(d.getDate() + (((dow - d.getDay() + 7) % 7) || 7)); return iso(d); };
const dayName = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const wkday = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" });

type Opt<T extends string> = { v: T; label: string; note?: string };
function Rows<T extends string>({ name, value, opts, onPick }: { name: string; value: T; opts: Opt<T>[]; onPick: (v: T) => void }) {
  return (
    <div className="dp-ep-rad dp-bi2-rad" role="radiogroup" aria-label={name}>
      {opts.map((o) => (
        <label key={o.v} className={value === o.v ? "on" : ""}><input type="radio" name={name} checked={value === o.v} onChange={() => onPick(o.v)} /><span><b>{o.label}</b></span>{o.note && <small>{o.note}</small>}</label>
      ))}
    </div>
  );
}

/**
 * Brew it (Nick, Nov 24 2026; Dec 6 2026, option A: radio rows in a panel beside the recipe, "a check, like inventory,
 * have it all, or plan to go get it… a shopping list… or just brew with what I have… what day… a yeast starter or buy
 * more yeast… collect water the previous day, or I've already collected water"). When, which version and size, the
 * shelf (have it all / go get it, with the shopping list / brew with what I have, with the swaps), the yeast, the water,
 * then the days before brew day. Saved as a planned brew, "v1 · Brew 2": the recipe never changes; swaps stay on the
 * brew. Brewing today opens the brew log. Every way to start a brew opens this.
 */
export default function BrewIt({ recipeId, userId, r, equip, shelf, gal0, when0, onClose, wide }: { recipeId: string; userId: string; r: Recipe; equip: { e: Equipment }[]; shelf: ShelfItem[]; gal0?: number; when0?: string; onClose: () => void; wide?: boolean }) {
  useDock(!!wide);
  const router = useRouter();
  const sys = equip.find((q) => q.e.name === r.equipment.name && q.e.sizes?.length) || equip.find((q) => q.e.sizes?.length);
  const today = iso(new Date());
  const [when, setWhen] = useState(when0 && when0 >= today ? when0 : today);
  const [gal, setGal] = useState(gal0 ?? r.equipment.batchGal);
  const [vers, setVers] = useState<Version[]>([]);
  const [past, setPast] = useState<PastBrew[]>([]);
  const [base, setBase] = useState("");
  const [subs, setSubs] = useState<Sub[]>([]);
  const [ing, setIng] = useState<"all" | "shop" | "use">("shop");
  const [yeast, setYeast] = useState<"starter" | "buy" | "asis">(r.starter?.liters ? "starter" : "asis");
  const [water, setWater] = useState<"collect" | "have">("collect");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      const [vs, { data: bs }] = await Promise.all([versionsOf(recipeId), createClient().from("dp_brews").select("id, brewed_on, version_id, status, plan").eq("recipe_id", recipeId).order("brewed_on")]);
      setVers(vs); setPast((bs || []) as PastBrew[]);
      setBase(vs.length ? vs[vs.length - 1].id : "draft");
    })();
  }, [recipeId]);

  const picked = vers.find((v) => v.id === base);
  const scaled = useMemo(() => {
    const src = !picked ? r : normalize(picked.data);
    if (!sys) return src;
    if (src.equipment.name === sys.e.name && Math.abs(src.equipment.batchGal - gal) < 0.05) return src;
    return scaleRecipe(src, atSize(sys.e, gal));
  }, [picked, r, sys, gal]);
  const final = useMemo(() => fromPercents(applySubs(scaled, ing === "use" ? subs : [], shelf)), [scaled, subs, ing, shelf]);
  const n0 = useMemo(() => quickNums(scaled), [scaled]), n1 = useMemo(() => quickNums(final), [final]);
  const shop = useMemo(() => shoppingList(final, shelf), [final, shelf]);
  const short = shop.filter((l) => l.buy > 0);
  // nothing short: "have it all" is the answer, whatever was picked
  const ingNow = short.length ? ing : "all";
  const sizeLabel = sys?.e.sizes?.find((s) => Math.abs(s.batchGal - gal) < 0.05)?.label || `${r1(gal, 2)} gal`;
  const nth = past.filter((b) => (picked ? b.version_id === picked.id : !b.version_id)).length + 1;
  const label = `${picked ? `v${picked.num}` : "Draft"} · Brew ${nth}`;

  // yeast: cells for this beer, what a pack gives, how many packs to pitch dry
  const y0 = final.yeasts[0];
  const lager = y0?.kind === "lager";
  const needB = r1(cellsNeeded(n1.og, final.equipment.batchGal, lager), 0);
  const perPack = y0?.cells || (y0?.form === "dry" ? 200 : 100);
  const packs = Math.max(1, Math.ceil(needB / perPack));
  const haveYeast = y0 ? shelf.filter((i) => i.kind === "yeast" && i.name.toLowerCase() === y0.name.toLowerCase()).reduce((a, i) => a + (Number(i.in_stock) || 0), 0) : 0;
  const starterOn = addDays(when, -2);
  const waterGal = r1(quickWater(final), 1);

  // the days before brew day
  const plan: { day: string; what: string[] }[] = [];
  const add = (day: string, what: string) => { const d = day < today ? today : day; const x = plan.find((p) => p.day === d); if (x) x.what.push(what); else plan.push({ day: d, what: [what] }); };
  if (yeast === "starter" && y0) { add(starterOn, `make the starter (${r.starter?.liters || 1.5} L)`); if (when > today) add(addDays(when, -1), "cold crash the starter tonight"); }
  if (ingNow === "shop" && short.length) add(when > today ? addDays(when, -1) : today, `shopping list (${short.length})`);
  if (yeast === "buy" && packs > haveYeast) add(when > today ? addDays(when, -1) : today, `buy ${packs - haveYeast} pack${packs - haveYeast === 1 ? "" : "s"} of ${y0?.code || y0?.name}`);
  if (water === "collect") add(when > today ? addDays(when, -1) : today, `collect ${waterGal} gal of water, weigh the salts`);
  add(when, "brew day");
  plan.sort((a, b) => a.day.localeCompare(b.day));

  const go = async () => {
    setBusy(true); setMsg("");
    const usedSubs = ingNow === "use" ? subs : [];
    const p: BrewPlan & { prep?: unknown } = { label, versionNum: picked?.num, sizeLabel, subs: usedSubs, base: { ...scaled, name: r.name },
      prep: { ingredients: ingNow, yeast, water, packs: yeast === "buy" ? packs : undefined, days: plan } };
    const now = when <= today;
    const { data, error } = await createClient().from("dp_brews").insert({ owner_id: userId, recipe_id: recipeId, version_id: picked?.id || null, brewed_on: now ? today : when, status: now ? "brewed" : "planned", plan: p, recipe_snapshot: { ...final, name: r.name }, measured: {}, notes: "" }).select("id").single();
    setBusy(false);
    if (error || !data) { setMsg(error?.message || "Couldn't save the brew"); return; }
    router.push(`/draftpunk/brews/${data.id}`);
  };
  const share = async (how: "copy" | "send") => {
    const text = shoppingText(r.name, dayName(when), shop);
    if (how === "send") { try { if (navigator.share) { await navigator.share({ title: `${r.name} shopping list`, text }); return; } } catch { return; } }
    try { await navigator.clipboard.writeText(text); setMsg("Shopping list copied"); } catch { setMsg(text); }
  };

  const sat = nextDow(6), tom = addDays(today, 1);
  const dayOpts: Opt<string>[] = [{ v: today, label: "Today" }, { v: tom, label: "Tomorrow" }, ...(sat !== tom ? [{ v: sat, label: wkday(sat), note: dayName(sat) }] : [])];
  const picking = !dayOpts.some((o) => o.v === when);

  return (
    <div className={panelBg(!!wide)} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dp-rs-sheet dp-ep dp-bi2" role="dialog" aria-label="Brew it">
        <div className="dp-ep-h"><b>Brew it</b><button type="button" className="dp-linkbtn" onClick={onClose}>Close</button></div>
        <div className="dp-ep-body">
          <p className="dp-bi2-sub">{r.name} · {sizeLabel} · this will be <b>{label}</b></p>

          <h3 className="dp-rw-h"><span>When</span><small>{dayName(when)}</small></h3>
          <div className="dp-ep-rad dp-bi2-rad" role="radiogroup" aria-label="When">
            {dayOpts.map((o) => <label key={o.v} className={when === o.v ? "on" : ""}><input type="radio" name="bi-when" checked={when === o.v} onChange={() => setWhen(o.v)} /><span><b>{o.label}</b></span>{o.note && <small>{o.note}</small>}</label>)}
            <label className={picking ? "on" : ""}><input type="radio" name="bi-when" checked={picking} onChange={() => setWhen(addDays(today, 2))} /><span><b>Pick a day</b></span>
              <input type="date" className="dp-bi2-date" value={when} min={today} onChange={(e) => setWhen(e.target.value || today)} aria-label="Brew day" /></label>
          </div>

          {(vers.length > 1 || (sys?.e.sizes?.length || 0) > 1) && <>
            <h3 className="dp-rw-h"><span>Which</span><small>{sizeLabel}</small></h3>
            {vers.length > 1 && <Rows name="bi-ver" value={base} onPick={setBase} opts={[...vers].reverse().map((v, i) => ({ v: v.id, label: `v${v.num}${i === 0 ? " · current" : ""}`, note: v.note }))} />}
            {sys?.e.sizes && <div className="dp-rs-seg" style={{ gridTemplateColumns: `repeat(${sys.e.sizes.length},minmax(0,1fr))`, marginTop: 8 }}>
              {sys.e.sizes.map((s) => <button key={s.label} type="button" className={Math.abs(gal - s.batchGal) < 0.05 ? "on" : ""} onClick={() => setGal(s.batchGal)}>{s.label}</button>)}
            </div>}
          </>}

          <h3 className="dp-rw-h"><span>Ingredients</span><small>{short.length ? `${short.length} short` : "all on the shelf"}</small></h3>
          {short.length ? <>
            <Rows name="bi-ing" value={ing} onPick={setIng} opts={[{ v: "all", label: "I have it all", note: "the shelf is off" }, { v: "shop", label: "Go get what's short", note: "shopping list" }, { v: "use", label: "Brew with what I have", note: "swaps" }]} />
            {ing === "shop" && <div className="dp-bi2-list">
              <div className="dp-bi2-lh"><b>Shopping list</b><span><button type="button" className="dp-linkbtn" onClick={() => share("copy")}>Copy</button> · <button type="button" className="dp-linkbtn" onClick={() => share("send")}>Text it</button></span></div>
              {short.map((l) => <div key={l.kind + l.name}>{l.name} · {r1(l.buy, 2)} {l.unit}{l.have > 0 ? <span className="dp-dim"> (have {r1(l.have, 2)})</span> : null}</div>)}
            </div>}
            {ing === "use" && <div className="dp-bi2-list">
              <SwapPicker r={scaled} subs={subs} shelf={shelf} onChange={setSubs} />
              {subs.length > 0 && <div className="dp-dim" style={{ marginTop: 6 }}>{subs.map(subText).join("; ")} · OG {sgFmt(n0.og)} → {sgFmt(n1.og)} · IBU {r1(n0.ibu, 0)} → {r1(n1.ibu, 0)}</div>}
            </div>}
          </> : <p className="dp-rw-note">Everything this brew needs is on the shelf.</p>}

          {y0 && <>
            <h3 className="dp-rw-h"><span>Yeast · {[y0.code, y0.name].filter(Boolean).join(" ")}</span><small>needs {needB}B cells</small></h3>
            <Rows name="bi-yeast" value={yeast} onPick={setYeast} opts={[
              { v: "starter", label: `Make a starter${r.starter?.liters ? ` · ${r.starter.liters} L` : ""}`, note: dayName(starterOn < today ? today : starterOn) },
              { v: "buy", label: `Pitch ${packs} pack${packs === 1 ? "" : "s"}`, note: haveYeast >= packs ? `have ${haveYeast}` : `buy ${packs - haveYeast}` },
              { v: "asis", label: "Use what I have", note: haveYeast ? `${haveYeast} on the shelf` : undefined },
            ]} />
          </>}

          <h3 className="dp-rw-h"><span>Water</span><small>{waterGal} gal</small></h3>
          <Rows name="bi-water" value={water} onPick={setWater} opts={[{ v: "collect", label: when > today ? "Collect it the day before" : "Collect it today", note: when > today ? dayName(addDays(when, -1)) : undefined }, { v: "have", label: "Already have it" }]} />

          <h3 className="dp-rw-h"><span>The plan</span></h3>
          <div className="dp-bi2-plan">{plan.map((p) => <div key={p.day}><b>{p.day === today ? "Today" : dayName(p.day)}</b> · {p.what.join(" · ")}</div>)}</div>
          {msg && <p className="dp-rw-note" style={{ whiteSpace: "pre-wrap" }}>{msg}</p>}
        </div>
        <div className="dp-ep-foot">
          <span>{when <= today ? "Opens the brew log" : "Goes on the brew day plan"}</span>
          <button type="button" className="dp-btn dp-go" disabled={busy || !base} onClick={go}>{busy ? "Saving…" : when <= today ? `Brew ${label} today` : `Plan it for ${wkday(when)}`}</button>
        </div>
      </div>
    </div>
  );
}

/** all the water this brew heats (mash and sparge), as the recipe page shows it */
function quickWater(r: Recipe) { const c = calcRecipe(r); return c.mashWaterGal + c.spargeWaterGal; }

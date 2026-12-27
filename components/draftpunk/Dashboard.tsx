"use client";
import FermTasks from "./FermTasks";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startBrewDay, todayLocal } from "@/lib/draftpunk/brewDayState";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { calcRecipe, sgFmt } from "@/lib/draftpunk/calc";
import { normalize } from "@/lib/draftpunk/defaults";
import { fermentingNow } from "@/lib/draftpunk/fermenting";
import { groupShelf } from "@/lib/draftpunk/shelfGroups";
import { chambersSvg, chamberCardSvg, fermenterOf, vesselArt, type ChamberCard, type Vessel } from "@/lib/draftpunk/fermArt";
import { useWide } from "@/components/draftpunk/RecipeSheet";
import { readAll } from "@/lib/readAll";
import type { Recipe } from "@/lib/draftpunk/types";
import { setChamberTemp } from "@/app/draftpunk/actions";

/**
 * The DraftPunk dashboard (Nick, Dec 3 2026, approved from mockups): the next brew day across the top (or, with none
 * planned, the assistant's ideas taking turns); the chambers down the left, each drawn with its fermenter filled in the
 * beer's color and a ring of its fermentation steps (an empty one folds to a row with its temperature); on the right
 * what's on tap, the inventory (Grains / Hops / Yeast) and competitions coming up.
 */
type Ch = { id: string; name: string; kind: string; vessel: Vessel; sort: number; device_id: string | null };
type Brew = { id: string; recipe_id: string | null; brewed_on: string; status: string; plan: { label?: string } | null; recipe_snapshot: Recipe; measured: { day?: { startedAt?: string; finishedAt?: string }; og?: number; fg?: number; chamberId?: string; vessel?: Vessel; intoFermGal?: number; autopilot?: { on: boolean; stage: number; stageStart?: string } } };
type Keg = { id: string; beer: string; color: string; size_gal: number; left_gal: number; status: string };
type Ing = { id: string; kind: string; name: string; in_stock: number | null; data: Record<string, unknown> };
type Entry = { id: string; competition: string; held_on: string | null; entry_name: string };
type Old = { id: string; name: string; brewed_on: string | null; calc: { color?: string } | null };
type Aw = { id: string; title: string; year: number | null; place: string; image: string; major: boolean | null };
/** one beer however its versions are named: "Cankles II", "Cankles (BBO 2025)", "AMAMBER 3.0" and "Amamber v2" are the same beer */
export const beerFamily = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
  .replace(/(\s*\(.*?\)|\s+(v\s?\d+(\.\d+)?|\d+(\.\d+)?|i{2,3}|iv|rebirth|#\d+))+$/, "").trim();
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
const day0 = (iso: string) => new Date(iso + "T12:00:00").getTime();
const daysSince = (iso: string) => Math.floor((Date.now() - day0(iso)) / 86400000);
const fmtDay = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const UNIT: Record<string, string> = { fermentable: "lb", hop: "oz", yeast: "pk", misc: "" };
/**
 * Low is about what you brew, not a fixed weight (Nick, Dec 3 2026: every specialty malt said "low"): an item is low
 * when all its lots together are less than one batch of the recipe that uses the most of it; something no recipe uses
 * is never low. The bar shows how many batches' worth is on the shelf (full at three).
 */
const lc = (s: string) => s.trim().toLowerCase();
function batchNeeds(recipes: { data?: Partial<Recipe> }[]) {
  const need = new Map<string, number>();
  const add = (kind: string, name: string | undefined, amt: number | undefined) => {
    if (!name || !amt) return;
    const k = `${kind}|${lc(name)}`;
    need.set(k, Math.max(need.get(k) || 0, amt));
  };
  for (const r of recipes) {
    const per = new Map<string, number>();
    const sum = (kind: string, name?: string, amt?: number) => { if (name && amt) per.set(`${kind}|${lc(name)}`, (per.get(`${kind}|${lc(name)}`) || 0) + amt); };
    (r.data?.ferms || []).forEach((f) => sum("fermentable", f.name, Number(f.lb)));
    (r.data?.hops || []).forEach((h) => sum("hop", h.name, Number(h.oz)));
    (r.data?.yeasts || []).forEach((y) => sum("yeast", y.name, Math.max(1, Number(y.packs) || 1)));
    per.forEach((v, k) => { const [kind, ...n] = k.split("|"); add(kind, n.join("|"), v); });
  }
  return need;
}

/**
 * The same dashboard, chambers only (Nick, Dec 6 2026: "when you click fermenting, it should have the visual of those
 * cards that's on the dashboard"): the Fermenting page is this with only="chambers".
 */
export default function Dashboard({ userId, name, only }: { userId: string; name: string; only?: "chambers" }) {
  const [ch, setCh] = useState<Ch[] | null>(null);
  const [reads, setReads] = useState<{ chamber_id: string; temp_f: number | null; set_f: number | null }[]>([]);
  const [brews, setBrews] = useState<Brew[]>([]);
  const [kegged, setKegged] = useState<string[]>([]);
  const [tilts, setTilts] = useState<{ brew_id: string; sg: number | null }[]>([]);
  const [kegs, setKegs] = useState<Keg[]>([]);
  const [ings, setIngs] = useState<Ing[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [recipes, setRecipes] = useState<{ id: string; name: string; data?: Partial<Recipe> }[]>([]);
  const [tab, setTab] = useState<"fermentable" | "hop" | "yeast" | "misc">("fermentable");
  const [ii, setIi] = useState(0);
  const [medals, setMedals] = useState(0);
  const [old, setOld] = useState<Old[]>([]);
  const [aw, setAw] = useState<Aw[]>([]);
  const wide = useWide();
  const [edit, setEdit] = useState<number | null>(null);

  useEffect(() => {
    const load = async () => {
      const sb = createClient();
      const today = new Date().toISOString().slice(0, 10);
      const [c, r, b, k, i, e, rc] = await Promise.all([
        sb.from("dp_chambers").select("id, name, kind, vessel, sort, device_id").eq("owner_id", userId).order("sort").order("name"),
        sb.from("dp_readings").select("chamber_id, temp_f, set_f, read_at").eq("owner_id", userId).eq("source", "inkbird").gte("read_at", new Date(Date.now() - 6 * 3600000).toISOString()).order("read_at", { ascending: false }).limit(300),
        sb.from("dp_brews").select("id, recipe_id, brewed_on, status, plan, recipe_snapshot, measured").eq("owner_id", userId).order("brewed_on", { ascending: false }).limit(400),
        sb.from("dp_kegs").select("id, beer, color, size_gal, left_gal, status, brew_id").eq("owner_id", userId).order("slot"),
        sb.from("dp_ingredients").select("id, kind, name, in_stock, data").eq("owner_id", userId).in("kind", ["fermentable", "hop", "yeast", "misc"]).gt("in_stock", 0).order("name"),
        sb.from("dp_entries").select("id, competition, held_on, entry_name").eq("owner_id", userId).gte("held_on", today).order("held_on").limit(4),
        sb.from("dp_recipes").select("id, name, data").eq("owner_id", userId).order("updated_at", { ascending: false }).limit(200),
      ]);
      sb.from("dp_entries").select("id", { count: "exact", head: true }).eq("owner_id", userId).in("place", ["gold", "silver", "bronze", "bos", "ninkasi"]).then(({ count }) => setMedals(count || 0));
      // every brew in BeerSmith counts toward Brewed most (Nick, Dec 6 2026), and the trophy case gives the awards overview
      readAll<Old>((a, z) => sb.from("dp_archive").select("id, name, brewed_on, calc").eq("owner_id", userId).order("id").range(a, z)).then(setOld, () => setOld([]));
      sb.from("dp_awards").select("id, title, year, place, image, major").order("year").then(({ data }) => setAw((data || []) as Aw[]));
      setCh((c.data || []) as Ch[]); setReads((r.data || []) as typeof reads); setBrews((b.data || []) as Brew[]);
      setKegs(((k.data || []) as (Keg & { status?: string })[]).filter((x) => x.status === "serving")); setKegged(((k.data || []) as { brew_id: string | null }[]).map((x) => x.brew_id).filter(Boolean) as string[]); setIngs((i.data || []) as Ing[]); setEntries((e.data || []) as Entry[]); setRecipes((rc.data || []) as { id: string; name: string; data?: Partial<Recipe> }[]);
      const live = fermentingNow(((b.data || []) as Brew[]).map((x) => ({ ...x, ferment: x.recipe_snapshot?.ferment })), ((k.data || []) as { brew_id: string | null }[]).map((x) => x.brew_id)).map((x) => x.id);
      if (live.length) {
        const { data: t } = await sb.from("dp_readings").select("brew_id, sg, read_at").in("brew_id", live).eq("source", "tilt").gte("read_at", new Date(Date.now() - 2 * 86400000).toISOString()).order("read_at", { ascending: false }).limit(400);
        setTilts((t || []) as typeof tilts);
      }
    };
    load(); const t = setInterval(load, 60000); return () => clearInterval(t);
  }, [userId]);

  const planned = useMemo(() => brews.filter((b) => b.status === "planned" && daysSince(b.brewed_on) <= 0).sort((a, b) => a.brewed_on.localeCompare(b.brewed_on))[0], [brews]);
  const live = useMemo(() => { const ids = new Set(fermentingNow(brews.map((b) => ({ ...b, ferment: b.recipe_snapshot?.ferment })), kegged).map((x) => x.id)); return brews.filter((b) => ids.has(b.id)); }, [brews, kegged]);

  // the keezer is served from, not fermented in: it shows on the On tap card (kind "keezer")
  // chambers with beer in them first (as drawn cards), the empty ones folded up under them; each group keeps its own order
  const ferm = useMemo(() => {
    const all = (ch || []).filter((c) => c.kind !== "keezer" && c.kind !== "sensor");
    const used = (c: { id: string }) => live.some((x) => x.measured?.chamberId === c.id);
    return [...all.filter(used), ...all.filter((c) => !used(c))];
  }, [ch, live]);
  const keezer = (ch || []).find((c) => c.kind === "keezer");
  const kRead = keezer ? reads.find((r) => r.chamber_id === keezer.id) : undefined;
  // plain thermometers (kind "sensor"): just their reading, beside the keezer
  const sensors = (ch || []).filter((c) => c.kind === "sensor").map((c) => ({ c, rd: reads.find((r) => r.chamber_id === c.id) }));
  const cards: ChamberCard[] = useMemo(() => ferm.map((c) => {
    const rd = reads.find((r) => r.chamber_id === c.id);
    const base: ChamberCard = { name: c.name, temp: rd?.temp_f != null ? Number(rd.temp_f) : null, set: rd?.set_f != null ? Number(rd.set_f) : null, vessel: c.vessel || "fermzilla" };
    const b = live.find((x) => x.measured?.chamberId === c.id);
    if (!b) return base;
    const steps = (b.recipe_snapshot?.ferment || []).filter((s) => s && s.name);
    const day = daysSince(b.brewed_on) + 1;
    let stage = 0, acc = 0;
    if (b.measured?.autopilot?.on) stage = Math.min(steps.length - 1, Math.max(0, b.measured.autopilot.stage));
    else for (let i = 0; i < steps.length; i++) { acc += steps[i].days || 0; if (day <= acc || i === steps.length - 1) { stage = i; break; } }
    const upto = steps.slice(0, stage + 1).reduce((a, s) => a + (s.days || 0), 0);
    const of = steps.reduce((a, s) => a + (s.days || 0), 0) || day;
    const cur = steps[stage], nxt = steps[stage + 1];
    let color = "#F6C343"; try { color = calcRecipe(normalize(b.recipe_snapshot)).color; } catch { /* old snapshot */ }
    const sg = tilts.find((t) => t.brew_id === b.id)?.sg;
    const og = b.measured?.og, fg = b.measured?.fg || (() => { try { return calcRecipe(normalize(b.recipe_snapshot)).fg; } catch { return undefined; } })();
    const pct = sg != null && og && fg && og > fg ? Math.round(Math.max(0, Math.min(1, (og - Number(sg)) / (og - fg))) * 100) : null;
    const left = Math.max(0, upto - day + 1);
    const cold = /crash|cold|lager|condition/i.test(cur?.name || "");
    const fv = fermenterOf(b.recipe_snapshot?.equipment, b.measured?.vessel, b.measured?.intoFermGal);
    return { ...base, vessel: fv.vessel || base.vessel, scale: fv.scale, beer: {
      name: b.recipe_snapshot?.name || "Brew", color, day, of, steps: steps.length ? steps.map((s) => s.name) : ["Fermenting"], stage,
      now: cur?.name || "Fermenting", nowSub: sg != null ? `${sgFmt(Number(sg))}${pct != null ? ` · ${pct}% to FG` : ""}` : cur ? `Holding ${cur.tempF}°` : "",
      next: nxt?.name || "Package it", nextSub: nxt ? `${nxt.tempF}° · ${left <= 0 ? "today" : left === 1 ? "tomorrow" : `in ${left} days`}` : left > 0 ? `in ${left} days` : "when it's ready",
      level: fv.level ?? 0.72, busy: !cold && day <= 7,
    } };
  }), [ferm, reads, live, tilts]);

  // the banner's ideas when nothing is planned: empty chambers, a keg running low, a recipe not brewed in a while
  const router = useRouter();
  const [going, setGoing] = useState(false);
  const today = useMemo(() => { const td = todayLocal(); return brews.find((b) => !b.measured?.day?.startedAt && !b.measured?.day?.finishedAt && (b.status === "planned" ? b.brewed_on <= td : b.brewed_on === td)); }, [brews]);
  const brewing = useMemo(() => brews.find((b) => b.measured?.day?.startedAt && !b.measured?.day?.finishedAt && daysSince(b.brewed_on) <= 2), [brews]);
  const todayCalc = useMemo(() => { if (!today) return null; try { return calcRecipe(normalize(today.recipe_snapshot)); } catch { return null; } }, [today]);
  const ideas = useMemo(() => {
    const out: { text: string; btn: string; href: string }[] = [];
    const empty = cards.filter((c) => !c.beer).map((c) => c.name);
    const names = empty.length === cards.length && empty.length > 2 ? `All ${empty.length} chambers` : empty.length > 1 ? `${empty.slice(0, -1).join(", ")} and ${empty[empty.length - 1]}` : empty[0];
    if (empty.length) out.push({ text: `${names} ${empty.length > 1 ? "are" : "is"} empty.`, btn: "Get something started", href: "/draftpunk?tab=mine" });
    for (const k of kegs) { const p = k.size_gal ? k.left_gal / k.size_gal : 1; if (p < 0.3) out.push({ text: `${k.beer || "A keg"} is down to ${Math.round(p * 100)}% on tap. Brew it again?`, btn: `Plan ${k.beer || "a brew"}`, href: "/draftpunk?tab=mine" }); }
    const last = new Map<string, string>(); for (const b of brews) if (b.recipe_id && b.status !== "planned" && !last.has(b.recipe_id)) last.set(b.recipe_id, b.brewed_on);
    const stale = recipes.filter((r) => last.has(r.id) && daysSince(last.get(r.id)!) > 180).sort((a, b) => last.get(a.id)!.localeCompare(last.get(b.id)!))[0];
    if (stale) out.push({ text: `${stale.name} hasn't been brewed in ${Math.round(daysSince(last.get(stale.id)!) / 30)} months.`, btn: `Plan ${stale.name}`, href: `/draftpunk/r/${stale.id}` });
    if (!out.length) out.push({ text: "Pick a recipe and press Brew it to plan your next brew day.", btn: "Get something started", href: "/draftpunk?tab=mine" });
    return out;
  }, [cards, kegs, brews, recipes]);
  useEffect(() => { if (ideas.length < 2) return; const t = setInterval(() => setIi((n) => (n + 1) % ideas.length), 5000); return () => clearInterval(t); }, [ideas.length]);
  const idea = ideas[ii % ideas.length];

  const list = ings.filter((i) => i.kind === tab).sort((a, b) => a.name.localeCompare(b.name) || (Number(a.data?.year) || 9999) - (Number(b.data?.year) || 9999));
  const hello = new Date().getHours() < 12 ? "Morning" : new Date().getHours() < 17 ? "Afternoon" : "Evening";

  const chamberBlock = (<>
    <div className="dp-chl">
          {ch && !ch.length && <section className="dp-card"><p className="dp-dim" style={{ margin: 0 }}>Add your chambers on <Link href="/draftpunk/equipment">Equipment</Link> and they show up here.</p></section>}
    {/* a chamber with beer in it is its drawn card; an empty one is a short row with its temperature */}
    {cards.map((c, i) => c.beer
      ? <div key={i} className="dp-dash-ch" onClick={(e) => { if ((e.target as Element).closest("[data-set]") && ferm[i]?.device_id) setEdit(i); }} dangerouslySetInnerHTML={{ __html: chambersSvg([c]) }} />
      : <div key={i} className="dp-dash-empty">
          <b>{c.name}</b><span className="dp-dash-e-st">Empty</span>
          <span className="dp-dash-e-t">{c.temp != null ? `${c.temp.toFixed(1)}°` : "—"}</span>
          <span className="dp-dash-e-set">{c.set != null ? (ferm[i]?.device_id ? <button className="dp-dash-setb" onClick={() => setEdit(i)}>Set {Math.round(c.set)}°</button> : `Set ${Math.round(c.set)}°`) : c.temp == null ? <Link href="/draftpunk/equipment">Link Inkbird</Link> : "Off"}</span>
        </div>)}
    </div>
  </>);
  const setTempNode = (<>
      {edit != null && (edit === -1 ? keezer : ferm[edit]) && <SetTemp chamber={(edit === -1 ? keezer : ferm[edit])!} card={edit === -1 ? { name: keezer!.name, vessel: "fermzilla", temp: kRead?.temp_f != null ? Number(kRead.temp_f) : null, set: kRead?.set_f != null ? Number(kRead.set_f) : null } : cards[edit]} brew={edit === -1 ? undefined : live.find((x) => x.measured?.chamberId === ferm[edit].id)} onClose={() => setEdit(null)}
        onDone={(set, temp) => { const c = (edit === -1 ? keezer : ferm[edit])!; setReads((r) => [{ chamber_id: c.id, temp_f: temp ?? null, set_f: set ?? null }, ...r]); setEdit(null); }} />}
  </>);
  if (only === "chambers") return (
    <div className="dp-dash dp-ferm">
      {setTempNode}
      <h1 className="dp-h1">Fermenting</h1>
      {ch && !ch.length && <section className="dp-card"><p className="dp-dim" style={{ margin: 0 }}>Add your chambers on <Link href="/draftpunk/equipment">Equipment</Link> and they show up here.</p></section>}
      {/* every chamber the same size, two to a row (Nick, Dec 6 2026); one to a row on a phone */}
      <div className="dp-ferm-g">{cards.map((c, i) => <div key={i} onClick={(e) => { if ((e.target as Element).closest("[data-set]") && ferm[i]?.device_id) setEdit(i); }} dangerouslySetInnerHTML={{ __html: chamberCardSvg(c) }} />)}</div>
      {!!live.length && <div className="dp-ferm-list">{live.map((b) => <Link key={b.id} className="dp-card dp-bcard" href={`/draftpunk/brews/${b.id}`}><div><h3>{b.recipe_snapshot?.name || "Brew"}{b.plan?.label ? <span className="dp-dim"> · {b.plan.label}</span> : null}</h3><div className="dp-dim" style={{ fontSize: 13 }}>Brewed {fmtDay(b.brewed_on)}{b.measured?.og ? ` · OG ${b.measured.og.toFixed(3)}` : ""}</div></div></Link>)}</div>}
    </div>
  );
  // the computer's dashboard (Nick, Dec 6 2026, option B3): the beers you brew most, the inventory, what's coming up
  // and your medals in the middle; the chambers as a short list, on tap and competitions on the right
  const most = (() => {
    const m = new Map<string, { href: string | null; name: string; n: number; color: string; last: string }>();
    const add = (name: string, on: string, color: string, href: string | null) => {
      const k = beerFamily(name);
      if (!k || /^untitled/.test(k)) return;
      const cur = m.get(k);
      if (!cur) { m.set(k, { href, name: titleCase(k), n: 1, color, last: on }); return; }
      cur.n++;
      if (on > cur.last) Object.assign(cur, { last: on, color, href: href || cur.href });
    };
    for (const o of old) add(o.name, o.brewed_on || "", o.calc?.color || "#E8A33A", `/draftpunk/archive/${o.id}`);
    for (const b of brews) {
      if (b.status === "planned") continue;
      let color = "#E8A33A"; try { color = calcRecipe(normalize(b.recipe_snapshot)).color; } catch { /* old snapshot */ }
      add(b.recipe_snapshot?.name || "", b.brewed_on, color, b.recipe_id ? `/draftpunk/r/${b.recipe_id}` : null);
    }
    return [...m.values()].sort((x, y) => y.n - x.n || y.last.localeCompare(x.last)).slice(0, 5);
  })();
  const brewCount = old.length + brews.filter((b) => b.status !== "planned").length;
  // the awards at a glance, worked out from the trophy case's titles like the case itself: the Ninkasi, each other major
  // award with how many times and which years, each competition's steins, and each competition's medals counted
  const glance = (() => {
    const medalOf = (a: Aw) => /^(gold|silver|bronze)\s\u00b7\s/i.exec(a.title)?.[1].toLowerCase();
    const top = aw.find((a) => a.place === "ninkasi");
    const big = new Map<string, number[]>(), shelves = new Map<string, number[]>(), med = new Map<string, Record<string, number>>();
    for (const a of aw) {
      if (a === top) continue;
      const m = medalOf(a), stein = /^(.+?) stein \u00b7 /i.exec(a.title)?.[1];
      if (m) { const k = a.title.split(" \u00b7 ").slice(1).join(" \u00b7 "); const r = med.get(k) || { gold: 0, silver: 0, bronze: 0 }; r[m]++; med.set(k, r); }
      else if (stein) shelves.set(stein, [...(shelves.get(stein) || []), a.year || 0]);
      else if (a.major) big.set(a.title, [...(big.get(a.title) || []), a.year || 0]);
    }
    return { top, big: [...big].sort((x, y) => y[1].length - x[1].length), shelves: [...shelves], med: [...med] };
  })();
  const coming = (() => {
    const out: { at: string; text: string; href?: string }[] = [];
    const today = new Date().toISOString().slice(0, 10), till = new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10);
    const add = (at: string, text: string, href?: string) => { if (at >= today && at <= till) out.push({ at, text, href }); };
    for (const b of brews) if (b.status === "planned") add(b.brewed_on, `Brew ${b.recipe_snapshot?.name || "a beer"}${b.plan?.label ? ` ${b.plan.label}` : ""}`, `/draftpunk/brews/${b.id}`);
    for (const b of live) {
      const steps = (b.recipe_snapshot?.ferment || []).filter((x) => x && x.name);
      // with the autopilot on, the steps run from where it really is (a step moved early or late, Nick, Dec 8 2026:
      // Free rise started on day 2 and Coming up still said Dec 10); otherwise the plan from brew day
      const ap = b.measured?.autopilot, from = ap?.on && ap.stageStart ? Math.min(steps.length - 1, Math.max(0, ap.stage)) : 0;
      let acc = 0;
      const base = ap?.on && ap.stageStart ? new Date(ap.stageStart).getTime() : day0(b.brewed_on);
      const at = (d: number) => { const t = new Date(base + d * 86400000); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
      steps.forEach((st, i) => { if (i < from) return; acc += st.days || 0; add(at(acc), i < steps.length - 1 ? `${b.recipe_snapshot?.name}: ${steps[i + 1].name} at ${steps[i + 1].tempF}°` : `Package ${b.recipe_snapshot?.name}`, `/draftpunk/brews/${b.id}`); });
    }
    for (const e of entries) if (e.held_on) add(e.held_on, `${e.competition || "Competition"}${e.entry_name ? ` · ${e.entry_name}` : ""}`, "/draftpunk/competitions");
    return out.sort((a, b) => a.at.localeCompare(b.at)).slice(0, 6);
  })();
  const when = (iso: string) => { const d = -daysSince(iso); return d === 0 ? "Today" : d === 1 ? "Tomorrow" : new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
  const tapCard = (
    <section className="dp-card dp-dash-c">
      <div className="dp-dash-h">On tap<span>{kegs.length} pouring</span></div>
      {keezer && <div className="dp-dash-kz"><span>{keezer.name}</span><b>{kRead?.temp_f != null ? `${Number(kRead.temp_f).toFixed(1)}°` : "—"}</b>{kRead?.set_f != null && (keezer.device_id ? <button className="dp-dash-setb" onClick={() => setEdit(-1)}>Set {Math.round(Number(kRead.set_f))}° ✎</button> : <span>Set {Math.round(Number(kRead.set_f))}°</span>)}</div>}
      {sensors.map(({ c, rd }) => <div key={c.id} className="dp-dash-kz"><span>{c.name}</span><b>{rd?.temp_f != null ? `${Number(rd.temp_f).toFixed(1)}°` : "—"}</b></div>)}
      {!kegs.length && <p className="dp-dim" style={{ margin: 0 }}>Nothing on tap. <Link href="/draftpunk/equipment">Put a keg on</Link></p>}
      {kegs.map((k) => { const p = k.size_gal ? Math.max(0, Math.min(1, k.left_gal / k.size_gal)) : 0; return (
        <div key={k.id} className="dp-dash-tap"><span className={`dp-dash-keg${Number(k.size_gal) < 4 ? " half" : ""}`}><i style={{ top: `${(1 - p) * 100}%`, background: k.color || "#e58500" }} /></span>
          <div><b>{k.beer || "Keg"}</b><div className="dp-dim">{Math.round(p * 100)}% left · {Number(k.size_gal) < 4 ? "half keg" : "full keg"} ({+Number(k.size_gal)} gal)</div></div></div>
      ); })}
    </section>
  );
  const invCard = (
    <section className="dp-card dp-dash-c">
      <div className="dp-dash-h">Inventory<span>{list.length ? (tab === "misc" ? `${list.length} items` : `${Math.round(list.reduce((a, x) => a + Number(x.in_stock || 0), 0) * 10) / 10} ${UNIT[tab]}`) : ""}</span></div>
      <div className="dp-dash-tabs">{(["fermentable", "hop", "yeast", "misc"] as const).map((k) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{k === "fermentable" ? "Grains" : k === "hop" ? "Hops" : k === "yeast" ? "Yeast" : "Misc"}</button>)}</div>
      {!list.length && <p className="dp-dim" style={{ margin: 0 }}>Nothing on the shelf here. <Link href="/draftpunk/inventory">Ingredients</Link></p>}
      <div className="dp-dash-inv">
        {groupShelf(list).map(({ group, items: gi }) => <div key={group} className="dp-dash-ig"><div className="dp-dash-grp">{group}</div>{gi.map((i) => { const n = Number(i.in_stock || 0); const aa = i.data?.alpha ?? i.data?.aa; return (
          <div key={i.id} className="dp-dash-it"><span className="dp-dash-in">{i.name}{i.kind === "hop" && i.data?.year ? <em> {String(i.data.year)}</em> : null}{aa != null ? <span className="dp-dim" style={{ fontSize: 12 }}> · {String(aa)}% AA</span> : null}</span><span className="dp-dash-iq">{Math.round(n * 100) / 100} {i.kind === "misc" ? String(i.data?.unit || "") : UNIT[i.kind]}</span></div>
        ); })}</div>)}
      </div>
    </section>
  );
  const compCard = (
    <section className="dp-card dp-dash-c">
      <div className="dp-dash-h">Competitions</div>
      {!entries.length && <p className="dp-dim" style={{ margin: 0 }}>None coming up. <Link href="/draftpunk/competitions">Add one</Link></p>}
      {entries.map((e) => { const d = e.held_on ? -daysSince(e.held_on) : null; return (
        <div key={e.id} className="dp-dash-row"><div><b>{e.competition || "Competition"}</b><div className="dp-dim">{e.entry_name}{e.held_on ? ` · ${fmtDay(e.held_on)}` : ""}</div></div>{d != null && <b style={{ color: d < 45 ? "var(--dp-acc)" : undefined, whiteSpace: "nowrap" }}>{d} days</b>}</div>
      ); })}
    </section>
  );
  // today's brew day leads the dashboard, big (Nick, Dec 6 2026: "bold fun, today's brew day, let's get started… that's
  // what starts the whole day"): a brew set for today (planned for today or earlier, or made for today) not started yet
  const hero = !today && brewing ? (
    <section className="dp-dbh">
      <div className="dp-dbh-k">Brewing now</div>
      <h2>{brewing.recipe_snapshot?.name || "Brew"}</h2>
      <p>Started {new Date(brewing.measured!.day!.startedAt!).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</p>
      <Link className="dp-dbh-go" style={{ display: "block", textAlign: "center", marginTop: 14, textDecoration: "none" }} href={`/draftpunk/brews/${brewing.id}`}>Back to the brew day</Link>
    </section>
  ) : today ? (
    <section className="dp-dbh">
      <span className="dp-dbh-glass" style={{ background: todayCalc?.color || "#b8571a" }} aria-hidden="true" />
      <div className="dp-dbh-k">Today&apos;s brew day</div>
      <h2>{today.recipe_snapshot?.name || "Brew"}<br />Let&apos;s brew.</h2>
      <p>{today.recipe_snapshot?.equipment?.batchGal ? `${today.recipe_snapshot.equipment.batchGal} gal into the fermenter` : ""}{today.plan?.label ? ` · ${today.plan.label}` : ""}</p>
      {todayCalc && <div className="dp-dbh-n">
        <div><b>{sgFmt(todayCalc.og)}</b><span>OG</span></div>
        <div><b>{(Math.round((todayCalc.mashWaterGal + todayCalc.spargeWaterGal) * 10) / 10)}</b><span>gal water</span></div>
        <div><b>{(Math.round(todayCalc.abv * 10) / 10)}%</b><span>ABV</span></div>
        <div><b>{Math.round(todayCalc.ibu)}</b><span>IBU</span></div>
      </div>}
      <button type="button" className="dp-dbh-go" disabled={going} onClick={async () => { setGoing(true); const e = await startBrewDay(today.id); if (e) { setGoing(false); alert(e); return; } router.push(`/draftpunk/brews/${today.id}`); }}>{going ? "Starting…" : "Get started"}</button>
    </section>
  ) : null;
  const banner = (
    <div className="dp-dash-ban">
      <span className="dp-dash-ic"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg></span>
      {planned ? (
        <div className="dp-dash-bt"><b>Brew day {fmtDay(planned.brewed_on)}</b><span className="dp-dim">{planned.recipe_snapshot?.name}{planned.plan?.label ? ` ${planned.plan.label}` : ""}</span></div>
      ) : (
        <div className="dp-dash-bt"><b>No brew day planned</b><span className="dp-dim" key={ii}>{idea.text}</span>
          {ideas.length > 1 && <span className="dp-dash-dots">{ideas.map((_, k) => <i key={k} className={k === ii % ideas.length ? "on" : ""} />)}</span>}</div>
      )}
      {planned ? <Link className="dp-btn dp-go" href={`/draftpunk/brews/${planned.id}`}>Open the plan</Link> : <Link className="dp-btn dp-go" href={idea.href}>{idea.btn}</Link>}
    </div>
  );
  const setBtn = (c: ChamberCard, i: number) => c.set == null ? null : ferm[i]?.device_id ? <button onClick={() => setEdit(i)}>set {Math.round(c.set)}° ✎</button> : <small>set {Math.round(c.set)}°</small>;
  if (wide) return (
    <div className="dp-dash dp-db">
      {setTempNode}
      <div className="dp-dash-hi"><h1 className="dp-h1">{hello}, {name.split(" ")[0]}</h1><span className="dp-dim">{new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span></div>
      <div className="dp-db-lay">
        <div className="dp-db-main">
          {hero || banner}
      <FermTasks ready />
          <FermTasks ready />
          <section className="dp-card dp-dash-c">
            <div className="dp-dash-h">Fermenting<span>{cards.filter((c) => c.beer).length} of {cards.length} working</span></div>
            {ch && !ch.length && <p className="dp-dim" style={{ margin: 0 }}>Add your chambers on <Link href="/draftpunk/equipment">Equipment</Link>.</p>}
            <div className="dp-db-ferm">{cards.map((c, i) => { const b = c.beer; const brew = live.find((x) => x.measured?.chamberId === ferm[i].id); return (
              <div key={i} className={`dp-db-ft${b ? "" : " empty"}`}>
                <svg viewBox="0 0 200 200" width="68" height="68" style={b ? undefined : { opacity: 0.45 }} dangerouslySetInnerHTML={{ __html: vesselArt(c.vessel, b ? b.color : null, b ? b.level : 0, !!b?.busy, c.scale) }} />
                <div className="dp-db-ftt">
                  <div className="dp-db-cap">{c.name}</div>
                  <div className="dp-db-tp">{c.temp != null ? `${c.temp.toFixed(1)}°` : "—"}</div>
                  <div className="dp-db-set">{setBtn(c, i)}</div>
                  {b ? <>{brew ? <Link href={`/draftpunk/brews/${brew.id}`}><b>{b.name}</b></Link> : <b>{b.name}</b>}<div className="dp-dim">Day {b.day} of {b.of} · {b.now}</div>
                    <span className="dp-db-stg">{b.steps.map((_, k) => <i key={k} style={{ background: k < b.stage ? "#2f7d5a" : k === b.stage ? "#86c29e" : "#ece8e1" }} />)}</span></>
                    : <><div className="dp-dim">Empty</div><Link className="dp-db-go" href="/draftpunk/r/new">+ Start a brew</Link></>}
                </div>
              </div>
            ); })}</div>
          </section>
          {invCard}
          <div className="dp-db-two">
            <section className="dp-card dp-dash-c">
              <div className="dp-dash-h">Coming up<span>next 6 weeks</span></div>
              {!coming.length && <p className="dp-dim" style={{ margin: 0 }}>Nothing on the calendar. Plan a brew with Brew it on any recipe.</p>}
              {coming.map((c, i) => <Link key={i} href={c.href || "#"} className="dp-db-cu"><span>{c.text}</span><b>{when(c.at)}</b></Link>)}
            </section>
            <section className="dp-card dp-dash-c">
              <div className="dp-dash-h">Awards<Link className="dp-db-go" href="/draftpunk/competitions">Trophy case →</Link></div>
              {!aw.length && <p className="dp-dim" style={{ margin: 0 }}>Add your awards on <Link href="/draftpunk/competitions">Competitions</Link>.</p>}
              {glance.top && <div className="dp-db-nk">{glance.top.image ? <img src={glance.top.image} alt="" /> : null}<div><b>{glance.top.title}</b><div className="dp-dim">{glance.top.year}</div></div></div>}
              {glance.big.map(([t, ys]) => { const [nm, ...w] = t.split(" \u00b7 "); return <div key={t} className="dp-db-aw"><span className="dp-db-med" style={{ background: /show/i.test(nm) ? "#c9690a" : "#2f5fb3" }}>★</span><div style={{ flex: 1 }}><b>{nm}</b><div className="dp-dim">{[w.join(" · "), ys.join(", ")].filter(Boolean).join(" · ")}</div></div><b className="dp-db-n">{ys.length > 1 ? `${ys.length}×` : ys.length}</b></div>; })}
              {glance.shelves.map(([nm, ys]) => <div key={nm} className="dp-db-aw"><svg viewBox="0 0 40 52" width="22" height="29" aria-hidden="true"><path d="M14 2h8l2 6h-12z" fill="currentColor" /><rect x="6" y="8" width="24" height="42" rx="3" fill="currentColor" /><path d="M30 16h5a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3h-5" fill="none" stroke="currentColor" strokeWidth="4" /></svg><div style={{ flex: 1 }}><b>{nm.replace(/ brew-off$/i, "")} steins</b><div className="dp-dim">first places, {Math.min(...ys)}–{Math.max(...ys)}</div></div><b className="dp-db-n">{ys.length}</b></div>)}
              {glance.med.map(([comp, r]) => <div key={comp} className="dp-db-aw dp-db-medals">{(["gold", "silver", "bronze"] as const).map((k) => <span key={k}><span className="dp-db-med" style={{ background: { gold: "#d4a72c", silver: "#a9b1b8", bronze: "#b07040" }[k] }}>★</span><b>{r[k]}</b></span>)}<span className="dp-dim">{/national homebrew/i.test(comp) ? "NHC final round" : comp}</span></div>)}
            </section>
          </div>
        </div>
        <div className="dp-db-side">
          <section className="dp-card dp-dash-c">
            <div className="dp-dash-h">Brewed most<span>all time · {brewCount} brews</span></div>
            {!most.length && <p className="dp-dim" style={{ margin: 0 }}>Your most-brewed beers show here once you&apos;ve brewed a few.</p>}
            {most.map((m) => <div key={m.name} className="dp-db-mrow"><span className="dp-db-glass" style={{ background: m.color }} /><div style={{ flex: 1, minWidth: 0 }}><b>{m.name}</b><div className="dp-dim">{m.n}× brewed</div></div>{m.href && <Link className="dp-db-go" href={m.href}>Brew again</Link>}</div>)}
          </section>
          {tapCard}
          {compCard}
        </div>
      </div>
    </div>
  );
  return (
    <div className="dp-dash">
      {setTempNode}
      <div className="dp-dash-hi"><h1 className="dp-h1">{hello}, {name.split(" ")[0]}</h1><span className="dp-dim">{new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span></div>
      {hero || banner}
      <div className="dp-dash-lay">
        <div>
          {chamberBlock}
        </div>
        <div>
          {tapCard}
          {invCard}
          {compCard}
        </div>
      </div>
    </div>
  );
}

/** change a chamber's Inkbird set point from its card (tap SET) */
function SetTemp({ chamber, card, brew, onClose, onDone }: { chamber: Ch; card: ChamberCard; brew?: Brew; onClose: () => void; onDone: (set?: number, temp?: number) => void }) {
  const [v, setV] = useState(card.set != null ? Math.round(card.set) : 65);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const steps = (brew?.recipe_snapshot?.ferment || []).filter((s) => s && s.name);
  const auto = brew?.measured?.autopilot?.on ? steps[Math.min(steps.length - 1, Math.max(0, brew.measured.autopilot.stage))] : undefined;
  const go = async () => {
    setBusy(true); setErr("");
    const r = await setChamberTemp(chamber.id, v);
    setBusy(false);
    if (r.ok) onDone(r.set, r.temp); else setErr(r.msg || "Couldn't set it");
  };
  return (
    <div className="dp-modal" onClick={onClose}>
      <div className="dp-card dp-settemp" onClick={(e) => e.stopPropagation()}>
        <div className="dp-settemp-h"><b>{chamber.name}</b><span className="dp-dim">Now {card.temp != null ? `${card.temp.toFixed(1)}°` : "—"} · set {card.set != null ? `${Math.round(card.set)}°` : "—"}</span></div>
        <div className="dp-settemp-v">
          <button className="dp-btn" onClick={() => setV((x) => x - 1)} aria-label="Colder">−</button>
          <input type="number" inputMode="decimal" value={v} onChange={(e) => setV(Number(e.target.value))} />
          <span>°F</span>
          <button className="dp-btn" onClick={() => setV((x) => x + 1)} aria-label="Warmer">+</button>
        </div>
        {auto && auto.tempF != null && Math.abs(auto.tempF - v) > 1 && <p className="dp-dim" style={{ margin: 0 }}>Autopilot has {auto.name} at {auto.tempF}°. This holds {v}° until the next step changes it.</p>}
        {err && <p style={{ margin: 0, color: "#d93025" }}>{err}</p>}
        <div className="dp-settemp-b"><button className="dp-btn" onClick={onClose}>Cancel</button><button className="dp-btn dp-go" disabled={busy} onClick={go}>{busy ? "Setting…" : `Set to ${v}°`}</button></div>
      </div>
    </div>
  );
}

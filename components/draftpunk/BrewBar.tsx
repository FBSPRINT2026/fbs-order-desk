"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { normalize } from "@/lib/draftpunk/defaults";
import { calcRecipe, r1, sgFmt } from "@/lib/draftpunk/calc";
import { shrinkPhoto } from "@/lib/draftpunk/photo";
import { dpSyncTimerAlerts } from "@/app/draftpunk/actions";
import type { Recipe } from "@/lib/draftpunk/types";
import type { BrewStep } from "@/lib/draftpunk/steps";
import { setBrewPlace, weatherNow, wxText, advise, alarm, dayKey, daySteps, leftOf, logToBrew, mmss, notify, readings, suggestFor, useDayState, type DayState, type DayTimer, type ReadKey, type Reading } from "@/lib/draftpunk/brewDayState";

/** the recipe pages: my recipes, a recipe, BeerSmith's, the Workshop, importing */
const onRecipes = (p: string) => p === "/draftpunk" || /^\/draftpunk\/(r|archive|workshop|import)(\/|$)/.test(p);
type Active = { id: string; recipeId: string | null; label: string; r: Recipe; measured: Record<string, unknown> };

/** the brew being brewed right now, if any (started, not finished), read from the brews so every device sees it */
function useActiveBrew() {
  const [b, setB] = useState<Active | null>(null);
  const load = useCallback(async () => {
    const sb = createClient();
    const { data: u } = await sb.auth.getUser();
    if (!u.user) return;
    const since = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
    const { data } = await sb.from("dp_brews").select("id, recipe_id, recipe_snapshot, plan, measured, brewed_on").eq("owner_id", u.user.id).eq("status", "brewed").gte("brewed_on", since).order("brewed_on", { ascending: false }).limit(10);
    const on = (data || []).find((x) => { const d = (x.measured as { day?: { startedAt?: string; finishedAt?: string } } | null)?.day; return d?.startedAt && !d.finishedAt; });
    setB(on ? { id: on.id as string, recipeId: on.recipe_id as string | null, label: ((on.plan as { label?: string }) || {}).label || "", r: normalize(on.recipe_snapshot as Recipe), measured: (on.measured || {}) as Record<string, unknown> } : null);
  }, []);
  useEffect(() => {
    load();
    const re = () => load();
    const meas = (e: Event) => { const d = (e as CustomEvent).detail as { id: string; measured: Record<string, unknown> }; setB((x) => (x && x.id === d.id ? { ...x, measured: d.measured } : x)); };
    window.addEventListener("dp-brewday-changed", re); window.addEventListener("dp-brew-measured", meas);
    const t = setInterval(load, 120000);
    return () => { window.removeEventListener("dp-brewday-changed", re); window.removeEventListener("dp-brew-measured", meas); clearInterval(t); };
  }, [load]);
  return b;
}

/** the timer the bar shows: the boil's, else a mash rest's, else whichever is running */
function mainTimer(s: DayState, steps: BrewStep[], now = Date.now()) {
  // only timers still going (or paused with time left): one that's run out never holds the bar (Nick, Dec 6 2026: stuck
  // on "TIME'S UP 0:00" after the yeast scavenge, and it would have hidden the mash timer behind it)
  const live = s.timers.filter((t) => (t.endsAt ? t.endsAt > now : t.left > 0));
  const boil = live.find((t) => t.boil);
  if (boil) return boil;
  const holds = new Set(steps.filter((x) => x.phase === "mash" && x.min).map((x) => x.id));
  return live.find((t) => holds.has(t.id)) || live.find((t) => t.endsAt) || live[0];
}
const short = (t: string) => t.replace(/ \(.*?\)/g, "").replace(/^With \d+ min left, add/, "Add").replace(/^At flameout, add/, "At flameout");
const nextName = (st?: BrewStep) => (!st ? "NEXT STEP" : /mash ?out/i.test(st.title) ? "MASH OUT" : /^Collect|sparge/i.test(st.title) ? "RUN OFF" : /^Boil/i.test(st.title) ? "BOIL" : /^Chill/i.test(st.title) ? "CHILL" : /^Heat the mash|boiling water/i.test(st.title) ? "NEXT REST" : "NEXT STEP");

/**
 * The brew-day bar (Nick, Dec 6 2026, option 3A): from Start brew day until Finish, it sits at the top of every page.
 * The beer and the step, + to record and the glass for the recipe; under them the dark block: a countdown to what's
 * next (the mash counts to mash out, the boil to each addition) with the whole mash or boil as a bar, or, with nothing
 * timing, the step you're on and its one button (Start, Done). When a timer ends it rings and the bar becomes the next
 * step. The bar runs the alarms, wherever in the site you are.
 */
export default function BrewBar() {
  const brew = useActiveBrew();
  const path = usePathname() || "";
  const router = useRouter();
  const { steps, adds } = useMemo(() => (brew ? daySteps(brew.r) : { steps: [] as BrewStep[], adds: [] as BrewStep[] }), [brew]);
  const [s, update] = useDayState(brew ? dayKey(brew.id) : null);
  // a timer that runs out keeps ringing on this device until it's stopped, like a kitchen timer (Nick, Dec 13 2026: the
  // boil ran out, the day moved to the next step and one round of beeps went unheard): every 15 s for up to 5 minutes
  const [ring, setRing] = useState<{ text: string; until: number } | null>(null);
  useEffect(() => {
    if (!ring) return;
    const t = setInterval(() => { if (Date.now() > ring.until) { setRing(null); return; } alarm(3); }, 15000);
    return () => clearInterval(t);
  }, [ring]);
  const [wBusy, setWBusy] = useState(false);
  const sig = steps.map((x) => x.title).join("|");
  useEffect(() => { if (brew && steps.length && s.sig !== sig) update((x) => ({ ...x, sig, cur: x.sig ? Math.min(x.cur, steps.length - 1) : 0, done: x.sig ? x.done : {} })); }, [brew, sig, s.sig, steps.length, update]);
  const [now, setNow] = useState(Date.now());
  const [ctl, setCtl] = useState(false);
  const [sheet, setSheet] = useState<"" | "rec" | "recipe">("");
  const ref = useRef<HTMLDivElement>(null);
  const running = s.timers.some((t) => t.endsAt);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), running ? 250 : 5000); return () => clearInterval(t); }, [running]);
  // keep the screen awake while anything is timing
  useEffect(() => {
    if (!running || !("wakeLock" in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    (navigator as unknown as { wakeLock: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock.request("screen").then((l) => { lock = l; }).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, [running]);
  // on a phone it sits under the club's sticky header
  useEffect(() => {
    const ph = document.querySelector<HTMLElement>(".dp-phonebar");
    const set = () => { if (ref.current) ref.current.style.top = `${ph && getComputedStyle(ph).display !== "none" ? ph.offsetHeight : 0}px`; };
    set(); window.addEventListener("resize", set); return () => window.removeEventListener("resize", set);
  }, [brew]);
  useEffect(() => { document.documentElement.classList.toggle("dp-brewing", !!brew); return () => document.documentElement.classList.remove("dp-brewing"); }, [brew]);

  const log = useCallback((text: string, extra?: Parameters<typeof logToBrew>[2], done?: BrewStep) => { if (brew) logToBrew(brew.id, { text, step: steps[s.cur]?.title }, extra, done ? { id: done.id, title: done.title } : undefined); }, [brew, steps, s.cur]);

  // timers ending and boil additions coming due: ring, and move the day on
  // the additions that count down within a timer (the boil's, the whirlpool's: steps.ts `of`)
  const addsOf = useCallback((t: DayTimer) => adds.filter((a) => (a.of ? a.of === t.id : t.boil)), [adds]);
  useEffect(() => {
    if (!brew) return;
    const fire: string[] = [];
    const called = { ...s.called };
    let advance: BrewStep | undefined;
    for (const t of s.timers) if (t.endsAt && leftOf(t, now) <= 0 && !called[`end:${t.id}`]) {
      called[`end:${t.id}`] = true; fire.push(`${t.title}: time's up`);
      const st = steps.find((x) => x.id === t.id);
      if (st && steps[s.cur]?.id === st.id) advance = st;
    }
    for (const tm of s.timers) if (tm.endsAt) for (const a of addsOf(tm)) {
      const k = `add:${a.id}`;
      if (a.at! * 60 < tm.total && leftOf(tm, now) <= a.at! * 60 && !called[k]) { called[k] = true; fire.push(`${/whirlpool/i.test(a.title) ? a.title.replace(/ add$/, "") + " add" : "Add now"}: ${a.detail}`); }
    }
    // a timer that's run out is always put away, even if it rang before (Nick, Dec 6 2026: stuck on "TIME'S UP 0:00"
    // after the yeast scavenge): its step moves on once
    const stale = s.timers.filter((t) => t.endsAt && leftOf(t, now) <= 0);
    if (!fire.length && !stale.length) return;
    if (!advance) for (const t of stale) { const st = steps.find((x) => x.id === t.id); if (st && steps[s.cur]?.id === st.id && !s.done[st.id]) advance = st; }
    if (fire.length) { alarm(fire.length > 1 ? 5 : 3); fire.forEach(notify); setRing({ text: fire.join(" · "), until: Date.now() + 5 * 60000 }); }
    const gone = new Set(stale.map((t) => t.id));
    update((x) => ({ ...x, called, timers: x.timers.map((t) => (t.endsAt && (gone.has(t.id) || t.endsAt <= Date.now()) ? { ...t, endsAt: null, left: 0 } : t)),
      ...(advance ? { done: { ...x.done, [advance.id]: true }, cur: Math.min(steps.length - 1, x.cur + 1), ack: { ...(x.ack || {}), timerDone: true } } : {}) }));
    if (advance) log(`Done: ${advance.title}`, undefined, advance);
  }, [now, s.timers, s.called, s.cur, addsOf, steps, brew, update, log]);

  // the phone is told about every running timer and boil addition, so it buzzes even outside the app (Nick, Dec 6 2026:
  // "I was just on Amazon and I lost track of time"): sent whenever they change, the server pushes each when it's due
  const alertList = useMemo(() => {
    if (!brew) return [];
    const out: { key: string; fireAt: number; title: string; body: string }[] = [];
    for (const t of s.timers) {
      if (!t.endsAt) continue;
      const i = steps.findIndex((x) => x.id === t.id), nx = steps[i + 1];
      out.push({ key: `t:${t.id}`, fireAt: t.endsAt, title: `${t.boil ? "Boil" : t.title} is done`, body: nx ? `Next: ${short(nx.title)}${nx.brief ? ` · ${nx.brief}` : ""}` : "Open Draft Punk for the next step" });
      for (const a of addsOf(t)) if (a.at != null && !s.called[`add:${a.id}`] && a.at > 0 && a.at * 60 < t.total) out.push({ key: `add:${a.id}`, fireAt: t.endsAt - a.at * 60000, title: /whirlpool/i.test(a.title) ? `Whirlpool: ${a.at} min left, add now` : `${a.at} min left: add now`, body: `${/chill to/.test(a.title) ? a.title.replace(/^.*?(chill to [^ ]+).*$/, "$1") + ", then " : ""}${a.detail || a.title}` });
    }
    return out;
  }, [brew, s.timers, s.called, steps, addsOf]);
  const alertSig = JSON.stringify(alertList.map((a) => [a.key, a.fireAt]));
  useEffect(() => {
    if (!brew) return;
    const t = setTimeout(() => { dpSyncTimerAlerts(brew.id, alertList).catch(() => {}); }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brew?.id, alertSig]);

  if (!brew) return null;
  // not over the recipes (Nick, Dec 6 2026: "when you're in My Recipes… you shouldn't get this thing on the top. That's
  // for brew days"): the timers still run and ring; the bar is back on any other page
  if (onRecipes(path)) return null;
  // the bar takes you back into the brew from anywhere (Nick, Dec 6 2026: "click it at the top, it should take you back
  // into the recipe and go to the next steps"); on the brew page it opens the timer's controls
  const onBrew = path.startsWith(`/draftpunk/brews/${brew.id}`);
  const where = (brew.measured.day as { place?: string } | undefined)?.place;
  // the whole day's clock, small (Nick, Dec 6 2026: "a total brew day time… a very minor part")
  const t0 = Date.parse(((brew.measured.day as { startedAt?: string } | undefined)?.startedAt) || "");
  const started = t0 ? (() => { const mins = Math.max(0, Math.floor((now - t0) / 60000)); return `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")}`; })() : "";
  const cur = steps[s.cur];
  // first: outside or inside? Outside takes the weather right now (it sets the boil-off, and so the water)
  const allDone = steps.length > 0 && steps.every((x) => s.done[x.id]);
  const start = (st: BrewStep) => {
    try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch { /* fine */ }
    update((x) => ({ ...x, ack: { ...(x.ack || {}), timerDone: false }, timers: [...x.timers.filter((t) => t.id !== st.id), { id: st.id, title: /^Boil/.test(st.title) ? "Boil" : /^Whirlpool/.test(st.title) ? "Whirlpool" : short(st.title.replace(/:.*$/, "")), total: st.min! * 60, endsAt: Date.now() + st.min! * 60000, left: st.min! * 60, boil: st.phase === "boil" && /^Boil/.test(st.title) }] }));
    log(`Started: ${st.title} · ${st.min} min`);
  };
  const doneStep = (st: BrewStep) => {
    update((x) => ({ ...x, done: { ...x.done, [st.id]: true }, cur: Math.min(steps.length - 1, steps.indexOf(st) + 1), ack: { ...(x.ack || {}), timerDone: false } }));
    log(`Done: ${st.title}`, undefined, st);
  };
  const t = mainTimer(s, steps, now);
  const due = s.timers.flatMap((tm) => addsOf(tm)).filter((a) => s.called[`add:${a.id}`] && !s.ack?.[a.id]);

  // the dark block: a countdown, or the step and its button
  let block;
  const ringBlock = ring ? (
    <div className="dp-bb-blk dp-bb-ring" role="alert">
      <span className="dp-bb-st"><span className="dp-bb-k">TIME&apos;S UP</span><b>{ring.text}</b></span>
      <button type="button" className="dp-bb-go" onClick={() => setRing(null)}>Stop alarm</button>
    </div>
  ) : null;
  if (t && t.boil && !t.endsAt && leftOf(t, now) > 0) {
    // a paused boil (the chiller went in): one big Resume once it's rolling again
    block = (
      <div className="dp-bb-blk dp-bb-idle">
        <span className="dp-bb-st"><span className="dp-bb-k">BOIL PAUSED · {mmss(leftOf(t, now))} LEFT</span><b>Back to a rolling boil?</b><span className="dp-bb-br">The clock waits while the chiller heats up</span></span>
        <button type="button" className="dp-bb-go" onClick={() => { update((x) => ({ ...x, timers: x.timers.map((y) => (y.id === t.id ? { ...y, endsAt: Date.now() + y.left * 1000 } : y)) })); log("Boil back on: clock running again"); }}>It&apos;s boiling · resume</button>
      </div>
    );
  } else if (t && (t.endsAt || leftOf(t, now) > 0)) {
    const left = leftOf(t, now);
    let label = `${t.title.toUpperCase()} ENDS IN`, big = left, total = t.total, totalLeft = left, marks: number[] = [], nxt = steps[steps.findIndex((x) => x.id === t.id) + 1]?.title || "", phase = t.title;
    const mine = addsOf(t);
    if (t.boil || mine.length) {
      phase = t.boil ? "Boil" : t.title;
      const na = mine.find((a) => a.at! * 60 < left && a.at! * 60 < t.total);
      marks = mine.filter((a) => a.at! * 60 <= t.total).map((a) => ((t.total - a.at! * 60) / t.total) * 100);
      if (na) { label = "NEXT ADDITION IN"; big = left - na.at! * 60; nxt = `${short(na.detail || "")} at ${na.at}`; }
      else { label = t.boil ? "BOIL ENDS IN" : `${t.title.toUpperCase()} ENDS IN`; }
    } else {
      const holds = steps.filter((x) => x.phase === "mash" && x.min);
      const i = holds.findIndex((x) => x.id === t.id);
      if (i >= 0) {
        phase = "Mash";
        total = holds.reduce((a, x) => a + x.min! * 60, 0);
        const before = holds.slice(0, i).reduce((a, x) => a + x.min! * 60, 0);
        totalLeft = total - before - (t.total - left);
        let acc = 0; marks = holds.slice(0, -1).map((x) => { acc += x.min! * 60; return (acc / total) * 100; });
        const ns = steps[steps.findIndex((x) => x.id === t.id) + 1];
        label = `${nextName(ns)} IN`; nxt = ns ? short(ns.title) : "";
      }
    }
    const pct = Math.max(0, Math.min(100, ((total - totalLeft) / Math.max(total, 1)) * 100));
    block = (
      <button type="button" className="dp-bb-blk dp-bb-run" onClick={() => (onBrew ? setCtl((v) => !v) : router.push(`/draftpunk/brews/${brew.id}`))}>
        <span className="dp-bb-cd"><span className="dp-bb-k">{left <= 0 ? "TIME'S UP" : label}</span><b>{mmss(big)}</b></span>
        <span className="dp-bb-tr">
          <span className="dp-bb-tl"><span>{phase}</span><span><b>{mmss(totalLeft)}</b> left of {mmss(total)}</span></span>
          <span className="dp-bb-track"><i style={{ width: `${pct}%` }} />{marks.map((m, k) => <u key={k} style={{ left: `${m}%` }} />)}</span>
          {(() => { const ts = steps.find((x) => x.id === t.id); return ts?.brief && !t.boil ? <span className="dp-bb-nx">{ts.brief}</span> : null; })()}
          {nxt && <span className="dp-bb-nx">Next: <b>{nxt}</b></span>}
        </span>
      </button>
    );
  } else if (!where) {
    // step 1 is where (Nick, Dec 6 2026: "ask, you brewing inside or outside in the garage, as the very first part of step 1")
    block = (
      <div className="dp-bb-blk dp-bb-idle">
        <span className="dp-bb-st"><span className="dp-bb-k">STEP 1 · NOW</span><b>Where are you brewing today?</b></span>
        <span className="dp-bb-where">
          <button type="button" className="dp-bb-go" disabled={wBusy} onClick={async () => { setWBusy(true); try { await setBrewPlace(brew.id, true, await weatherNow(brew.r.equipment.place)); } catch { /* inside still works */ } setWBusy(false); }}>{wBusy ? "Weather…" : "Outside"}</button>
          <button type="button" className="dp-bb-go dp-bb-in" disabled={wBusy} onClick={() => setBrewPlace(brew.id, false)}>Inside</button>
        </span>
      </div>
    );
  } else if (allDone) {
    block = <div className="dp-bb-blk dp-bb-idle"><span className="dp-bb-st"><span className="dp-bb-k">ALL STEPS DONE</span><b>Finish the brew day</b></span><Link className="dp-bb-go" href={`/draftpunk/brews/${brew.id}`}>Finish</Link></div>;
  } else if (cur) {
    block = (
      <div className="dp-bb-blk dp-bb-idle">
        <span className="dp-bb-st" role={onBrew ? undefined : "link"} onClick={onBrew ? undefined : () => router.push(`/draftpunk/brews/${brew.id}`)} style={onBrew ? undefined : { cursor: "pointer" }}><span className="dp-bb-k">{s.ack?.timerDone ? "TIMER DONE · NEXT STEP" : `STEP ${s.cur + 1} · NOW`}</span><b>{short(cur.title)}{cur.min ? ` · ${cur.min} min` : ""}</b>{cur.brief && <span className="dp-bb-br">{cur.brief}</span>}</span>
        {cur.min ? <button type="button" className="dp-bb-go" onClick={() => start(cur)}>Start</button> : <button type="button" className="dp-bb-go" onClick={() => doneStep(cur)}>{s.cur >= steps.length - 1 ? "Done" : "Next ›"}</button>}
      </div>
    );
  }

  return (
    <div className="dp-bb dp-noprint" ref={ref}>
      <div className="dp-bb-top">
        <Link href={`/draftpunk/brews/${brew.id}`} className="dp-bb-name"><b>{brew.r.name}{brew.label ? ` · ${brew.label}` : ""}</b><span> · step {Math.min(s.cur + 1, steps.length)} of {steps.length}</span>{started && <span className="dp-bb-el" title="Brew day so far"> · {started}</span>}</Link>
        <button type="button" className="dp-bb-ic" aria-label="Record" title="Record" onClick={() => setSheet("rec")}>+</button>
        <button type="button" className="dp-bb-ic" aria-label="The recipe" title="The recipe" onClick={() => setSheet("recipe")}><svg viewBox="0 0 20 24" width="13" height="16" aria-hidden="true"><path d="M3 2h14l-2 20H5z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" /><path d="M4.2 8h11.6" stroke="currentColor" strokeWidth="2" /></svg></button>
      </div>
      {ringBlock}
      {block}
      {where === "outside" && brew.r.weather && !t?.endsAt && s.cur < 2 && <div className="dp-bb-wx">Outside: {wxText(brew.r.weather)} · water {r1(calcRecipe(brew.r).mashWaterGal + calcRecipe(brew.r).spargeWaterGal, 1)} gal</div>}
      {ctl && t && (
        <div className="dp-bb-ctl">
          <button type="button" onClick={() => update((x) => ({ ...x, timers: x.timers.map((y) => (y.id === t.id ? (y.endsAt ? { ...y, endsAt: y.endsAt + 300000 } : { ...y, left: y.left + 300 }) : y)) }))}>+5 min</button>
          {t.endsAt ? <button type="button" onClick={() => update((x) => ({ ...x, timers: x.timers.map((y) => (y.id === t.id && y.endsAt ? { ...y, left: (y.endsAt - Date.now()) / 1000, endsAt: null } : y)) }))}>Pause</button>
            : <button type="button" onClick={() => update((x) => ({ ...x, timers: x.timers.map((y) => (y.id === t.id ? { ...y, endsAt: Date.now() + y.left * 1000 } : y)) }))}>Resume</button>}
          <button type="button" onClick={() => { update((x) => ({ ...x, timers: x.timers.map((y) => (y.id === t.id ? { ...y, endsAt: Date.now() - 1 } : y)) })); setCtl(false); }}>End it now</button>
        </div>
      )}
      {due.map((a) => (
        <div key={a.id} className="dp-bb-due"><span>Add now: {a.detail}</span><button type="button" onClick={() => {
          // the chiller going in knocks the boil down: the boil clock waits until it's boiling again (Nick, Dec 6 2026)
          const chill = /chiller/i.test(a.detail || "");
          update((x) => ({ ...x, ack: { ...(x.ack || {}), [a.id]: true }, timers: chill ? x.timers.map((y) => (y.boil && y.endsAt ? { ...y, left: Math.max(0, (y.endsAt - Date.now()) / 1000), endsAt: null } : y)) : x.timers }));
          log(`Added: ${a.detail}${chill ? " · boil clock paused until it boils again" : ""}`);
        }}>Added</button></div>
      ))}
      {sheet === "rec" && <RecordSheet brew={brew} cur={cur} steps={steps} onClose={() => setSheet("")} />}
      {sheet === "recipe" && <RecipeSheet brew={brew} onClose={() => setSheet("")} />}
    </div>
  );
}

/** + : what are you recording? What this step needs comes first; then any kind; then the number, big, and what to do about it */
function RecordSheet({ brew, cur, steps, onClose }: { brew: Active; cur?: BrewStep; steps: BrewStep[]; onClose: () => void }) {
  const all = useMemo(() => readings(brew.r), [brew.r]);
  const m = brew.measured as Partial<Record<ReadKey, number>>;
  const sug = suggestFor(cur, steps).filter((k) => m[k] == null).map((k) => all.find((x) => x.key === k)!).filter(Boolean);
  const [rd, setRd] = useState<Reading | null>(null);
  const [kind, setKind] = useState<"" | Reading["kind"] | "photo" | "note">("");
  const [val, setVal] = useState("");
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const v = Number(val);
  const save = async () => {
    setBusy(true); setErr("");
    let e: string | undefined;
    if (rd && val) e = await logToBrew(brew.id, { text: `${rd.label} ${rd.kind === "gravity" ? sgFmt(v) : `${val}${rd.unit ? ` ${rd.unit}` : ""}`}${text ? ` · ${text}` : ""}`, step: cur?.title, key: rd.key, value: v, photo: photo || undefined }, { [rd.key]: v });
    else if (photo) e = await logToBrew(brew.id, { text: text || "Photo", step: cur?.title, photo });
    else if (text) e = await logToBrew(brew.id, { text: `Note: ${text}`, step: cur?.title });
    setBusy(false);
    if (e) setErr(e); else onClose();
  };
  const pick = (r: Reading) => { setRd(r); setKind(r.kind); setVal(m[r.key] != null ? String(m[r.key]) : ""); };
  const photoIn = <label className="dp-bb-b2">📷 {photo ? "Change photo" : "Add photo"}<input type="file" accept="image/*" hidden onChange={async (ev) => { const f = ev.target.files?.[0]; ev.target.value = ""; if (f) try { setPhoto(await shrinkPhoto(f)); } catch { setErr("Couldn't read that photo"); } }} /></label>;
  return (
    <div className="dp-bb-sbg" onClick={onClose}>
      <div className="dp-bb-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="dp-bb-grab" />
        {!kind ? (
          <>
            <div className="dp-bb-q">What are you recording?</div>
            {sug.map((r) => <button key={r.key} type="button" className="dp-bb-sug" onClick={() => pick(r)}><b>{r.label}</b><span>target {r.kind === "gravity" ? sgFmt(r.target) : `${r.target}${r.unit === "°F" ? "°F" : r.unit ? ` ${r.unit}` : ""}`} ›</span></button>)}
            <div className="dp-bb-kinds">
              {([["temp", "Temperature"], ["gravity", "Gravity"], ["volume", "Volume"], ["ph", "pH"], ["photo", "📷 Photo"], ["note", "Note"]] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => { setKind(k); if (k !== "photo" && k !== "note") { const first = all.find((x) => x.kind === k && m[x.key] == null) || all.find((x) => x.kind === k)!; pick(first); } }}>{l}</button>
              ))}
            </div>
          </>
        ) : kind === "photo" || kind === "note" ? (
          <>
            <div className="dp-bb-q">{kind === "photo" ? "Photo" : "Note"}</div>
            {kind === "photo" && (photo ? <img className="dp-bb-photo" src={photo} alt="" /> : photoIn)}
            {kind === "photo" && photo && photoIn}
            <textarea className="dp-bb-text" value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === "photo" ? "Caption (optional)" : "What happened?"} rows={3} />
            <div className="dp-bb-dim">Saved with {cur ? `step ${steps.indexOf(cur) + 1} · ${short(cur.title)}` : "the brew day"}</div>
            <button type="button" className="dp-bb-save" disabled={busy || (kind === "photo" ? !photo : !text.trim())} onClick={save}>{busy ? "Saving…" : "Save"}</button>
            <button type="button" className="dp-bb-link" onClick={() => { setKind(""); setPhoto(""); setText(""); }}>‹ Back</button>
          </>
        ) : rd && (
          <>
            <div className="dp-bb-segs">{all.filter((x) => x.kind === kind).map((x) => <button key={x.key} type="button" className={x.key === rd.key ? "on" : ""} onClick={() => pick(x)}>{x.label.replace(/ (temp|gravity|volume)$/i, "")}</button>)}</div>
            <div className="dp-bb-q">{rd.label}</div>
            <div className="dp-bb-tg">TARGET {rd.kind === "gravity" ? sgFmt(rd.target) : `${rd.target}${rd.unit === "°F" ? "°F" : rd.unit ? ` ${rd.unit}` : ""}`}</div>
            <label className="dp-bb-huge"><input autoFocus inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value.replace(/[^\d.]/g, ""))} placeholder={rd.kind === "gravity" ? "1.0" : ""} aria-label={rd.label} />{rd.unit && <small>{rd.unit}</small>}</label>
            {val && Number.isFinite(v) && v > 0 && <div className="dp-bb-adv">{advise(rd, v, brew.r, m)}</div>}
            <button type="button" className="dp-bb-save" disabled={busy || !val} onClick={save}>{busy ? "Saving…" : "Save"}</button>
            <div className="dp-bb-two">{photoIn}<input className="dp-bb-note" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a note" /></div>
            {photo && <img className="dp-bb-photo" src={photo} alt="" />}
            <button type="button" className="dp-bb-link" onClick={() => { setKind(""); setRd(null); setVal(""); }}>‹ Back</button>
          </>
        )}
        {err && <p className="dp-red">{err}</p>}
      </div>
    </div>
  );
}

/** the glass: the recipe at a glance over whatever page you're on, the countdown still on top */
function RecipeSheet({ brew, onClose }: { brew: Active; onClose: () => void }) {
  const r = brew.r, c = calcRecipe(r);
  const row = (a: string, b: string) => <div className="dp-bb-rr"><span>{a}</span><b>{b}</b></div>;
  return (
    <div className="dp-bb-sbg" onClick={onClose}>
      <div className="dp-bb-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="dp-bb-grab" />
        <div className="dp-bb-tg">{r.name.toUpperCase()} · {sgFmt(c.og)} · {r1(c.ibu, 0)} IBU · {r1(c.abv, 1)}%</div>
        <div className="dp-bb-card">{r.ferms.filter((f) => f.lb > 0).map((f, i) => <div key={i}>{row(f.name, `${r1(f.lb, 2)} lb`)}</div>)}</div>
        <div className="dp-bb-card">{r.mash.steps.map((s, i) => <div key={i}>{row(`${s.name} ${s.tempF}°F`, `${s.min} min`)}</div>)}</div>
        <div className="dp-bb-card">{r.hops.map((h, i) => <div key={i}>{row(`${h.use === "boil" ? `${h.min} · ` : h.use === "dry_hop" ? "Dry hop · " : h.use === "whirlpool" ? "Whirlpool · " : ""}${h.name}`, `${r1(h.oz, 2)} oz`)}</div>)}{r.miscs.map((x, i) => <div key={`m${i}`}>{row(`${x.use === "boil" ? `${x.min ?? 15} · ` : ""}${x.name}`, `${r1(x.amount, 2)} ${x.unit}`)}</div>)}{r.yeasts.map((y, i) => <div key={`y${i}`}>{row(y.name, `${y.packs} pack${y.packs === 1 ? "" : "s"}`)}</div>)}</div>
        <div className="dp-row" style={{ gap: 14 }}>
          <Link className="dp-bb-link" href={`/draftpunk/brews/${brew.id}`} onClick={onClose}>Brew day page ›</Link>
          {brew.recipeId && <Link className="dp-bb-link" href={`/draftpunk/r/${brew.recipeId}`} onClick={onClose}>Open the full recipe ›</Link>}
        </div>
      </div>
    </div>
  );
}

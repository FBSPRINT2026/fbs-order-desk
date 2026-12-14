"use client";
import { dpPushKey, dpSavePushSub } from "@/app/draftpunk/actions";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Recipe, Weather } from "@/lib/draftpunk/types";
import { calcRecipe, r1 } from "@/lib/draftpunk/calc";
import type { BrewStep } from "@/lib/draftpunk/steps";
import { takeFromStock, setUsed, setBrewPlace, wxText, weatherNow, dayKey, daySteps, dayTasks, leftOf, logToBrew, mmss, useDayState } from "@/lib/draftpunk/brewDayState";

/**
 * A brew's page while it's being brewed (Nick, Dec 6 2026): the step you're on, the tasks done while the timers run
 * (measure & mill the grains, measure the salts, measure the hops, sanitize the fermenter: each a checklist), the boil's
 * additions, and every step to jump to. The bar on top runs the timers and moves the day on; this page and the bar
 * share one state, and everything done here is written to the brew's record.
 */
export default function BrewDayPage({ brewId, r, stepExtra, endExtra, onWeather, place: where }: { brewId: string; r: Recipe; stepExtra?: (st: BrewStep) => ReactNode; endExtra?: ReactNode; onWeather?: (w: Weather) => void; /** answered at the start: "outside" / "inside" */ place?: string }) {
  const { steps, adds } = useMemo(() => daySteps(r), [r]);
  const tasks = useMemo(() => dayTasks(r), [r]);
  const [s, update] = useDayState(dayKey(brewId));
  const [open, setOpen] = useState("");
  // opening a task starts at its top; going back lands on the task list, not wherever the page was scrolled
  // (Nick, Dec 13 2026: "it takes you to the bottom of the page… it should take it to the top")
  const opened = useRef(false);
  useEffect(() => {
    if (open) { opened.current = true; window.scrollTo({ top: 0 }); return; }
    if (!opened.current) return;
    const el = document.querySelector(".dp-bdp-tasks");
    if (el) el.scrollIntoView({ block: "start" }); else window.scrollTo({ top: 0 });
  }, [open]);
  const [fix, setFix] = useState("");
  const [fixV, setFixV] = useState("");
  const [stockAsk, setStockAsk] = useState(false);
  const [stockMsg, setStockMsg] = useState("");
  const [now, setNow] = useState(Date.now());
  const ticking = s.timers.some((t) => t.endsAt);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ticking ? 1000 : 10000); return () => clearInterval(t); }, [ticking]);
  // the step on screen: the one you're on, or one swiped to (Nick, Dec 6 2026: "swipe left or right… what's step three…
  // there's no action to move to the next step… or start the timer")
  const [view, setView] = useState<number | null>(null);
  const vi = view == null ? s.cur : Math.max(0, Math.min(steps.length - 1, view));
  const cur = steps[vi];
  const onCur = vi === s.cur;
  const [x0, setX0] = useState<number | null>(null);
  const swipe = (dx: number) => { if (Math.abs(dx) < 50) return; setView(Math.max(0, Math.min(steps.length - 1, vi + (dx < 0 ? 1 : -1)))); };
  const log = (text: string, done?: BrewStep) => logToBrew(brewId, { text, step: cur?.title }, undefined, done ? { id: done.id, title: done.title } : undefined);
  const taskDone = (id: string) => !!s.tasks?.[id]?._done;
  const doneTasks = tasks.filter((t) => taskDone(t.id)).length;
  const finishTask = (id: string, title: string) => { update((x) => ({ ...x, tasks: { ...(x.tasks || {}), [id]: { ...(x.tasks?.[id] || {}), _done: true } } })); log(`Task done: ${title}`); setOpen(""); };
  const tick = (tid: string, iid: string, v: boolean) => update((x) => ({ ...x, tasks: { ...(x.tasks || {}), [tid]: { ...(x.tasks?.[tid] || {}), [iid]: v } } }));
  const task = tasks.find((t) => t.id === open);
  // today's weather sets the boil-off outside (Nick, Dec 6 2026: "you can see the temperature from today… include all that"):
  // read once when the day starts, again with Update before the boil
  const place = r.equipment.place;
  const [wBusy, setWBusy] = useState(false);
  const getWeather = () => { if (!onWeather) return; setWBusy(true); weatherNow(place).then(onWeather).catch(() => {}).finally(() => setWBusy(false)); };
  const boilOff = useMemo(() => calcRecipe(r).boilOffGal, [r]);

  // starting the day (Nick, Dec 6 2026): outside or inside first; outside takes the weather right now (it sets the
  // boil-off, so the water)
  const [askErr, setAskErr] = useState("");
  if (!where) return (
    <section className="dp-card dp-bdp-first">
      <div className="dp-bdp-k">Step 1</div>
      <h2>Where are you brewing today?</h2>
      <p className="dp-dim">Outside takes the weather right where you are (temperature, humidity, wind and the barometer); wind and dry air raise the boil-off, so the water follows.</p>
      <div className="dp-row" style={{ gap: 10 }}>
        <button type="button" className="dp-btn dp-go dp-bdp-big" disabled={wBusy} onClick={async () => { setWBusy(true); setAskErr(""); try { const w = await weatherNow(place); const e = await setBrewPlace(brewId, true, w); if (e) setAskErr(e); } catch { setAskErr("Couldn't get the weather. Try again, or brew it as inside."); } setWBusy(false); }}>{wBusy ? "Taking the weather…" : <>Outside<small>in the garage</small></>}</button>
        <button type="button" className="dp-btn dp-bdp-big" disabled={wBusy} onClick={() => setBrewPlace(brewId, false)}>Inside<small>no weather</small></button>
      </div>
      {askErr && <p className="dp-red">{askErr}</p>}
    </section>
  );
  return (
    <div className="dp-bdp">
      <PhoneAlerts />
      {task ? (
        <section className="dp-card dp-bdp-task">
          <button type="button" className="dp-bdp-back" onClick={() => setOpen("")}>‹ Tasks</button>
          <h2>{task.title}</h2>
          {task.items.map((it) => (
            <div key={it.id} className="dp-bdp-ck">
              <input type="checkbox" checked={!!s.tasks?.[task.id]?.[it.id]} onChange={(e) => tick(task.id, it.id, e.target.checked)} aria-label={it.name} />
              <span>{it.name}{it.note ? <small> · {it.note}</small> : null}</span>
              {it.ref && fix === it.id ? (
                <span className="dp-bdp-fix"><input autoFocus inputMode="decimal" value={fixV} onChange={(e) => setFixV(e.target.value)} aria-label={`${it.name} used`} /><small>{it.ref.unit}</small>
                  <button type="button" className="dp-btn dp-go" onClick={async () => { const ref = it.ref!; await setUsed(brewId, ref.kind, ref.i, Math.max(0, Number(fixV) || 0)); setFix(""); }}>Save</button></span>
              ) : it.ref ? <button type="button" className="dp-bdp-amt" title="Used a different amount? Tap to change it (0 if you didn't have it)" onClick={() => { setFix(it.id); setFixV(String(it.ref!.qty)); }}>{it.amount}</button> : <b>{it.amount}</b>}
            </div>
          ))}
          {task.items.some((x) => x.ref) && <p className="dp-dim" style={{ margin: "8px 0 0" }}>Used something different, or didn&apos;t have it? Tap its amount (0 if you didn&apos;t have it). The water, strike and gravity follow.</p>}
          {stockAsk ? (
            <div className="dp-bdp-stock">
              <b>Everything here, measured as listed?</b>
              <span className="dp-dim">Take {task.items.filter((x) => x.ref).map((x) => `${x.amount} ${x.name.replace(/ · .*$/, "").replace(/ [\d.]+% AA$/, "")}`).join(", ")} out of the inventory.</span>
              <div className="dp-row" style={{ gap: 8 }}>
                <button type="button" className="dp-btn dp-go" onClick={async () => {
                  const res = await takeFromStock(brewId, task.items.filter((x) => x.ref).map((x) => ({ kind: x.ref!.kind === "hop" ? "hop" : "fermentable", name: x.name.replace(/ · .*$/, "").replace(/ [\d.]+% AA$/, ""), qty: x.ref!.qty, unit: x.ref!.unit })));
                  if ("error" in res && res.error) { setStockMsg(res.error); return; }
                  update((x) => ({ ...x, tasks: { ...(x.tasks || {}), [task.id]: { ...(x.tasks?.[task.id] || {}), _stock: true } } }));
                  setStockMsg(res.missing?.length ? `Not in the inventory: ${res.missing.join(", ")}` : ""); setStockAsk(false); finishTask(task.id, task.title);
                }}>Yes, take it out</button>
                <button type="button" className="dp-btn" onClick={() => { setStockAsk(false); finishTask(task.id, task.title); }}>Done, leave the inventory</button>
              </div>
            </div>
          ) : <button type="button" className="dp-btn dp-go dp-bdp-big" onClick={() => (task.items.some((x) => x.ref) && !s.tasks?.[task.id]?._stock ? setStockAsk(true) : finishTask(task.id, task.title))}>Done</button>}
          {stockMsg && <p className="dp-red">{stockMsg}</p>}
        </section>
      ) : (
        <>
          {cur && (
            <section className="dp-card dp-bdp-now" onTouchStart={(e) => setX0(e.touches[0].clientX)} onTouchEnd={(e) => { if (x0 != null) swipe(e.changedTouches[0].clientX - x0); setX0(null); }}>
              <div className="dp-bdp-nav">
                <button type="button" aria-label="Step before" disabled={vi === 0} onClick={() => setView(vi - 1)}>‹</button>
                <div className="dp-bdp-k">Step {vi + 1} of {steps.length}{s.done[cur.id] ? " · done" : onCur ? " · now" : ""}</div>
                <button type="button" aria-label="Next step" disabled={vi === steps.length - 1} onClick={() => setView(vi + 1)}>›</button>
              </div>
              <h2>{cur.title}</h2>
              {cur.detail && (cur.detail.includes(" · ") && cur.detail.length > 60 ? <ul>{cur.detail.split(" · ").map((d) => <li key={d}>{d}</li>)}</ul> : <p>{cur.detail}</p>)}
              {(() => { const mine = adds.filter((a) => (a.of ? a.of === cur.id : /^Boil/.test(cur.title))); const tm = s.timers.find((x) => x.id === cur.id); const tLeft = tm && (tm.endsAt || tm.left > 0) ? leftOf(tm, now) : undefined; return !!mine.length && (
                <ol className="dp-bdp-adds">{mine.map((a) => { const due = tLeft != null ? tLeft - a.at! * 60 : undefined; const passed = s.ack?.[a.id] || (due != null && due <= 0); return <li key={a.id} className={passed ? "passed" : ""}><b>{a.at === 0 ? "Flameout" : `${a.at} min`}</b><span>{a.detail}</span><em>{passed ? "added" : due != null ? `in ${mmss(due)}` : ""}</em></li>; })}</ol>
              ); })()}
              {stepExtra?.(cur)}
              <div className="dp-bdp-act">
                {!onCur ? <>
                  <button type="button" className="dp-btn dp-go dp-bdp-big" onClick={() => { update((x) => ({ ...x, cur: vi, ack: { ...(x.ack || {}), timerDone: false } })); setView(null); }}>Make this the step I&apos;m on</button>
                  <button type="button" className="dp-btn" onClick={() => setView(null)}>Back to step {s.cur + 1}</button>
                </> : (() => {
                  const tm = s.timers.find((t) => t.id === cur.id);
                  const going = !!tm && (tm.endsAt ? tm.endsAt > now : tm.left > 0);
                  const startT = () => {
                    try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch { /* fine */ }
                    update((x) => ({ ...x, ack: { ...(x.ack || {}), timerDone: false }, timers: [...x.timers.filter((t) => t.id !== cur.id), { id: cur.id, title: /^Boil/.test(cur.title) ? "Boil" : /^Whirlpool/.test(cur.title) ? "Whirlpool" : cur.title.replace(/:.*$/, "").replace(/ \(.*?\)/g, ""), total: cur.min! * 60, endsAt: Date.now() + cur.min! * 60000, left: cur.min! * 60, boil: cur.phase === "boil" && /^Boil/.test(cur.title) }] }));
                    log(`Started: ${cur.title} · ${cur.min} min`);
                  };
                  const next = () => { update((x) => ({ ...x, done: { ...x.done, [cur.id]: true }, timers: x.timers.map((t) => (t.id === cur.id ? { ...t, endsAt: null, left: 0 } : t)), cur: Math.min(steps.length - 1, s.cur + 1), ack: { ...(x.ack || {}), timerDone: false } })); log(`Done: ${cur.title}`, cur); window.scrollTo({ top: 0 }); };
                  return <>
                    {cur.min && !going && !s.done[cur.id] && <button type="button" className="dp-btn dp-go dp-bdp-big" onClick={startT}>Start the {cur.min} min timer</button>}
                    {going && <p className="dp-dim" style={{ margin: 0 }}>Timer running · {mmss(leftOf(tm!, now))} left</p>}
                    <button type="button" className={`dp-btn dp-bdp-big${cur.min && !going ? "" : " dp-go"}`} onClick={next}>{s.cur >= steps.length - 1 ? "Done" : `Next › ${steps[s.cur + 1].title.replace(/ \(.*?\)/g, "").slice(0, 48)}${steps[s.cur + 1].title.length > 48 ? "…" : ""}`}</button>
                  </>;
                })()}
              </div>
            </section>
          )}
          {!r.equipment.indoors && (
            <div className="dp-bdp-wx"><span>{r.weather ? <>Outside: <b>{wxText(r.weather)}</b> · boil-off {r1(boilOff, 2)} gal/hr</> : "Outside"}</span>{r.weather && onWeather && <button type="button" className="dp-linkbtn" disabled={wBusy} onClick={getWeather}>{wBusy ? "…" : "Update"}</button>}</div>
          )}
          {!!tasks.length && (
            <section className="dp-card dp-bdp-tasks">
              <div className="dp-bdp-h"><span>Tasks</span><span>{doneTasks} of {tasks.length} done</span></div>
              {[...tasks.filter((t) => !taskDone(t.id)), ...tasks.filter((t) => taskDone(t.id))].map((t) => (
                <button key={t.id} type="button" className={`dp-bdp-tk${taskDone(t.id) ? " done" : ""}`} onClick={() => (t.items.length ? setOpen(t.id) : !taskDone(t.id) && finishTask(t.id, t.title))}>
                  <span className={`dp-bdp-box${taskDone(t.id) ? " on" : ""}`}>{taskDone(t.id) ? "✓" : ""}</span>
                  <span className="dp-bdp-tx"><b>{t.title}</b>{t.sub && <small>{t.sub}</small>}</span>
                  {!taskDone(t.id) && <span className="dp-bdp-go">{t.items.length ? "Open ›" : "Done"}</span>}
                </button>
              ))}
            </section>
          )}
          {endExtra}
          <section className="dp-card dp-bdp-all">
            <div className="dp-bdp-h"><span>All steps</span><span>tap one to make it the step you&apos;re on</span></div>
            <ol>
              {steps.map((st, i) => (
                <li key={st.id} className={`${s.done[st.id] ? "done" : ""} ${i === s.cur ? "cur" : ""}`}>
                  <input type="checkbox" aria-label={`Done: ${st.title}`} checked={!!s.done[st.id]} onChange={(e) => { const v = e.target.checked; update((x) => ({ ...x, done: { ...x.done, [st.id]: v } })); if (v) log(`Done: ${st.title}`, st); }} />
                  <button type="button" onClick={() => update((x) => ({ ...x, cur: i, ack: { ...(x.ack || {}), timerDone: false } }))}>{st.title}{st.min ? <small> · {st.min} min</small> : null}</button>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}

/**
 * Timer alerts on this phone (Nick, Dec 6 2026): one tap turns them on for the home-screen app; then every timer and
 * boil addition buzzes the phone when it's due, even with Draft Punk closed. Hidden once on.
 */
function PhoneAlerts() {
  const [st, setSt] = useState<"" | "on" | "off" | "blocked" | "no">("");
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  // checked again whenever the app comes back to the front (Nick, Dec 13 2026: he turned alerts on in Settings and the
  // brew day still said "blocked" until the page was reloaded)
  useEffect(() => {
    const check = async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setSt("no");
      if (Notification.permission === "denied") return setSt("blocked");
      const reg = await navigator.serviceWorker.getRegistration("/").catch(() => undefined);
      const sub = await reg?.pushManager.getSubscription().catch(() => null);
      setSt(sub && Notification.permission === "granted" ? "on" : "off");
    };
    check();
    const vis = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", vis); window.addEventListener("focus", vis);
    return () => { document.removeEventListener("visibilitychange", vis); window.removeEventListener("focus", vis); };
  }, []);
  if (st === "" || st === "on") return null;
  const turnOn = async () => {
    setBusy(true); setErr("");
    try {
      const k = await dpPushKey();
      if (!k.ok) throw new Error(k.error);
      const p = await Notification.requestPermission();
      if (p !== "granted") { setSt(p === "denied" ? "blocked" : "off"); setBusy(false); return; }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const b64 = k.key.replace(/-/g, "+").replace(/_/g, "/"), raw = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
      const key = new Uint8Array([...raw].map((c) => c.charCodeAt(0)));
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      const r = await dpSavePushSub(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }, /iPhone/.test(navigator.userAgent) ? "iPhone (Draft Punk)" : "Draft Punk");
      if (!r.ok) throw new Error(r.error);
      setSt("on");
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  return (
    <section className="dp-card dp-bdp-alerts">
      <b>Timer alerts on this device</b>
      <span className="dp-dim">{st === "no" ? "Open Draft Punk from its Home Screen icon, then turn them on here: Safari tabs can't get alerts." : st === "blocked" ? "Alerts are blocked for Draft Punk: turn them on in Settings → Notifications → Draft Punk, then close Draft Punk (swipe it away) and open it again." : "Every timer and boil addition buzzes the phone when it's due, even when you're in another app."}</span>
      {(st === "off" || st === "blocked") && <button type="button" className="dp-btn dp-go" disabled={busy} onClick={turnOn}>{busy ? "Turning on…" : "Turn on alerts"}</button>}
      {err && <span className="dp-red">{err}</span>}
    </section>
  );
}

"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Recipe, Weather } from "@/lib/draftpunk/types";
import { calcRecipe, r1 } from "@/lib/draftpunk/calc";
import type { BrewStep } from "@/lib/draftpunk/steps";
import { dayKey, daySteps, dayTasks, leftOf, logToBrew, mmss, useDayState } from "@/lib/draftpunk/brewDayState";

/**
 * A brew's page while it's being brewed (Nick, Dec 6 2026): the step you're on, the tasks done while the timers run
 * (measure & mill the grains, measure the salts, measure the hops, sanitize the fermenter: each a checklist), the boil's
 * additions, and every step to jump to. The bar on top runs the timers and moves the day on; this page and the bar
 * share one state, and everything done here is written to the brew's record.
 */
/** the weather where the brewing happens (Open-Meteo: free, no key) */
async function fetchWeather(place: { lat: number; lon: number }): Promise<Weather> {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat.toFixed(3)}&longitude=${place.lon.toFixed(3)}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph`;
  const j = await (await fetch(u)).json();
  return { tempF: Math.round(j.current.temperature_2m), rh: Math.round(j.current.relative_humidity_2m), windMph: Math.round(j.current.wind_speed_10m) };
}

export default function BrewDayPage({ brewId, r, stepExtra, endExtra, onWeather }: { brewId: string; r: Recipe; stepExtra?: (st: BrewStep) => ReactNode; endExtra?: ReactNode; onWeather?: (w: Weather) => void }) {
  const { steps, adds } = useMemo(() => daySteps(r), [r]);
  const tasks = useMemo(() => dayTasks(r), [r]);
  const [s, update] = useDayState(dayKey(brewId));
  const [open, setOpen] = useState("");
  const [now, setNow] = useState(Date.now());
  const boilT = s.timers.find((t) => t.boil);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), boilT?.endsAt ? 1000 : 10000); return () => clearInterval(t); }, [boilT?.endsAt]);
  const cur = steps[s.cur];
  const log = (text: string, done?: BrewStep) => logToBrew(brewId, { text, step: cur?.title }, undefined, done ? { id: done.id, title: done.title } : undefined);
  const taskDone = (id: string) => !!s.tasks?.[id]?._done;
  const doneTasks = tasks.filter((t) => taskDone(t.id)).length;
  const finishTask = (id: string, title: string) => { update((x) => ({ ...x, tasks: { ...(x.tasks || {}), [id]: { ...(x.tasks?.[id] || {}), _done: true } } })); log(`Task done: ${title}`); setOpen(""); };
  const tick = (tid: string, iid: string, v: boolean) => update((x) => ({ ...x, tasks: { ...(x.tasks || {}), [tid]: { ...(x.tasks?.[tid] || {}), [iid]: v } } }));
  const task = tasks.find((t) => t.id === open);
  const boilLeft = boilT ? leftOf(boilT, now) : undefined;
  // today's weather sets the boil-off outside (Nick, Dec 6 2026: "you can see the temperature from today… include all that"):
  // read once when the day starts, again with Update before the boil
  const place = r.equipment.place;
  const [wBusy, setWBusy] = useState(false);
  const getWeather = () => { if (!place || !onWeather) return; setWBusy(true); fetchWeather(place).then(onWeather).catch(() => {}).finally(() => setWBusy(false)); };
  useEffect(() => { if (!r.weather && !r.equipment.indoors) getWeather(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const boilOff = useMemo(() => calcRecipe(r).boilOffGal, [r]);

  return (
    <div className="dp-bdp">
      {task ? (
        <section className="dp-card dp-bdp-task">
          <button type="button" className="dp-bdp-back" onClick={() => setOpen("")}>‹ Tasks</button>
          <h2>{task.title}</h2>
          {task.items.map((it) => (
            <label key={it.id} className="dp-bdp-ck"><input type="checkbox" checked={!!s.tasks?.[task.id]?.[it.id]} onChange={(e) => tick(task.id, it.id, e.target.checked)} /><span>{it.name}{it.note ? <small> · {it.note}</small> : null}</span><b>{it.amount}</b></label>
          ))}
          <button type="button" className="dp-btn dp-go dp-bdp-big" onClick={() => finishTask(task.id, task.title)}>Done</button>
        </section>
      ) : (
        <>
          {cur && (
            <section className="dp-card dp-bdp-now">
              <div className="dp-bdp-k">Step {s.cur + 1} of {steps.length}{s.done[cur.id] ? " · done" : ""}</div>
              <h2>{cur.title}</h2>
              {cur.detail && (cur.detail.includes(" · ") && cur.detail.length > 60 ? <ul>{cur.detail.split(" · ").map((d) => <li key={d}>{d}</li>)}</ul> : <p>{cur.detail}</p>)}
              {/^Boil/.test(cur.title) && !!adds.length && (
                <ol className="dp-bdp-adds">{adds.map((a) => { const due = boilLeft != null ? boilLeft - a.at! * 60 : undefined; const passed = s.ack?.[a.id] || (due != null && due <= 0); return <li key={a.id} className={passed ? "passed" : ""}><b>{a.at === 0 ? "Flameout" : `${a.at} min`}</b><span>{a.detail}</span><em>{passed ? "added" : due != null ? `in ${mmss(due)}` : ""}</em></li>; })}</ol>
              )}
              {stepExtra?.(cur)}
            </section>
          )}
          {!r.equipment.indoors && (
            <div className="dp-bdp-wx"><span>{r.weather ? <>Outside{place ? ` in ${place.name.split(",")[0]}` : ""}: <b>{r.weather.tempF}°F · {r.weather.rh}% · {r.weather.windMph} mph</b> · boil-off {r1(boilOff, 2)} gal/hr</> : "Getting today's weather…"}</span>{place && onWeather && <button type="button" className="dp-linkbtn" disabled={wBusy} onClick={getWeather}>{wBusy ? "…" : "Update"}</button>}</div>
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

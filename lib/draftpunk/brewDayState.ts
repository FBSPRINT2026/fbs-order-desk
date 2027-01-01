"use client";
/**
 * Brew day, shared by the bar on every page and the brew's own page (Nick, Dec 6 2026: "once I'm in a brew day… the
 * top… locks no matter what you do on the site until you end a brew day"). Where the day stands (the step you're on,
 * what's done, the running timers) lives on this device so a timer survives a refresh or a locked phone, and is shared with
 * the brewer's other devices through the brew (dp_brews.day_live, its own column so no other write wipes it; newest wins: Nick, Dec 13 2026, the iPad's mash timer
 * ran while the phone still said Start); every reading,
 * task, photo and note is written to the brew (dp_brews.measured.day) so the brew keeps exactly what happened.
 */
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { brewSteps, type BrewStep } from "./steps";
import { calcRecipe, isMashed, r1, SALT_LABEL, sgFmt, waterSplit } from "./calc";
import type { Recipe, Weather } from "./types";

export type DayTimer = { id: string; title: string; total: number; endsAt: number | null; left: number; boil: boolean };
export type DayState = { cur: number; done: Record<string, boolean>; timers: DayTimer[]; called: Record<string, boolean>; tasks?: Record<string, Record<string, boolean>>; ack?: Record<string, boolean>; /** the steps it was saved with */ sig?: string; /** when it last changed, ms */ at?: number; /** when the step you're on last changed, ms */ curAt?: number; /** when a timer last started or stopped, ms */ timersAt?: number };
export const EMPTY: DayState = { cur: 0, done: {}, timers: [], called: {} };
export const dayKey = (brewId: string) => `dp:brewday:brew:${brewId}`;
const EV = "dp-brewday-state";

const read = (key: string): DayState => { try { const v = localStorage.getItem(key); return v ? { ...EMPTY, ...JSON.parse(v) } : EMPTY; } catch { return EMPTY; } };
/** the day's state on this device, the same in the bar and on the brew's page (each change tells the other) */
const brewOf = (key: string) => (key.startsWith("dp:brewday:brew:") ? key.slice("dp:brewday:brew:".length) : null);
/**
 * Two devices' days put together (Nick, Dec 13 2026: the iPad, left on an old step, sent its day over the phone's).
 * Nothing done on either is lost: steps, tasks and alarms done on either count; the step you're on and the timers are
 * the ones last changed on purpose.
 */
export function mergeDays(a: DayState, b: DayState): DayState {
  // the step you're on and the timers come from whichever device last changed them, so a device left on an old step
  // can't pull the other one back by tapping something else; what's done on either (steps, tasks, alarms) is kept
  // (a day saved before these were kept: the device further along wins)
  const pick = <K extends "curAt" | "timersAt">(k: K) => ((a[k] || 0) !== (b[k] || 0) ? ((a[k] || 0) > (b[k] || 0) ? a : b) : a.cur >= b.cur ? a : b);
  const c = pick("curAt"), t = pick("timersAt");
  const tasks: Record<string, Record<string, boolean>> = { ...(a.tasks || {}) };
  for (const [k, v] of Object.entries(b.tasks || {})) tasks[k] = { ...(tasks[k] || {}), ...v };
  const newer = (a.at || 0) >= (b.at || 0) ? a : b;
  return { ...newer, cur: c.cur, curAt: c.curAt, timers: t.timers, timersAt: t.timersAt, done: { ...a.done, ...b.done }, tasks, called: { ...a.called, ...b.called }, ack: { ...(a.ack || {}), ...(b.ack || {}) }, at: Math.max(a.at || 0, b.at || 0) };
}
const same = (a: DayState, b: DayState) => JSON.stringify({ ...a, at: 0 }) === JSON.stringify({ ...b, at: 0 });
/** this device's day and the brew's put together: kept here, and sent back when this device added something */
async function pull(key: string) {
  const id = brewOf(key); if (!id) return;
  const sb = createClient();
  const { data } = await sb.from("dp_brews").select("day_live").eq("id", id).maybeSingle();
  const live = data?.day_live as DayState | null | undefined;
  const mine = read(key);
  if (!live?.at && !mine.at) return;
  const merged = live?.at ? (mine.at ? mergeDays(mine, live) : live) : mine;
  if (!same(merged, mine)) {
    try { localStorage.setItem(key, JSON.stringify(merged)); } catch { /* private mode */ }
    window.dispatchEvent(new CustomEvent(EV, { detail: key }));
  }
  if (!live?.at || !same(merged, live)) {
    const out = { ...merged, at: Math.max(merged.at || 0, (live?.at || 0) + 1) };
    try { localStorage.setItem(key, JSON.stringify(out)); } catch { /* private mode */ }
    await sb.rpc("dp_set_day_live", { brew: id, live: out });
  }
}
export function useDayState(key: string | null): [DayState, (fn: (s: DayState) => DayState) => void] {
  const [s, setS] = useState<DayState>(EMPTY);
  useEffect(() => {
    if (!key) return;
    setS(read(key));
    const on = (e: Event) => { if (!(e instanceof CustomEvent) || e.detail === key) setS(read(key)); };
    const onStore = (e: StorageEvent) => { if (e.key === key) setS(read(key)); };
    window.addEventListener(EV, on); window.addEventListener("storage", onStore);
    // the other devices: on opening, coming back to the front, and every 8 s while it's showing
    const get = () => { if (document.visibilityState === "visible") pull(key).catch(() => undefined); };
    get();
    const t = setInterval(get, 8000);
    document.addEventListener("visibilitychange", get); window.addEventListener("focus", get);
    return () => { window.removeEventListener(EV, on); window.removeEventListener("storage", onStore); clearInterval(t); document.removeEventListener("visibilitychange", get); window.removeEventListener("focus", get); };
  }, [key]);
  const update = useCallback((fn: (s: DayState) => DayState) => {
    if (!key) return;
    const prev = read(key), now = Date.now(), made = fn(prev);
    const next: DayState = { ...made, at: now, curAt: made.cur !== prev.cur ? now : made.curAt, timersAt: JSON.stringify(made.timers) !== JSON.stringify(prev.timers) ? now : made.timersAt };
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode */ }
    setS(next);
    window.dispatchEvent(new CustomEvent(EV, { detail: key }));
    const id = brewOf(key);
    if (id) void createClient().rpc("dp_set_day_live", { brew: id, live: next }).then(({ error }) => { if (error) console.warn("brew day sync", error.message); });
  }, [key]);
  return [s, update];
}

export const mmss = (sec: number) => { const t = Math.max(0, Math.ceil(sec)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60; return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(x).padStart(2, "0")}`; };
export const leftOf = (t: DayTimer, now = Date.now()) => (t.endsAt ? (t.endsAt - now) / 1000 : t.left);

/**
 * The timer's alarm (Nick, Dec 13 2026: "I need the alarm to sound"): a kitchen-timer beep, loud and long enough to hear
 * across the kitchen, and a buzz on phones that can. Phones only play a page's sound once it's been touched, so the
 * sound is switched on by the first tap anywhere and kept on (an iPhone on silent still plays nothing: the push
 * notification is what reaches a locked phone).
 */
let audio: AudioContext | null = null;
const ctxOf = () => {
  try { audio = audio || new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); } catch { audio = null; }
  return audio;
};
if (typeof window !== "undefined") {
  const unlock = () => {
    const c = ctxOf(); if (!c) return;
    void c.resume?.();
    // a silent blip makes iOS treat the sound as allowed from here on
    try { const o = c.createOscillator(), g = c.createGain(); g.gain.value = 0; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.01); } catch { /* fine */ }
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock);
}
export function alarm(times = 3) {
  try {
    const ctx = ctxOf();
    if (ctx) {
      void ctx.resume?.();
      // three rounds of the beeps, a second apart
      for (let round = 0; round < 3; round++) for (let i = 0; i < times; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + round * (times * 0.3 + 1) + i * 0.3;
        o.type = "square"; o.frequency.value = 2000; g.gain.value = 0.35;
        o.connect(g); g.connect(ctx.destination);
        o.start(at); o.stop(at + 0.18);
      }
    }
  } catch { /* no sound here */ }
  try { navigator.vibrate?.([400, 150, 400, 150, 400, 600, 400, 150, 400]); } catch { /* no buzz */ }
}
export function notify(text: string) { try { if ("Notification" in window && Notification.permission === "granted") new Notification("DraftPunk", { body: text }); } catch { /* fine */ } }

// ---------------- the day's plan: steps in order, and the tasks done while the timers run ----------------
export type Task = { id: string; title: string; sub: string; items: { id: string; name: string; amount: string; note?: string; /** what it is on the recipe, to change what was really used */ ref?: { kind: "ferm" | "hop" | "yeast"; i: number; qty: number; unit: string } }[] };
/**
 * The steps the bar walks through: the recipe's brew-day steps from the water to pitching, without the ones that
 * became tasks (weighing ingredients) and without the boil additions (the boil's timer calls those out).
 */
export function daySteps(r: Recipe): { steps: BrewStep[]; adds: BrewStep[] } {
  const all = brewSteps(r);
  const end = all.findIndex((x) => x.phase === "ferment");
  const day = (end < 0 ? all : all.slice(0, end)).filter((x) => !/^Gather and weigh/.test(x.title) && !/yeast starter/i.test(x.title));
  return { steps: day.filter((x) => x.at == null), adds: day.filter((x) => x.at != null).sort((a, b) => b.at! - a.at!) };
}
const amt = (n: number, u: string) => `${r1(n, n < 1 ? 2 : 1)} ${u}`;
/**
 * The brew day's tasks (Nick, Dec 6 2026: "measure and mill the grains, measure the salt additions, measure the hops…
 * sanitize fermenter… you can just mark off"): each one a checklist, from the recipe (no salts, no salts task).
 */
export function dayTasks(r: Recipe): Task[] {
  const c = calcRecipe(r), out: Task[] = [];
  const grains = r.ferms.filter((f) => f.lb > 0 && !f.late);
  if (grains.length) out.push({ id: "grains", title: "Measure & mill the grains", sub: `${grains.length} items · ${amt(grains.reduce((a, f) => a + f.lb, 0), "lb")}`,
    items: grains.map((f, i) => ({ id: `g${i}`, name: f.name, amount: amt(f.lb, "lb"), note: isMashed(f) && !/hull/i.test(f.name) ? undefined : "don't mill", ref: { kind: "ferm" as const, i: r.ferms.indexOf(f), qty: f.lb, unit: "lb" } })) });
  const split = waterSplit(r, c);
  const salts = [...Object.entries(split.mash), ...Object.entries(split.sparge).map(([k, v]) => [`sparge ${k}`, v] as [string, number])].filter(([, v]) => v >= 0.05);
  const acid: [string, string][] = [];
  if (split.lacticMl) acid.push([`Lactic acid ${split.acidStrength}%`, `${r1(split.lacticMl, 1)} ml`]);
  if (split.phosphoricMl) acid.push([`Phosphoric acid ${split.acidStrength}%`, `${r1(split.phosphoricMl, 1)} ml`]);
  if (salts.length || acid.length) out.push({ id: "salts", title: "Measure the salts", sub: [...salts.map(([k]) => (SALT_LABEL[k.replace(/^sparge /, "") as keyof typeof SALT_LABEL] || k).toLowerCase()), ...acid.map(([k]) => k.split(" ")[0].toLowerCase())].slice(0, 3).join(", "),
    items: [...salts.map(([k, v], i) => ({ id: `s${i}`, name: `${SALT_LABEL[k.replace(/^sparge /, "") as keyof typeof SALT_LABEL] || k}${k.startsWith("sparge ") ? " (sparge)" : ""}`, amount: `${r1(v, 1)} g` })), ...acid.map(([k, v], i) => ({ id: `a${i}`, name: k, amount: v }))] });
  const hops = r.hops.filter((h) => h.oz > 0);
  if (hops.length) out.push({ id: "hops", title: "Measure the hops", sub: hops.map((h) => `${h.name} ${r1(h.oz, 2)} oz`).slice(0, 3).join(" + "),
    items: hops.map((h, i) => ({ id: `h${i}`, name: `${h.name} ${r1(h.alpha, 1)}% AA${h.use === "boil" ? ` · ${h.min} min` : h.use === "dry_hop" ? " · dry hop" : h.use === "whirlpool" ? " · whirlpool" : ""}`, amount: amt(h.oz, "oz"), ref: { kind: "hop" as const, i: r.hops.indexOf(h), qty: h.oz, unit: "oz" } })) });
  // the yeast is an ingredient like the grain and hops: it has its task, and comes off the shelf the same way (Nick, Jan 1 2027:
  // "the inventory isn't debiting right, look at the yeast inventory": two WLP833 pouches still showed after the Helles)
  const yeasts = (r.yeasts || []).filter((y) => (y.packs || 0) > 0);
  if (yeasts.length) out.push({ id: "yeast", title: "Get the yeast ready", sub: yeasts.map((y) => `${y.packs} × ${[y.code, y.name].filter(Boolean).join(" ")}`).join(" + "),
    items: yeasts.map((y, i) => ({ id: `y${i}`, name: y.name, amount: `${y.packs} ${y.form === "dry" ? "pack" : "pouch"}${y.packs === 1 ? "" : y.form === "dry" ? "s" : "es"}`, note: y.code || undefined, ref: { kind: "yeast" as const, i: r.yeasts.indexOf(y), qty: y.packs, unit: y.packs === 1 ? "pack" : "packs" } })) });
  out.push({ id: "sanitize", title: "Sanitize the fermenter", sub: r.equipment.fermenterName || "", items: [] });
  return out;
}
/** a task item's shelf kind and name, for takeFromStock */
export const stockItem = (x: Task["items"][number]) => ({ kind: (x.ref!.kind === "hop" ? "hop" : x.ref!.kind === "yeast" ? "yeast" : "fermentable") as "fermentable" | "hop" | "yeast", name: x.name.replace(/ · .*$/, "").replace(/ [\d.]+% AA$/, ""), code: x.note, qty: x.ref!.qty, unit: x.ref!.unit });

// ---------------- recording: what each point of the day asks for, and what to do about a reading ----------------
export type ReadKey = "strikeF" | "mashF" | "mashOutF" | "mashPh" | "preBoilSg" | "preBoilGal" | "postBoilGal" | "og" | "intoFermGal" | "pitchedF" | "chillF";
export type Reading = { key: ReadKey; label: string; kind: "temp" | "gravity" | "volume" | "ph"; target: number; unit: string; digits: number };
export function readings(r: Recipe): Reading[] {
  const c = calcRecipe(r), first = r.mash.steps[0], last = r.mash.steps[r.mash.steps.length - 1], pitch = r.ferment[0]?.tempF ?? 66;
  return [
    { key: "strikeF", label: "Strike water temp", kind: "temp", target: r1(c.strikeTempF, 0), unit: "°F", digits: 0 },
    { key: "mashF", label: "Mash temp", kind: "temp", target: first?.tempF ?? 152, unit: "°F", digits: 0 },
    { key: "mashOutF", label: "Mash out temp", kind: "temp", target: r.mash.steps.length > 1 ? last.tempF : 168, unit: "°F", digits: 0 },
    { key: "mashPh", label: "Mash pH", kind: "ph", target: r1(c.waterPlan?.ph || c.mashPh, 2), unit: "", digits: 2 },
    { key: "preBoilSg", label: "Pre-boil gravity", kind: "gravity", target: c.preBoilGravity, unit: "", digits: 3 },
    { key: "preBoilGal", label: "Pre-boil volume", kind: "volume", target: r1(c.preBoilGal, 2), unit: "gal", digits: 1 },
    { key: "postBoilGal", label: "End of boil volume", kind: "volume", target: r1(c.postBoilGal, 2), unit: "gal", digits: 1 },
    { key: "chillF", label: "Chilled to", kind: "temp", target: pitch, unit: "°F", digits: 0 },
    { key: "og", label: "OG", kind: "gravity", target: c.og, unit: "", digits: 3 },
    { key: "intoFermGal", label: "Into the fermenter", kind: "volume", target: r1(c.intoFermGal, 2), unit: "gal", digits: 1 },
    { key: "pitchedF", label: "Pitched at", kind: "temp", target: pitch, unit: "°F", digits: 0 },
  ];
}
/** what this point of the day is most likely recording (Nick, Dec 6 2026: "if I'm mashing out and I hit record, I'm most likely going to be recording pre-boil gravity") */
export function suggestFor(st: BrewStep | undefined, steps: BrewStep[]): ReadKey[] {
  if (!st) return [];
  const t = st.title, i = steps.indexOf(st);
  const holds = steps.filter((x) => x.phase === "mash" && x.min);
  if (/strike water|^LODO/i.test(t)) return ["strikeF"];
  if (/^Mash in|^Underlet/i.test(t)) return ["strikeF", "mashF", "mashPh"];
  if (st.phase === "mash" && st.min && st === holds[0]) return ["mashF", "mashPh"];
  if (st.phase === "mash" && (st.min || /Heat the mash|boiling water|decoction/i.test(t))) return i >= steps.indexOf(holds[holds.length - 1]) - 1 ? ["mashOutF", "preBoilSg", "preBoilGal"] : ["mashF"];
  if (/sparge|^Collect .* of wort/i.test(t)) return ["preBoilSg", "preBoilGal"];
  if (st.phase === "boil") return ["postBoilGal", "preBoilSg"];
  if (/^Chill/i.test(t)) return ["chillF", "og", "intoFermGal"];
  if (/pitch/i.test(t)) return ["pitchedF", "og", "intoFermGal"];
  if (st.phase === "chill") return ["og", "intoFermGal"];
  return [];
}
/** a reading against its target, in one plain sentence */
export function advise(rd: Reading, v: number, r: Recipe, m: Partial<Record<ReadKey, number>>): string {
  const c = calcRecipe(r), d = v - rd.target;
  if (rd.kind === "temp") {
    const off = Math.round(Math.abs(d));
    if (off < 1) return "Right on.";
    if (rd.key === "strikeF") return d < 0 ? `${off}° low. Heat a little more before you mash in.` : `${off}° high. Let it cool to ${rd.target}°F, or stir in a little cold water.`;
    if (rd.key === "mashF") return d < 0 ? `${off}° low. Raise it to ${rd.target}°F${/rims|herms/i.test(`${r.equipment.name} ${r.equipment.notes || ""}`) ? " with the RIMS" : " (a little boiling water)"}. Low makes it drier.` : `${off}° high. Stir in a little cold water. High makes it sweeter and fuller.`;
    if (rd.key === "chillF" || rd.key === "pitchedF") return d > 0 ? `${off}° warm. Chill to ${rd.target}°F before the yeast goes in.` : `${off}° cool. Fine; let it come up to ${rd.target}°F in the chamber.`;
    return d < 0 ? `${off}° low. Keep heating to ${rd.target}°F.` : `${off}° high.`;
  }
  if (rd.kind === "ph") return Math.abs(d) < 0.06 ? "Right on." : d < 0 ? `A little low (${r1(v, 2)}). Fine down to 5.2.` : `A little high. Add lactic 0.5 ml at a time and check again.`;
  if (rd.kind === "volume") return Math.abs(d) < 0.1 ? "Right on." : `${amt(Math.abs(d), "gal")} ${d < 0 ? "short" : "over"} the plan.`;
  // gravity: what it means for the OG, and the fix
  const pts = Math.round(Math.abs(d) * 1000);
  if (pts < 1) return "Right on.";
  if (rd.key === "preBoilSg") {
    const pre = m.preBoilGal || c.preBoilGal, goal = (c.preBoilGravity - 1) * c.preBoilGal; // gravity points in the kettle
    const og = 1 + ((v - 1) * pre) / Math.max(c.preBoilGal, 0.1) * ((c.og - 1) / Math.max(c.preBoilGravity - 1, 0.001));
    if (d < 0) {
      const vol = ((v - 1) * pre) / Math.max(goal / c.preBoilGal, 0.001), extra = ((pre - vol) / Math.max(c.boilOffGal, 0.1)) * 60;
      return `${pts} points low. Your OG will be about ${sgFmt(og)}. Boil ${Math.max(5, Math.round(extra / 5) * 5)} minutes longer to hit ${sgFmt(c.og)}.`;
    }
    const add = ((v - 1) * pre) / Math.max(goal / c.preBoilGal, 0.001) - pre;
    return `${pts} points high. Your OG will be about ${sgFmt(og)}. Add ${amt(add, "gal")} of water to hit ${sgFmt(c.og)}.`;
  }
  if (rd.key === "og") {
    const gal = m.intoFermGal || c.intoFermGal;
    return d > 0 ? `${pts} points high. Add ${amt(((v - 1) * gal) / Math.max(c.og - 1, 0.001) - gal, "gal")} of water to hit ${sgFmt(c.og)}, or keep it.` : `${pts} points low. It'll finish about ${r1(c.abv * ((v - 1) / Math.max(c.og - 1, 0.001)), 1)}% ABV.`;
  }
  return `${pts} points ${d < 0 ? "low" : "high"}.`;
}

// ---------------- the brew's record ----------------
export type DayEvent = { at: string; text: string; step?: string; photo?: string; key?: ReadKey; value?: number };
/** add to the brew's record (and set a reading), merged with what's on the server so nothing else is lost */
export async function logToBrew(brewId: string, ev: Omit<DayEvent, "at">, set?: Partial<Record<ReadKey, number>>, stepDone?: { id: string; title: string }) {
  const sb = createClient();
  const { data } = await sb.from("dp_brews").select("measured").eq("id", brewId).maybeSingle();
  const m = (data?.measured || {}) as Record<string, unknown> & { day?: { log?: DayEvent[]; notes?: { at: string; step?: string; text?: string; photo?: string }[]; steps?: Record<string, { title: string; at: string }> } };
  const at = new Date().toISOString();
  const day = { ...(m.day || {}) };
  day.log = [...(day.log || []), { ...ev, at }];
  // photos and notes also go with the step they were taken on, as the brew page has always shown them
  if (ev.photo || ev.text && !ev.key && /^Note: /.test(ev.text)) day.notes = [...(day.notes || []), { at, step: ev.step, text: ev.text?.replace(/^Note: /, "") || undefined, photo: ev.photo }];
  if (stepDone) day.steps = { ...(day.steps || {}), [stepDone.id]: { title: stepDone.title, at } };
  const next = { ...m, ...(set || {}), day };
  const { error } = await sb.from("dp_brews").update({ measured: next }).eq("id", brewId);
  if (!error) window.dispatchEvent(new CustomEvent("dp-brew-measured", { detail: { id: brewId, measured: next } }));
  return error?.message;
}

// ---------------- where it's brewed today: outside takes the weather right now (it sets the boil-off, so the water) ----------------
/** the weather right where you are (the phone's location, else the equipment's brewing place): Open-Meteo, free, no key */
export async function weatherNow(place?: { lat: number; lon: number }): Promise<Weather> {
  const at = await new Promise<{ lat: number; lon: number }>((res) => {
    if (!("geolocation" in navigator)) return place ? res(place) : res({ lat: 0, lon: 0 });
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lon: p.coords.longitude }), () => res(place || { lat: 0, lon: 0 }), { timeout: 8000, maximumAge: 600000 });
  });
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${at.lat.toFixed(3)}&longitude=${at.lon.toFixed(3)}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,surface_pressure&temperature_unit=fahrenheit&wind_speed_unit=mph`;
  const j = await (await fetch(u)).json();
  return { tempF: Math.round(j.current.temperature_2m), rh: Math.round(j.current.relative_humidity_2m), windMph: Math.round(j.current.wind_speed_10m), pressureIn: Math.round(j.current.surface_pressure * 0.02953 * 100) / 100, at: new Date().toISOString() };
}
export const wxText = (w: Weather) => `${w.tempF}°F · ${w.rh}% humidity · ${w.windMph} mph wind${w.pressureIn ? ` · ${w.pressureIn} inHg` : ""}`;
/** the first thing on brew day (Nick, Dec 6 2026: "are you brewing outside? Yes, take the weather… so that you know how much water to go in") */
export async function setBrewPlace(brewId: string, outside: boolean, w?: Weather) {
  const sb = createClient();
  const { data } = await sb.from("dp_brews").select("recipe_snapshot, measured").eq("id", brewId).maybeSingle();
  if (!data) return "Brew not found";
  const snap = { ...(data.recipe_snapshot as Recipe) };
  if (outside && w) { snap.weather = w; snap.equipment = { ...snap.equipment, indoors: false }; }
  else { delete snap.weather; snap.equipment = { ...snap.equipment, indoors: true }; }
  const m = (data.measured || {}) as Record<string, unknown> & { day?: { log?: DayEvent[] } };
  const at = new Date().toISOString();
  const day = { ...(m.day || {}), place: outside ? "outside" : "inside", log: [...(m.day?.log || []), { at, text: outside && w ? `Brewing outside: ${wxText(w)}` : "Brewing inside" }] };
  const measured = { ...m, weather: outside ? w : undefined, day };
  const { error } = await sb.from("dp_brews").update({ recipe_snapshot: snap, measured }).eq("id", brewId);
  if (error) return error.message;
  window.dispatchEvent(new CustomEvent("dp-brew-measured", { detail: { id: brewId, measured } }));
  window.dispatchEvent(new CustomEvent("dp-brew-recipe", { detail: { id: brewId, recipe: snap } }));
  window.dispatchEvent(new Event("dp-brewday-changed"));
}

/**
 * What was really used (Nick, Dec 6 2026: "tell someone… on the brew day, hey, I didn't have rice hulls. That should affect
 * the water"): the brew's own recipe takes the amount (0 takes it out), so the water, strike and gravity follow; the
 * recipe itself never changes, and the brew's record says what changed.
 */
export async function setUsed(brewId: string, kind: "ferm" | "hop" | "yeast", i: number, qty: number) {
  const sb = createClient();
  const { data } = await sb.from("dp_brews").select("recipe_snapshot, measured").eq("id", brewId).maybeSingle();
  if (!data) return "Brew not found";
  const snap = { ...(data.recipe_snapshot as Recipe) };
  let text = "";
  if (kind === "ferm") {
    const f = snap.ferms[i]; if (!f) return "Not on the brew";
    text = qty > 0 ? `Used ${r1(qty, 2)} lb ${f.name} (planned ${r1(f.lb, 2)})` : `Didn't use ${f.name} (planned ${r1(f.lb, 2)} lb)`;
    snap.ferms = qty > 0 ? snap.ferms.map((x, k) => (k === i ? { ...x, lb: qty } : x)) : snap.ferms.filter((_, k) => k !== i);
  } else if (kind === "yeast") {
    const y = snap.yeasts[i]; if (!y) return "Not on the brew";
    text = qty > 0 ? `Used ${r1(qty, 1)} × ${y.name} (planned ${y.packs})` : `Didn't use ${y.name} (planned ${y.packs})`;
    snap.yeasts = qty > 0 ? snap.yeasts.map((x, k) => (k === i ? { ...x, packs: qty } : x)) : snap.yeasts.filter((_, k) => k !== i);
  } else {
    const h = snap.hops[i]; if (!h) return "Not on the brew";
    text = qty > 0 ? `Used ${r1(qty, 2)} oz ${h.name} (planned ${r1(h.oz, 2)})` : `Didn't use ${h.name} (planned ${r1(h.oz, 2)} oz)`;
    snap.hops = qty > 0 ? snap.hops.map((x, k) => (k === i ? { ...x, oz: qty } : x)) : snap.hops.filter((_, k) => k !== i);
  }
  const m = (data.measured || {}) as Record<string, unknown> & { day?: { log?: DayEvent[] } };
  const measured = { ...m, day: { ...(m.day || {}), log: [...(m.day?.log || []), { at: new Date().toISOString(), text }] } };
  const { error } = await sb.from("dp_brews").update({ recipe_snapshot: snap, measured }).eq("id", brewId);
  if (error) return error.message;
  window.dispatchEvent(new CustomEvent("dp-brew-measured", { detail: { id: brewId, measured } }));
  window.dispatchEvent(new CustomEvent("dp-brew-recipe", { detail: { id: brewId, recipe: snap } }));
  window.dispatchEvent(new Event("dp-brewday-changed"));
}

/** today, on this phone's clock, as YYYY-MM-DD */
export const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/**
 * Start the brew day (Nick, Dec 6 2026: the dashboard's "Get started" "starts the whole day"; the brew page's Start brew
 * day too): a planned brew becomes today's, the start is written and logged, and the bar on every page is told.
 */
export async function startBrewDay(brewId: string) {
  const sb = createClient();
  const { data } = await sb.from("dp_brews").select("status, brewed_on, measured").eq("id", brewId).maybeSingle();
  if (!data) return "Brew not found";
  const td = todayLocal();
  const m = (data.measured || {}) as Record<string, unknown> & { day?: { log?: DayEvent[]; startedAt?: string } };
  const at = new Date().toISOString();
  const measured = { ...m, day: { ...(m.day || {}), startedAt: at, log: [...(m.day?.log || []), { at, text: "Started brew day" }] } };
  const patch: Record<string, unknown> = { measured, day_live: { ...EMPTY, at: Date.now() } };
  if (data.status === "planned" || data.brewed_on !== td) { patch.status = "brewed"; patch.brewed_on = td; }
  const { error } = await sb.from("dp_brews").update(patch).eq("id", brewId);
  if (error) return error.message;
  // a fresh day starts at step 1 with no timers left from before
  try { localStorage.removeItem(dayKey(brewId)); } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent("dp-brew-measured", { detail: { id: brewId, measured } }));
  window.dispatchEvent(new Event("dp-brewday-changed"));
}

/**
 * Take what was measured out of the inventory (Nick, Dec 6 2026: when the grains are measured, "everything was here, I
 * counted it as exactly as it should, debit it from the inventory"): each item is matched to the shelf by name (exact,
 * else one name holding the other), its amount comes off (never below 0), and the brew's record says what came off.
 */
export async function takeFromStock(brewId: string, items: { kind: "fermentable" | "hop" | "yeast"; name: string; code?: string; qty: number; unit: string }[]) {
  const sb = createClient();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { error: "Not signed in" };
  const { data: rows } = await sb.from("dp_ingredients").select("id, kind, name, in_stock, data").eq("owner_id", u.user.id).in("kind", ["fermentable", "hop", "yeast"]);
  // the same ingredient can sit on the shelf in several rows (two lots of Magnum): the one with enough on hand first
  const shelf = [...(rows || [])].sort((a, b) => (Number(b.in_stock) || 0) - (Number(a.in_stock) || 0));
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const took: string[] = [], missing: string[] = [];
  for (const it of items.filter((x) => x.qty > 0)) {
    const mine = shelf.filter((x) => x.kind === it.kind);
    const codeOf = (x: { data: unknown }) => norm(String((x.data as { code?: string } | null)?.code || ""));
    const hit = (it.code ? mine.find((x) => codeOf(x) && codeOf(x) === norm(it.code!) && (Number(x.in_stock) || 0) > 0) : undefined)
      || mine.find((x) => norm(x.name) === norm(it.name) && (Number(x.in_stock) || 0) >= it.qty) || mine.find((x) => norm(x.name) === norm(it.name))
      || mine.find((x) => norm(x.name).includes(norm(it.name)) || norm(it.name).includes(norm(x.name)));
    if (!hit) { missing.push(it.name); continue; }
    const before = Number(hit.in_stock) || 0, after = Math.max(0, Math.round((before - it.qty) * 1000) / 1000);
    const { error } = await sb.from("dp_ingredients").update({ in_stock: after }).eq("id", hit.id);
    if (error) return { error: error.message };
    hit.in_stock = after;
    took.push(`${r1(it.qty, 2)} ${it.unit} ${hit.name} (${r1(before, 2)} → ${r1(after, 2)})`);
  }
  if (took.length || missing.length) await logToBrew(brewId, { text: `${took.length ? `Taken out of inventory: ${took.join(" · ")}` : ""}${missing.length ? `${took.length ? ". " : ""}Not in the inventory: ${missing.join(", ")}` : ""}` });
  return { took, missing };
}

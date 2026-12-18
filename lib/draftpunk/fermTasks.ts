import type { FermStep, Recipe } from "./types";

/**
 * The jobs a fermenting beer needs from you, worked out from its schedule (Nick, Dec 17 2026: "a tool at the top of the
 * page when there's a task to do… it should say dry hop, Repeat Offender, right now, and Mark completed… and tell you
 * how far past you are"): the dry hop when its step begins (or its hops' days before the crash), CO2 on the fermenter
 * before a cold crash, and kegging once the schedule's last step is done. Each is done once it's marked, or gone once it's ignored.
 */
export type FermTask = { key: string; kind: "dryhop" | "crash" | "keg"; title: string; detail: string; dueAt: number; brewId: string; beer: string };
/**
 * A job that can't wait (the dry hop at its time, CO2 on before a crash) goes in the bar at the top of every page; one
 * that keeps (kegging a finished beer, which can sit cold for days) only shows as "Ready to keg" on the dashboard
 * (Nick, Dec 18 2026: "I don't want every time I pull up the software to see this banner… the dry hops was great… that
 * was like a time sensitive action")
 */
export const urgent = (t: FermTask) => t.kind !== "keg";
export type TaskBrew = {
  id: string; brewed_on: string; recipe_snapshot?: Partial<Recipe> | null;
  measured?: { autopilot?: { on?: boolean; stage?: number; stageStart?: string }; tasks?: Record<string, string>;
    /** jobs waved off with Ignore: not done, nothing taken out or changed, just not shown again (Nick, Dec 18 2026) */
    ignored?: Record<string, string> } | null;
};

const DAY = 86400000;
const crashStep = (from: FermStep | undefined, to: FermStep) => !!from && to.tempF <= 40 && from.tempF - to.tempF >= 15;

/** when each step of the schedule starts, ms: from the autopilot's current step when it's running, else from the brew date */
export function stepStarts(b: TaskBrew): number[] {
  const steps = (b.recipe_snapshot?.ferment || []) as FermStep[];
  const ap = b.measured?.autopilot;
  const out: number[] = [];
  if (ap?.on && ap.stageStart != null && ap.stage != null) {
    const cur = Math.min(ap.stage, steps.length - 1), at = new Date(ap.stageStart).getTime();
    let t = at;
    for (let i = cur - 1; i >= 0; i--) { t -= (steps[i].days || 0) * DAY; out[i] = t; }
    t = at;
    for (let i = cur; i < steps.length; i++) { out[i] = t; t += (steps[i].days || 0) * DAY; }
    out[steps.length] = t;
  } else {
    let t = new Date(b.brewed_on + "T20:00:00").getTime();
    for (let i = 0; i < steps.length; i++) { out[i] = t; t += (steps[i].days || 0) * DAY; }
    out[steps.length] = t;
  }
  return out;
}

export function fermTasks(b: TaskBrew, now = Date.now()): FermTask[] {
  const r = b.recipe_snapshot || {};
  const steps = (r.ferment || []) as FermStep[];
  if (!steps.length) return [];
  const starts = stepStarts(b), done = { ...(b.measured?.ignored || {}), ...(b.measured?.tasks || {}) }, beer = r.name || "Beer";
  const out: FermTask[] = [];
  const dry = (r.hops || []).filter((h) => h.use === "dry_hop");
  if (dry.length) {
    const named = steps.findIndex((s) => /dry\s*-?hop/i.test(s.name));
    const crash = steps.findIndex((s, i) => crashStep(steps[i - 1], s));
    const longest = Math.max(...dry.map((h) => h.days || 0));
    const dueAt = named >= 0 ? starts[named] : crash >= 0 && longest ? starts[crash] - longest * DAY : NaN;
    if (Number.isFinite(dueAt) && !done.dryhop)
      out.push({ key: "dryhop", kind: "dryhop", title: `Dry hop ${beer}`, detail: dry.map((h) => `${h.oz} oz ${h.name}`).join(" · "), dueAt, brewId: b.id, beer });
  }
  steps.forEach((s, i) => {
    // once the crash is half a day under way, the moment has passed: nothing left to do for it
    if (!crashStep(steps[i - 1], s) || done[`crash${i}`] || now > starts[i] + 12 * 3600000) return;
    out.push({ key: `crash${i}`, kind: "crash", title: `Get CO2 on ${beer} before the cold crash`, detail: `${s.name} to ${s.tempF}°F: leave the purged keg on the gas line or open the CO2 to the fermenter, so it can't pull a vacuum`, dueAt: starts[i] - 2 * 3600000, brewId: b.id, beer });
  });
  if (!done.keg) out.push({ key: "keg", kind: "keg", title: `Keg ${beer}`, detail: "The schedule is done: keg it, then link the keg to the brew", dueAt: starts[steps.length], brewId: b.id, beer });
  return out;
}

/** "49 min past", "2 h past", "in 20 min", "now" */
export function dueText(dueAt: number, now = Date.now()) {
  const m = Math.round((now - dueAt) / 60000), a = Math.abs(m);
  const span = a < 60 ? `${a} min` : a < 48 * 60 ? `${Math.round(a / 60)} h` : `${Math.round(a / 1440)} days`;
  return a < 2 ? "now" : m > 0 ? `${span} past` : `in ${span}`;
}

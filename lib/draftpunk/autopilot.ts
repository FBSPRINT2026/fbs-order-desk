/**
 * Fermentation autopilot (Nick, Nov 24 2026): walks a batch through its fermentation steps from its Tilt readings and the
 * clock, says what the chamber's setpoint should be, and raises alarms (temperatures out of range, a chamber off its
 * setpoint, a silent Tilt, a stalled fermentation, time to spund). Pure: the cron (app/api/cron/draftpunk) loads the
 * readings, calls decide(), and does the setting, logging and emailing.
 */
import { calcRecipe, co2Harvest, r1, sgFmt, spundPlan, valvePsi } from "./calc";
import type { FermStep, Recipe } from "./types";

export type Reading = { sg: number | null; temp_f: number | null; set_f?: number | null; source: string; read_at: string };
export type AutoState = { on: boolean; stage: number; stageStart: string; startedAt: string; events: { at: string; text: string }[]; lastAlert?: Record<string, string>;
  /** the setpoint the autopilot last sent the chamber */
  sentF?: number;
  /** holding the beer on its step's temperature (Nick, Dec 7 2026: "monitor that and make those adjustments"): how far the
   *  chamber is set under the step's temperature (above, if negative) to keep the beer itself there, and when it last moved */
  trim?: number; trimAt?: string; hold?: boolean };
/** once: a heads-up sent one time per brew (harvest, spund), not a problem repeated every 6 hours */
export type Alarm = { key: string; text: string; once?: boolean };
export type Decision = { stage: number; step?: FermStep; targetF?: number; /** what the chamber should be set to: the step's temperature, trimmed to hold the beer there */ setF?: number; trim: number; trimNote?: string; advanced?: string; done: boolean; alarms: Alarm[]; progress: number; sg?: number; fg: number; og?: number };

/** setpoints autopilot will ever send */
export const SAFE_MIN_F = 28, SAFE_MAX_F = 80;
export const clampSet = (f: number) => Math.min(SAFE_MAX_F, Math.max(SAFE_MIN_F, Math.round(f)));

const hrs = (a: string, b: string | number) => (new Date(b).getTime() - new Date(a).getTime()) / 3600000;

/** ready-made schedules */
export const FERMENT_PRESETS: { name: string; steps: FermStep[] }[] = [
  { name: "Ale, free-rise diacetyl rest", steps: [
    { name: "Primary", days: 4, tempF: 66, until: "progress", untilVal: 75 },
    { name: "Diacetyl rest", days: 3, tempF: 70, until: "stable", untilVal: 48 },
    { name: "Cold crash", days: 2, tempF: 34, until: "days" } ] },
  { name: "Lager with diacetyl rest", steps: [
    { name: "Primary", days: 7, tempF: 50, until: "progress", untilVal: 65 },
    { name: "Diacetyl rest", days: 3, tempF: 64, until: "stable", untilVal: 48 },
    { name: "Step down", days: 2, tempF: 45, until: "days" },
    { name: "Lager", days: 21, tempF: 34, until: "days" } ] },
  { name: "Pressure lager (Fermzilla)", steps: [
    { name: "Primary under pressure", days: 6, tempF: 64, psi: 12, until: "near_fg", untilVal: 4 },
    { name: "Spund and finish", days: 3, tempF: 66, psi: 25, until: "stable", untilVal: 48 },
    { name: "Cold crash and lager", days: 14, tempF: 34, psi: 25, until: "days" } ] },
  { name: "Hazy IPA (dry hop at the end)", steps: [
    { name: "Primary", days: 3, tempF: 66, until: "near_fg", untilVal: 6 },
    { name: "Finish and dry hop", days: 3, tempF: 68, until: "stable", untilVal: 36 },
    { name: "Cold crash", days: 2, tempF: 34, until: "days" } ] },
  { name: "Kveik, hot", steps: [
    { name: "Primary", days: 3, tempF: 90, until: "stable", untilVal: 24 },
    { name: "Cold crash", days: 2, tempF: 34, until: "days" } ] },
];

/** a step's "moves on when" in words */
export function untilText(s: FermStep) {
  switch (s.until) {
    case "progress": return `when it's ${s.untilVal ?? 75}% of the way to FG`;
    case "near_fg": return `within ${s.untilVal ?? 3} points of FG`;
    case "stable": return `when gravity holds for ${s.untilVal ?? 48} h`;
    default: return `after ${s.days} days`;
  }
}

/** a step that chills a fermenting beer hard (a cold crash): the beer takes up CO2 as it cools and can suck back */
const crashing = (from: FermStep, to: FermStep) => to.tempF <= 40 && from.tempF - to.tempF >= 15;

/** the brewer's clock: hour of the day where they are */
const localHour = (t: number, tz: string) => Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(t));
const clock = (t: number, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" }).format(t);
/** asleep or not around to do anything: 10 PM to 7 AM */
export const quietAt = (t: number, tz = "America/Chicago") => { const h = localHour(t, tz); return h >= 22 || h < 7; };

/**
 * How fast the gravity is falling, points per hour, from a straight line through the last 8 hours of Tilt readings
 * (a single Tilt reading jumps a few points; the line through 30 of them doesn't). Undefined with too few readings.
 */
export function gravityPace(grav: { sg: number; read_at: string }[], now: number) {
  const pts = grav.filter((g) => now - new Date(g.read_at).getTime() <= 8 * 3600000);
  if (pts.length < 8) return undefined;
  const xs = pts.map((g) => new Date(g.read_at).getTime() / 3600000), ys = pts.map((g) => g.sg * 1000);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, den = 0; xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  if (!den) return undefined;
  const slope = num / den; // points per hour (negative while fermenting)
  return { perHr: -slope, nowSg: (my + slope * (now / 3600000 - mx)) / 1000 };
}

export function decide(r: Recipe, st: AutoState, tilt: Reading[], chamber: Reading[], opts: { og?: number; now?: number; beerTolF?: number; chamberTolF?: number; tz?: string }): Decision {
  const now = opts.now ?? Date.now();
  const fg = calcRecipe(r).fg;
  const steps = r.ferment;
  const grav = tilt.filter((x) => x.sg != null) as (Reading & { sg: number })[];
  const last = grav[grav.length - 1];
  const og = opts.og || grav[0]?.sg;
  const progress = og && last ? Math.max(0, Math.min(1.5, (og - last.sg) / Math.max(og - fg, 0.001))) * 100 : 0;
  let stage = Math.min(st.stage, Math.max(steps.length - 1, 0));
  let advanced: string | undefined;
  const step = steps[stage];
  if (step && stage < steps.length - 1) {
    const inStage = hrs(st.stageStart, now);
    const since = grav.filter((x) => new Date(x.read_at).getTime() >= new Date(st.stageStart).getTime());
    let go = false, why = "";
    if (!step.until || step.until === "days") { go = inStage >= step.days * 24; why = `${step.days} days done`; }
    else if (step.until === "progress" && last) { go = progress >= (step.untilVal ?? 75); why = `${r1(progress, 0)}% of the way to FG (${sgFmt(last.sg)})`; }
    else if (step.until === "near_fg" && last) { go = last.sg <= fg + (step.untilVal ?? 3) / 1000; why = `${sgFmt(last.sg)} is within ${step.untilVal ?? 3} points of FG`; }
    else if (step.until === "stable" && last) {
      const h = step.untilVal ?? 48;
      const old = since.filter((x) => hrs(x.read_at, last.read_at) >= h).pop();
      go = !!old && Math.abs(old.sg - last.sg) <= 0.001; why = `gravity steady at ${sgFmt(last.sg)} for ${h} h`;
    }
    if (go) { stage += 1; const nx = steps[stage]; advanced = `${step.name} → ${nx.name}: ${why}${nx.psi && nx.psi !== step.psi ? `. Set the spunding valve to ${nx.psi} PSI` : ""}${crashing(step, nx) ? ". Keep the keg on the gas line or open the CO2 to the fermenter (about 12 PSI) so it can't pull a vacuum as it chills" : ""}`; }
  }
  const cur = steps[stage];
  // a warming step rises gradually: the first degree right away, then one more every riseHrsPerF hours, and never
  // under the beer's own temperature (if the yeast is warming it faster, follow it up), capped at the step's
  // temperature. A cooling step (a crash) goes straight there.
  let targetF = cur ? clampSet(cur.tempF) : undefined;
  const prevF = stage > 0 ? steps[stage - 1]?.tempF : undefined, per = cur?.riseHrsPerF ?? 3;
  if (cur && prevF != null && cur.tempF > prevF && per > 0) {
    let t = Math.min(cur.tempF, prevF + 1 + Math.floor((advanced ? 0 : hrs(st.stageStart, now)) / per));
    const bt = tilt.slice(-3).map((x) => x.temp_f).filter((v): v is number => v != null);
    if (bt.length && hrs(tilt[tilt.length - 1].read_at, now) < 1) t = Math.max(t, Math.min(cur.tempF, Math.floor(bt.reduce((a, v) => a + v, 0) / bt.length)));
    targetF = clampSet(t);
  }

  // hold the beer, not the air: a fermentation makes its own heat, so when the Tilt says the beer runs warm (or cold) of
  // the step's temperature the chamber goes a degree under (or over) it, one degree at most every 45 minutes, up to 6°F
  // under or 3°F over; a new step starts from no trim, and a crash (35°F or less) is never trimmed
  let trim = advanced ? 0 : st.trim || 0, trimNote: string | undefined;
  const tb = tilt.slice(-3).map((x) => x.temp_f).filter((v): v is number => v != null);
  if (st.hold !== false && targetF != null && targetF > 35 && !advanced && tb.length >= 2 && hrs(tilt[tilt.length - 1].read_at, now) < 1 && (!st.trimAt || hrs(st.trimAt, now) >= 0.75)) {
    const beer = tb.reduce((a, v) => a + v, 0) / tb.length, err = beer - targetF;
    const next = err > 1 ? Math.min(6, trim + 1) : err < -1 ? Math.max(-3, trim - 1) : Math.abs(err) <= 0.5 && trim !== 0 && hrs(st.stageStart, now) > 72 ? trim + (trim > 0 ? -1 : 1) : trim;
    if (next !== trim) { trimNote = `Beer at ${r1(beer, 1)}°F, ${cur!.name} wants ${targetF}°F: chamber to ${clampSet(targetF - next)}°F`; trim = next; }
  }
  const setF = targetF != null ? clampSet(targetF - (targetF > 35 ? trim : 0)) : undefined;

  // alarms
  const alarms: Alarm[] = [];
  // before a cold crash (Nick, Dec 8 2026: his chamber has a CO2 line in so the crash "has CO2 to suck back"): a
  // heads-up while he's awake, up to 18 hours ahead, to open the CO2 to the fermenter before it starts chilling
  const nxt = steps[stage + 1];
  if (cur && nxt && crashing(cur, nxt) && (!cur.until || cur.until === "days")) {
    const at = new Date(st.stageStart).getTime() + cur.days * 24 * 3600000, hrsTo = advanced ? 0 : (at - now) / 3600000;
    if (hrsTo > 0 && hrsTo <= 18) alarms.push({ key: `crash-co2-${stage}`, once: true, text: `Cold crash around ${clock(at, opts.tz || "America/Chicago")}: the beer takes up CO2 as it chills to ${nxt.tempF}°F. Leave the purged keg on the gas line (it gives its CO2 back) or open the CO2 line to the fermenter at about 12 PSI before then, so it never pulls a vacuum.` });
  }
  const beerTol = opts.beerTolF ?? 4, chTol = opts.chamberTolF ?? 5;
  const tl = tilt.slice(-3);
  if (targetF != null && tl.length >= 2 && !advanced) {
    const t = tl.map((x) => x.temp_f).filter((v): v is number => v != null);
    // allow a day to reach a new step's temperature before calling it out of range
    if (t.length >= 2 && hrs(st.stageStart, now) > 24 && t.every((v) => Math.abs(v - targetF) > beerTol))
      alarms.push({ key: "beer-temp", text: `Beer is ${r1(t[t.length - 1], 1)}°F; ${cur!.name} wants ${targetF}°F (±${beerTol}).` });
  }
  const cl = chamber.slice(-4);
  if (cl.length >= 3 && cl.every((x) => x.temp_f != null && x.set_f != null && Math.abs(x.temp_f! - x.set_f!) > chTol) && hrs(cl[0].read_at, cl[cl.length - 1].read_at) >= 1)
    alarms.push({ key: "chamber-off", text: `Chamber is ${r1(cl[cl.length - 1].temp_f!, 1)}°F but set to ${cl[cl.length - 1].set_f}°F for over an hour.` });
  if (tilt.length && hrs(tilt[tilt.length - 1].read_at, now) > 2)
    alarms.push({ key: "tilt-quiet", text: `No Tilt reading for ${r1(hrs(tilt[tilt.length - 1].read_at, now), 0)} hours (battery, range, or the phone/TiltPi logging stopped).` });
  if (last && progress < 90) {
    const dayTwo = grav.filter((x) => hrs(x.read_at, last.read_at) >= 48).pop();
    if (dayTwo && Math.abs(dayTwo.sg - last.sg) <= 0.001 && last.sg > fg + 0.004) alarms.push({ key: "stalled", text: `Gravity has sat at ${sgFmt(last.sg)} for 2 days, still ${r1((last.sg - fg) * 1000, 0)} points above the expected FG.` });
  }
  if (r.carb.method === "spund" && last) {
    const sp = spundPlan(fg, r.carb.vols, Math.max(...steps.map((s) => s.tempF), 60), r.carb.spundPts);
    // CO2 harvest (Nick, Dec 7 2026: "tell me when to start harvesting CO2 and attach the spunding valve"): once the
    // gravity has dropped 4 points the yeast has pushed the air out of the headspace, so what comes off is clean CO2
    // for purging kegs, until the spunding valve goes on
    const ogNow = og;
    if (r.carb.harvest && ogNow && last.sg <= ogNow - 0.004 && last.sg > sp.capSg + 0.0005) {
      const h = co2Harvest(ogNow, fg, r.equipment.batchGal || 5, sp.capSg);
      alarms.push({ key: "harvest", once: true, text: `Hook up the keg purge: ${sgFmt(last.sg)}, fermenting hard and the headspace air is gone. Fermzilla gas post → the empty keg's gas post, the keg's liquid post → the spunding valve set low (2–3 PSI) so the CO2 flushes through the keg. About ${h.kegs} kegs' worth comes off before ${sgFmt(sp.capSg)}, when you turn the valve up to hold.` });
    }
    // keep well under the fermenter's rating (a Fermzilla's 35 PSI → 21) and finish carbonating in the keg
    const psi = valvePsi(sp.psi, r.equipment);
    // looking ahead (Nick, Dec 8 2026: "I can't add at 2 o'clock in the morning… you should've sent me that at lunch
    // saying OK tonight you need to have this spunding valve on before you go to bed"): from the gravity's pace, when it
    // reaches the spund point; when that's while he's asleep (or soon), say so while he's up, with a time to do it by.
    // A few points early costs nothing; late loses the carbonation.
    const tz = opts.tz || "America/Chicago", pace = gravityPace(grav, now);
    if (pace && pace.perHr > 0.05 && pace.nowSg > sp.capSg + 0.0005) {
      const at = now + ((pace.nowSg - sp.capSg) * 1000 / pace.perHr) * 3600000, hrsTo = (at - now) / 3600000;
      if (hrsTo <= 20) {
        // a young fermentation speeds up (Dec 7: 1 PM's pace said 7:36 AM; it got there at 2 AM), so plan on the early side
        const early = at - Math.max(2, hrsTo * 0.3) * 3600000;
        const by = quietAt(early, tz) ? "before bed tonight" : `by about ${clock(early, tz)}`;
        alarms.push({ key: "spund-soon", once: true, text: `Spunding valve on ${by}: at ${sgFmt(pace.nowSg)} and dropping about ${r1(pace.perHr * 24, 0)} points a day, it reaches ${sgFmt(sp.capSg)} around ${clock(at, tz)}, maybe as early as ${clock(early, tz)}. A few points early is fine; late loses carbonation.` });
      }
    }
    if (last.sg <= sp.capSg + 0.0005 && last.sg > fg - 0.002) alarms.push({ key: "spund", once: true, text: `Time to spund: ${sgFmt(last.sg)}, ${r1((last.sg - fg) * 1000, 0)} points from FG. Turn the spunding valve (on the end of the keg) up to ${r1(psi, 0)} PSI${psi < sp.psi ? ` (full carbonation would need ${r1(sp.psi, 0)}; top it up in the keg)` : ""}.` });
  }
  return { stage, step: cur, targetF, setF, trim, trimNote, advanced, done: stage >= steps.length - 1, alarms, progress, sg: last?.sg, fg, og };
}

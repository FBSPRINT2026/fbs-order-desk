/**
 * Production scheduling: our machines, the time standards used to figure how long a job takes, the estimate itself,
 * and the "where should this go" suggestion. All numbers live in Settings → Production and can be tuned; they start
 * from industry averages (see the notes on each) and get corrected from the shop's own job-time logs.
 */
import { printedLines, type Group, type Order } from "@/lib/pricing";

export type MachineType = "screen" | "embroidery" | "heat";
export type Machine = {
  id: string; name: string; type: MachineType;
  /** screen: print heads / colors it can run; embroidery: heads (pieces sewn at once) */
  colors: number; heads: number;
  /** screen: flash-cure units it has (default 2). A flash sits in a head's spot, so each flash a job needs is one
   *  color less; more than it can hold in one pass means printing it in two rounds (twice the press time). */
  flashes?: number;
  /** screen: the press turns the other way (load on the left of the operator, head 1 to the left): Presses 1 and 3 */
  mirror?: boolean;
  /** today: where the crew's press operator is on the time clock (uAttend), attached by the calendar */
  clock?: ClockState;
  /** today's time off the press from the operator's own punches (clocked out and back in: lunch, a break), by day:
   *  they replace the planned lunch and pause whatever was printing (Nov 12, Nick: "if the press operator clocks out…
   *  that marks their lunch") */
  away?: Record<string, [number, number, string][]>;
  /** this pay week, from the time clock: each crew member's hours so far and on pace for, and `head` = how far the
   *  busiest one is ahead of the crew's schedule (minutes; overtime starts that much sooner). Attached by the calendar. */
  crewHours?: { ws: string; head: number; who: string | null; members: { id: string; name: string; role: string; worked: number; projected: number; missing: boolean }[] };
  /** when its day starts (minutes after midnight, 420 = 7:00 AM), hours it runs a day, and which days (0 = Sunday) */
  startMin: number; hoursPerDay: number; days: number[];
  /** Printavo status text that puts a job on this machine (until go-live), e.g. "Press 1" */
  pvMatch: string;
  active: boolean;
  /** this machine's own speed vs the standard (1 = standard, 1.2 = 20% faster) */
  speed: number;
  /** learned from its press operator's runs (lib/runLearn.ts): their time ÷ the standard time (0.85 = 15% faster); who, and from how many jobs */
  pace?: number; paceWho?: string; paceN?: number;
  /** the crew that runs it (Settings → Production → Crews); its hours replace the machine's own */
  crew?: string;
  /** worked out when settings load: this machine's hours for each weekday (0 = Sunday), [start, end] minutes, null = off */
  week?: Shift[];
  /** warm-up / lunch for this machine (its crew's lunch time), worked out when settings load */
  brk?: Breaks;
  /** how its crew runs vs the standard (setup, printing, darks…), worked out when settings load */
  skill?: CrewSkill;
  /** dates it isn't running (its crew's or its own days off), attached by the calendar */
  off?: Record<string, string>;
  /** downtime or reduced capacity for part of a day: date → [start, end, why, rate][], rate 0 = stopped,
   *  0.5 = running at half speed (operator out: jobs take twice as long). Attached by the calendar. */
  down?: Record<string, Down[]>;
  /** extra shifts outside the regular schedule (a Saturday 10–2): date → [start, end], attached by the calendar */
  extra?: Record<string, [number, number]>;
  /** Equipment Status (a problem right now), attached by the calendar: `colors` / `speed` are already the working
   *  numbers when it's set; `full` is how many colors / heads it has when everything works */
  issue?: EquipIssue;
  /** screen: what sits at each print head, head 1 first (after the load station), from Equipment Status → press layout */
  layout?: Station[];
  /** screen: heads taken on every job by the roller screen and cool-down stations (from the press layout) */
  rollers?: number;
};
/**
 * One print head on a screen press: printing, a flash-cure unit parked there (it takes the head's spot), the head out
 * of service, a flash that's there but not heating, or the roller (a dead screen that rolls the print flat so the
 * shirt's fibers don't show; on the 12-color Gauntlet it lives on head 5), or a cool-down station (a head left empty
 * after a color so the ink cools before the next hit). Load and unload are the two extra stations (not in the list),
 * so a 12-color press has 14 stations.
 */
export type Station = "print" | "flash" | "down" | "flashdown" | "roller" | "cool";
/** the usual setup: a flash after head 1 (the underbase) and the rest spread across the press */
export function defaultLayout(heads: number, flashes: number): Station[] {
  const out: Station[] = Array.from({ length: heads }, () => "print");
  const f = Math.min(flashes, Math.max(0, heads - 1));
  for (let i = 0; i < f; i++) { let k = i === 0 ? 1 : Math.round(1 + (i * (heads - 1)) / f); while (k < heads && out[k] !== "print") k++; if (k < heads) out[k] = "flash"; }
  return out;
}
const STATIONS = new Set(["print", "flash", "down", "flashdown", "roller", "cool"]);
export const validLayout = (x: unknown, heads: number): x is Station[] => Array.isArray(x) && x.length === heads && x.every((s) => STATIONS.has(s as string));
/** heads out, flashes working, flash units on the press */
export const layoutCounts = (l: Station[]) => ({ down: l.filter((s) => s === "down").length, flashes: l.filter((s) => s === "flash").length, units: l.filter((s) => s === "flash" || s === "flashdown").length, broken: l.filter((s) => s === "flashdown").length, rollers: l.filter((s) => s === "roller").length, cools: l.filter((s) => s === "cool").length });
export type EquipIssue = { full: number; fullFlashes: number; flashes: number | null; colors: number | null; speed: number | null; down: boolean; note: string; since: string | null; until: string | null; by: string; at: string };
export type EquipRow = { machine: string; colors_working: number | null; flashes_working?: number | null; stations?: Station[] | null; speed: number | null; down: boolean; note: string; since: string | null; until: string | null; updated_by: string; updated_at: string };
/** a machine with its Equipment Status applied: fewer colors / heads, slower, or down (days off) from `today` until it's back */
export function withIssue(m: Machine, r: EquipRow | undefined, today: string): Machine {
  // the press layout (where the flashes are): it sets how many flash units the press has, fault or not
  if (r && m.type === "screen" && validLayout(r.stations, m.colors)) {
    const over = !!(r.until && r.until <= today), lay = over ? r.stations.map((s) => (s === "down" ? "print" : s === "flashdown" ? "flash" : s)) : r.stations;
    const lc = layoutCounts(lay);
    m = { ...m, layout: lay, flashes: lc.units, ...(lc.rollers + lc.cools ? { rollers: lc.rollers + lc.cools } : {}) };
  }
  if (!r || (!r.down && r.colors_working == null && r.speed == null && r.flashes_working == null)) return m;
  if (r.until && r.until <= today) return m;
  const full = m.type === "screen" ? m.colors : m.heads, work = r.colors_working == null ? null : Math.max(0, Math.min(full, r.colors_working));
  const fullFl = flashesOf(m), fl = r.flashes_working == null || m.type !== "screen" ? null : Math.max(0, Math.min(fullFl, r.flashes_working));
  const out: Machine = { ...m, issue: { full, fullFlashes: fullFl, flashes: fl, colors: work, speed: r.speed, down: r.down, note: r.note, since: r.since, until: r.until, by: r.updated_by, at: r.updated_at } };
  if (work != null) { if (m.type === "screen") out.colors = work; else if (m.type === "embroidery") out.heads = Math.max(1, work); }
  if (r.speed != null) out.speed = (m.speed || 1) * (r.speed / 100);
  if (fl != null) out.flashes = fl;
  if (r.down || work === 0) {
    const off = { ...(m.off || {}) }, why = `Down${r.note ? `: ${r.note}` : ""}`;
    // down until the day it's expected back (the day before `until`), or for the next two months if nobody knows yet
    const last = r.until ? addDay(r.until, -1) : addDay(today, 60);
    for (let d = r.since && r.since > today ? r.since : today; d <= last; d = addDay(d, 1)) off[d] = why;
    out.off = off;
  }
  return out;
}
/** [start, end, why, rate]: minutes after midnight; rate = the share of normal speed (0 = stopped) */
/** [from, to, why, speed (0 = stopped)], and "clock" when it only comes from the time clock (someone not in yet): it keeps work off that time, but the schedule draws no Down box for it (Nov 11, Nick) */
export type Down = [number, number, string, number, ("clock" | undefined)?];
/** [start, end] in minutes after midnight (300 = 5:00 AM, 900 = 3:00 PM) */
export type Shift = [number, number] | null;
/** A press crew and its leader's schedule (hours for each weekday, 0 = Sunday; null = off that day). */
/** Who's on a press crew (employee ids): the press operator runs it, an assistant, and a catcher at the dryer. */
export type CrewMembers = { operator?: string | null; assistant?: string | null; catcher?: string | null };
export const CREW_ROLES: [keyof CrewMembers, string][] = [["operator", "Press Operator"], ["assistant", "Assistant"], ["catcher", "Catcher"]];
/**
 * How a press crew runs compared with the shop standard, per kind of work: 100 = standard, 120 = 20% faster, 80 = 20%
 * slower (Employees → People & Teams → Press Crews sliders). A crew can print fast but set up slow.
 */
export type CrewSkill = { setup: number; teardown: number; run: number; long: number; short: number; dark: number; colors: number };
export const DEFAULT_SKILL: CrewSkill = { setup: 100, teardown: 100, run: 100, long: 100, short: 100, dark: 100, colors: 100 };
export const SKILLS: [keyof CrewSkill, string, string][] = [
  ["setup", "Setup", "registering screens, loading the press"],
  ["teardown", "Teardown", "pulling screens, cleanup"],
  ["run", "Printing speed", "pieces an hour once it's running"],
  ["long", "Long runs", "keeping pace on 500+ piece runs"],
  ["short", "Short runs", "quick turnaround on runs under 150"],
  ["dark", "Darks & underbase", "flashing, white underbase"],
  ["colors", "Many colors", "6+ color jobs: setup and print"],
];
export const LONG_RUN = 500, SHORT_RUN = 150;
export type Crew = { id: string; leader: string; week: Shift[]; skill?: CrewSkill; /** lunch start (minutes after midnight), default the shop's */ lunchAt?: number; /** the crew works through: no lunch on the schedule (Nick, Nov 11: "if Kelsy doesn't take a lunch") */ noLunch?: boolean; members?: CrewMembers };
/** Built into every shift: press warm-up at the start, and a lunch break on long shifts. */
export type Breaks = { warmupMin: number; lunchMin: number; lunchAfterHours: number; lunchAt: number; /** warming the press back up after lunch */ rewarmMin: number };
/** What an hour of press time costs in labor, for weighing overtime / weekend shifts when the schedule is tight. */
export type Labor = { crewSize: number; wage: number; otMultiplier: number };
export const DEFAULT_LABOR: Labor = { crewSize: 3, wage: 17, otMultiplier: 1.5 };
export const DEFAULT_BREAKS: Breaks = { warmupMin: 30, lunchMin: 30, lunchAfterHours: 8, lunchAt: 720, rewarmMin: 10 };
export type ProductionSettings = {
  /** Live clock (Nov 11 2026, Nick): on, the schedule follows the time clock and the press timers (not clocked in yet is
   *  time lost, a job not started moves up to now, an unfinished day rolls to today, punching onto a job starts it); off
   *  (the default while the floor learns to clock in), it's a plan made by hand, like Printavo's: nothing moves on its own. */
  liveClock?: boolean;
  machines: Machine[];
  crews: Crew[];
  screen: {
    /** minutes to set up (register) one screen, and to tear it down — industry rule of thumb 5 and 3 */
    setupPerScreen: number; teardownPerScreen: number;
    /** pieces an hour on an automatic press for a simple (1–2 color) light-shirt job — planning figure 400 */
    baseRate: number;
    /** each color past 4 slows it this much (flashes, more stations to clear) */
    perExtraColor: number;
    /** darks: add a white underbase screen, and run this fraction of the speed (flash) */
    underbaseOnDark: boolean; darkFactor: number;
    /** puff ink: print at this fraction of the speed (thick stencil, extra strokes, careful flash), and set up this many times longer */
    puffFactor: number; puffSetupFactor: number;
    /** hoodies / jackets / fleece, and totes / bags run slower (loading) */
    heavyFactor: number; bagFactor: number;
    /** pockets, sleeves, necks, legs: fiddly locations */
    smallLocFactor: number;
    /** never schedule less than this for one location */
    minMinutes: number;
  };
  embroidery: {
    /** stitches a minute we actually run (flats / caps) — machines are rated 1,000–1,200 but shops run ~600–800 */
    spmFlat: number; spmCap: number;
    /** seconds to swap a hooped garment and start, per run; 0 when someone pre-hoops */
    hoopSecs: number;
    /** seconds per trim / color change, and an average count per design */
    trimSecs: number; trimsPerDesign: number;
    /** thread breaks and fixes: minutes per 10,000 stitches */
    breakMinPer10k: number;
    /** 3D puff: the thinnest and widest stroke it puffs well (inches; Oct 26) */
    puffMinIn?: number; puffMaxIn?: number;
    /** job setup (frames, threading, test sew) and each extra location */
    setupMin: number; extraLocationSetupMin: number;
    /** stitches when the order doesn't say */
    stitches: Record<string, number>;
  };
  heat: { secsPerPiece: number; setupMin: number };
  /** plan this many business days before the in-hands date (packing, shipping) */
  bufferDays: number;
  /** the shop's regular turnaround: business days from order to in-hands */
  turnDays: number;
  breaks: Breaks;
  labor: Labor;
  /** fill a machine's day to this share before suggesting the next day (85% keeps room for surprises) */
  fillTarget: number;
  /** the shop's measured speed vs these standards (from job-time logs): minutes × factor */
  factor: Record<MachineType, number>;
};

const WEEKDAYS = [1, 2, 3, 4, 5];
const m = (id: string, name: string, type: MachineType, colors: number, heads: number, pvMatch: string): Machine => ({ id, name, type, colors, heads, startMin: 420, hoursPerDay: 11, days: WEEKDAYS, pvMatch, active: true, speed: 1 });
/** a crew working the same hours Monday–Friday */
const crew = (id: string, leader: string, start: number, end: number): Crew => ({ id, leader, week: [0, 1, 2, 3, 4, 5, 6].map((d): Shift => (d >= 1 && d <= 5 ? [start, end] : null)) });
export const DEFAULT_PRODUCTION: ProductionSettings = {
  crews: [
    crew("c-miguel", "Miguel", 390, 960), // 6:30 AM – 4 PM
    crew("c-ana", "Ana", 360, 900), // 6 AM – 3 PM
    crew("c-kelsey", "Kelsey", 360, 870), // 6 AM – 2:30 PM
    crew("c-juan", "Juan", 420, 930), // 7 AM – 3:30 PM
  ],
  machines: [
    { ...m("p1", "Press 1 · 12C Gauntlet III", "screen", 12, 1, "Press 1"), crew: "c-miguel", mirror: true },
    { ...m("p2", "Press 2 · 8C Sportsman", "screen", 8, 1, "Press 2"), crew: "c-ana" },
    { ...m("p3", "Press 3 · 8C Sportsman", "screen", 8, 1, "Press 3"), crew: "c-kelsey", mirror: true },
    { ...m("p4", "Press 4 · 10 Color", "screen", 10, 1, "Press 4"), crew: "c-juan" },
    m("e12", "Embroidery · 12 Head", "embroidery", 15, 12, "12 Head"),
    m("e6", "Embroidery · 6 Head", "embroidery", 15, 6, "6 Head"),
    m("e4", "Embroidery · 4 Head", "embroidery", 15, 4, "4 Head"),
    m("e1", "Embroidery · Single Head", "embroidery", 15, 1, "Single Head"),
    m("hp", "Heat Press", "heat", 0, 1, ""),
  ],
  screen: { setupPerScreen: 6, teardownPerScreen: 3, baseRate: 600, perExtraColor: 0.04, underbaseOnDark: true, darkFactor: 0.75, puffFactor: 0.7, puffSetupFactor: 1.5, heavyFactor: 0.67, bagFactor: 0.6, smallLocFactor: 0.6, minMinutes: 15 },
  embroidery: {
    spmFlat: 700, spmCap: 600, hoopSecs: 30, trimSecs: 8, trimsPerDesign: 8, breakMinPer10k: 2, setupMin: 15, extraLocationSetupMin: 5,
    stitches: { "Left Chest": 8000, "Right Chest": 8000, "Cap Front": 8000, "Hat Front": 8000, "Full Front": 15000, "Full Back": 30000, "Sleeve": 5000, "Left Sleeve": 5000, "Right Sleeve": 5000, "Back Neck": 4000, "Nape": 4000, "Pocket": 6000, "default": 8000 },
  },
  heat: { secsPerPiece: 45, setupMin: 10 },
  bufferDays: 1,
  turnDays: 10,
  breaks: DEFAULT_BREAKS,
  labor: DEFAULT_LABOR,
  fillTarget: 0.85,
  factor: { screen: 1, embroidery: 1, heat: 1 },
};
export function mergeProduction(d: unknown): ProductionSettings {
  const p = (d && typeof d === "object" ? d : {}) as Partial<ProductionSettings>;
  const crews: Crew[] = (Array.isArray(p.crews) ? p.crews : DEFAULT_PRODUCTION.crews).map((c) => ({ id: c.id, leader: c.leader || "", week: Array.from({ length: 7 }, (_, i) => normShift(c.week?.[i])), lunchAt: c.lunchAt, noLunch: !!c.noLunch, members: c.members || {}, skill: { ...DEFAULT_SKILL, ...(c.skill || {}) } }));
  const breaks: Breaks = { ...DEFAULT_BREAKS, ...(p.breaks || {}) };
  const machines = (Array.isArray(p.machines) && p.machines.length ? p.machines.map((x) => ({ ...m(x.id, x.name, x.type, x.colors, x.heads, x.pvMatch || ""), ...x })) : DEFAULT_PRODUCTION.machines)
    .map((x) => { const c = x.crew ? crews.find((k) => k.id === x.crew) : undefined; return { ...x, crew: c ? c.id : undefined, week: c ? c.week : ownWeek(x), brk: { ...breaks, lunchAt: c?.lunchAt ?? breaks.lunchAt, ...(c?.noLunch ? { lunchMin: 0, rewarmMin: 0 } : {}) }, skill: c?.skill }; });
  return {
    ...DEFAULT_PRODUCTION, ...p,
    crews, machines, breaks,
    labor: { ...DEFAULT_LABOR, ...(p.labor || {}) },
    screen: { ...DEFAULT_PRODUCTION.screen, ...(p.screen || {}) },
    embroidery: { ...DEFAULT_PRODUCTION.embroidery, ...(p.embroidery || {}), stitches: { ...DEFAULT_PRODUCTION.embroidery.stitches, ...(p.embroidery?.stitches || {}) } },
    heat: { ...DEFAULT_PRODUCTION.heat, ...(p.heat || {}) },
    factor: { ...DEFAULT_PRODUCTION.factor, ...(p.factor || {}) },
  };
}

/* ---------- what a job needs ---------- */

/** One decoration to run: a location on a group of garments. */
export type Step = { /** the garments it prints on (a group and a kind of garment): steps on the same pieces (front + back) count them once, steps on different pieces add up (Nick, Nov 16 2026: #40400's five logo groups showed as 13 pcs, its biggest group) */ pieces?: string; method: MachineType; location: string; colors: number; screens: number; qty: number; dark: boolean; garment: "tee" | "heavy" | "bag" | "cap"; stitches: number; /** no stitch count from a file or the logo: the shop's default per spot was used */ stGuess?: boolean; note: string; /** puff ink (raised print): slower printing, longer setup */ puff?: boolean; /** puff picked as a job condition: its slower printing is already in the speed slider */ puffInSpeed?: boolean;
  /** this print only runs on one press (Imprint.pressOnly, set on the production mockup) */ only?: { id: string; name: string };
  /** times around the press set on the press setup (Imprint.rounds): every piece goes around that many times */ rounds?: number;
  /** staff set how long this print location takes (all its garments together), on the schedule: used as is */ over?: { min: number; by: string };
  /** the art it prints (design + inks): jobs that print the same art share screens, so they run together (artKey) */ art?: string;
  /** an oversized print (Imprint.oversize): slower */ oversize?: boolean };
/** Everything to run on one kind of machine, and the most colors any of it needs. */
export type Need = { type: MachineType; steps: Step[]; needColors: number; qty: number; label: string; /** a hard or easy print: 0.7 = runs at 70% ("When can we print it?" speed) */ speed?: number };

const LIGHT = /\b(white|natural|ash|cream|ivory|light|silver|heather\s*grey|sport\s*grey|pink|yellow|lime|sand|oatmeal|bone|vanilla|butter|mint|sky|baby)\b/i;
const kindOfWords = (text: string): Step["garment"] | null => (/\b(cap|hat|beanie|visor|trucker|snapback)\b/i.test(text) ? "cap" : /\b(tote|bag|backpack|apron)\b/i.test(text) ? "bag" : /\b(hood|hooded|hoodies?|sweats?|sweatshirts?|sweatpants?|joggers?|crew\s*neck|crewnecks?|fleece|jackets?|pullovers?|quarter|zip|full-zip|1\/4-zip)\b/i.test(text) ? "heavy" : null);
/** what each catalog style is called ("562M" → "Jerzees - NuBlend Crewneck Sweatshirt"), seeded by the pages that time jobs
 *  (`seedStyleTitles`), so a line that only says its style number is timed as what it really is (Nov 12, Nick: #50036's 228
 *  Jerzees 562M sweatshirts were timed as tees) */
const STYLE_TITLES = new Map<string, string>();
const styleKey = (x: string) => x.trim().toUpperCase().replace(/\s+/g, "");
export function seedStyleTitles(rows: Record<string, string>) { for (const [k, v] of Object.entries(rows)) if (k && v) STYLE_TITLES.set(styleKey(k), v); }
export const garmentKind = (text: string): Step["garment"] => {
  const w = kindOfWords(text);
  if (w) return w;
  // no garment words: any style number in it that the catalog knows
  for (const tok of text.split(/[\s,/·|]+/)) { const t = tok && STYLE_TITLES.get(styleKey(tok)); const k = t ? kindOfWords(t) : null; if (k) return k; }
  return "tee";
};
const smallLoc = (loc: string) => /\b(pocket|sleeve|neck|nape|leg|hip|cuff|hood)\b/i.test(loc);
export const methodType = (m: string): MachineType => (m === "embroidery" ? "embroidery" : m === "dtf" || m === "dtg" || m === "heat" ? "heat" : "screen");

export function stitchesFor(s: ProductionSettings, location: string, given?: number | null) {
  if (given && given > 0) return given;
  const k = Object.keys(s.embroidery.stitches).find((x) => x.toLowerCase() === location.trim().toLowerCase());
  return s.embroidery.stitches[k || "default"] || 8000;
}

/**
 * The art a print runs (Nov 9, Nick: "jobs with the same imprint should go together… All My Sons run every week because
 * they all have the same imprint… lock by design"): the same design in the same inks is the same screens (or the same
 * DST on an embroidery machine), wherever it's printed, so jobs that share one set up once when they run back to back.
 */
export const artKey = (method: string, designId: string | undefined | null, inks: string | undefined | null, colors: number) =>
  designId ? `${method === "embroidery" ? "e" : method === "screen" ? "s" : "h"}|${designId}|${method === "screen" ? `${colors}|${(inks || "").toLowerCase().replace(/\s+/g, " ").trim()}` : ""}` : "";
/** the art keys a need prints */
export const artsOf = (need: Need) => new Set(need.steps.map((st) => st.art || "").filter(Boolean));

/** What a new order needs, from its groups (garments + imprints). */
export function needsForOrder(s: ProductionSettings, o: Pick<Order, "groups" | "lines" | "number" | "nickname">, groupsIn?: Group[]): Need[] {
  const groups = groupsIn || ((o.groups || []) as Group[]);
  const steps: Step[] = [];
  const pcs = (l: Group["lines"][number]) => Object.values(l.sizes || {}).reduce((b, n) => b + (+(n as number) || 0), 0);
  for (const g of groups) {
    // each kind of garment in the group runs at its own speed (Nov 9, Nick: #40360 had tees and sweatshirts in one group,
    // and every piece was timed as a sweatshirt): tees, heavy (sweats, hoodies), bags and caps are their own runs
    const byKind = new Map<Step["garment"], Group["lines"]>();
    // an item line (GLine.spec: a promotional product, patches, an outsourced item) is made by the supplier, not on our
    // presses: no press time (Nick, Dec 1 2026, #50177's woven patches were on the schedule)
    for (const l of printedLines(g.lines)) { if ((l as { spec?: unknown }).spec) continue; const k = garmentKind(`${l.garment} ${l.style}`); if (pcs(l)) byKind.set(k, [...(byKind.get(k) || []), l]); }
    for (const [garment, ls] of byKind) {
      const qty = ls.reduce((a, l) => a + pcs(l), 0);
      // mixed colors of one kind: count it dark if most pieces are dark
      const darkQty = ls.reduce((a, l) => a + (LIGHT.test(l.color || "") ? 0 : pcs(l)), 0);
      for (const i of g.imprints || []) {
        const method = methodType(i.method);
        const colors = Math.max(1, Math.min(15, +i.colors || 1));
        // a dark garment slows the run only when the print needs an underbase: not a print that's only white (the white
        // is its own base), and not when the print says no underbase
        const said = (i as unknown as { underbase?: boolean }).underbase;
        const onlyWhite = colors === 1 && /^\s*(white|wht|opaque white|bright white)\b[^,/&+]*$/i.test(i.inks || "");
        const dark = darkQty > qty / 2 && (said === true || (said !== false && !onlyWhite));
        const screens = method === "screen" ? colors + (dark && s.screen.underbaseOnDark && colors < 11 ? 1 : 0) : 0;
        // puff ink: ticked on the print (Oct 30), or written in its inks or notes
        const puff = method === "screen" && (!!(i as unknown as { puff?: boolean }).puff || /puff/i.test(`${i.inks || ""} ${i.notes || ""} ${(i as unknown as { size?: string }).size || ""}`));
        const only = method === "screen" && i.pressOnly?.id ? { id: i.pressOnly.id, name: i.pressOnly.name } : undefined;
        const rounds = method === "screen" && (i.rounds || 1) > 1 ? Math.min(3, i.rounds!) : 0;
        const art = artKey(method, i.design_id, i.inks, colors);
        steps.push({ method, location: i.location || "Front", colors, screens, qty, dark, garment, pieces: `${(g as { id?: string }).id || groups.indexOf(g)}|${garment}`, stitches: method === "embroidery" ? stitchesFor(s, i.location || "", (i as unknown as { stitches?: number }).stitches || (i as unknown as { emb?: { estStitches?: number } }).emb?.estStitches) : 0, ...(method === "embroidery" && !((i as unknown as { stitches?: number }).stitches || (i as unknown as { emb?: { estStitches?: number } }).emb?.estStitches) ? { stGuess: true } : {}), note: "", puff, ...(only ? { only } : {}), ...(rounds ? { rounds } : {}), ...(art ? { art } : {}), ...((i as unknown as { oversize?: boolean }).oversize ? { oversize: true } : {}) });
      }
    }
  }
  return groupNeeds(steps);
}

type PvLine = { description?: string; color?: string; items?: number | null; category?: string | null };
type PvImprint = { column?: string; details?: string; typeOfWork?: string };
const title = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const LOCS: [RegExp, string | null][] = [[/left\s*chest/i, "Left Chest"], [/right\s*chest/i, "Right Chest"], [/nape(\s*of\s*(the\s*)?neck)?|back\s*neck/i, "Nape"], [/(left|right)\s*(arm\s*)?sleeve/i, null], [/sleeve/i, "Sleeve"], [/pocket/i, "Pocket"], [/\b(full\s*)?back\b/i, "Back"], [/\b(full\s*)?front\b/i, "Front"]];
// whole words only (Oct 22: Hutchins #33676's "McKinney Backstock" line was read as a Full Back print)
/** Locations named in free text, in the order they appear ("LEFT CHEST AND BACK" → Left Chest, Back). */
function locsIn(text: string): string[] {
  const hits: { at: number; end: number; name: string }[] = [];
  for (const [re, name] of LOCS) {
    const g = new RegExp(re.source, "gi"); let x: RegExpExecArray | null;
    while ((x = g.exec(text))) {
      const at = x.index, end = at + x[0].length;
      if (hits.some((h) => at < h.end && end > h.at)) continue;
      hits.push({ at, end, name: name || title(x[0].replace(/arm\s*/i, "")) });
    }
  }
  return hits.sort((p, q) => p.at - q.at).map((h) => h.name).filter((n, i, all) => all.indexOf(n) === i);
}
/** "3/1 + UNDERBASE", "1/0/1", "0/10 IMPRINT" → colors per location (skips "1/4-Zip" and dates). */
function colorSplit(text: string): number[] | null {
  const m = text.match(/(?<![\d/.])(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{1,2}))?(?![\d/]|\s*-?\s*zip)/i);
  if (!m) return null;
  const n = [m[1], m[2], m[3]].filter((x) => x !== undefined).map(Number);
  return n.every((x) => x <= 15) && n.some((x) => x > 0) ? n : null;
}
const lineMethod = (cat: string, fallback: MachineType): MachineType => (/embroid/i.test(cat) ? "embroidery" : /heat|dtf|transfer|vinyl|dtg/i.test(cat) ? "heat" : /screen/i.test(cat) ? "screen" : fallback);

/**
 * A Printavo order (until go-live). Per line item group: pieces from the lines, the method from the line category
 * (else the status), screens from the imprint column ("2CL / 1CD" = 2 screens: 2 colors on light or 1 + underbase on
 * dark) or from the description ("3/1 + UNDERBASE" → front 3, back 1), locations from the imprint details.
 */
export function needsForPrintavo(s: ProductionSettings, row: { qty: number | null; status_name: string; nickname: string; data?: { groups?: { imprints?: PvImprint[] | null; lines?: PvLine[] | null }[] } | null }): Need[] {
  const st = row.status_name || "";
  const fallback: MachineType = /^emb|embroid/i.test(st) ? "embroidery" : /^hp|heat|dtf|transfer/i.test(st) ? "heat" : "screen";
  const steps: Step[] = [];
  const groups = row.data?.groups || [];
  for (const g of groups) {
    const lines = (g.lines || []).filter((l) => !/^\s*extras?\s*$/i.test(l.description || "") || (l.items || 0) > 0);
    // screen lines split by kind of garment too, so tees and sweatshirts in one group each run at their own speed (Nov 9)
    const byRun = new Map<string, { method: MachineType; ls: PvLine[] }>();
    for (const l of lines) { const mt = lineMethod(l.category || "", fallback), key = mt === "screen" ? `${mt}|${garmentKind(l.description || "")}` : mt; const cur = byRun.get(key) || { method: mt, ls: [] }; cur.ls.push(l); byRun.set(key, cur); }
    const byMethod = [...byRun.values()].map((x) => [x.method, x.ls] as const);
    const imps = (g.imprints || []).filter((i) => i && (i.column || i.details || i.typeOfWork));
    for (const [method, ls] of byMethod) {
      const qty = ls.reduce((a, l) => a + (+(l.items || 0) || 0), 0);
      if (!qty) continue;
      const text = ls.map((l) => l.description || "").join("\n");
      const darkQty = ls.reduce((a, l) => a + (l.color && LIGHT.test(l.color) ? 0 : +(l.items || 0) || 0), 0);
      const dark = /underbase/i.test(text) || darkQty > qty / 2;
      if (method === "screen") {
        const mine = imps.filter((i) => lineMethod(i.typeOfWork || "", "screen") === "screen");
        const named = locsIn(text);
        if (mine.length) {
          mine.forEach((i, k) => {
            const cm = (i.column || "").match(/(\d{1,2})\s*CL\s*\/\s*(\d{1,2})\s*CD/i), one = (i.column || "").match(/(\d{1,2})\s*c/i);
            const screens = cm ? +cm[1] : one ? +one[1] + (dark && s.screen.underbaseOnDark ? 1 : 0) : 2;
            const colors = cm ? (dark ? Math.max(1, +cm[2]) : +cm[1]) : one ? +one[1] : 1;
            const det = (i.details || "").trim(), loc = det && !/not\s*specified/i.test(det) ? title(det) : named.length === mine.length ? named[k] : mine.length === 1 ? "Print" : k === 0 ? "Front" : `Print ${k + 1}`;
            steps.push({ method, location: loc, colors, screens: Math.min(15, screens), qty, dark, garment: garmentKind(text), stitches: 0, note: cm || one ? "" : "colors unknown (Printavo)" });
          });
        } else {
          const split = colorSplit(text);
          const names = named.length ? named : ["Front", "Back", "Sleeve"];
          if (split) split.forEach((c, k) => { if (c > 0) steps.push({ method, location: named.length ? names[k] || `Location ${k + 1}` : names[k], colors: c, screens: c + (dark && s.screen.underbaseOnDark && c < 11 ? 1 : 0), qty, dark, garment: garmentKind(text), stitches: 0, note: "" }); });
          else steps.push({ method, location: named[0] || "Print", colors: 2, screens: 2 + (dark ? 1 : 0), qty, dark, garment: garmentKind(text), stitches: 0, note: "colors unknown (Printavo)" });
        }
      } else {
        // embroidery / heat: one step per location + garment kind (caps run slower)
        const parts = new Map<string, { loc: string; garment: Step["garment"]; qty: number }>();
        for (const l of ls) {
          const d = l.description || "", garment: Step["garment"] = garmentKind(d) === "cap" ? "cap" : "tee";
          if (/no\s*decoration|fulfillment\s*only/i.test(d)) continue;
          const loc = locsIn(d)[0] || (garment === "cap" ? "Cap Front" : "Left Chest");
          const k = loc + "|" + garment, cur = parts.get(k) || { loc, garment, qty: 0 };
          cur.qty += +(l.items || 0) || 0; parts.set(k, cur);
        }
        for (const p of parts.values()) if (p.qty) steps.push({ method, location: p.loc, colors: 1, screens: 0, qty: p.qty, dark, garment: p.garment, stitches: method === "embroidery" ? stitchesFor(s, p.loc) : 0, note: "" });
      }
    }
  }
  const qty = +(row.qty || 0);
  if (!steps.length && qty) { const garment = garmentKind(row.nickname); steps.push({ method: fallback, location: fallback === "embroidery" && garment === "cap" ? "Cap Front" : fallback === "embroidery" ? "Left Chest" : "Print", colors: 2, screens: fallback === "screen" ? 3 : 0, qty, dark: true, garment, stitches: s.embroidery.stitches.default, note: "estimated from quantity (Printavo)" }); }
  return groupNeeds(steps);
}

/** "Print 1c + Print 1c + Back 2c" → "Print 1c ×2 + Back 2c" */
const collapse = (ls: string[]) => [...new Set(ls)].map((l) => { const n = ls.filter((x) => x === l).length; return n > 1 ? `${l} ×${n}` : l; }).join(" + ");
function needOf(type: MachineType, st: Step[]): Need {
  // pieces: each set of garments once (its biggest step), the sets added up; steps that don't say which garments they're
  // on (Printavo) count as one set, as before
  const sets = new Map<string, number>();
  for (const x of st) { const k = x.pieces || "?"; sets.set(k, Math.max(sets.get(k) || 0, x.qty)); }
  const qty = [...sets.values()].reduce((a, b) => a + b, 0);
  return { type, steps: st, needColors: type === "screen" ? Math.max(...st.map((x) => x.screens)) : 0, qty, label: collapse(st.map((x) => (type === "screen" ? `${x.location} ${x.colors}c${x.dark ? " dark" : ""}${x.puff ? " puff" : ""}` : type === "embroidery" ? `${x.location} ${Math.round(x.stitches / 1000)}k${x.garment === "cap" ? " cap" : ""}` : x.location))) };
}
function groupNeeds(steps: Step[]): Need[] {
  const out: Need[] = [];
  for (const type of ["screen", "embroidery", "heat"] as MachineType[]) {
    const st = steps.filter((x) => x.method === type);
    if (st.length) out.push(needOf(type, st));
  }
  return out;
}

/* ---------- splitting a job by print location (fronts one day / press, backs another) ---------- */

/** A print location's key: every "Full Front" on the job is one run, every "Full Back" another. */
export const locKey = (st: Step) => (st.location || "").trim().toLowerCase() || "print";
/** The print locations a need has, in order. */
export const locsOf = (need: Need) => [...new Set(need.steps.map(locKey))];
/** Just some of a need's locations (null / empty = all of it). */
export function subNeed(need: Need, locs: string[] | null | undefined): Need {
  if (!locs || !locs.length) return need;
  const st = need.steps.filter((x) => locs.includes(locKey(x)));
  return st.length ? needOf(need.type, st) : need;
}
/**
 * Just some of a run's pieces (an Issue: missing goods that came in late, rejects, a reprint; Nov 12): every print spot
 * runs that many pieces, shared between its garments as the full run was, with setup as usual. A time staff set for a
 * spot was for the whole run, so it's dropped.
 */
export function partNeed(need: Need, pcs: number): Need {
  const all = Math.max(1, need.qty || 1), f = Math.min(1, Math.max(0, pcs) / all);
  const st = need.steps.map((x) => { const { over: _o, ...rest } = x; void _o; return { ...rest, qty: Math.max(1, Math.round(x.qty * f)) }; });
  return needOf(need.type, st);
}
/** What's left of a need once some locations are booked (null = nothing left). */
export function restNeed(need: Need, booked: string[] | "all"): Need | null {
  if (booked === "all") return null;
  const st = need.steps.filter((x) => !booked.includes(locKey(x)));
  return st.length ? needOf(need.type, st) : null;
}

/* ---------- how long it takes ---------- */

export type Estimate = { minutes: number; setup: number; run: number; teardown: number; parts: { label: string; minutes: number; /** its print location (locKey) */ loc?: string; /** set by staff */ by?: string }[] };

/**
 * Minutes for a need on a given machine. A print location staff set a time for (Step.over, from the schedule's edit
 * button) takes that time, as said; the rest is worked out (estimateRaw) and then scaled by the press operator's learned
 * pace (Machine.pace, lib/runLearn.ts).
 */
/** no job takes less than this on a machine, however few pieces (Nov 9, Nick: "you're never going to take 30 minutes to do
 *  less than anything"): getting it on, set up, printed and off is half an hour */
export const MIN_JOB_MIN = 30;
const floorJob = (e: Estimate): Estimate => (e.minutes > 0 && e.minutes < MIN_JOB_MIN ? { ...e, minutes: MIN_JOB_MIN, run: e.run + (MIN_JOB_MIN - e.minutes) } : e);
export function estimate(s: ProductionSettings, need: Need, mach: Machine): Estimate {
  return floorJob(estimateWith(s, need, mach));
}
function estimateWith(s: ProductionSettings, need: Need, mach: Machine): Estimate {
  const said = new Map<string, { min: number; by: string; name: string }>();
  for (const st of need.steps) if (st.over && st.over.min > 0 && !said.has(locKey(st))) said.set(locKey(st), { ...st.over, name: st.location });
  if (!said.size) return estimateRaw(s, need, mach);
  const rest = need.steps.filter((st) => !said.has(locKey(st)));
  const e = rest.length ? estimateRaw(s, needOf(need.type, rest), mach) : { minutes: 0, setup: 0, run: 0, teardown: 0, parts: [] };
  const parts = [...e.parts];
  let add = 0;
  for (const [loc, x] of said) { parts.push({ label: `${x.name}: set by ${x.by || "staff"}`, minutes: x.min, loc, by: x.by || "staff" }); add += x.min; }
  return { ...e, minutes: e.minutes + Math.round(add), run: e.run + Math.round(add), parts };
}

/** The worked-out time, without anything staff set (the learning compares runs to this, at the standard pace with pace 1). */
export function estimateRaw(s: ProductionSettings, need: Need, mach: Machine): Estimate {
  const f = ((s.factor[need.type] || 1) * (mach.pace || 1)) / (mach.speed || 1) / Math.max(0.3, need.speed || 1);
  let setup = 0, run = 0, teardown = 0;
  const parts: Estimate["parts"] = [];
  if (need.type === "screen") {
    const S = s.screen, setUp = new Set<string>();
    for (const st of need.steps) {
      let rate = S.baseRate * Math.max(0.5, 1 - S.perExtraColor * Math.max(0, st.colors - 4));
      if (st.dark) rate *= S.darkFactor;
      if (st.puff && !st.puffInSpeed) rate *= S.puffFactor ?? 0.7;
      if (st.garment === "heavy") rate *= S.heavyFactor;
      if (st.garment === "bag") rate *= S.bagFactor;
      if (smallLoc(st.location)) rate *= S.smallLocFactor;
      // oversized (past the normal max): harder to run (Nov 9, Nick: "they don't run perfect when we run them oversized")
      if (st.oversize) rate *= 0.8;
      // the crew's own pace (100 = standard): setup, teardown, printing, long / short runs, darks, many colors
      const k = mach.skill, pct = (x: number | undefined) => Math.max(0.3, (x ?? 100) / 100);
      let suF = 1, rateF = 1;
      if (k) {
        suF *= pct(k.setup); rateF *= pct(k.run);
        if (st.qty >= LONG_RUN) rateF *= pct(k.long);
        if (st.qty < SHORT_RUN) { rateF *= pct(k.short); suF *= pct(k.short); }
        if (st.dark) rateF *= pct(k.dark);
        if (st.colors >= 6) { rateF *= pct(k.colors); suF *= pct(k.colors); }
      }
      rate *= rateF;
      if (st.puff) suF /= S.puffSetupFactor ?? 1.5;
      // more screens + flashes than the press has heads: two rounds, every piece goes around twice
      const rounds = Math.min(Math.max(2, st.rounds || 1), roundsOn(st, mach));
      // the same print (same art, same inks) on two kinds of garment (tees and sweatshirts) is one set of screens: set up
      // and torn down once. Another design at the same spot is its own setup, and the same design in other inks is a color
      // change: the screens stay, every ink is washed out and swapped, about half a setup (Nov 11, Nick, #40496: four
      // groups with five different backs were timed as one setup, "2 hours 8 minutes… there's no way")
      const printKey = st.art || `${locKey(st)}|${st.colors}`, designKey = st.art ? st.art.split("|").slice(0, 2).join("|") : "";
      const again = setUp.has(printKey), change = !again && !!designKey && setUp.has("d:" + designKey);
      setUp.add(printKey); if (designKey) setUp.add("d:" + designKey);
      const sf = again ? 0 : change ? 0.5 : 1;
      const su = (sf * st.screens * S.setupPerScreen) / suF, td = (sf * st.screens * S.teardownPerScreen) / (k ? pct(k.teardown) : 1), r = (st.qty / Math.max(1, rate)) * 60 * rounds;
      const tot = Math.max(S.minMinutes, su + r + td);
      setup += su; run += tot - su - td; teardown += td;
      const fl = flashesFor(st);
      parts.push({ label: `${st.location}${st.puff ? " (puff)" : ""}${need.steps.some((o) => o !== st && locKey(o) === locKey(st)) ? ` · ${st.garment === "heavy" ? "sweats / hoodies" : st.garment === "tee" ? "tees" : st.garment === "bag" ? "bags" : "caps"}` : ""}: ${again ? "same screens" : change ? `color change, ${st.screens} screens` : `${st.screens} screens`}${fl ? ` + ${fl} flash${fl === 1 ? "" : "es"}` : ""}, ${st.qty} pcs @ ${Math.round(rate)}/hr${rounds > 1 ? ` · 2 rounds (${st.screens + fl} heads needed, ${mach.colors} on this press)` : ""}`, minutes: tot * f, loc: locKey(st) });
    }
  } else if (need.type === "embroidery") {
    const E = s.embroidery;
    need.steps.forEach((st, i) => {
      const spm = st.garment === "cap" ? E.spmCap : E.spmFlat;
      const cycleMin = st.stitches / spm + (E.trimsPerDesign * E.trimSecs) / 60 + (E.breakMinPer10k * st.stitches) / 10000 + E.hoopSecs / 60;
      const runs = Math.ceil(st.qty / Math.max(1, mach.heads));
      const su = i === 0 ? E.setupMin : E.extraLocationSetupMin;
      setup += su; run += runs * cycleMin;
      parts.push({ label: `${st.location}: ${Math.round(st.stitches / 1000)}k stitches, ${runs} runs × ${cycleMin.toFixed(1)} min on ${mach.heads} head${mach.heads === 1 ? "" : "s"}`, minutes: (su + runs * cycleMin) * f, loc: locKey(st) });
    });
  } else {
    const H = s.heat;
    need.steps.forEach((st, i) => { const su = i === 0 ? H.setupMin : 0, r = (st.qty * H.secsPerPiece) / 60; setup += su; run += r; parts.push({ label: `${st.location}: ${st.qty} pcs @ ${H.secsPerPiece}s`, minutes: (su + r) * f, loc: locKey(st) }); });
  }
  return { minutes: Math.round((setup + run + teardown) * f), setup: Math.round(setup * f), run: Math.round(run * f), teardown: Math.round(teardown * f), parts };
}

/** A job described in a few fields (the "When can we print it?" form) as what it needs from a machine. */
export type QuickJob = { method: MachineType; qty: number; garment: "tee" | "heavy" | "bag" | "cap"; dark: boolean; /** the garments when they differ (Production holder, Nov 10: 305 sweatshirts + 305 tees run at different speeds): each its own pieces, kind and darkness; qty / garment / dark then only say the total and the main one */ parts?: { qty: number; garment: "tee" | "heavy" | "bag" | "cap"; dark: boolean }[]; locations: { name: string; colors: number; stitches: number; puff?: boolean }[]; /** 100 = normal; 70 = a hard print that runs at 70% */ speed?: number; /** job conditions picked under the speed slider (they set the slider); see PRINT_CONDS */ conds?: string[] };
/**
 * Things that make a screen print run slower or faster ("When can we print it?" / Planner). Picking them sets the print
 * speed slider to 100% × their factors (you can still fine-tune it). Puff also adds its flash and longer setup (its
 * slower printing is the slider's 70%). Planning numbers, not measured ones.
 */
export const PRINT_CONDS: { k: string; label: string; f: number; tip: string; m?: MachineType }[] = [
  { k: "fleece", label: "Fleece", f: 0.85, tip: "Lint, thick fabric, longer flash (on top of Garment: Hoodies / heavy)" },
  { k: "puff", label: "Puff ink", f: 0.7, tip: "Thick stencil, extra strokes, careful flash; also adds a flash and longer setup" },
  { k: "poly", label: "Performance / poly", f: 0.85, tip: "Low-cure ink, dye migration, slower flash" },
  { k: "detail", label: "Fine detail / halftones", f: 0.85, tip: "Tighter registration, more press checks" },
  { k: "specialty", label: "Specialty ink", f: 0.8, tip: "Metallic, glitter, glow, high density" },
  { k: "oversize", label: "Oversize / jumbo print", f: 0.8, tip: "Bigger screens, longer strokes and flash" },
  { k: "small", label: "Small imprint", f: 1.15, tip: "Left chest, sleeve, tag: quick strokes and flash" },
  { k: "nounder", label: "No underbase", f: 1.15, tip: "Darks printed without a white underbase: no flash between" },
  { k: "simple", label: "Simple 1–2 color", f: 1.1, tip: "Easy registration, fast changeover" },
  // embroidery
  { k: "e3d", label: "3D puff", f: 0.75, tip: "Foam under the stitching: slower speed, more trims", m: "embroidery" },
  { k: "emetal", label: "Metallic thread", f: 0.8, tip: "Run slower to keep it from breaking", m: "embroidery" },
  { k: "edetail", label: "Small letters / fine detail", f: 0.85, tip: "Slower for clean small text", m: "embroidery" },
  { k: "ehoop", label: "Hard to hoop", f: 0.8, tip: "Bags, thick jackets, pockets, magnetic frames", m: "embroidery" },
  { k: "eapplique", label: "Appliqué", f: 0.75, tip: "Stops to place and trim the fabric", m: "embroidery" },
  { k: "esimple", label: "Simple 1–2 color", f: 1.1, tip: "Few color changes and trims", m: "embroidery" },
];
/** the conditions for this kind of machine (screen print ones have no m) */
export const condsFor = (m: MachineType) => PRINT_CONDS.filter((c) => (c.m || "screen") === m);
/** the print speed the picked conditions add up to (50–150%, in steps of 5) */
export const condSpeed = (conds: string[]) => Math.max(50, Math.min(150, Math.round((100 * PRINT_CONDS.filter((c) => conds.includes(c.k)).reduce((t, c) => t * c.f, 1)) / 5) * 5));
export function quickNeed(s: ProductionSettings, j: QuickJob): Need {
  const locs = j.locations.filter((l) => (j.method === "embroidery" ? l.stitches > 0 : l.colors > 0));
  const cond = (k: string) => j.method === "screen" && (j.conds || []).includes(k);
  // each garment its own run of each print (a sweatshirt prints slower than a tee; a dark one takes an underbase)
  const parts = (j.parts || []).filter((p) => p.qty > 0);
  const runs = parts.length ? parts : [{ qty: j.qty, garment: j.garment, dark: j.dark }];
  const steps: Step[] = locs.flatMap((l) => runs.map((r) => {
    const colors = j.method === "screen" ? l.colors : 0;
    const under = r.dark && s.screen.underbaseOnDark && colors < 11 && !cond("nounder");
    const screens = j.method === "screen" ? colors + (under ? 1 : 0) : 0;
    // puff picked as a condition: its slowdown is already in the slider, so only its flash and setup count here
    const puffC = cond("puff");
    return { method: j.method, location: l.name, colors, screens, qty: r.qty, dark: r.dark, garment: j.method === "embroidery" && r.garment === "cap" ? "cap" : r.garment, stitches: j.method === "embroidery" ? l.stitches : 0, note: "", puff: j.method === "screen" && (!!l.puff || puffC), ...(puffC && !l.puff ? { puffInSpeed: true } : {}) } as Step;
  }));
  const label = steps.map((x) => (j.method === "screen" ? `${x.location} ${x.colors}c${x.dark ? " dark" : ""}${x.puff ? " puff" : ""}` : j.method === "embroidery" ? `${x.location} ${Math.round(x.stitches / 1000)}k` : x.location)).join(" + ");
  return { type: j.method, steps, needColors: Math.max(0, ...steps.map((x) => x.screens)), qty: parts.length ? parts.reduce((a, p) => a + p.qty, 0) : j.qty, label: collapse(label.split(" + ")), speed: (j.speed ?? 100) / 100 };
}

/** flash units on a press (2 unless Settings says otherwise) */
export const flashesOf = (m: Machine) => (m.type === "screen" ? m.flashes ?? 2 : 0);
/** how a press sits today: its own saved layout, else the usual one for its heads and flashes (Press Defaults, the
 * Separation Studio, the order's press setup and the crew's phone all draw from this) */
export const pressLayOf = (m: Machine): Station[] => m.layout ? [...m.layout] : defaultLayout(m.issue?.full ?? m.colors, m.issue?.fullFlashes ?? flashesOf(m));
/** flashes a print needs: one after the white underbase on a dark garment, one for puff */
export const flashesFor = (st: Step) => (st.method !== "screen" ? 0 : (st.screens > st.colors ? 1 : 0) + (st.puff ? 1 : 0));
/** heads a print takes up: its screens plus the flashes between them */
export const stationsFor = (st: Step) => st.screens + flashesFor(st);
/**
 * How many rounds it takes on this press: 1 when screens + flashes fit on its heads (and it has the flash units);
 * 2 when they don't but half of it does (print some colors, run them all again for the rest: twice the press time);
 * Infinity when it can't (needs a flash and none work, or more than two rounds' worth).
 */
export function roundsOn(st: Step, mach: Machine): number {
  if (st.method !== "screen") return 1;
  // the roller and cool-down stations take a head on every job
  const fl = flashesFor(st), have = flashesOf(mach), heads = Math.max(1, mach.colors - (mach.rollers || 0));
  if (fl > 0 && have === 0) return Infinity;
  // rounds set on the press setup (the pallet goes around again to flash before a later color)
  if (st.rounds && st.rounds > 1) return st.screens <= heads * st.rounds ? st.rounds : Infinity;
  if (st.screens + fl <= heads && fl <= have) return 1;
  // two rounds: each round gets the flashes it needs (the underbase round flashes, the puff round flashes)
  return st.screens + fl <= heads * 2 && fl <= have * 2 ? 2 : Infinity;
}
/** Can this machine run it? (a job needing 11 screens only fits a 12-color press; flashes take heads too) */
export const fits = (need: Need, mach: Machine) => mach.active && mach.type === need.type && (need.type !== "screen" || need.steps.every((st) => (!st.only || st.only.id === mach.id) && roundsOn(st, mach) <= Math.max(2, st.rounds || 1)));
/** a print on it that only runs on another press ("must run on Press 4"), for messages */
export const pressOnlyOf = (need: Need, mach?: Machine) => need.steps.find((st) => st.only && (!mach || st.only.id !== mach.id))?.only || null;
/** the most heads any print location takes (screens + flashes), for messages */
export const stationsNeeded = (need: Need) => Math.max(0, ...need.steps.map(stationsFor));

/* ---------- where it should go ---------- */

/** A machine's hours on its own settings (start time, hours a day, working days). */
export const ownWeek = (x: Pick<Machine, "startMin" | "hoursPerDay" | "days">): Shift[] => Array.from({ length: 7 }, (_, i) => (x.days || []).includes(i) ? [x.startMin ?? 420, (x.startMin ?? 420) + Math.max(0.25, x.hoursPerDay || 0) * 60] : null);
function normShift(v: unknown): Shift { if (!Array.isArray(v) || v.length < 2) return null; const a = Math.max(0, Math.min(1439, +v[0] || 0)), b = Math.max(a + 15, Math.min(1440, +v[1] || 0)); return [a, b]; }
/** This machine's shift on a given day (its crew's hours when it has a crew), or null if it's off that day. */
export const shiftOn = (mach: Machine, day: string): Shift => {
  if (mach.off && day in mach.off) return null;
  const reg = (mach.week || ownWeek(mach))[dow(day)] || null, ex = mach.extra?.[day];
  // an extra shift (weekend or overtime) adds to the regular day, or is the whole day when it isn't a regular one
  return ex ? (reg ? [Math.min(reg[0], ex[0]), Math.max(reg[1], ex[1])] : [ex[0], ex[1]]) : reg;
};
export const isOffDay = (mach: Machine, day: string) => !!mach.off && day in mach.off;

/** a time-clock punch today, in minutes after midnight shop time */
export type ClockPunch = { employee_id: string; kind: "in" | "out" | "break_start" | "break_end"; min: number };
export type ClockState = { state: "in" | "late" | "waiting" | "out" | "noshow" | "crew"; at: number | null; who: string; crew?: string[]; /** first clock-in / last clock-out today (minutes) */ inAt?: number | null; outAt?: number | null };
const hm = (m: number) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")}${h < 12 ? "a" : "p"}`; };
/**
 * The press operator's punches decide when a crew's day really starts (and stops). Miguel due at 6:30 and not
 * clocked in: the press is "waiting" from 6:30 up to now, and that grows every few minutes until he punches in;
 * in at 10:02 → nothing runs before 10:05 (the warm-up follows). Clocked out and not back after more than a lunch
 * break → the rest of the shift is down; back later → only the time away. Only today, only presses with a crew
 * and an operator set (Employees → Press Crews) who has punched in the last two weeks (`tracked`), and only when the
 * clock is reporting (the calling page checks).
 */
export function withClock(ps: ProductionSettings, punches: ClockPunch[], today: string, nowMin: number, grace = 5, tracked?: Set<string>, names?: Record<string, string>): ProductionSettings {
  const away = (ps.breaks?.lunchMin || 30) + 20;
  const machines = ps.machines.map((m) => {
    const crew = m.crew ? ps.crews.find((c) => c.id === m.crew) : undefined, op = crew?.members?.operator;
    // an operator who never uses the clock (no punches in the last two weeks) can't be "not in yet"
    if (!crew || !op || (tracked && !tracked.has(op))) return m;
    const sh = shiftOn(m, today); if (!sh) return m;
    const who = crew.leader || "Operator";
    const mine = punches.filter((p) => p.employee_id === op).sort((a, b) => a.min - b.min).map((p) => ({ ...p, kind: p.kind === "break_start" ? "out" : p.kind === "break_end" ? "in" : p.kind }));
    const downs: Down[] = [], up5 = (x: number) => Math.ceil(x / 5) * 5;
    const awayList: [number, number, string][] = [];
    let clock: ClockState | undefined;
    const first = mine.find((p) => p.kind === "in");
    // the operator has no punch but the rest of the crew clocked in: the press is running (he most likely forgot to punch)
    const others = (["assistant", "catcher"] as const).map((k) => crew.members?.[k]).filter((x): x is string => !!x && x !== op);
    const crewIn = others.map((id) => punches.filter((p) => p.employee_id === id && (p.kind === "in" || p.kind === "break_end")).sort((a, b) => a.min - b.min)[0]).filter(Boolean);
    if (!first && crewIn.length) {
      const at = Math.min(...crewIn.map((p) => p!.min));
      if (at > sh[0] + grace && at < sh[1]) downs.push([sh[0], Math.min(sh[1], up5(at)), `${who}'s crew in at ${hm(at)}`, 0, "clock"]);
      clock = { state: "crew", at, inAt: at, who, crew: crewIn.map((p) => names?.[p!.employee_id] || "").filter(Boolean) };
    } else if (!first) {
      if (nowMin >= sh[1]) { downs.push([sh[0], sh[1], `${who} didn't clock in`, 0, "clock"]); clock = { state: "noshow", at: null, who }; }
      else if (nowMin > sh[0] + grace) { downs.push([sh[0], Math.min(sh[1], up5(nowMin + 1)), `Waiting on ${who} (not clocked in)`, 0, "clock"]); clock = { state: "waiting", at: null, who }; }
    } else {
      const late = first.min > sh[0] + grace;
      if (late && first.min < sh[1]) downs.push([sh[0], Math.min(sh[1], up5(first.min)), `${who} in at ${hm(first.min)}`, 0, "clock"]);
      clock = { state: late ? "late" : "in", at: first.min, inAt: first.min, who };
      let out: number | null = null;
      const lab = (a: number, b: number | null) => b == null ? `Clock:${who} out since ${hm(a)}` : b - a >= 15 ? `Clock:Lunch · ${who} out ${hm(a)}–${hm(b)} · ${b - a}m` : `Clock:Break · ${b - a}m`;
      for (const p of mine.slice(mine.indexOf(first) + 1)) {
        if (p.kind === "out") { if (out == null) out = p.min; continue; }
        if (out != null) { if (p.min - out >= 3 && out < sh[1]) awayList.push([Math.max(sh[0], out), Math.min(sh[1], p.min), lab(out, p.min)]); out = null; }
      }
      if (out != null) {
        clock = { state: "out", at: out, inAt: first.min, outAt: out, who };
        // still out: the press is stopped from then until now (lunch in progress); past the shift it's the end of the day
        if (out < sh[1] - 10 && nowMin < sh[1]) awayList.push([Math.max(sh[0], out), Math.max(out + 1, Math.min(sh[1], nowMin)), lab(out, null)]);
      }
    }
    if (!downs.length && !clock && !awayList.length) return m;
    return { ...m, clock, ...(awayList.length ? { away: { ...(m.away || {}), [today]: awayList } } : {}), down: downs.length ? { ...(m.down || {}), [today]: [...(m.down?.[today] || []), ...downs] } : m.down };
  });
  return { ...ps, machines };
}
/** Its usual shift: the longest working day of its week (for days it doesn't normally run but has work booked). */
export const typicalShift = (mach: Machine): [number, number] => ((mach.week || ownWeek(mach)).filter(Boolean) as [number, number][]).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))[0] || [mach.startMin ?? 420, (mach.startMin ?? 420) + (mach.hoursPerDay || 11) * 60];
/**
 * The stretches of a shift it can actually run, each with its speed: the shift minus downtime (rate 0), and slowed
 * where it runs short-handed (rate 0.5 = half speed). [start, end, rate][]
 */
export function windowsIn(sh: [number, number], down: Down[] = []): [number, number, number][] {
  const cuts = [...new Set([sh[0], sh[1], ...down.flatMap(([a, b]) => [a, b]).filter((t) => t > sh[0] && t < sh[1])])].sort((a, b) => a - b);
  const out: [number, number, number][] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const x = cuts[i], y = cuts[i + 1];
    const rate = down.filter(([a, b]) => a < y && b > x).reduce((r, d) => Math.min(r, Math.max(0, d[3])), 1);
    if (rate <= 0 || y - x < 5) continue;
    const last = out[out.length - 1];
    if (last && last[1] === x && last[2] === rate) last[1] = y; else out.push([x, y, rate]);
  }
  return out;
}
/** Lunch can move as early as 11:00 (so it's over by 12:30) to fall between jobs instead of in the middle of one. */
export const LUNCH_EARLIEST = 660;
/** When lunch starts on a shift, or null when the shift is too short for one. `at` moves it (kept inside the shift). */
export function lunchStart(mach: Machine, sh: [number, number], at?: number): number | null {
  const b = mach.brk || DEFAULT_BREAKS;
  if (!(b.lunchMin > 0 && sh[1] - sh[0] > b.lunchAfterHours * 60)) return null;
  return Math.max(sh[0] + b.warmupMin, Math.min(at ?? b.lunchAt, sh[1] - b.lunchMin));
}
/** Press warm-up at the start of every shift, and lunch on a shift over 8 hours (noon unless `lunchAt` moves it) followed by a short warm-up. */
export function breakDowns(mach: Machine, sh: [number, number], lunchAt?: number, noLunch = false): Down[] {
  const b = mach.brk || DEFAULT_BREAKS, out: Down[] = [];
  if (b.warmupMin > 0) out.push([sh[0], Math.min(sh[1], sh[0] + b.warmupMin), "Warm-up", 0]);
  const at = noLunch ? null : lunchStart(mach, sh, lunchAt);
  if (at != null) {
    out.push([at, at + b.lunchMin, "Lunch", 0]);
    // then the press warms back up (10 minutes) before printing again
    const rw = b.rewarmMin ?? DEFAULT_BREAKS.rewarmMin;
    if (rw > 0) out.push([at + b.lunchMin, Math.min(sh[1], at + b.lunchMin + rw), "Warm-up", 0]);
  }
  return out;
}
/** The day's warm-ups and lunch. A crew starting late (downtime over the start of the shift) warms up when they get in. */
export const breaksOn = (mach: Machine, day: string, sh: [number, number], lunchAt?: number): Down[] => {
  let a = sh[0];
  for (const d of [...(mach.down?.[day] || [])].filter((x) => !(x[3] > 0)).sort((x, y) => x[0] - y[0])) if (d[0] <= a && d[1] > a) a = d[1];
  // the operator's own time off today (from the time clock) stands in for the planned lunch once they've taken one
  const aw = mach.away?.[day] || [], tookLunch = aw.some(([x, y]) => y - x >= 15);
  return [...(a < sh[1] ? breakDowns(mach, [a, sh[1]], lunchAt, tookLunch) : []), ...aw.map(([x, y, l]) => [x, y, l, 0] as Down)];
};
/** Everything that takes time out of a day: warm-ups, lunch, downtime and slow stretches. */
export const downsOn = (mach: Machine, day: string, sh: [number, number], lunchAt?: number): Down[] => [...breaksOn(mach, day, sh, lunchAt), ...(mach.down?.[day] || [])];
export const windowsOn = (mach: Machine, day: string): [number, number, number][] => { const sh = shiftOn(mach, day); return sh ? windowsIn(sh, downsOn(mach, day, sh)) : []; };
/** Work minutes it has on that day (0 when off; downtime out, slow stretches counted at their speed), or on a usual day. */
export const capacityMin = (s: ProductionSettings, mach: Machine, day?: string) => { if (day) return windowsOn(mach, day).reduce((a, [x, y, r]) => a + (y - x) * r, 0); const t = typicalShift(mach); return t[1] - t[0]; };
const addDay = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const dow = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();

/* ---------- overtime: the pay week runs Friday through Thursday; past 40 paid hours is overtime ---------- */
export const OT_LIMIT_MIN = 40 * 60;
/** The Friday that starts the pay week a day falls in. */
export const payWeekStart = (d: string) => addDay(d, -((dow(d) + 2) % 7));
/** The crew's paid time that day: the shift less unpaid lunch, and less any time they leave early / start late. */
export function paidOn(mach: Machine, day: string): [number, number][] {
  const sh = shiftOn(mach, day);
  if (!sh) return [];
  const cut = [
    ...breaksOn(mach, day, sh).filter((x) => x[2] === "Lunch"),
    ...(mach.down?.[day] || []).filter((x) => !(x[3] > 0) && /leav|start(ing)? late|no overtime/i.test(x[2])),
  ].sort((a, b) => a[0] - b[0]);
  let parts: [number, number][] = [[sh[0], sh[1]]];
  for (const [a, b] of cut) parts = parts.flatMap(([x, y]): [number, number][] => (b <= x || a >= y ? [[x, y]] : [...(a > x ? [[x, a] as [number, number]] : []), ...(b < y ? [[b, y] as [number, number]] : [])]));
  return parts.filter(([x, y]) => y > x);
}
export type WeekOT = { weekStart: string; paid: number; ot: number; days: Record<string, { paid: number; ot: number; otFrom: number | null }> };
/** A press crew's paid minutes Friday → Thursday and where overtime starts (after 40 hours). Machines without a crew: null. */
export function weekOvertime(mach: Machine, weekStart: string): WeekOT | null {
  if (!mach.crew) return null;
  // the crew member furthest ahead on the time clock this week (can be behind too, e.g. out a day)
  let cum = mach.crewHours && mach.crewHours.ws === weekStart ? mach.crewHours.head : 0, ot = 0;
  const days: WeekOT["days"] = {};
  for (let i = 0; i < 7; i++) {
    const d = addDay(weekStart, i);
    let dp = 0, dot = 0, from: number | null = null;
    for (const [a, b] of paidOn(mach, d)) {
      const len = b - a, room = Math.max(0, OT_LIMIT_MIN - cum);
      if (len > room) { if (from == null) from = a + room; dot += len - room; }
      cum += len; dp += len;
    }
    ot += dot;
    days[d] = { paid: dp, ot: dot, otFrom: from };
  }
  return { weekStart, paid: cum, ot, days };
}
/**
 * Real hours from the time clock, per crew member, for the pay week so far. Sonia already at 38 hours by Wednesday
 * (she stayed late, or worked Saturday on another press) means Miguel's crew goes into overtime sooner than its
 * schedule says; `head` carries that into weekOvertime, so Re-plan, suggestions and Get Recommendations steer work to
 * a crew whose people aren't in overtime yet. Only members with punches this week count.
 */
export function withCrewHours(ps: ProductionSettings, worked: Record<string, { worked: number; missing: boolean }>, names: Record<string, string>, today: string, nowMin: number): ProductionSettings {
  const ws = payWeekStart(today);
  const machines = ps.machines.map((m) => {
    const crew = m.crew ? ps.crews.find((c) => c.id === m.crew) : undefined;
    if (!crew?.members) return m;
    const list = CREW_ROLES.map(([k, role]) => ({ id: crew.members![k] || "", role })).filter((x) => x.id && worked[x.id]);
    if (!list.length) return m;
    // the crew's scheduled paid time from Friday up to now
    let past = 0;
    for (let d = ws; d <= today; d = addDay(d, 1)) for (const [a, b] of paidOn(m, d)) past += d < today ? b - a : Math.max(0, Math.min(b, nowMin) - a);
    const week = weekOvertime(m, ws)?.paid ?? past;
    const members = list.map((x) => ({ id: x.id, name: names[x.id] || x.role, role: x.role, worked: worked[x.id].worked, projected: worked[x.id].worked + Math.max(0, week - past), missing: worked[x.id].missing }));
    const top = members.reduce((a, b) => (b.worked - past > a.worked - past ? b : a));
    return { ...m, crewHours: { ws, head: top.worked - past, who: top.name, members } };
  });
  return { ...ps, machines };
}
/** When overtime starts on a day for this machine's crew (minutes after midnight), or null. */
export const otFromOn = (mach: Machine, day: string) => weekOvertime(mach, payWeekStart(day))?.days[day]?.otFrom ?? null;
/** Business days back from a date on the shop's week (Mon–Fri). */
export function plusWorkdays(d: string, n: number) { let x = d, k = n; while (k > 0) { x = addDay(x, 1); if (dow(x) !== 0 && dow(x) !== 6) k--; } return x; }
export function minusWorkdays(d: string, n: number) { let x = d, k = n; while (k > 0) { x = addDay(x, -1); if (dow(x) !== 0 && dow(x) !== 6) k--; } return x; }

export type Suggestion = { machine: Machine; day: string; minutes: number; late: boolean; reason: string; /** put with a job printing the same art ("#40454") */ with?: string; alternatives: { machine: Machine; day: string; minutes: number }[] };

/**
 * The earliest day a machine that can run it has room, finishing before (in-hands − buffer). Among machines free
 * the same day, the one that wastes the least (don't put a 1-color job on the 12-color press; embroidery on the
 * head count that fits the quantity). `load` is minutes already booked: load[machineId][day].
 */
export function suggest(s: ProductionSettings, need: Need, due: string | null, today: string, load: Record<string, Record<string, number>>, horizon = 30, near: { machine: string; day: string; with: string }[] = []): Suggestion | null {
  const machines = s.machines.filter((x) => fits(need, x));
  if (!machines.length) return null;
  const latest = due ? minusWorkdays(due, s.bufferDays) : null;
  const options: { machine: Machine; day: string; minutes: number; score: number; with?: string }[] = [];
  for (const mach of machines) {
    const est = estimate(s, need, mach).minutes;
    for (let i = 0; i < horizon; i++) {
      const day = addDay(today, i);
      if (!shiftOn(mach, day)) continue;
      const cap = capacityMin(s, mach, day) * s.fillTarget;
      const used = load[mach.id]?.[day] || 0;
      // room left today, or an empty day for a job bigger than a day
      if (used + est <= cap || (used === 0 && est > cap)) {
        const waste = need.type === "screen" ? (mach.colors - need.needColors) * 2 : need.type === "embroidery" ? Math.abs(mach.heads - Math.max(1, Math.round(need.qty / 12))) * 3 : 0;
        // a job longer than a shift runs into the next working days: judge it by the day it finishes
        const spill = Math.max(0, Math.ceil(est / Math.max(1, capacityMin(s, mach))) - 1);
        options.push({ machine: mach, day, minutes: est, score: (i + spill) * 100 + waste + est / 60 + used / 30 }); // same day: the emptier machine
        break;
      }
    }
  }
  // same art already booked or suggested (near): run it right after on that press, the screens stay up. Taken over an
  // earlier open day unless it would make the job late; a full day still takes it (the setup it saves makes room)
  for (const nr of near) {
    const mach = machines.find((x) => x.id === nr.machine);
    if (!mach || nr.day < today || !shiftOn(mach, nr.day) || (latest && nr.day > latest)) continue;
    const est = estimate(s, need, mach).minutes, used = load[mach.id]?.[nr.day] || 0;
    if (used + est > capacityMin(s, mach, nr.day) * 1.1 && used > 0) continue;
    const i = Math.round((Date.parse(nr.day) - Date.parse(today)) / 86400000);
    options.push({ machine: mach, day: nr.day, minutes: est, score: i * 100 - 600, with: nr.with });
  }
  if (!options.length) return null;
  options.sort((a, b) => a.score - b.score);
  const best = options[0], withJob = best.with || "";
  let finish = best.day;
  for (let k = Math.max(0, Math.ceil(best.minutes / Math.max(1, capacityMin(s, best.machine))) - 1), g = 0; k > 0 && g < 60; g++) { finish = addDay(finish, 1); if (shiftOn(best.machine, finish)) k--; }
  const late = !!latest && finish > latest;
  const needTxt = need.type === "screen" ? `${need.needColors} screens + flashes → needs ${stationsNeeded(need)} heads in one round` : need.type === "embroidery" ? `${need.qty} pcs, ${need.label}` : `${need.qty} pcs heat press`;
  const reason = withJob ? `Same art as ${withJob}: run it right after on ${best.machine.name} ${best.day === today ? "today" : best.day}, the screens stay up.${due ? ` In-hands ${due}${late ? " — too late, needs attention" : " ✓"}` : ""} About ${fmtMin(best.minutes)}.` : `${needTxt}. ${best.machine.name} is open ${best.day === today ? "today" : best.day}${due ? `; in-hands ${due}${late ? " — too late, needs attention" : " ✓"}` : ""}. About ${fmtMin(best.minutes)}.`;
  return { machine: best.machine, day: best.day, minutes: best.minutes, late, reason, ...(withJob ? { with: withJob } : {}), alternatives: options.slice(1, 4).map(({ machine, day, minutes }) => ({ machine, day, minutes })) };
}

export const fmtMin = (min: number) => { const h = Math.floor(min / 60), mm = Math.round(min % 60); return h ? `${h}h ${String(mm).padStart(2, "0")}m` : `${mm}m`; };

/** Which of our machines a Printavo status points at ("SP - Press 1 - 12C Gauntlet III" → Press 1). */
export function machineForStatus(s: ProductionSettings, status: string): Machine | null {
  const st = status.toLowerCase();
  return s.machines.find((x) => x.pvMatch && st.includes(x.pvMatch.toLowerCase())) || null;
}
/** Printavo statuses that mean "ready to be scheduled". */
export const PV_READY = /ready\s*for\s*(production|scheduling)|pre\s*production|ready\s*for\s*production/i;

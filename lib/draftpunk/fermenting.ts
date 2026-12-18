/**
 * Is a brew still in the fermenter? One rule for the side menu's Fermenting line, Brew days' "Fermenting now" and the
 * dashboard's chambers. A brew put in a chamber stays there until it's kegged or a newer brew takes that chamber (Nick,
 * Dec 15 2026: the Festbier lagering for months showed its chamber empty once its own schedule's days had run out).
 * Otherwise: its fermentation autopilot is running, or it has no final gravity yet and it's still within its own
 * schedule's days (30 when the recipe has none).
 */
export type FermBrew = { id?: string; brewed_on: string; status?: string; ferment?: { days?: number }[] | null; measured?: { fg?: number; chamberId?: string; autopilot?: { on: boolean }; tasks?: Record<string, string> } | null };
export function isFermenting(b: FermBrew, now = Date.now(), ctx?: { kegged?: boolean; chamberTaken?: boolean }) {
  if (b.status === "planned") return false;
  if (ctx?.kegged || b.measured?.tasks?.keg) return false;
  if (b.measured?.autopilot?.on) return true;
  if (b.measured?.chamberId && !ctx?.chamberTaken) return true;
  if (b.measured?.fg) return false;
  const days = (b.ferment || []).reduce((a, x) => a + (x.days || 0), 0) || 30;
  return (now - new Date(b.brewed_on + "T12:00:00").getTime()) / 86400000 <= days + 1;
}

/** The brews still in a fermenter, out of a list: kegged ones out, and only the newest brew in each chamber counts */
export function fermentingNow<T extends FermBrew & { id: string }>(brews: T[], keggedIds: Iterable<string | null | undefined> = [], now = Date.now()): T[] {
  const kegged = new Set([...keggedIds].filter(Boolean) as string[]);
  const newest = new Map<string, T>();
  for (const b of brews) {
    const ch = b.measured?.chamberId;
    if (!ch || b.status === "planned" || kegged.has(b.id)) continue;
    const had = newest.get(ch);
    if (!had || b.brewed_on > had.brewed_on) newest.set(ch, b);
  }
  return brews.filter((b) => isFermenting(b, now, { kegged: kegged.has(b.id), chamberTaken: !!b.measured?.chamberId && newest.get(b.measured.chamberId) !== b }));
}

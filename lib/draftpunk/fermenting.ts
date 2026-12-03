/**
 * Is a brew still in the fermenter? One rule for the side menu's Fermenting line and Brew days' "Fermenting now": its
 * fermentation autopilot is running, or it has no final gravity yet and it's still within its own schedule's days
 * (30 when the recipe has none).
 */
export type FermBrew = { brewed_on: string; status?: string; ferment?: { days?: number }[] | null; measured?: { fg?: number; autopilot?: { on: boolean } } | null };
export function isFermenting(b: FermBrew, now = Date.now()) {
  if (b.status === "planned") return false;
  if (b.measured?.autopilot?.on) return true;
  if (b.measured?.fg) return false;
  const days = (b.ferment || []).reduce((a, x) => a + (x.days || 0), 0) || 30;
  return (now - new Date(b.brewed_on + "T12:00:00").getTime()) / 86400000 <= days + 1;
}

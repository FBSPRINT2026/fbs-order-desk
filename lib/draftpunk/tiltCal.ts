/**
 * Tilt calibration kept in DraftPunk (Nick, Dec 6 2026: "Tilt is the worst software ever"; its calibration lives in the phone
 * app and the Pico sends raw readings). Each point is a raw reading and what the liquid really was (plain water 1.000, a
 * known OG): one point shifts every reading by its difference; two or more fit a straight line through them.
 */
export type CalPoint = { raw: number; real: number; at: string };

export function applyCal(points: CalPoint[] | null | undefined, raw: number): number {
  const p = (points || []).filter((x) => Number.isFinite(x.raw) && Number.isFinite(x.real));
  if (!p.length) return raw;
  const spread = Math.max(...p.map((x) => x.raw)) - Math.min(...p.map((x) => x.raw));
  if (p.length === 1 || spread < 0.004) return raw + p.reduce((a, x) => a + (x.real - x.raw), 0) / p.length;
  const n = p.length, mx = p.reduce((a, x) => a + x.raw, 0) / n, my = p.reduce((a, x) => a + x.real, 0) / n;
  const slope = p.reduce((a, x) => a + (x.raw - mx) * (x.real - my), 0) / p.reduce((a, x) => a + (x.raw - mx) ** 2, 0);
  return my + slope * (raw - mx);
}

/** a new point replaces one at about the same gravity (a re-check), else joins; the newest four are kept */
export function addPoint(points: CalPoint[], pt: CalPoint): CalPoint[] {
  return [...points.filter((x) => Math.abs(x.real - pt.real) > 0.003), pt].slice(-4);
}

/** how the correction reads, for the panel: "+0.006" or "1.044 → 1.050, 1.000 → 1.000" */
export function calText(points: CalPoint[] | null | undefined): string {
  const p = points || [];
  if (!p.length) return "";
  const pt = (x: CalPoint) => `${x.raw.toFixed(3)} → ${x.real.toFixed(3)}`;
  return p.map(pt).join(", ");
}

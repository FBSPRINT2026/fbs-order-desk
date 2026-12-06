"use client";
import { phInBand } from "@/lib/draftpunk/brunwater";
import { useEffect, useRef, useState } from "react";
import { r1 } from "@/lib/draftpunk/calc";
import type { Calc, Recipe } from "@/lib/draftpunk/types";

/**
 * The recipe's Mash tab (Nick, Dec 6 2026, option A1): the mash as a thin temperature line over time with each step
 * listed under it, then the mash numbers (grain, water, thickness, efficiency, pH against its target) and, for a LODO
 * system, the low-oxygen routine in order.
 */
const RAMP = 10; // minutes the RIMS / HERMS takes between rests, for the drawing
const DOT = ["#C8680A", "#E0952B", "#D85A30", "#993C1D"];

/** the mash line alone (the browser page's Mash card draws it too) */
/** a chart's own width in pixels, so it draws to its box instead of stretching (text and dots stay their size) */
export function useWidth(fallback: number) {
  const ref = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => { const cs = getComputedStyle(el); setW(Math.max(160, Math.floor(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)))); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function MashLine({ r, c }: { r: Recipe; c: Calc }) {
  const [ref, W] = useWidth(340);
  const steps = r.mash.steps || [];
  const pts: [number, number][] = [];
  let t = 0;
  steps.forEach((s, i) => {
    if (i === 0) { pts.push([0, c.strikeTempF || s.tempF]); t = 2; pts.push([t, s.tempF]); }
    else { t += RAMP; pts.push([t, s.tempF]); }
    t += s.min; pts.push([t, s.tempF]);
  });
  if (!steps.length) return <p className="dp-rw-note">No mash steps yet.</p>;
  const total = Math.max(t, 1);
  const temps = pts.map((p) => p[1]);
  const lo = Math.min(...temps, 145) - 3, hi = Math.max(...temps, 155) + 3;
  const H = 104, P = 6, x = (m: number) => P + (m / total) * (W - 2 * P), y = (f: number) => 8 + (1 - (f - lo) / (hi - lo)) * (H - 22);
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H + 14}`} width={W} height={H + 14} role="img" className="dp-rm-chart">
      <title>Mash temperatures over time</title>
      <line x1={0} y1={H - 4} x2={W} y2={H - 4} className="dp-rm-axis" />
      <polyline points={pts.map(([m, f]) => `${x(m)},${y(f)}`).join(" ")} fill="none" stroke="#C8680A" strokeWidth={2} strokeLinejoin="round" />
      {pts.filter((_, i) => i === 0 || i % 2 === 1).map(([m, f], i) => <circle key={i} cx={x(m)} cy={y(f)} r={3.5} fill={DOT[Math.min(i, DOT.length - 1)]} />)}
      <text x={0} y={H + 12} className="dp-rm-t">0</text>
      <text x={W} y={H + 12} textAnchor="end" className="dp-rm-t">{Math.round(total)} min</text>
    </svg>
  );
}

export default function RecipeMash({ r, c }: { r: Recipe; c: Calc }) {
  const steps = r.mash.steps || [];
  const e = r.equipment;
  const lodo = !!(r.water.lodo?.on || e.lodo);
  const ph = c.waterPlan;
  const off = !phInBand(ph.ph, ph.targetPh);

  return (
    <div className="dp-rw">
      <section className="dp-rs-card">
        <MashLine r={r} c={c} />
        <div className="dp-rs-row"><span><i className="dp-rm-dot" style={{ background: DOT[0] }} />Strike {r1(c.mashWaterGal, 1)} gal at {r1(c.strikeTempF, 0)}°</span><span>mash in</span></div>
        {steps.map((s, i) => (
          <div key={i} className="dp-rs-row"><span><i className="dp-rm-dot" style={{ background: DOT[Math.min(i + 1, DOT.length - 1)] }} />{i === 0 ? `Rest at ${s.tempF}°` : `${s.kind === "decoction" ? "Decoct" : "Heat"} to ${s.tempF}°, hold`}</span><span>{s.min} min</span></div>
        ))}
      </section>

      <section className="dp-rs-card">
        <h2 className="dp-rw-h"><span>The mash</span><small>{r.mash.sparge === "none" ? "no-sparge, full volume" : `${r.mash.sparge} sparge`}</small></h2>
        <div className="dp-rs-row"><span>Grain</span><span>{r1(c.totalGrainLb, 2)} lb</span></div>
        <div className="dp-rs-row"><span>Water in the {e.heatPot || "kettle"}</span><span>{r1(c.mashWaterGal, 1)} gal</span></div>
        <div className="dp-rs-row"><span>Thickness</span><span>{c.totalGrainLb ? r1((c.mashWaterGal * 4) / c.totalGrainLb, 1) : "-"} qt/lb</span></div>
        <div className="dp-rs-row"><span>Grain at</span><span>{r.mash.grainTempF}°</span></div>
        <div className="dp-rs-row"><span>Mash efficiency</span><span>{e.mashEff}%</span></div>
        <div className="dp-rs-row"><span>Mash pH</span><span className={off ? "dp-rw-warn" : ""}>{ph.ph ? ph.ph.toFixed(2) : "-"} · aim {ph.targetPh.toFixed(2)}</span></div>
      </section>

      {lodo && (
        <section className="dp-rs-card">
          <h2 className="dp-rw-h"><span>LODO</span><small>in order</small></h2>
          <div className="dp-rs-row"><span>{e.deox === "boil" ? "Boil the strike water 5 min, then chill it" : "Scavenge the water with yeast, 30 min at 95–100°"}</span><span>before heating</span></div>
          <div className="dp-rs-row"><span>SMB, right before mash in</span><span>{ph.smbG ? `${r1(ph.smbG, 1)} g` : "last"}</span></div>
          <div className="dp-rs-row"><span>Underlet, mash cap on</span><span>no splashing</span></div>
          <div className="dp-rs-row"><span>Recirculate gently below the surface</span><span>whole mash</span></div>
        </section>
      )}
    </div>
  );
}

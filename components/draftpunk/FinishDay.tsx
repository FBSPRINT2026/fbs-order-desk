"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { AutoState } from "@/lib/draftpunk/autopilot";
import type { Recipe } from "@/lib/draftpunk/types";
import { Num } from "./ui";

type Chamber = { id: string; name: string; device_id: string | null };
type Step = Recipe["ferment"][number];

/**
 * Finishing the brew day (Nick, Dec 13 2026: "finish the brew day… what chamber am I in… the fermentation schedule…
 * say OK, yeah, so it's 68"): which chamber the fermenter went into, the fermentation schedule with its temperatures to
 * change if today calls for it, and one OK that locks the day, puts the beer in that chamber and starts the
 * fermentation autopilot (which sets the chamber's Inkbird to the first step within 15 minutes).
 */
export default function FinishDay({ brewId, userId, r, chamberId, onDone }: {
  brewId: string; userId: string; r: Recipe; chamberId?: string;
  onDone: (patch: { chamberId?: string; autopilot?: AutoState; ferment: Step[]; finishedAt: string }) => void;
}) {
  const [chambers, setChambers] = useState<Chamber[]>([]);
  const [ch, setCh] = useState(chamberId || "");
  const [steps, setSteps] = useState<Step[]>(() => r.ferment.map((s) => ({ ...s })));
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    createClient().from("dp_chambers").select("id, name, device_id").eq("owner_id", userId).not("kind", "in", "(keezer,sensor)").order("sort").order("name")
      .then(({ data }) => setChambers((data || []) as Chamber[]));
  }, [userId]);
  useEffect(() => { if (chamberId) setCh(chamberId); }, [chamberId]);
  const picked = chambers.find((c) => c.id === ch);

  const finish = async () => {
    setBusy(true); setErr("");
    const sb = createClient();
    const { data, error } = await sb.from("dp_brews").select("measured, recipe_snapshot").eq("id", brewId).maybeSingle();
    if (error || !data) { setBusy(false); setErr(error?.message || "Brew not found"); return; }
    const at = new Date().toISOString();
    const m = (data.measured || {}) as Record<string, unknown> & { day?: { log?: { at: string; text: string }[] }; autopilot?: AutoState };
    const changed = steps.some((s, i) => s.tempF !== r.ferment[i]?.tempF || s.days !== r.ferment[i]?.days);
    const sched = steps.map((s) => `${s.name} ${s.days}d @ ${s.tempF}°F`).join(", ");
    const autopilot: AutoState | undefined = auto && ch && steps.length
      ? { on: true, stage: 0, stageStart: at, startedAt: at, events: [{ at, text: `Autopilot started at the end of the brew day: ${sched}` }, ...(m.autopilot?.events || [])] }
      : m.autopilot;
    const text = ["Finished brew day", picked ? `in ${picked.name}` : "", auto && ch ? `fermentation schedule started (${steps[0]?.name} at ${steps[0]?.tempF}°F)` : ""].filter(Boolean).join(" · ");
    const measured = { ...m, ...(ch ? { chamberId: ch } : {}), ...(autopilot ? { autopilot } : {}), day: { ...(m.day || {}), finishedAt: at, log: [...(m.day?.log || []), { at, text }] } };
    const snap = changed ? { ...(data.recipe_snapshot as Recipe), ferment: steps } : undefined;
    const { error: e2 } = await sb.from("dp_brews").update({ measured, ...(snap ? { recipe_snapshot: snap } : {}) }).eq("id", brewId);
    setBusy(false);
    if (e2) { setErr(e2.message); return; }
    window.dispatchEvent(new CustomEvent("dp-brew-measured", { detail: { id: brewId, measured } }));
    if (snap) window.dispatchEvent(new CustomEvent("dp-brew-recipe", { detail: { id: brewId, recipe: snap } }));
    window.dispatchEvent(new Event("dp-brewday-changed"));
    onDone({ chamberId: ch || undefined, autopilot, ferment: steps, finishedAt: at });
  };

  const setStep = (i: number, p: Partial<Step>) => setSteps((x) => x.map((s, k) => (k === i ? { ...s, ...p } : s)));
  return (
    <div className="dp-fin">
      <label className="dp-fin-f"><span>Which chamber is it in?</span>
        <select value={ch} onChange={(e) => setCh(e.target.value)}>
          <option value="">(not in a chamber)</option>
          {chambers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.device_id ? "" : " · no Inkbird linked"}</option>)}
        </select>
      </label>
      {!!steps.length && (
        <div className="dp-fin-s">
          <span className="dp-fin-k">Fermentation schedule</span>
          {steps.map((s, i) => (
            <div key={i} className="dp-fin-r">
              <b>{s.name}</b>
              <span><Num value={s.days} onChange={(n) => setStep(i, { days: n })} /> days</span>
              <span>at <Num value={s.tempF} onChange={(n) => setStep(i, { tempF: n })} />°F</span>
            </div>
          ))}
        </div>
      )}
      {ch && steps.length > 0 && (
        <label className="dp-fin-c"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
          <span>Start the schedule: {picked?.device_id ? `${picked.name} goes to ${steps[0].tempF}°F within 15 minutes` : `you'll be told what to set ${picked?.name || "the chamber"} to`}, and moves on by itself</span>
        </label>
      )}
      {err && <p className="dp-red" style={{ margin: 0 }}>{err}</p>}
      <button type="button" className="dp-btn dp-go" disabled={busy} onClick={finish}>{busy ? "Finishing…" : auto && ch ? "OK · finish and start fermenting" : "OK · finish brew day"}</button>
    </div>
  );
}

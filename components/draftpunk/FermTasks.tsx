"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fermentingNow } from "@/lib/draftpunk/fermenting";
import { dueText, fermTasks, urgent, type FermTask, type TaskBrew } from "@/lib/draftpunk/fermTasks";

/** shown from this long before a job is due */
const AHEAD = 2 * 3600000;

/**
 * The fermentation jobs due now, at the top of every DraftPunk page (Nick, Dec 17 2026): what to do, for which beer,
 * how far past due, and one button to mark it done. Marking the dry hop takes its hops out of inventory; marking it
 * kegged takes the beer out of its chamber and stops its autopilot.
 */
export default function FermTasks({ ready = false }: { /** the dashboard's quiet list of jobs that keep (Ready to keg) in place of the bar */ ready?: boolean }) {
  const [tasks, setTasks] = useState<FermTask[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    const sb = createClient();
    const { data: u } = await sb.auth.getUser();
    const me = u.user?.id; if (!me) return;
    const [b, k] = await Promise.all([
      sb.from("dp_brews").select("id, brewed_on, status, measured, recipe_snapshot").eq("owner_id", me).eq("status", "brewed").order("brewed_on", { ascending: false }).limit(40),
      sb.from("dp_kegs").select("brew_id").eq("owner_id", me).not("brew_id", "is", null),
    ]);
    const rows = ((b.data || []) as (TaskBrew & { status: string; measured: TaskBrew["measured"] & { fg?: number; chamberId?: string } })[]).map((x) => ({ ...x, ferment: x.recipe_snapshot?.ferment || null, measured: x.measured as never }));
    const live = fermentingNow(rows, ((k.data || []) as { brew_id: string }[]).map((x) => x.brew_id));
    setTasks(live.flatMap((x) => fermTasks(x as TaskBrew)).sort((a, c) => a.dueAt - c.dueAt));
  }, []);
  useEffect(() => {
    void load();
    const t = setInterval(() => { setNow(Date.now()); void load(); }, 60000);
    const on = () => { setNow(Date.now()); void load(); };
    window.addEventListener("focus", on);
    return () => { clearInterval(t); window.removeEventListener("focus", on); };
  }, [load]);

  const due = tasks.filter((t) => t.dueAt - AHEAD <= now && urgent(t) !== ready);
  if (!due.length) return null;

  const markDone = async (t: FermTask) => {
    setBusy(t.key + t.brewId);
    const sb = createClient();
    const { data } = await sb.from("dp_brews").select("measured, recipe_snapshot, owner_id").eq("id", t.brewId).maybeSingle();
    if (!data) { setBusy(""); return; }
    const at = new Date().toISOString();
    const m = (data.measured || {}) as Record<string, unknown> & { tasks?: Record<string, string>; day?: { log?: { at: string; text: string }[] }; autopilot?: { on?: boolean } };
    const notes: string[] = [];
    if (t.kind === "dryhop") {
      // the dry hop's hops out of inventory: the open bag of that hop first (the smallest stock that covers it)
      const hops = ((data.recipe_snapshot as { hops?: { use: string; name: string; oz: number }[] })?.hops || []).filter((h) => h.use === "dry_hop");
      for (const h of hops) {
        const { data: inv } = await sb.from("dp_ingredients").select("id, in_stock").eq("owner_id", data.owner_id).eq("kind", "hop").eq("name", h.name).gt("in_stock", 0).order("in_stock");
        const row = ((inv || []) as { id: string; in_stock: number }[]).find((x) => Number(x.in_stock) >= h.oz) || (inv || [])[0] as { id: string; in_stock: number } | undefined;
        if (row) { await sb.from("dp_ingredients").update({ in_stock: Math.max(0, Number(row.in_stock) - h.oz) }).eq("id", row.id); notes.push(`${h.oz} oz ${h.name}`); }
      }
    }
    const text = t.kind === "dryhop" ? `Dry hopped${notes.length ? ` (out of inventory: ${notes.join(", ")})` : ""}` : t.kind === "keg" ? "Kegged" : "CO2 on for the cold crash";
    const measured = { ...m, tasks: { ...(m.tasks || {}), [t.key]: at }, ...(t.kind === "keg" && m.autopilot ? { autopilot: { ...m.autopilot, on: false } } : {}),
      day: { ...(m.day || {}), log: [...(m.day?.log || []), { at, text }] } };
    await sb.from("dp_brews").update({ measured }).eq("id", t.brewId);
    window.dispatchEvent(new CustomEvent("dp-brew-measured", { detail: { id: t.brewId, measured } }));
    setBusy(""); void load();
  };

  // Ignore: the job is waved off for that beer; nothing is taken out of inventory and the beer stays where it is
  const ignore = async (t: FermTask) => {
    setBusy(t.key + t.brewId);
    const sb = createClient();
    const { data } = await sb.from("dp_brews").select("measured").eq("id", t.brewId).maybeSingle();
    if (data) {
      const at = new Date().toISOString();
      const m = (data.measured || {}) as Record<string, unknown> & { ignored?: Record<string, string>; day?: { log?: { at: string; text: string }[] } };
      const measured = { ...m, ignored: { ...(m.ignored || {}), [t.key]: at }, day: { ...(m.day || {}), log: [...(m.day?.log || []), { at, text: `Ignored: ${t.title}` }] } };
      await sb.from("dp_brews").update({ measured }).eq("id", t.brewId);
      window.dispatchEvent(new CustomEvent("dp-brew-measured", { detail: { id: t.brewId, measured } }));
    }
    setBusy(""); void load();
  };

  if (ready) return (
    <div className="dp-ftr dp-noprint">
      {due.map((t) => (
        <div key={t.brewId + t.key} className="dp-ftr-row">
          <span className="dp-ftr-t"><b>Ready to keg</b> <Link href={`/draftpunk/brews/${t.brewId}`}>{t.beer}</Link> <span className="dp-dim">· schedule done {dueText(t.dueAt, now).replace(" past", " ago")}</span></span>
          <button type="button" className="dp-btn" disabled={busy === t.key + t.brewId} onClick={() => ignore(t)}>Ignore</button>
          <button type="button" className="dp-btn dp-go" disabled={busy === t.key + t.brewId} onClick={() => markDone(t)}>Mark kegged</button>
        </div>
      ))}
    </div>
  );
  return (
    <div className="dp-ft dp-noprint">
      {due.map((t) => {
        const late = t.dueAt < now - 15 * 60000;
        return (
          <div key={t.brewId + t.key} className={`dp-bb-blk dp-ft-row${late ? " dp-ft-late" : ""}`}>
            <span className="dp-bb-st">
              <span className="dp-bb-k">{t.dueAt <= now ? "TO DO NOW" : "COMING UP"} · {dueText(t.dueAt, now).toUpperCase()}</span>
              <Link href={`/draftpunk/brews/${t.brewId}`} className="dp-ft-t"><b>{t.title}</b></Link>
              <span className="dp-ft-d">{t.detail}</span>
            </span>
            <button type="button" className="dp-ft-ig" disabled={busy === t.key + t.brewId} onClick={() => ignore(t)}>Ignore</button>
            <button type="button" className="dp-bb-go" disabled={busy === t.key + t.brewId} onClick={() => markDone(t)}>{busy === t.key + t.brewId ? "Saving…" : t.kind === "keg" ? "Mark kegged" : "Mark done"}</button>
          </div>
        );
      })}
    </div>
  );
}

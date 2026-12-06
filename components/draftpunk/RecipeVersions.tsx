"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { sgFmt } from "@/lib/draftpunk/calc";
import { versionsOf, type Version } from "@/lib/draftpunk/recipeStore";
import Icon from "./icons";

/**
 * A recipe's versions where you read it (Nick, Dec 6 2026: "a version button… locked or unlocked… when you click on each
 * one, you should be able to scroll through it and see the different versions, brew notes, all that stuff"). The chip
 * by the name says where the recipe stands (🔒 v3, or 🔓 Draft with changes not locked in); the timeline lists the
 * draft and every version newest first, each with what changed and its brew days (date, gravity, notes); picking one
 * shows that version on the page (read only) until you go back or put it back. One component, phone and browser.
 */
export type VerBrew = { id: string; brewed_on: string; version_id: string | null; notes: string; status: string | null; measured: { og?: number; fg?: number } | null };
export type VerState = { num: number | null; pending: number; locked: boolean };

export function useVersions(recipeId: string | undefined, key: unknown) {
  const [vers, setVers] = useState<Version[]>([]);
  const [brews, setBrews] = useState<VerBrew[]>([]);
  useEffect(() => {
    if (!recipeId) return;
    let on = true;
    (async () => {
      const [v, { data: b }] = await Promise.all([
        versionsOf(recipeId),
        createClient().from("dp_brews").select("id, brewed_on, version_id, notes, status, measured").eq("recipe_id", recipeId).order("brewed_on"),
      ]);
      if (on) { setVers(v); setBrews((b || []) as VerBrew[]); }
    })();
    return () => { on = false; };
  }, [recipeId, key]);
  return { vers, brews };
}

const day = (d: string) => new Date(d.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: new Date(d.slice(0, 10)).getFullYear() === new Date().getFullYear() ? undefined : "numeric" });

export function VerChip({ st, viewing, onClick }: { st: VerState; viewing: Version | null; onClick: () => void }) {
  const label = viewing ? `v${viewing.num}` : st.num == null ? "Draft" : st.locked ? `v${st.num}` : `v${st.num + 1} draft`;
  const lockedLook = viewing || st.locked;
  return (
    <button type="button" className={`dp-vc${lockedLook ? " on" : ""}`} onClick={onClick} aria-label={`Versions: ${label}`}>
      <Icon name={lockedLook ? "lock" : "unlock"} />{label}<span aria-hidden="true">▾</span>
    </button>
  );
}

export function VerList({ vers, brews, st, viewing, onPick, onLock }: {
  vers: Version[]; brews: VerBrew[]; st: VerState; viewing: Version | null;
  onPick: (v: Version | null) => void; onLock?: () => void;
}) {
  const showDraft = st.num == null || !st.locked;
  const loose = brews.filter((b) => !b.version_id || !vers.some((v) => v.id === b.version_id));
  const brewRow = (b: VerBrew) => (
    <div key={b.id} className="dp-vl-brew">
      <b>{b.status === "planned" ? "Planned" : "Brewed"} {day(b.brewed_on)}</b>
      {b.measured?.og ? ` · ${sgFmt(b.measured.og)}` : ""}{b.measured?.fg ? ` → ${sgFmt(b.measured.fg)}` : ""}
      {b.notes?.trim() && <p>{b.notes.trim()}</p>}
    </div>
  );
  return (
    <ol className="dp-vl">
      {showDraft && (
        <li className={`dp-vl-i draft${!viewing ? " here" : ""}`}>
          <button type="button" onClick={() => onPick(null)}>
            <b><Icon name="unlock" />Draft</b>
            <span>{st.num == null ? "Not locked in yet" : `${st.pending} change${st.pending === 1 ? "" : "s"} not locked in`}</span>
          </button>
          {onLock && <button type="button" className="dp-btn dp-vl-lock" onClick={onLock}>Lock it in as v{(st.num ?? 0) + 1}</button>}
        </li>
      )}
      {[...vers].reverse().map((v) => {
        const here = viewing ? viewing.id === v.id : st.locked && st.num === v.num;
        const bs = brews.filter((b) => b.version_id === v.id);
        return (
          <li key={v.id} className={`dp-vl-i${here ? " here" : ""}`}>
            <button type="button" onClick={() => onPick(st.locked && st.num === v.num ? null : v)}>
              <b><Icon name="lock" />v{v.num} · {day(v.made_on || v.created_at)}</b>
              {v.note && <span>{v.note}</span>}
            </button>
            {bs.map(brewRow)}
          </li>
        );
      })}
      {loose.length > 0 && <li className="dp-vl-i"><b className="dp-vl-k">Brews not tied to a version</b>{loose.map(brewRow)}</li>}
      {!vers.length && !showDraft && <li className="dp-vl-i"><span>No versions yet</span></li>}
    </ol>
  );
}

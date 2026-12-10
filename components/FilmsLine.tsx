"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { markFilms, orderFilms, type PrintFilms } from "@/app/shop/films-actions";
import { FILM_KINDS, filmHref, filmName, kindLabel, type FilmKind } from "@/lib/filmsUsed";

/**
 * A screen print's films on its order (Art & production, under the print; Nick, Dec 2 2026: "if we go to place a reorder,
 * hey, last time we used this film and where it is… a button for like reprint or go to folder"). What went on press
 * for this order, else what went on press the last time this logo printed, with Go to folder and Reprint it. One read
 * per order, shared by its prints. Marked the same way as the Films tool (app/shop/films-actions.ts).
 */
const cache = new Map<string, Promise<{ prints: Record<string, PrintFilms>; pressing: boolean }>>();
const load = (orderId: string, fresh = false) => {
  if (fresh || !cache.has(orderId)) cache.set(orderId, orderFilms(orderId).then((r) => (r.ok ? { prints: r.prints, pressing: r.pressing } : { prints: {}, pressing: false })));
  return cache.get(orderId)!;
};
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

export default function FilmsLine({ orderId, imprintId }: { orderId: string; imprintId: string }) {
  const [f, setF] = useState<PrintFilms | null>(null), [pressing, setPressing] = useState(false), [busy, setBusy] = useState(false), [pick, setPick] = useState(false);
  useEffect(() => { let on = true; load(orderId).then((m) => { if (on) { setF(m.prints[imprintId] || null); setPressing(m.pressing); } }); return () => { on = false; }; }, [orderId, imprintId]);
  // nothing marked and nothing from last time on a job not headed for the press yet (a quote): nothing to say
  if (!f || (!f.kind && !f.last && !pressing)) return null;
  const mark = async (kind: FilmKind, extra: { where?: string; from?: number | null } = {}) => {
    setBusy(true);
    const r = await markFilms({ orderId, imprintId, kind, ...extra });
    setBusy(false); setPick(false);
    if (r.ok) setF((await load(orderId, true)).prints[imprintId] || null);
  };
  const tone = (k: FilmKind | null) => (k === "studio" ? "blue" : k === "reprint" ? "green" : k === "customer" ? "violet" : k ? "amber" : "gray");
  const go = (where: string) => (where ? <a className="btn sm" href={filmHref(where)} target="_blank" rel="noreferrer">Go to folder</a> : null);
  return (
    <div className="flm-line">
      {f.kind ? <>
        <span className={"flm-tag t-" + tone(f.kind)}>Films: {kindLabel(f.kind)}</span>
        <small>{[f.kind === "reprint" && f.from ? `from #${f.from}` : "", filmName(f.where), f.by ? `marked by ${f.by.split("@")[0]}` : "", day(f.at)].filter(Boolean).join(" · ")}</small>
        {go(f.where)}
        <button type="button" className="linkbtn" onClick={() => setPick(!pick)}>Change</button>
      </> : f.last ? <>
        <span className={"flm-tag t-" + tone(f.last.kind)}>Last time (#{f.last.number}): {kindLabel(f.last.kind)}</span>
        <small>{[f.last.from ? `from #${f.last.from}` : "", filmName(f.last.where), day(f.last.at)].filter(Boolean).join(" · ")}</small>
        {go(f.last.where)}
        <button type="button" className="btn sm" disabled={busy} onClick={() => void mark("reprint", { from: f.last!.number, where: f.last!.where })} title="These films go on press again: marked on this order as a reprint">Reprint it</button>
        <button type="button" className="linkbtn" onClick={() => setPick(!pick)}>Something else</button>
      </> : <>
        <span className="flm-tag t-gray">Films: not marked yet</span>
        <button type="button" className="linkbtn" onClick={() => setPick(!pick)}>Mark what went on press</button>
      </>}
      {pick && <span className="flm-seg sm">{FILM_KINDS.map((k) => <button key={k.k} type="button" disabled={busy} className={f.kind === k.k ? "on t-" + k.tone : ""} onClick={() => void mark(k.k)}>{k.label}</button>)}<Link className="linkbtn" href="/shop/films">All films</Link></span>}
    </div>
  );
}

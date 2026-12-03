"use client";
import { useState } from "react";
import { filmHref, filmName } from "@/lib/filmsUsed";

/**
 * The film's file in Dropbox: one picker for the Films tool and the Separations tab's "what went on press" (Nick, Dec 2
 * 2026: the same choice in both). Opens the customer's film folder (their linked folder, else the one matching their
 * name: Cedar Promos is PS Promo), the files that look like this job first; one tap picks one. Never required.
 */
type Hit = { id: string; name: string; path: string; modified: string };
/** "Where's the film?": the customer's film folder in Dropbox, the files that look like this job first; one tap picks it
 *  (Nick, Dec 2 2026: "select it in the Dropbox and just select it… it doesn't need to be some big thing") */
export default function FilmPick({ customerId, job, printed, where, onPick, label = "" }: {
  customerId: string | null; /** the job's name: its files first */ job: string; /** the day it printed: files near it first */ printed: string;
  /** the file picked so far */ where: string; onPick: (where: string) => void; /** "for all 5": the one file covers them */ label?: string;
}) {
  const r = { customerId, job, printed, where };
  const [open, setOpen] = useState(false), [hits, setHits] = useState<Hit[] | null>(null), [folder, setFolder] = useState(""), [err, setErr] = useState(""), [q, setQ] = useState("");
  const [found, setFound] = useState<Hit[] | null>(null), [finding, setFinding] = useState(false);
  const look = async () => {
    setOpen(true); if (hits || !r.customerId) { if (!r.customerId) setErr("No customer on this job."); return; }
    const res = await fetch(`/api/dropbox/film?customer=${r.customerId}&q=${encodeURIComponent(r.job)}&date=${r.printed}`, { cache: "no-store" }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) { setErr(j.error || "Couldn't reach Dropbox."); return; }
    // no folder of their own: the server searched the whole film folder for the job and the customer instead
    setFolder(j.folder || (j.searched ? "No folder for this customer: these are from all of FBS Film Folder" : "")); setHits(j.films || []);
  };
  // "Find a file…" searches all of FBS Film Folder (Enter), not just what's listed (Dec 3 2026)
  const find = async () => {
    const t = q.trim(); if (t.length < 2) return;
    setFinding(true);
    const res = await fetch(`/api/dropbox/film?find=${encodeURIComponent(t)}`, { cache: "no-store" }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    setFinding(false); setFound(res?.ok ? j.films || [] : []);
  };
  const local = (hits || []).filter((h) => !q.trim() || h.name.toLowerCase().includes(q.trim().toLowerCase()));
  const shown = [...local, ...(found || []).filter((f) => !local.some((h) => h.id === f.id))].slice(0, q.trim() ? 30 : 8);
  return (
    <div className="flm-ex flm-pick">
      <span>{r.where ? `The film${label ? " " + label : ""}:` : `Where's the film${label ? " " + label : ""}? Pick the file in Dropbox`}</span>
      {r.where ? <><a href={filmHref(r.where)} target="_blank" rel="noreferrer" className="flm-file" data-notranslate>{filmName(r.where)}</a><button type="button" className="linkbtn" onClick={() => void look()}>Change</button></>
        : <button type="button" className="linkbtn" onClick={() => void look()}>Open Dropbox</button>}
      {open && <div className="flm-drop">
        {err && <div className="faint">{err}</div>}
        {!hits && !err && <div className="faint">Looking in Dropbox…</div>}
        {hits && <>
          <div className="flm-drop-h"><small data-notranslate>{folder}</small><input type="search" value={q} onChange={(e) => { setQ(e.target.value); setFound(null); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void find(); } }} placeholder="Find a file… (Enter searches all films)" aria-label="Find a film file" /></div>
          {shown.map((h) => <button key={h.id} type="button" className="flm-hit" onClick={() => { onPick(h.path); setOpen(false); }}><b data-notranslate>{h.name}</b><small>{h.modified ? new Date(h.modified).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""}</small></button>)}
          {finding && <div className="faint">Searching all of FBS Film Folder…</div>}
          {!shown.length && !finding && <div className="faint">{q.trim() ? (found ? "Nothing in FBS Film Folder matches." : "Nothing here matches. Press Enter to search all of FBS Film Folder.") : "No film files found. Type a name above and press Enter to search all of FBS Film Folder."}</div>}
        </>}
        <button type="button" className="linkbtn" onClick={() => setOpen(false)}>Close</button>
      </div>}
    </div>
  );
}

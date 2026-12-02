"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSticky } from "@/lib/useSticky";
import { filmPrints, filmsWhere, markFilms, type FilmPrint } from "@/app/shop/films-actions";
import { FILM_KINDS, filmHref, filmName, type FilmKind } from "@/lib/filmsUsed";

/**
 * Films (Production → Films; Nick, Dec 2 2026: "a quick select menu that Jose can do all the jobs… did I use my film? Did
 * I use the separations in the separations tab?… made my own film, reprint from previous film, or use the separations").
 * Every screen print since the portal started (Oct 1), by customer, newest job first: its picture, job, the day it
 * printed, and one tap per print spot. Own film asks where it is (a film folder or a Dropbox link); a reprint asks which
 * job's film. Saved as the print's films record (app/shop/films-actions.ts), shown on the order and offered on a reorder.
 */
const AWAY = 2 * 3600 * 1000;
const day = (d: string) => new Date(d.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function FilmsPage() {
  const [rows, setRows] = useState<FilmPrint[] | null>(null), [err, setErr] = useState("");
  const [show, setShow] = useSticky<"todo" | "all">("films.show", "todo", AWAY);
  const [q, setQ] = useState("");
  // a tap on a job's picture blows its mockup up over the page (Nick, Dec 2 2026); a tap or Esc closes it
  const [zoom, setZoom] = useState<{ src: string; name: string } | null>(null);
  useEffect(() => { if (!zoom) return; const k = (e: KeyboardEvent) => e.key === "Escape" && setZoom(null); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [zoom]);
  const [card, setCard] = useSticky<FilmKind | "todo" | "all">("films.card", "todo", AWAY);
  useEffect(() => { filmPrints().then((r) => (r.ok ? setRows(r.rows) : setErr(r.error))); }, []);
  const key = (r: FilmPrint) => `${r.orderId}|${r.imprintId}`;
  const set = (r: FilmPrint, patch: Partial<FilmPrint>) => setRows((xs) => xs && xs.map((x) => (key(x) === key(r) ? { ...x, ...patch } : x)));
  // an answer stays in the To answer list until the page is opened again, so the list doesn't jump while working down it
  const [answered, setAnswered] = useState<Set<string>>(new Set());
  const pick = async (r: FilmPrint, kind: FilmKind) => {
    const was = { kind: r.kind, auto: r.auto };
    set(r, { kind, auto: false }); setAnswered((s) => new Set(s).add(key(r)));
    const x = await markFilms({ orderId: r.orderId, imprintId: r.imprintId, kind, where: r.where, from: r.from });
    if (!x.ok) { set(r, was); setErr(x.error); }
  };
  const isTodo = (r: FilmPrint) => !r.kind || r.auto;
  const n = useMemo(() => {
    const xs = rows || [];
    return { todo: xs.filter(isTodo).length, studio: xs.filter((r) => r.kind === "studio" && !r.auto).length, own: xs.filter((r) => r.kind === "own" || r.kind === "customer").length, reprint: xs.filter((r) => r.kind === "reprint").length, all: xs.length };
  }, [rows]);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase().replace(/^#/, "");
    return (rows || []).filter((r) => {
      if (t && !`${r.number} ${r.job} ${r.customer}`.toLowerCase().includes(t)) return false;
      if (card === "todo") return isTodo(r) || answered.has(key(r));
      if (card === "studio") return r.kind === "studio" && !r.auto;
      if (card === "own") return r.kind === "own" || r.kind === "customer";
      if (card === "reprint") return r.kind === "reprint";
      return true;
    });
  }, [rows, q, card, answered]);
  // by customer (A–Z), each customer's jobs newest first, each job's prints together
  const groups = useMemo(() => {
    const m = new Map<string, Map<string, FilmPrint[]>>();
    for (const r of list) { const c = m.get(r.customer) || new Map(); c.set(r.orderId, [...(c.get(r.orderId) || []), r]); m.set(r.customer, c); }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([c, jobs]) => ({ c, jobs: [...jobs.values()].sort((a, b) => b[0].printed.localeCompare(a[0].printed) || b[0].number - a[0].number) }));
  }, [list]);
  void show; void setShow;

  const cards: [FilmKind | "todo" | "all", string, number, string, string][] = [
    ["todo", "To answer", n.todo, "screen prints since Oct 1", "st-issue"], ["studio", "System separations", n.studio, "from the Separations tab", ""],
    ["own", "Jose made film", n.own, "made by hand", "st-part"], ["reprint", "Reprint of old film", n.reprint, "films from an earlier job", "ok"], ["all", "All", n.all, "every screen print", ""],
  ];
  return (
    <>
      <div className="page-head"><div><div className="eyebrow">What went on press for every screen print, so a reprint uses the same films</div><h1>Films</h1></div></div>
      {err && <div className="banner bad">{err}</div>}
      <section className="panel flm">
        <div className="rvd-dcards flm-cards" role="tablist" aria-label="Films">
          {cards.map(([k, l, v, s, tone]) => <button key={k} type="button" role="tab" aria-selected={card === k} className={"rvd-dc " + tone + (card === k ? " on" : "")} onClick={() => setCard(k)}><b>{l}</b><span>{rows ? v : "…"}</span><small>{s}</small></button>)}
        </div>
        <div className="flm-tools"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Customer, job #, job name…" aria-label="Search" /><span className="faint">By customer, newest job first</span></div>
        {!rows ? <div className="empty">Loading the screen prints…</div> : !groups.length ? <div className="empty">{card === "todo" ? "Every print is marked. Nice." : "Nothing here."}</div> : groups.map((g) => {
          const all = g.jobs.flat(), left = all.filter(isTodo).length;
          return (
            <div key={g.c} className="flm-cust">
              <div className="flm-ch"><b data-notranslate>{g.c}</b><small>{all.length} print{all.length === 1 ? "" : "s"} · {g.jobs.length} job{g.jobs.length === 1 ? "" : "s"}</small><span>{left ? `${left} to answer` : "✓ all marked"}</span></div>
              {g.jobs.map((ps) => {
                const j = ps[0], pp = ps.find((p) => p.pic), pic = pp?.pic, big = pp?.big;
                return (
                  <div key={j.orderId} className="flm-job">
                    <div className="flm-pic">{pic ? <button type="button" title="See the mockup big" onClick={() => setZoom({ src: big || pic, name: `#${j.number} ${j.job}` })}><img src={pic} alt="" loading="lazy" /></button> : <span>No picture</span>}</div>
                    <div className="flm-main">
                      <div className="flm-jt"><Link className="ordno" href={`/shop/orders/${j.orderId}`}>#{j.number}</Link><b data-notranslate>{j.job}</b><small>Printed {day(j.printed)}</small></div>
                      {ps.map((r) => (
                        <div key={r.imprintId} className="flm-row">
                          <div className="flm-loc"><span>{r.location}</span><small>{r.inks.slice(0, 5).map((i, k) => <i key={k} style={{ background: i.hex }} title={i.name} />)}{r.inks.length > 5 ? ` +${r.inks.length - 5}` : ""} {r.colors} color{r.colors === 1 ? "" : "s"}</small></div>
                          <div className="flm-seg" role="radiogroup" aria-label={`What went on press for ${r.location}`}>
                            {FILM_KINDS.map((f) => <button key={f.k} type="button" role="radio" aria-checked={r.kind === f.k} className={!r.auto && (r.kind === f.k || (f.k === "own" && r.kind === "customer")) ? "on t-" + f.tone : ""} onClick={() => void pick(r, f.k)}>{r.kind === f.k && !r.auto ? "✓ " : ""}{f.label}</button>)}
                          </div>
                          {r.kind === "own" && <FilmPick r={r} onPick={(where) => { set(r, { where }); void filmsWhere({ orderId: r.orderId, imprintId: r.imprintId, where }); }} />}
                          {r.kind === "reprint" && <label className="flm-ex">From job # <input className="flm-num" inputMode="numeric" defaultValue={r.from || ""} placeholder="e.g. 40102" onBlur={(e) => { const v = parseInt(e.target.value.replace(/\D/g, ""), 10) || null; if (v !== r.from) { set(r, { from: v }); void filmsWhere({ orderId: r.orderId, imprintId: r.imprintId, from: v }); } }} /><span className="faint">the job on the old film, if you know it</span></label>}
                          {!r.kind || r.auto ? (r.before || r.auto) && <div className="flm-ex faint">{[r.before ? `Same logo printed on #${r.before.number} (${day(r.before.date)})` : "", r.auto ? "Print Films was pressed for it" : ""].filter(Boolean).join(" · ")}</div> : null}
                        </div>
                      ))}
                      {ps.length > 1 && ps[0].kind && ps.some((p) => p.kind !== ps[0].kind) && <button type="button" className="linkbtn flm-same" onClick={() => ps.forEach((p) => p.kind !== ps[0].kind && void pick(p, ps[0].kind!))}>Same for every print: {FILM_KINDS.find((f) => f.k === ps[0].kind)?.label || "Customer's films"}</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </section>
      {zoom && <div className="flm-zoom" data-nopopfit role="dialog" aria-label="Mockup" onClick={() => setZoom(null)}><div><b data-notranslate>{zoom.name}</b><button type="button" className="btn" onClick={() => setZoom(null)}>Close</button></div><img src={zoom.src} alt="" /></div>}
    </>
  );
}

type Hit = { id: string; name: string; path: string; modified: string };
/** "Where's the film?": the customer's film folder in Dropbox, the files that look like this job first; one tap picks it
 *  (Nick, Dec 2 2026: "select it in the Dropbox and just select it… it doesn't need to be some big thing") */
function FilmPick({ r, onPick }: { r: FilmPrint; onPick: (where: string) => void }) {
  const [open, setOpen] = useState(false), [hits, setHits] = useState<Hit[] | null>(null), [folder, setFolder] = useState(""), [err, setErr] = useState(""), [q, setQ] = useState("");
  const look = async () => {
    setOpen(true); if (hits || !r.customerId) { if (!r.customerId) setErr("No customer on this job."); return; }
    const res = await fetch(`/api/dropbox/film?customer=${r.customerId}&q=${encodeURIComponent(r.job)}&date=${r.printed}`, { cache: "no-store" }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) { setErr(j.error || "Couldn't reach Dropbox."); return; }
    setFolder(j.folder || ""); setHits(j.films || []); if (!j.folder) setErr("No film folder found for this customer. Link one on the customer's page (Film folder).");
  };
  const shown = (hits || []).filter((h) => !q.trim() || h.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, q.trim() ? 30 : 8);
  return (
    <div className="flm-ex flm-pick">
      <span>Where&apos;s the film? (optional)</span>
      {r.where ? <><a href={filmHref(r.where)} target="_blank" rel="noreferrer" className="flm-file" data-notranslate>{filmName(r.where)}</a><button type="button" className="linkbtn" onClick={() => void look()}>Change</button></>
        : <button type="button" className="linkbtn" onClick={() => void look()}>Pick it in Dropbox</button>}
      {open && <div className="flm-drop">
        {err && <div className="faint">{err}</div>}
        {!hits && !err && <div className="faint">Looking in Dropbox…</div>}
        {hits && <>
          <div className="flm-drop-h"><small data-notranslate>{folder}</small><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a file…" aria-label="Find a film file" /></div>
          {shown.map((h) => <button key={h.id} type="button" className="flm-hit" onClick={() => { onPick(h.path); setOpen(false); }}><b data-notranslate>{h.name}</b><small>{h.modified ? new Date(h.modified).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""}</small></button>)}
          {!shown.length && <div className="faint">No film files{q ? " match" : " in that folder"}.</div>}
        </>}
        <button type="button" className="linkbtn" onClick={() => setOpen(false)}>Close</button>
      </div>}
    </div>
  );
}

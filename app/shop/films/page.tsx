"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSticky } from "@/lib/useSticky";
import { filmPrints, filmsWhere, markFilms, type FilmPrint } from "@/app/shop/films-actions";
import { FILM_KINDS, type FilmKind } from "@/lib/filmsUsed";
import FilmPick from "@/components/FilmPick";

/**
 * Films (Production → Films; Nick, Dec 2 2026: "a quick select menu that Jose can do all the jobs… did I use my film? Did
 * I use the separations in the separations tab?… made my own film, reprint from previous film, or use the separations").
 * Every screen print since the portal started (Oct 1), by customer, newest job first: its picture, job, the day it
 * printed, and one tap per print spot. Own film asks where it is (a film folder or a Dropbox link); a reprint asks which
 * job's film. Saved as the print's films record (app/shop/films-actions.ts), shown on the order and offered on a reorder.
 */
const AWAY = 2 * 3600 * 1000;
const day = (d: string) => new Date(d.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** one film: the same print (logo, spot, size) on one or more jobs and garments; one picture, one line */
type Film = { key: string; prints: FilmPrint[] };
/** a card: the films printed on exactly the same jobs (one job, or the same logos on many) */
type Card = { key: string; films: Film[]; prints: FilmPrint[]; jobs: FilmPrint[] };
const SHOW_JOBS = 6;

export default function FilmsPage() {
  const [rows, setRows] = useState<FilmPrint[] | null>(null), [err, setErr] = useState("");
  const [q, setQ] = useState("");
  // a tap on a job's picture blows its mockup up over the page (Nick, Dec 2 2026); a tap or Esc closes it
  const [zoom, setZoom] = useState<{ src: string; name: string } | null>(null);
  useEffect(() => { if (!zoom) return; const k = (e: KeyboardEvent) => e.key === "Escape" && setZoom(null); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [zoom]);
  const [card, setCard] = useSticky<FilmKind | "todo" | "all">("films.card", "todo", AWAY);
  useEffect(() => { filmPrints().then((r) => (r.ok ? setRows(r.rows) : setErr(r.error))); }, []);
  const key = (r: FilmPrint) => `${r.orderId}|${r.imprintId}`;
  const setMany = (rs: FilmPrint[], patch: (r: FilmPrint) => Partial<FilmPrint>) => { const ks = new Set(rs.map(key)); setRows((xs) => xs && xs.map((x) => (ks.has(key(x)) ? { ...x, ...patch(x) } : x))); };
  // an answer stays in the To answer list until the page is opened again, so the list doesn't jump while working down it
  const [answered, setAnswered] = useState<Set<string>>(new Set());
  // not remembered: a card opened up job by job, its full job list, and its "All film in one file" switch
  const [apart, setApart] = useState<Set<string>>(new Set()), [allJobs, setAllJobs] = useState<Set<string>>(new Set());
  const [oneFile, setOneFile] = useState<Record<string, boolean>>({});
  const flip = (set: React.Dispatch<React.SetStateAction<Set<string>>>, k: string) => set((s) => { const x = new Set(s); if (x.has(k)) x.delete(k); else x.add(k); return x; });
  /** mark prints (one film, a whole card, or one job's): a reprint across several jobs is of the first job's film */
  const pick = async (rs: FilmPrint[], kind: FilmKind) => {
    const first = [...rs].sort((a, b) => a.printed.localeCompare(b.printed) || a.number - b.number)[0];
    const fromOf = (r: FilmPrint) => (kind === "reprint" && r.number !== first.number ? r.from || first.number : r.from);
    setMany(rs, (r) => ({ kind, auto: false, from: fromOf(r) }));
    setAnswered((s) => { const n2 = new Set(s); rs.forEach((r) => n2.add(key(r))); return n2; });
    const res = await Promise.all(rs.map((r) => markFilms({ orderId: r.orderId, imprintId: r.imprintId, kind, where: r.where, from: fromOf(r) })));
    const bad = res.find((x) => !x.ok);
    if (bad && !bad.ok) { setErr(bad.error); filmPrints().then((r) => r.ok && setRows(r.rows)); }
  };
  const where = (rs: FilmPrint[], patch: { where?: string; from?: number | null }) => { setMany(rs, () => patch); rs.forEach((r) => void filmsWhere({ orderId: r.orderId, imprintId: r.imprintId, ...patch })); };
  const isTodo = (r: FilmPrint) => !r.kind || r.auto;
  const n = useMemo(() => {
    const xs = rows || [];
    return { todo: xs.filter(isTodo).length, studio: xs.filter((r) => r.kind === "studio" && !r.auto).length, own: xs.filter((r) => r.kind === "own").length, reprint: xs.filter((r) => r.kind === "reprint").length, customer: xs.filter((r) => r.kind === "customer").length, all: xs.length };
  }, [rows]);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase().replace(/^#/, "");
    return (rows || []).filter((r) => {
      if (t && !`${r.number} ${r.job} ${r.customer}`.toLowerCase().includes(t)) return false;
      if (card === "todo") return isTodo(r) || answered.has(key(r));
      if (card === "studio") return r.kind === "studio" && !r.auto;
      if (card === "all") return true;
      return r.kind === card;
    });
  }, [rows, q, card, answered]);
  // by customer (A–Z). A film is one print however many garments and jobs it's on (the same logo, spot and size); the
  // films on exactly the same jobs are one card, marked once (Nick, Dec 2 2026: "if you know it's the exact same logo…
  // combine all those… select it one time"; AMS Boston's left chest and back on 60 jobs is one card). Newest first.
  const groups = useMemo(() => {
    const byCust = new Map<string, FilmPrint[]>();
    for (const r of list) byCust.set(r.customer, [...(byCust.get(r.customer) || []), r]);
    const newer = (a: FilmPrint, b: FilmPrint) => b.printed.localeCompare(a.printed) || b.number - a.number;
    return [...byCust.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([c, ps]) => {
      const films = new Map<string, FilmPrint[]>();
      for (const r of ps) { const k = r.same || `u:${key(r)}`; films.set(k, [...(films.get(k) || []), r]); }
      const cards = new Map<string, Card>();
      for (const [k, xs] of films) {
        const jobsKey = [...new Set(xs.map((x) => x.orderId))].sort().join(",");
        const cd = cards.get(jobsKey) || { key: jobsKey, films: [], prints: [], jobs: [] };
        cd.films.push({ key: k, prints: xs.sort(newer) }); cd.prints.push(...xs); cards.set(jobsKey, cd);
      }
      const out = [...cards.values()].map((cd) => {
        const seen = new Set<string>(); cd.jobs = [...cd.prints].sort(newer).filter((p) => (seen.has(p.orderId) ? false : (seen.add(p.orderId), true)));
        return cd;
      }).sort((a, b) => newer(a.jobs[0], b.jobs[0]));
      return { c, cards: out, all: ps, jobs: new Set(ps.map((p) => p.orderId)).size };
    });
  }, [list]);

  const tops: [FilmKind | "todo" | "all", string, number, string, string][] = [
    ["todo", "To answer", n.todo, "screen prints since Oct 1", "st-issue"], ["studio", "System separations", n.studio, "from the Separations tab", ""],
    ["own", "Jose made film", n.own, "made by hand", "st-part"], ["reprint", "Reprint of old film", n.reprint, "films from an earlier job", "ok"],
    ["customer", "Customer supplied", n.customer, "their own separations", ""], ["all", "All", n.all, "every screen print", ""],
  ];
  const kindOfAll = (rs: FilmPrint[]) => (rs.every((r) => !r.auto && r.kind && r.kind === rs[0].kind) ? rs[0].kind : null);
  const seg = (rs: FilmPrint[], label: string) => {
    const one = kindOfAll(rs);
    return (
      <div className="flm-seg" role="radiogroup" aria-label={`What went on press for ${label}`}>
        {FILM_KINDS.map((f) => { const on = one === f.k; return <button key={f.k} type="button" role="radio" aria-checked={on} className={on ? "on t-" + f.tone : ""} onClick={() => void pick(rs, f.k)}>{on ? "✓ " : ""}{f.label}</button>; })}
      </div>
    );
  };
  /** after the kind: where the film is (a Dropbox file, for Jose's film and a reprint) or which job's film */
  // the panel under Jose made film / Reprint of old film: the Dropbox file, and, when the card has other prints, the box
  // "All film for this job is in this one file" (Nick, Dec 2 2026: never ticked to start; ticking marks the rest the same)
  const extras = (rs: FilmPrint[], box?: { all: FilmPrint[]; on: boolean; others: number; set: (on: boolean) => void }) => {
    const kind = kindOfAll(rs), jobs = new Set(rs.map((r) => r.orderId)).size;
    if (kind !== "own" && kind !== "reprint") return null;
    const files = new Set(rs.map((r) => r.where)), r = rs[0];
    const first = [...rs].sort((a, b) => a.printed.localeCompare(b.printed) || a.number - b.number)[0];
    return <div className="flm-subp">
      <FilmPick customerId={r.customerId} job={r.job} printed={r.printed} where={files.size === 1 ? r.where : ""} onPick={(w) => where(box?.on ? box.all : rs, { where: w })} />
      {box && <label className="flm-one"><input type="checkbox" checked={box.on} onChange={(e) => box.set(e.target.checked)} /><span>All film for this job is in this one file</span><small className="faint">{box.on ? `(all ${box.others + 1} prints)` : `(marks the other ${box.others} print${box.others === 1 ? "" : "s"} the same)`}</small></label>}
      {kind === "reprint" && jobs === 1 && <label className="flm-ex">From job # <input className="flm-num" inputMode="numeric" defaultValue={r.from || ""} placeholder="e.g. 40102" onBlur={(e) => { const v = parseInt(e.target.value.replace(/\D/g, ""), 10) || null; if (v !== r.from) where(rs, { from: v }); }} /><span className="faint">the job on the old film, if you know it</span></label>}
      {kind === "reprint" && jobs > 1 && <div className="flm-ex faint">The later jobs are reprints of #{first.number}&apos;s film</div>}
    </div>;
  };
  const hints = (rs: FilmPrint[]) => { const t = [...new Set(rs.filter(isTodo).flatMap((r) => [r.before && new Set(rs.map((x) => x.orderId)).size === 1 ? `Same logo printed on #${r.before.number} (${day(r.before.date)})` : "", r.auto ? "Print Films was pressed for it" : ""]).filter(Boolean))]; return t.length ? <div className="flm-ex faint">{t.join(" · ")}</div> : null; };
  const artOf = (f: Film) => { const p = f.prints.find((x) => x.art) || f.prints[0]; return <div className="flm-art" style={p.shirt ? { background: p.shirt } : undefined}>{p.art ? <img src={p.art} alt="" loading="lazy" /> : <span>{p.location}</span>}</div>; };
  const locOf = (f: Film, jobs: number) => {
    const r = f.prints[0], garments = Math.round(f.prints.length / Math.max(1, jobs));
    return <div className="flm-loc"><span>{r.location}</span><small>{[r.size, r.inks.length ? "" : `${r.colors} color${r.colors === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}{r.inks.length ? <>{r.size ? " · " : ""}{r.inks.slice(0, 5).map((i, k) => <i key={k} style={{ background: i.hex }} title={i.name} />)}{r.inks.length > 5 ? ` +${r.inks.length - 5}` : ""} {r.inks.map((i) => i.name).slice(0, 2).join(", ")}{r.inks.length > 2 ? "…" : ""}</> : null}</small>{garments > 1 && <small>on {garments} garments</small>}</div>;
  };

  return (
    <>
      <div className="page-head"><div><div className="eyebrow">What went on press for every screen print, so a reprint uses the same films</div><h1>Films</h1></div></div>
      {err && <div className="banner bad">{err}</div>}
      <section className="panel flm">
        <div className="rvd-dcards flm-cards" role="tablist" aria-label="Films">
          {tops.map(([k, l, v, s, tone]) => <button key={k} type="button" role="tab" aria-selected={card === k} className={"rvd-dc " + tone + (card === k ? " on" : "")} onClick={() => setCard(k)}><b>{l}</b><span>{rows ? v : "…"}</span><small>{s}</small></button>)}
        </div>
        <div className="flm-tools"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Customer, job #, job name…" aria-label="Search" /><span className="faint">By customer, newest first · the same logos on several jobs are marked once</span></div>
        {!rows ? <div className="empty">Loading the screen prints…</div> : !groups.length ? <div className="empty">{card === "todo" ? "Every print is marked. Nice." : "Nothing here."}</div> : groups.map((g) => {
          const left = g.all.filter(isTodo).length;
          return (
            <div key={g.c} className="flm-cust">
              <div className="flm-ch"><b data-notranslate>{g.c}</b><small>{g.all.length} print{g.all.length === 1 ? "" : "s"} · {g.jobs} job{g.jobs === 1 ? "" : "s"}</small><span>{left ? `${left} to answer` : "✓ all marked"}</span></div>
              {g.cards.map((cd) => {
                const j = cd.jobs[0], many = cd.jobs.length > 1, open = apart.has(cd.key);
                // one file: ticked here, or, coming back, every print already marked the same way with the same file
                const lead = cd.prints[0], sameAll = cd.prints.every((p) => !p.auto && (p.kind === "own" || p.kind === "reprint") && p.kind === lead.kind && !!p.where && p.where === lead.where);
                const one = cd.films.length > 1 && (oneFile[cd.key] ?? sameAll);
                const src = one ? cd.films.find((f) => kindOfAll(f.prints) === "own" || kindOfAll(f.prints) === "reprint") || cd.films[0] : null;
                const setOne = (on: boolean, f: Film) => {
                  setOneFile((m) => ({ ...m, [cd.key]: on }));
                  const k = kindOfAll(f.prints);
                  if (on && k) { const rest = cd.prints.filter((p) => !f.prints.includes(p)); void pick(rest, k); const w = f.prints[0].where; if (w) where(rest, { where: w }); }
                };
                const pp = cd.jobs.map((x) => cd.prints.find((p) => p.orderId === x.orderId && p.pic)).find(Boolean);
                const shown = allJobs.has(cd.key) ? cd.jobs : cd.jobs.slice(0, SHOW_JOBS);
                return (
                  <div key={cd.key} className="flm-job">
                    <div className="flm-pic">{pp ? <button type="button" title="See the mockup big" onClick={() => setZoom({ src: pp.big || pp.pic, name: `#${pp.number} ${pp.job}` })}><img src={pp.pic} alt="" loading="lazy" /></button> : <span>No picture</span>}</div>
                    <div className="flm-main">
                      {many ? <>
                        <div className="flm-jt"><span className="flm-tag t-blue">Same logo{cd.films.length > 1 ? "s" : ""} · {cd.jobs.length} jobs</span><b data-notranslate>{j.job}</b><small>Last printed {day(j.printed)}</small></div>
                        <div className="flm-jobs">{shown.map((p) => <Link key={p.orderId} href={`/shop/orders/${p.orderId}`} className="flm-jobchip"><b>#{p.number}</b> {day(p.printed)}</Link>)}{cd.jobs.length > SHOW_JOBS && <button type="button" className="linkbtn" onClick={() => flip(setAllJobs, cd.key)}>{allJobs.has(cd.key) ? "Fewer" : `+${cd.jobs.length - SHOW_JOBS} more (back to ${day(cd.jobs[cd.jobs.length - 1].printed)})`}</button>}</div>
                      </> : <div className="flm-jt"><Link className="ordno" href={`/shop/orders/${j.orderId}`}>#{j.number}</Link><b data-notranslate>{j.job}</b><small>Printed {day(j.printed)}</small></div>}
                      {open ? <>
                        {cd.jobs.map((x) => { const mine = cd.prints.filter((p) => p.orderId === x.orderId); return (
                          <div key={x.orderId} className="flm-row flm-row-job">
                            <div className="flm-loc"><span><Link className="ordno" href={`/shop/orders/${x.orderId}`}>#{x.number}</Link> {day(x.printed)}</span><small>{[...new Set(mine.map((p) => p.location))].join(" · ")}</small></div>
                            {seg(mine, `#${x.number}`)}
                            {extras(mine)}
                          </div>
                        ); })}
                        <button type="button" className="linkbtn flm-same" onClick={() => flip(setApart, cd.key)}>Mark them all at once</button>
                      </> : <>
                        {cd.films.map((f) => {
                          const box = cd.films.length > 1 ? { all: cd.prints, on: one, others: cd.films.length - 1, set: (on: boolean) => setOne(on, f) } : undefined;
                          const kOne = src ? kindOfAll(src.prints) : null;
                          return (
                            <div key={f.key} className="flm-ln">
                              {artOf(f)}
                              {locOf(f, cd.jobs.length)}
                              {one && src && f !== src ? <div className="flm-done"><b className={"t-" + (kOne === "reprint" ? "green" : "amber")}>✓ {FILM_KINDS.find((x) => x.k === kOne)?.label}</b><span className="faint"> · in the one file</span><button type="button" className="linkbtn" onClick={() => setOneFile((m) => ({ ...m, [cd.key]: false }))}>Mark this one differently</button></div>
                                : <div className="flm-act">{seg(f.prints, f.prints[0].location)}{extras(f.prints, box)}{hints(f.prints)}</div>}
                            </div>
                          );
                        })}
                        {many && <div className="flm-ex flm-sub faint"><span>One tap marks all {cd.jobs.length} jobs</span><button type="button" className="linkbtn" onClick={() => flip(setApart, cd.key)}>Mark them one by one</button></div>}
                      </>}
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


"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CheckinModal from "@/components/CheckinModal";
import type { CheckJob } from "@/lib/checkinShared";
import { FIND_KIND, type FindRow } from "@/lib/findJobShared";
import { useSticky } from "@/lib/useSticky";

/**
 * Find a job (Goods & Receiving's third tab; Nick, Dec 8 2026): every open job whose goods aren't counted, with where
 * they most likely are (read by lib/findJob.ts from the mailboxes, the suppliers' shipping lists, S&S live, tracking, the
 * customer portal, texts and ClickUp) and what to look for. Search finds any open job, counted ones too.
 */
type Pick = "all" | "here" | "way" | "elsewhere" | "none";
const dueWords = (d: string | null) => (d ? new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric" }) : "No due date");
const late = (d: string | null) => !!d && d < new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });

export default function FindAJob({ onCount }: { onCount?: (n: number) => void }) {
  const [rows, setRows] = useState<FindRow[] | null>(null);
  const [pending, setPending] = useState(0);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [pick, setPick] = useSticky<Pick>("receiving.findPick", "all");
  const [open, setOpen] = useState<string>("");
  const [busy, setBusy] = useState("");
  const [count, setCount] = useState<CheckJob | null>(null);
  const [note, setNote] = useState("");
  const tries = useRef(0);

  const load = useCallback(async (opts: { q?: string; refresh?: string } = {}) => {
    setErr("");
    const sp = new URLSearchParams();
    if (opts.q) sp.set("q", opts.q);
    if (opts.refresh) sp.set("refresh", opts.refresh);
    const r = await fetch(`/api/receiving/find-job?${sp}`, { cache: "no-store" }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach the site." }));
    if (r.error) { setErr(r.error); return; }
    setRows(r.rows); setPending(r.pending || 0);
  }, []);
  useEffect(() => { void load(); }, [load]);
  // the first look reads ten jobs at a time: keep going until every job has its read
  useEffect(() => {
    if (!pending || q.trim().length >= 2 || tries.current > 12) return;
    const t = setTimeout(() => { tries.current++; void load(); }, 400);
    return () => clearTimeout(t);
  }, [pending, q, load, rows]);
  useEffect(() => { const t = setTimeout(() => { if (q.trim().length >= 2) void load({ q: q.trim() }); else if (q === "") void load(); }, 350); return () => clearTimeout(t); }, [q, load]);

  const open0 = useMemo(() => (rows || []).filter((r) => !r.counted), [rows]);
  useEffect(() => { onCount?.(open0.length); }, [open0.length, onCount]);
  const n = (k: Pick) => (k === "all" ? open0.length : open0.filter((r) => r.read?.kind === k).length);
  const shown = (rows || []).filter((r) => q.trim().length >= 2 || pick === "all" || r.read?.kind === pick);

  async function countIn(r: FindRow) {
    setBusy(r.id);
    const x = await fetch(`/api/goods/checkin?ref=${r.id}`, { cache: "no-store" }).then((y) => y.json()).catch(() => null);
    setBusy("");
    const job = ((x?.jobs || []) as CheckJob[]).concat((x?.problems || []) as CheckJob[])[0];
    if (job) setCount(job); else setNote(`#${r.number} has nothing to count in.`);
  }
  async function mark(r: FindRow, what: "found" | "missing" | "clear") {
    setBusy(r.id + what);
    const x = await fetch("/api/receiving/find-job", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ order: r.id, what }) }).then((y) => y.json()).catch(() => ({ error: "Couldn't save." }));
    setBusy("");
    if (x.error) { setErr(x.error); return; }
    setNote(what === "found" ? `#${r.number} marked found here.` : what === "missing" ? `#${r.number}: Amanda has a to-do to chase it.` : `#${r.number} cleared.`);
    void load(q.trim().length >= 2 ? { q: q.trim() } : {});
  }
  async function reread(r: FindRow) { setBusy(r.id + "re"); await load({ q: q.trim().length >= 2 ? q.trim() : undefined, refresh: r.id }); setBusy(""); }

  const kinds: Pick[] = ["all", "here", "way", "elsewhere", "none"];
  return (
    <div className="fj">
      <div className="stats fj-stats">
        <button type="button" className="stat" onClick={() => setPick("all")}><span className="k">Not counted</span><span className="v">{rows ? open0.length : "…"}</span></button>
        <button type="button" className="stat" onClick={() => setPick("here")}><span className="k">Probably here</span><span className="v">{rows ? n("here") : "…"}</span></button>
        <button type="button" className="stat" onClick={() => setPick("way")}><span className="k">On the way</span><span className="v">{rows ? n("way") : "…"}</span></button>
        <button type="button" className="stat" onClick={() => setPick("elsewhere")}><span className="k">Under another job</span><span className="v">{rows ? n("elsewhere") : "…"}</span></button>
        <button type="button" className="stat" onClick={() => setPick("none")}><span className="k">No trace</span><span className={"v" + (n("none") ? " alert" : "")}>{rows ? n("none") : "…"}</span></button>
      </div>
      <div className="toolbar fj-bar">
        <div className="chips">{kinds.map((k) => <button key={k} type="button" className={"chip" + (pick === k && q.trim().length < 2 ? " on" : "")} onClick={() => { setQ(""); setPick(k); }}>{k === "all" ? "All" : FIND_KIND[k].label}<span>{n(k)}</span></button>)}</div>
        <input className="fj-q" placeholder="Find a job: customer, job #, PO, job name…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {err && <div className="banner bad">{err}</div>}
      {note && <div className="banner" onClick={() => setNote("")}>{note}</div>}
      {pending > 0 && q.trim().length < 2 && <div className="fj-wait">Reading every source for {pending} more job{pending === 1 ? "" : "s"}…</div>}
      {!rows ? <div className="empty">Reading the mailboxes, suppliers and the portal…</div> : !shown.length ? <div className="empty">{q.trim().length >= 2 ? "No open job matches that." : "Nothing here: every open job's goods are counted or accounted for."}</div> : (
        <div className="fj-list">
          {shown.map((r) => {
            const k = r.read ? FIND_KIND[r.read.kind] : null;
            const isOpen = open === r.id;
            return (
              <div key={r.id} className={"fj-row" + (r.counted ? " done" : "")}>
                <div className="fj-job">
                  <a className="ordno" href={`/shop/orders/${r.id}`}>#{r.number}</a>
                  <b>{r.customer}</b>
                  <span className="sub">{r.name}{r.po && r.po !== r.name ? ` · PO ${r.po}` : ""}</span>
                  <span className="sub">{r.pcs} pcs: {r.items}</span>
                  <span className={"fj-due" + (late(r.due) && !r.counted ? " late" : "")}>{r.counted ? `Counted ${r.counted.day} · ${r.counted.got} of ${r.counted.of}` : `Due ${dueWords(r.due)}${late(r.due) ? " · late" : ""}`}</span>
                </div>
                <div className="fj-what">
                  {r.counted ? <div className="fj-say"><span className="fj-tag here">Counted</span>Already counted in.</div> : r.read ? (
                    <>
                      <div className="fj-say"><span className={"fj-tag " + k!.tone}>{r.read.kind === "way" && /\d/.test(r.read.when || "") && !/unknown/i.test(r.read.when || "") ? `Due ${r.read.when}` : k!.label}</span>{r.read.say}</div>
                      {r.read.look && <div className="fj-look">Look for: {r.read.look}</div>}
                    </>
                  ) : <div className="fj-say faint">Reading the sources…</div>}
                  {r.mark && <div className="fj-mark">{r.mark.what === "found" ? "✓ Found here" : "Not here, Amanda told"} · {r.mark.by}, {new Date(r.mark.at).toLocaleDateString("en-US", { month: "numeric", day: "numeric" })}</div>}
                  {!!r.evidence.length && <button type="button" className="fj-more" onClick={() => setOpen(isOpen ? "" : r.id)}>{isOpen ? "Hide" : "Show"} where it looked ({r.evidence.length})</button>}
                  {isOpen && (
                    <ul className="fj-ev">
                      {r.evidence.map((e, i) => (
                        <li key={i}><span className="fj-src">{e.src}{e.at ? ` · ${e.at}` : ""}</span><span>{e.who ? <b>{e.who}: </b> : null}{e.href ? <a href={e.href} target="_blank" rel="noreferrer">{e.text}</a> : e.text}</span></li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="fj-acts">
                  {!r.counted && <button type="button" className={"btn sm" + (r.read?.kind === "here" || r.read?.kind === "elsewhere" ? " primary" : "")} disabled={busy === r.id} onClick={() => countIn(r)}>{busy === r.id ? "Opening…" : "Count in"}</button>}
                  {!r.counted && r.mark?.what !== "found" && <button type="button" className="btn sm" disabled={!!busy} onClick={() => mark(r, "found")}>Found it, here</button>}
                  {!r.counted && r.mark?.what !== "missing" && <button type="button" className="btn sm" disabled={!!busy} onClick={() => mark(r, "missing")}>Not here · tell Amanda</button>}
                  {r.mark && <button type="button" className="btn sm ghost" disabled={!!busy} onClick={() => mark(r, "clear")}>Undo mark</button>}
                  {!r.counted && <button type="button" className="btn sm ghost" disabled={!!busy} onClick={() => reread(r)}>{busy === r.id + "re" ? "Looking…" : "Look again"}</button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {count && <CheckinModal job={count} onClose={() => setCount(null)} onSaved={(c) => { setCount(null); setNote(c.status === "issue" ? `#${count.number} counted in with a problem: it's in the Issue Center.` : `#${count.number} counted in: all ${c.received} here.`); void load(); }} />}
    </div>
  );
}

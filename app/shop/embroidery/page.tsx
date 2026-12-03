"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSticky } from "@/lib/useSticky";
import { useRouter } from "next/navigation";
import { JobPeek } from "@/components/StationShell";
import DstPreview from "@/components/DstPreview";
import { readDst, type DstInfo } from "@/lib/dst";
import Digitizing from "@/app/shop/digitizing/page";
import { embSewouts, embWorkOrder, type EmbDgzCounts, type EmbWo, loadEmbFloor, embEstimate, embStart, embAct, embHeads, embReady, embRank, embNeedBy, type EmbFloor, type EmbJob, type EmbRun, type NeedBy } from "./actions";

/**
 * Embroidery Hub (Nick, Dec 2 2026): the embroidery room's iPad, signed in as embroidery@fbsprint.com (it opens here: app/page.tsx,
 * the dashboard), Maria and Amanda. Layout V1, standing up: four machine cards of one height (a free one: "Start a job
 * here"), Cleaning up two across, Next in two columns. Floor: sewing now,
 * cleaning up, and what's next in Amanda's order; Start job puts a job on a machine from now. Line up: Amanda's order,
 * Run next, and when each job is really needed. Big words and big buttons; "Translate to Spanish" at the top right.
 * The server side is ./actions.ts.
 */
const WHY = ["A head is down", "Machine issue", "Faster this way · slow to hoop", "Other"];
const HOW: [NonNullable<NeedBy["how"]>, string][] = [["pickup", "Pickup"], ["ship", "Ships"], ["deliver", "Delivery"]];
type Kind = "bulk" | "cart" | "ams";
// the carts are Cedar Promo's (Nick, Dec 2 2026: "1 bulk, 2 Cedar Promo carts, 3 All My Sons")
const KINDS: [Kind, string][] = [["bulk", "Bulk"], ["cart", "Cedar Carts"], ["ams", "All My Sons"]];
const KIND_WORD: Record<Kind, string> = { bulk: "Bulk", cart: "Cedar Cart", ams: "All My Sons" };
const DGZ: [keyof EmbDgzCounts, string, string][] = [["need", "Needs digitizing", "var(--danger)"], ["asked", "Requested", "var(--warn)"], ["done", "Needs sew-out", "var(--fbs-blue)"], ["sent", "Waiting on approval", "var(--warn)"]];
type Sort = "due" | "goods" | "dgz" | "customer";
// sorted under headers (Nick, Dec 2 2026: "when you click due date… today, tomorrow, like in headers… counted, not counted,
// here, not here… digitized, sew out, waiting on"); Amanda's own order stays on Line up
const SORTS: [Sort, string][] = [["due", "Due date"], ["goods", "Counting"], ["dgz", "Digitizing"], ["customer", "Customer"]];
const dueOf = (j: EmbJob) => j.needBy?.day || j.due || "9999";
const GOODS: [EmbJob["goods"], string][] = [["counted", "Counted"], ["here", "Here · not counted"], ["partial", "Partly here"], ["not", "Not here yet"], ["issue", "Goods issue"]];
const DGZW: [EmbJob["dgz"], string][] = [["ok", "DST ready · can sew"], ["done", "Needs sew-out"], ["sent", "Waiting on approval"], ["asked", "Requested · waiting on the file"], ["need", "Needs digitizing"]];
const BAD = new Set(["Late", "Goods issue", "Needs digitizing"]);
function dayHead(d: string, today: string) {
  if (d === "9999") return "No date";
  if (d < today) return "Late";
  if (d === today) return "Today · " + new Date(d + "T12:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const t = new Date(today + "T12:00"); t.setDate(t.getDate() + 1);
  const wd = new Date(d + "T12:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return d === t.toISOString().slice(0, 10) ? "Tomorrow · " + wd : wd;
}
/** the jobs under their headers, in the headers' order */
function grouped(list: EmbJob[], by: Sort, today: string): { head: string; jobs: EmbJob[] }[] {
  const byDue = [...list].sort((a, b) => dueOf(a).localeCompare(dueOf(b)) || a.number - b.number);
  const keyed = (keys: [string, string][], of: (j: EmbJob) => string) => keys.map(([k, head]) => ({ head, jobs: byDue.filter((j) => of(j) === k) })).filter((g) => g.jobs.length);
  if (by === "goods") return keyed(GOODS, (j) => j.goods);
  if (by === "dgz") return keyed(DGZW, (j) => j.dgz);
  if (by === "customer") {
    const m = new Map<string, EmbJob[]>();
    for (const j of byDue) m.set(j.customer || "No customer", [...(m.get(j.customer || "No customer") || []), j]);
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([head, jobs]) => ({ head, jobs }));
  }
  const m = new Map<string, EmbJob[]>();
  for (const j of byDue) { const h = dayHead(dueOf(j), today); m.set(h, [...(m.get(h) || []), j]); }
  return [...m.entries()].map(([head, jobs]) => ({ head, jobs }));
}
const ago = (iso: string | null) => { if (!iso) return ""; const m = Math.max(0, Math.round((Date.now() - +new Date(iso)) / 60000)); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };
const dayWord = (d: string | null | undefined, today: string) => { if (!d) return ""; if (d === today) return "Today"; const t = new Date(today + "T12:00"); t.setDate(t.getDate() + 1); if (d === t.toISOString().slice(0, 10)) return "Tomorrow"; return new Date(d + "T12:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };
const needWords = (n: NeedBy | null, today: string) => n ? [n.how === "ship" ? "Ships" : n.how === "deliver" ? "Delivery" : n.how === "pickup" ? "Pickup" : "", dayWord(n.day, today).toLowerCase().replace(/^\w/, (c) => c.toUpperCase()), n.time].filter(Boolean).join(" · ") : "";
const readyWord = (d: string | null) => (d === "ship" ? "Shipping" : d === "deliver" ? "Delivery" : d === "pickup" ? "Pickup shelf" : "Ready");
const late = (d: string | null, today: string) => !!d && d < today;

export default function EmbroideryHub() {
  const [tab, setTab] = useSticky<"floor" | "lineup">("emb.tab", "floor");
  const [kind, setKind] = useSticky<Kind>("emb.kind", "bulk");
  // the Hub's Next: All or one kind, and how it's sorted (Nick, Dec 2 2026)
  const [hubKind, setHubKind] = useSticky<Kind | "all">("emb.hubKind", "all"), [sort, setSort] = useSticky<Sort>("emb.sortBy", "due");
  const [sews, setSews] = useState<{ counts: EmbDgzCounts } | null>(null), [dgz, setDgz] = useState(false);
  // the Digitizing center opens on the stage tapped (its own remembered tab, digitizing.filter)
  const openDgz = (pick?: keyof EmbDgzCounts) => {
    // Open the Digitizing center: on the first stage with work in it (sew-outs first), never a long list of approved ones
    const stage = pick || (["done", "need", "asked", "sent"] as const).find((k) => (sews?.counts[k] || 0) > 0);
    if (stage) { try { localStorage.setItem("fbs:digitizing.filter", JSON.stringify({ v: stage, t: Date.now() })); } catch { /* private window */ } } setDgz(true); };
  const [f, setF] = useState<EmbFloor | null>(null), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [runSheet, setRunSheet] = useState<EmbRun | null>(null);
  const [headsFor, setHeadsFor] = useState<EmbRun | null>(null);
  const [start, setStart] = useState<EmbJob | null>(null);
  // a free machine's "Start a job here": the next job picked opens on that machine
  // a job tapped anywhere on the Hub: its simplified work order (the shop computers' job view), with Start job on it
  const [peek, setPeek] = useState<{ id: string; job?: EmbJob } | null>(null), router = useRouter();
  const [pickFor, setPickFor] = useState(""), nextRef = useRef<HTMLHeadingElement>(null);
  const load = useCallback(async () => { const [r, sw] = await Promise.all([loadEmbFloor(), embSewouts()]); if (r.ok) { setF(r.floor); setErr(""); } else setErr(r.error); if (sw.ok) setSews(sw); }, []);
  useEffect(() => { void load(); const i = setInterval(() => void load(), 20000); return () => clearInterval(i); }, [load]);
  const say = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 5000); };
  const act = async (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) => { setBusy(true); const r = await fn(); setBusy(false); if (!r.ok) return say(r.error || "Couldn't save."); say(done); setRunSheet(null); void load(); };

  if (!f) return <div className="emc"><div className="page-head"><div><h1>Embroidery Hub</h1><div className="eyebrow">{err || "Loading…"}</div></div></div></div>;
  const mName = (id: string) => f.machines.find((m) => m.id === id)?.name || id;
  return (
    <div className="emc">
      <div className="page-head"><div><h1>Embroidery Hub</h1><div className="eyebrow">What&apos;s on the machines, and what runs next</div></div>
        <div className="emc-tabs" role="tablist">{([["floor", "Hub"], ["lineup", "Line up"]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div></div>
      {msg && <div className="emc-msg" role="status">{msg}</div>}
      {tab === "floor" ? <div className="emh">
        <h2 className="emc-h"><i className="emc-dot run" />Machines</h2>
        <div className="emh-machines">{f.machines.map((m) => {
          const runs = f.running.filter((x) => x.machine === m.id), x = runs[0];
          // a free machine: a dashed card, its name and Free in the middle (Nick, Dec 3 2026, option A)
          if (!x) return <div key={m.id} className="emh-m free"><b>{m.name}</b><span>Free</span><small>Start a job below ↓</small></div>;
          // how far along, and when it's projected to be done: a paused job counts only the time it was sewing, and its
          // finish is projected from now as if it started again now
          const stop = x.status === "paused" && x.pausedAt ? +new Date(x.pausedAt) : Date.now();
          const used = x.startedAt ? Math.max(0, Math.round((stop - +new Date(x.startedAt)) / 60000)) : 0;
          const pct = x.minutes ? Math.min(100, Math.round((used / x.minutes) * 100)) : 0;
          const left = Math.max(0, (x.minutes || 0) - used);
          const at = new Date(Date.now() + left * 60000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
          const fewer = (x.heads || m.heads) < m.heads;
          return <div key={m.id} className={"emh-m " + (x.status === "paused" ? "paused" : "run")}>
            {/* the heads and stitch speed, changed mid-run: a small pencil by the machine's name (Nick, Dec 3 2026) */}
            <div className="emh-mn"><em className="emh-mname">{m.name}
              <button type="button" className="emh-pen" onClick={() => setHeadsFor(x)} title="Change the heads or the stitch speed" aria-label={`Change the heads or speed on ${m.name}`}>
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M11.3 2.3a1.5 1.5 0 0 1 2.1 2.1L5.6 12.2l-2.9.8.8-2.9z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
              </button>{x.status === "paused" && <span className="emh-pz">Paused · {ago(x.pausedAt)}</span>}</em>
              <span>{x.status === "paused" ? "" : `started ${ago(x.startedAt)} ago`}{runs.length > 1 ? ` · +${runs.length - 1} more` : ""}</span></div>
            <button type="button" className="emh-open" onClick={() => setPeek({ id: x.orderId })}><b>#{x.number} {x.job}</b>
              <small>{x.customer} · {x.pcs} pc{x.pcs === 1 ? "" : "s"}{fewer ? ` · ${x.heads} of ${m.heads} heads` : ""}{x.spm ? ` · ${x.spm} st/min` : ""}</small></button>
            <div className="emh-prog">
              <div className="emh-bar">{<i style={{ width: pct + "%" }} />}</div>
              <div className="emh-pl"><span>{pct}%{x.minutes ? ` · about ${left} min left` : ""}</span>
                {x.minutes ? <span title="Projected from the planned time, the heads and the stitch speed">Projected done <b>{at}</b>{x.status === "paused" ? " if resumed now" : ""}</span> : null}</div>
            </div>
            <div className="emh-btns">
              {x.status === "paused"
                ? <button type="button" className="emh-b go" disabled={busy} onClick={() => act(() => embAct(x.slotId, "resume"), `#${x.number} sewing again.`)}>▶ Resume</button>
                : <button type="button" className="emh-b pause" disabled={busy} onClick={() => act(() => embAct(x.slotId, "pause"), `#${x.number} paused.`)}>⏸ Pause</button>}
              <button type="button" className="emh-b clean" disabled={busy} onClick={() => act(() => embAct(x.slotId, "cleaning"), `#${x.number} moved to cleaning up. ${m.name} is free.`)}>✂ Clean up</button>
              <button type="button" className="emh-b go" disabled={busy} onClick={() => setRunSheet(x)}>✓ Done</button>
            </div></div>;
        })}</div>
        <h2 className="emc-h"><i className="emc-dot clean" />Cleaning up <span className="faint">{f.cleaning.length}</span></h2>
        {f.cleaning.length ? <div className="emh-clean">{f.cleaning.map((c) => <div key={c.orderId} className="emh-c">
          <button type="button" className="emh-open" onClick={() => setPeek({ id: c.orderId })}><b>#{c.number} {c.job}</b><small>{c.pcs} pcs · {readyWord(c.delivery).toLowerCase()} · {ago(c.since)}</small></button>
          <button type="button" className="emh-b go" disabled={busy} onClick={() => act(() => embReady(c.orderId), `#${c.number} ready: ${readyWord(c.delivery)}.`)}>✓ Ready</button></div>)}</div>
          : <p className="faint emc-none">Nothing being cleaned up.</p>}
        {/* Digitizing: the shop's summary card, and the Digitizing center itself as a pop-up over the Hub (Nick, Dec 2 2026:
            "open the digitizing center… a pop-up with everything in the normal digitizing center… take pictures, send a customer") */}
        <h2 className="emc-h"><i className="emc-dot sew" />Digitizing</h2>
        <div className="stats emh-dgzs">{DGZ.map(([k, l]) => <button key={k} type="button" className="stat" onClick={() => openDgz(k)}><div className="k">{l}</div><div className="v">{sews ? sews.counts[k] : "…"}</div></button>)}</div>
        <button type="button" className="emh-dgzgo" onClick={() => openDgz()}>Open the Digitizing center</button>
        <h2 className="emc-h" ref={nextRef}><i className="emc-dot next" />Next <span className="faint">{f.next.length}</span>
          {pickFor && <span className="emh-for">Pick a job for the {mName(pickFor)} <button type="button" className="btn sm ghost" onClick={() => setPickFor("")}>Cancel</button></span>}</h2>
        <input className="emc-search" type="search" placeholder="Search a job, customer or #" value={q} onChange={(e) => setQ(e.target.value)} />
        {/* the kinds on the left, Sort by on the right of the same line (Nick, Dec 2 2026) */}
        <div className="emh-ctl"><Kinds kind={hubKind} setKind={setHubKind} f={f} withAll />
          <label className="emh-sortdd"><span>Sort by</span><select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort by">{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label></div>
        <JobList f={f} kind={q ? null : hubKind} q={q} sort={sort} onPick={(j) => setPeek({ id: j.orderId, job: j })} onStart={setStart} />
      </div> : <LineUp f={f} kind={kind} setKind={setKind} reload={load} say={say} />}

      {headsFor && <HeadsSheet run={headsFor} shopSpm={f.spm} max={f.machines.find((m) => m.id === headsFor.machine)?.heads || 1} name={mName(headsFor.machine)} busy={busy} onClose={() => setHeadsFor(null)}
        onSave={(h, why, spm) => act(() => embHeads(headsFor.slotId, h, why, spm), `#${headsFor.number}: ${h} head${h === 1 ? "" : "s"}${spm ? ` at ${spm} stitches a minute` : ""}. Its time is worked out again.`).then(() => setHeadsFor(null))} />}
      {runSheet && <Sheet title={`#${runSheet.number} ${runSheet.job}`} sub={`${mName(runSheet.machine)} · ${runSheet.pcs} pcs`} onClose={() => setRunSheet(null)}>
        <button type="button" className="emc-big go" disabled={busy} onClick={() => act(() => embAct(runSheet.slotId, "complete"), `#${runSheet.number} complete.`)}>✓ Complete · sewn and cleaned up</button>
        <button type="button" className="emc-big clean" disabled={busy} onClick={() => act(() => embAct(runSheet.slotId, "cleaning"), `#${runSheet.number} moved to cleaning up. ${mName(runSheet.machine)} is free.`)}>✂ Sewn · still cleaning it up</button>
      </Sheet>}
      {dgz && <div className="emh-dgzbg" onClick={() => { setDgz(false); void load(); }}><div className="emh-dgzbox" role="dialog" aria-label="Digitizing center" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="emh-dgzx" onClick={() => { setDgz(false); void load(); }}>✕ Close</button><Digitizing /></div></div>}
      {peek && <JobPeek ref0={{ kind: "o", id: peek.id }} body={<EmbWorkOrder orderId={peek.id} />} onClose={() => setPeek(null)} onFull={(href) => { setPeek(null); router.push(href); }}
        extra={peek.job ? <button type="button" className="stn-big emh-startbig" onClick={() => { const j = peek.job!; setPeek(null); setStart(j); }}>▶ Start job</button> : null} />}
      {start && <StartSheet f={f} job={start} machine={pickFor} onClose={() => setStart(null)} onDone={(m) => { setStart(null); setPickFor(""); say(m); void load(); }} />}
    </div>
  );
}

function Kinds<K extends string>({ kind, setKind, f, withAll }: { kind: string; setKind: (k: K) => void; f: EmbFloor; withAll?: boolean }) {
  const ks = [...(withAll ? [["all", "All"]] : []), ...KINDS] as [K, string][];
  return <div className={"emc-kinds" + (withAll ? " emh-k4" : "")} data-toolbar>{ks.map(([k, l]) => <button key={k} type="button" className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l} <span>{k === "all" ? f.next.length : f.next.filter((j) => j.kind === k).length}</span></button>)}</div>;
}

/** The heads a job on a machine sews on and the stitches a minute it runs at, changed after it started (Amanda, Dec 3
 *  2026; the speed, Nick: "so that it can adjust the time"). What's sewn stays; the rest is timed again. */
function HeadsSheet({ run, shopSpm, max, name, busy, onClose, onSave }: { run: EmbRun; shopSpm: number; max: number; name: string; busy: boolean; onClose: () => void; onSave: (heads: number, why?: string, spm?: number) => void }) {
  const [heads, setHeads] = useState(run.heads || max), [why, setWhy] = useState("");
  const [spm, setSpm] = useState(run.spm || shopSpm);
  const fewer = heads < max, same = heads === (run.heads || max) && spm === (run.spm || shopSpm);
  return <Sheet title={`#${run.number} ${run.job}`} sub={`${name} · ${run.heads || max} of ${max} heads · ${run.spm || shopSpm} stitches a minute`} onClose={onClose}>
    <b className="emc-lbl">Heads running it</b>
    <div className="emc-heads"><button type="button" aria-label="Fewer heads" onClick={() => setHeads((h) => Math.max(1, h - 1))}>−</button><b>{heads} <small>of {max}</small></b><button type="button" aria-label="More heads" onClick={() => setHeads((h) => Math.min(max, h + 1))}>+</button></div>
    {fewer && <><b className="emc-lbl">Why {heads} of {max}?</b><div className="emc-chips">{WHY.map((w) => <button key={w} type="button" className={why === w ? "on" : ""} onClick={() => setWhy(w)}>{w}</button>)}</div></>}
    <b className="emc-lbl">Run speed · stitches a minute</b>
    <div className="emc-heads"><button type="button" aria-label="Slower" onClick={() => setSpm((v) => Math.max(100, v - 50))}>−</button><b>{spm} <small>st/min</small></b><button type="button" aria-label="Faster" onClick={() => setSpm((v) => Math.min(1500, v + 50))}>+</button></div>
    <small className="faint">The shop&apos;s usual is {shopSpm}. What&apos;s sewn so far stays; the rest is timed at {heads} head{heads === 1 ? "" : "s"} and {spm} stitches a minute, and the projected finish moves with it.</small>
    <button type="button" className="emc-big go" disabled={busy || same || (fewer && !why)} onClick={() => onSave(heads, fewer ? why : undefined, spm !== shopSpm || run.spm ? spm : undefined)}>Save</button>
  </Sheet>;
}

function Sheet({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="emc-bg" onClick={onClose}><div className="emc-sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
    <b className="emc-st">{title}</b>{sub && <small className="faint">{sub}</small>}{children}
    <button type="button" className="emc-big ghost" onClick={onClose}>Cancel</button></div></div>;
}

function JobRow({ j, today, onPick, extra, tag, n }: { /** its place in the list shown */ n?: number; j: EmbJob; today: string; onPick?: () => void; extra?: React.ReactNode; /** say its kind (the All list) */ tag?: boolean }) {
  const nb = needWords(j.needBy, today);
  return <div className={"emc-job" + (onPick ? " tap" : "")} role={onPick ? "button" : undefined} tabIndex={onPick ? 0 : undefined} onClick={onPick} onKeyDown={(e) => { if (onPick && e.key === "Enter") onPick(); }}>
    <span className="emc-rank">{n ?? j.rank ?? "·"}</span>
    <div className="emc-jm">{j.priority && <span className="emh-fl pri">⚑ Priority</span>}{j.rush && <span className="emh-fl rush">Rush</span>}{j.firm && <span className="emh-fl firm">Firm</span>}{tag && <span className={"emh-kt " + j.kind}>{KIND_WORD[j.kind]}</span>}<b>#{j.number} {j.job}</b>
      <small>{j.customer} · {j.pcs} pcs{j.stitches ? ` · ${Math.round(j.stitches / 100) / 10}k` : ""} · <span className={"emc-g " + j.goods}>{GOODS.find(([k]) => k === j.goods)?.[1].replace("Counted", "✓ Counted") || "Not counted"}</span>{" · "}<span className={"emh-dw " + j.dgz}>{j.dgz === "ok" ? "DST ✓" : DGZW.find(([k]) => k === j.dgz)?.[1].replace(" · waiting on the file", "")}</span></small>
      {j.priority && j.priorityNote && <span className="emh-pn">“{j.priorityNote}”</span>}{nb && <span className="emc-need">{nb}</span>}{j.needBy?.note && <small className="emc-nn">{j.needBy.note}</small>}</div>
    <span className={"emc-due" + (late(j.due, today) ? " late" : "")}>{j.due ? (late(j.due, today) ? "Late · " : "") + dayWord(j.due, today) : "No date"}</span>{extra}</div>;
}

/* the Hub's job card (Nick, Dec 3 2026: option A, three across on the iPad standing up, "monochromatic symbols… in our FBS
   color tone"): who and what on top, then the facts as navy line icons, only the words colored for late, waiting, not yet */
const ICON: Record<"due" | "pcs" | "st" | "goods" | "dgz", string> = {
  due: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M8 3v4M16 3v4",
  pcs: "M8 3l-5 3 2 4 2-1v12h10V9l2 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3z",
  st: "M4 20L18 6M17 4.5l2.5 2.5M6 14c-3 1-3 4 0 5s5-2 3-4",
  goods: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  dgz: "M6 3h9l4 4v14H6zM15 3v4h4M9 13l2 2 4-4",
};
function Fact({ i, tone, children, title }: { i: keyof typeof ICON; tone?: string; children: React.ReactNode; title: string }) {
  return <span className={"emh-f " + (tone || "")} title={title}><svg viewBox="0 0 24 24" aria-hidden><path d={ICON[i]} /></svg><span>{children}</span></span>;
}
function HubCard({ j, today, n, tag, onView, onStart }: { j: EmbJob; today: string; n: number; tag?: boolean; onView: () => void; onStart?: () => void }) {
  const nb = needWords(j.needBy, today), isLate = late(j.due, today);
  const dueTxt = !j.due ? "No date" : isLate ? `${new Date(j.due + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })} · late` : dayWord(j.due, today);
  const g = j.goods, d = j.dgz;
  return <div className="emh-card">
    <div className="emh-ct"><span className="emc-rank">{n}</span>{j.priority && <span className="emh-fl pri">⚑ Priority</span>}{j.rush && <span className="emh-fl rush">Rush</span>}{j.firm && <span className="emh-fl firm">Firm</span>}{tag && <span className={"emh-kt " + j.kind}>{KIND_WORD[j.kind]}</span>}</div>
    <small className="emh-cn" data-notranslate>#{j.number}</small>
    <b className="emh-cname" data-notranslate>{j.job || "Job"}</b>
    <small className="emh-cc" data-notranslate>{j.customer}</small>
    {j.priority && j.priorityNote && <span className="emh-pn">“{j.priorityNote}”</span>}
    {nb && <span className="emc-need">{nb}</span>}
    <div className="emh-facts">
      <Fact i="due" title="Due" tone={isLate ? "bad" : j.due === today ? "blue" : ""}>{dueTxt}</Fact>
      <Fact i="pcs" title="Pieces">{j.pcs} pcs</Fact>
      <Fact i="st" title="Stitches">{j.stitches ? `${Math.round(j.stitches / 100) / 10}k` : "—"}</Fact>
      <Fact i="goods" title="Goods" tone={g === "issue" ? "bad" : g === "counted" ? "" : g === "not" ? "dim" : "wait"}>{g === "counted" ? "Counted" : g === "issue" ? "Goods issue" : g === "here" ? "Here · count" : g === "partial" ? "Partly here" : "Not here"}</Fact>
      <Fact i="dgz" title="Digitizing" tone={d === "need" ? "bad" : d === "done" ? "blue" : d === "ok" ? "" : "wait"}>{d === "ok" ? <>DST <i className="emh-ck">✓</i></> : d === "done" ? "Sew-out" : d === "sent" ? "Approval" : d === "asked" ? "Requested" : "Digitize"}</Fact>
    </div>
    <div className="emh-vs"><button type="button" className="emh-view" onClick={onView}>View</button>{onStart && <button type="button" className="emh-go" onClick={onStart}>▶ Start</button>}</div>
  </div>;
}

function JobList({ f, kind, q, sort = "due", onPick, onStart }: { f: EmbFloor; kind: string | null; q: string; sort?: Sort; onPick: (j: EmbJob) => void; onStart?: (j: EmbJob) => void }) {
  const t = q.trim().toLowerCase();
  const list = f.next.filter((j) => (t ? `${j.number} ${j.job} ${j.customer}`.toLowerCase().includes(t) : kind === "all" || j.kind === kind));
  if (!list.length) return <p className="faint emc-none">{t ? "No job matches." : "Nothing waiting here."}</p>;
  let n = 0;
  // what Amanda marks Priority on the order (the same flag the schedule and work order show) sits on top, whatever the sort
  const pri = list.filter((j) => j.priority), rest = list.filter((j) => !j.priority);
  const card = (j: EmbJob) => <HubCard key={j.orderId} n={++n} j={j} today={f.today} tag={kind === "all" || !!t} onView={() => onPick(j)} onStart={onStart ? () => onStart(j) : undefined} />;
  return <>{pri.length > 0 && <div className="emh-pri"><div className="emh-gh pri">⚑ Priority<i>{pri.length} job{pri.length === 1 ? "" : "s"} · {pri.reduce((a, j) => a + j.pcs, 0)} pcs</i><span /></div>
    <div className="emh-cards">{[...pri].sort((a, b) => dueOf(a).localeCompare(dueOf(b))).map(card)}</div></div>}
  {grouped(rest, sort, f.today).map((g) => <div key={g.head}>
    <div className={"emh-gh" + (BAD.has(g.head) ? " bad" : "")}>{g.head}<i>{g.jobs.length} job{g.jobs.length === 1 ? "" : "s"} · {g.jobs.reduce((a, j) => a + j.pcs, 0)} pcs</i><span /></div>
    <div className="emh-cards">{g.jobs.map(card)}</div>
  </div>)}</>;
}

function StartSheet({ f, job, machine, onClose, onDone }: { f: EmbFloor; job: EmbJob; machine?: string; onClose: () => void; onDone: (m: string) => void }) {
  const [step, setStep] = useState<"goods" | "pick" | "ask">(job.goods === "counted" ? "pick" : "goods");
  const busyOn = (id: string) => f.running.find((r) => r.machine === id);
  const firstFree = f.machines.find((m) => !busyOn(m.id)) || f.machines[0];
  const [mach, setMach] = useState(machine || firstFree?.id || ""), m = f.machines.find((x) => x.id === mach);
  const [heads, setHeads] = useState(m?.heads || 1), [why, setWhy] = useState(""), [mins, setMins] = useState<number | null>(null);
  const [ask, setAsk] = useState<{ number: number; job: string }[]>([]), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  useEffect(() => { if (m) setHeads(m.heads); }, [mach]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let on = true; if (mach) void embEstimate(job.orderId, mach, heads).then((r) => { if (on) setMins(r.ok ? r.minutes : null); }); return () => { on = false; }; }, [mach, heads, job.orderId]);
  const fewer = !!m && heads < m.heads;
  const go = async (prior?: "finishing" | "done") => {
    setBusy(true); setErr("");
    const r = await embStart({ orderId: job.orderId, machine: mach, heads, why: fewer ? why : undefined, prior });
    setBusy(false);
    if (r.ok) return onDone(`#${job.number} started on the ${m?.name}.`);
    if ("ask" in r) { setAsk(r.ask); setStep("ask"); return; }
    setErr(r.error);
  };
  const hm = (n: number) => (n >= 60 ? `${Math.floor(n / 60)}h ${n % 60}m` : `${n}m`);
  return <Sheet title={`#${job.number} ${job.job}`} sub={`${job.customer} · ${job.pcs} pcs`} onClose={onClose}>
    {step === "goods" && <div className="emc-warn">
      <b>{job.goods === "issue" ? `#${job.number} has a goods problem.` : `The goods for #${job.number} haven't been counted.`}</b>
      <p>Count them in before you hoop, so a short size shows up now, not halfway through.</p>
      <a className="emc-big go" href={`/j/${job.number}?v=checkin`}>Count it in now</a>
      <button type="button" className="emc-big" onClick={() => setStep("pick")}>Run it anyway · I checked it</button>
      <button type="button" className="emc-big ghost" onClick={onClose}>Pick another job</button>
    </div>}
    {step === "pick" && <>
      <b className="emc-lbl">Which machine?</b>
      <div className="emc-mg">{f.machines.map((x) => { const b = busyOn(x.id); return <button key={x.id} type="button" className={(mach === x.id ? "on " : "") + (b ? "busy" : "")} onClick={() => setMach(x.id)}>{x.name}<small>{b ? `Running #${b.number}` : "Free"}</small></button>; })}</div>
      <b className="emc-lbl">Heads running it</b>
      <div className="emc-heads"><button type="button" aria-label="Fewer heads" onClick={() => setHeads((h) => Math.max(1, h - 1))}>−</button><b>{heads} <small>of {m?.heads}</small></b><button type="button" aria-label="More heads" onClick={() => setHeads((h) => Math.min(m?.heads || 1, h + 1))}>+</button></div>
      {fewer && <><b className="emc-lbl">Why {heads} of {m?.heads}?</b><div className="emc-chips">{WHY.map((w) => <button key={w} type="button" className={why === w ? "on" : ""} onClick={() => setWhy(w)}>{w}</button>)}</div></>}
      {mins != null && <small className="faint">About {hm(mins)} on {heads} head{heads === 1 ? "" : "s"}.{busyOn(mach) ? " The job on it now comes off first." : ""}</small>}
      {err && <div className="emc-err">{err}</div>}
      <button type="button" className="emc-big go" disabled={busy || !mach || (fewer && !why)} onClick={() => void go()}>▶ Start job</button>
    </>}
    {step === "ask" && <div className="emc-warn">
      <b>{ask.map((a) => `#${a.number}`).join(", ")} is still on the {m?.name}.</b>
      <p>Is it done, or still being cleaned up? Either way it comes off the machine now.</p>
      <button type="button" className="emc-big clean" disabled={busy} onClick={() => void go("finishing")}>✂ Still finishing · cleaning it up</button>
      <button type="button" className="emc-big go" disabled={busy} onClick={() => void go("done")}>✓ Done · mark it complete</button>
    </div>}
  </Sheet>;
}

function LineUp({ f, kind, setKind, reload, say }: { f: EmbFloor; kind: Kind; setKind: (k: Kind) => void; reload: () => Promise<void>; say: (m: string) => void }) {
  const list = useMemo(() => f.next.filter((j) => j.kind === kind), [f, kind]);
  const [edit, setEdit] = useState<string | null>(null), [sug, setSug] = useState<{ after: EmbJob; also: EmbJob[] } | null>(null);
  const save = async (ids: string[], m: string) => { const r = await embRank(ids); if (!r.ok) return say(r.error); say(m); await reload(); };
  // the whole kind in its new order: only these jobs' numbers change
  const move = (j: EmbJob, to: number) => { const ids = list.map((x) => x.orderId).filter((x) => x !== j.orderId); ids.splice(Math.max(0, Math.min(ids.length, to)), 0, j.orderId); return ids; };
  const runNext = async (j: EmbJob) => {
    await save(move(j, 0), `#${j.number} is next.`);
    // carts and All My Sons: the same logo on others that are counted, to run right after it
    const also = kind !== "bulk" && j.logoKey ? f.next.filter((x) => x.orderId !== j.orderId && x.logoKey === j.logoKey && x.goods === "counted") : [];
    setSug(also.length ? { after: j, also } : null);
  };
  const addAfter = async (j: EmbJob, also: EmbJob[]) => { const rest = list.map((x) => x.orderId).filter((x) => x !== j.orderId && !also.some((a) => a.orderId === x)); await save([j.orderId, ...also.map((a) => a.orderId), ...rest], `${also.length} more right after #${j.number}.`); setSug(null); };
  const groups = kind === "bulk" ? [{ key: "", jobs: list }] : [...list.reduce((m, j) => m.set(j.logoKey || j.orderId, [...(m.get(j.logoKey || j.orderId) || []), j]), new Map<string, EmbJob[]>()).entries()].map(([key, jobs]) => ({ key, jobs }));
  return <div className="emc-lu">
    <div className="toolbar"><Kinds kind={kind} setKind={setKind} f={f} /><span className="faint">Maria&apos;s list shows this order · ▲▼ to move, Run next to put it first</span></div>
    {sug && <div className="emc-sug"><b>Running #{sug.after.number} next? The same logo is on {sug.also.length} more {kind === "ams" ? "All My Sons job" : "Cedar Promo cart"}{sug.also.length === 1 ? "" : "s"} that {sug.also.length === 1 ? "is" : "are"} counted: {sug.also.map((a) => `#${a.number} (${a.pcs})`).join(", ")}.</b>
      <span className="faint">Running them right after it means no thread change.</span>
      <div className="emc-row"><button type="button" className="btn primary" onClick={() => void addAfter(sug.after, sug.also)}>Add {sug.also.length === 1 ? "it" : `all ${sug.also.length}`} right after it</button><button type="button" className="btn ghost" onClick={() => setSug(null)}>No thanks</button></div></div>}
    {groups.map((g) => <div key={g.key || "all"} className="emc-grp">
      {kind !== "bulk" && <div className="emc-gh">{g.jobs.length > 1 ? `Same logo · ${g.jobs.length} jobs` : "Its own logo"}</div>}
      {g.jobs.map((j) => { const i = list.indexOf(j); return <div key={j.orderId}>
        <JobRow j={j} n={i + 1} today={f.today} extra={<span className="emc-ops">
          <button type="button" className="btn sm" aria-label="Move up" disabled={i === 0} onClick={() => void save(move(j, i - 1), `#${j.number} moved up.`)}>▲</button>
          <button type="button" className="btn sm" aria-label="Move down" disabled={i === list.length - 1} onClick={() => void save(move(j, i + 1), `#${j.number} moved down.`)}>▼</button>
          <button type="button" className="btn sm primary" onClick={() => void runNext(j)}>Run next</button>
          <button type="button" className="btn sm" onClick={() => setEdit(edit === j.orderId ? null : j.orderId)}>{j.needBy ? "Needed…" : "+ Needed"}</button></span>} />
        {edit === j.orderId && <NeedEdit j={j} today={f.today} onDone={async (m) => { setEdit(null); say(m); await reload(); }} />}
      </div>; })}
    </div>)}
    {!list.length && <p className="faint emc-none">Nothing waiting here.</p>}
  </div>;
}

function NeedEdit({ j, today, onDone }: { j: EmbJob; today: string; onDone: (m: string) => void }) {
  const tmr = (() => { const t = new Date(today + "T12:00"); t.setDate(t.getDate() + 1); return t.toISOString().slice(0, 10); })();
  const [n, setN] = useState<NeedBy>(j.needBy || { day: "", how: (j.delivery as NeedBy["how"]) || undefined });
  const [busy, setBusy] = useState(false);
  const save = async (v: NeedBy | null) => { setBusy(true); const r = await embNeedBy(j.orderId, v); setBusy(false); onDone(r.ok ? (v ? `#${j.number}: really needed saved.` : `#${j.number}: cleared.`) : r.error); };
  return <div className="emc-ne">
    <b className="emc-lbl">Really needed</b>
    <div className="emc-chips">{[["Today", today], ["Tomorrow", tmr]].map(([l, d]) => <button key={l} type="button" className={n.day === d ? "on" : ""} onClick={() => setN({ ...n, day: d })}>{l}</button>)}<input type="date" value={n.day || ""} onChange={(e) => setN({ ...n, day: e.target.value })} aria-label="Pick a day" /></div>
    <div className="emc-chips">{HOW.map(([k, l]) => <button key={k} type="button" className={n.how === k ? "on" : ""} onClick={() => setN({ ...n, how: k })}>{l}</button>)}<input type="text" placeholder="Time · 2:00 PM" value={n.time || ""} onChange={(e) => setN({ ...n, time: e.target.value })} aria-label="Time" /></div>
    <input type="text" className="emc-note" placeholder="Note (customer picking up at 2, call when bagged…)" value={n.note || ""} onChange={(e) => setN({ ...n, note: e.target.value })} aria-label="Note" />
    <div className="emc-row"><button type="button" className="btn primary" disabled={busy} onClick={() => void save(n)}>Save</button>{j.needBy && <button type="button" className="btn ghost" disabled={busy} onClick={() => void save(null)}>Clear</button>}</div>
  </div>;
}

/** the embroidery work order, by logo (Nick, Dec 2 2026, E1): each logo with its picture, size, stitches, the thread on
 *  each needle and the sew order, then the garments it sews on with their sizes */
function EmbWorkOrder({ orderId }: { orderId: string }) {
  const [wo, setWo] = useState<EmbWo | null>(null), [err, setErr] = useState("");
  useEffect(() => { let on = true; void embWorkOrder(orderId).then((r) => { if (!on) return; if (r.ok) setWo(r.wo); else setErr(r.error); }); return () => { on = false; }; }, [orderId]);
  if (!wo) return <p className="faint emc-none">{err || "Opening the work order…"}</p>;
  if (!wo.logos.length) return <p className="faint emc-none">No embroidery on this job.</p>;
  return <div className="ewo">
    {wo.logos.map((L) => <section key={L.key} className="ewo-logo">
      <div className="ewo-h"><b>{L.location} · <span data-notranslate>{L.name}</span>{L.dst === "ok" ? <i className="ewo-dst">DST ✓</i> : L.dst === "emb" ? <i className="ewo-dst no">DST needed</i> : <i className="ewo-dst no">No stitch file yet</i>}</b>
        <span data-notranslate>{[L.size, L.stitches ? `${L.stitches.toLocaleString()} stitches` : "", L.colors ? `${L.colors} color${L.colors === 1 ? "" : "s"}` : "", L.stops ? `${L.stops} stops` : ""].filter(Boolean).join(" · ")}</span></div>
      <div className="ewo-b">
        <div className="ewo-pic">{L.pic ? <img src={L.pic} alt={L.name} /> : L.dstUrl ? <DstPic url={L.dstUrl} colors={L.stopHex} fabric={L.fabric} /> : <span className="faint">No picture</span>}{L.file && <small data-notranslate>{L.file}</small>}</div>
        <div>
          {L.needles.length ? <div className="ewo-nd">{L.needles.map((n) => <div key={n.needle + n.label} className="ewo-n"><span className="ewo-no">{n.needle}</span><i style={{ background: n.hex || "#ccc" }} /><b data-notranslate>{n.label}</b></div>)}</div> : <p className="faint">No threads on the order yet.</p>}
          {L.seq.length > 1 && <div className="ewo-seq">Sew order: <b data-notranslate>{L.seq.join(" → ")}</b></div>}
          {L.details.length > 0 && <div className="ewo-det">{L.details.join(" · ")}</div>}
        </div>
      </div>
      {L.mocks.length > 0 && <div className="ewo-mocks">{L.mocks.map((m) => <a key={m} href={m} target="_blank" rel="noreferrer"><img src={m} alt="Mockup" /></a>)}</div>}
      <table className="ewo-g" data-nofit><thead><tr><th>Garment</th><th>Sizes</th><th>Pieces</th></tr></thead><tbody>
        {L.garments.map((g, i) => <tr key={i}><td><b data-notranslate>{g.name}</b></td><td>{g.sizes.map(([k, v]) => <span key={k} className="ewo-chip" data-notranslate>{k} {v}</span>)}</td><td className="num"><b>{g.total}</b></td></tr>)}
      </tbody></table>
    </section>)}
    {wo.note && <p className="ewo-note"><b>Note:</b> {wo.note}</p>}
  </div>;
}

/** a stitch file drawn thread by thread, when the logo has no picture (components/DstPreview.tsx, the Digitizing page's) */
function DstPic({ url, colors, fabric }: { url: string; colors: string[]; fabric: string }) {
  const [info, setInfo] = useState<DstInfo | null>(null), [bad, setBad] = useState(false);
  useEffect(() => { let on = true; void fetch(url).then((r) => r.arrayBuffer()).then((b) => { if (on) setInfo(readDst(b)); }).catch(() => on && setBad(true)); return () => { on = false; }; }, [url]);
  return info ? <DstPreview info={info} colors={colors} fabric={fabric} width={200} /> : <span className="faint">{bad ? "No picture" : "Drawing the stitches…"}</span>;
}

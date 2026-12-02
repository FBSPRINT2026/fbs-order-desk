"use client";
import { issuesFor } from "@/app/goods-issue-actions";
import type { GoodsIssue } from "@/lib/goodsIssueShared";
import Link from "next/link";
import { trackingUrl } from "@/lib/goods";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import CheckinModal from "@/components/CheckinModal";
import GoodsIssues from "@/components/GoodsIssues";
import WorkOrderView, { PrinterIcon } from "@/components/WorkOrderView";
import { useSticky } from "@/lib/useSticky";
import { createClient } from "@/lib/supabase/client";
import { countSections, type CheckJob, type JobKind, type JobState } from "@/lib/checkinShared";

/**
 * Goods & Receiving's dashboard (Nov 11 2026, Nick, option E: "the first thing you should see… is what needs to be
 * counted in… today, tomorrow, next day… S&S and SanMar… a list on the right… issues that need to be worked"). One list
 * of the jobs to count in, picked by day (the schedule day each job is listed under, from the Check-In's own list, so
 * the two never disagree), Count in opens the Check-In tool on that job; the issues to work under it; on the right,
 * what the S&S and SanMar trucks bring today or tomorrow.
 */
export type DashTruckRow = { key: string; number: number; href: string; who: string; boxes: number; supplier: string; at: string | null; state: string;
  /** who's sending it (a vendor's name), and its tracking: for the Customer shipments box */ sub?: string; trks?: { carrier: string; tracking: string; status: string; delivered: boolean }[];
  /** for Watch: arrives after it's needed, or its day went by; when it was delivered; what went wrong with it */ late?: boolean; deliveredAt?: string | null; problem?: string };
type Day = "today" | "tomorrow" | "next" | "later" | "counted";

const STATE: Record<JobState, { label: string; tone: string }> = {
  ready: { label: "All here", tone: "ok" }, partial: { label: "Partly here", tone: "warn" }, issue: { label: "Problem", tone: "bad" },
  way: { label: "On the way", tone: "info" }, none: { label: "No tracking", tone: "gray" }, checked: { label: "Counted", tone: "ok" },
};
/** a carrier's tracking status in a word or two */
const TRACK_WORD: Record<string, string> = { pre_transit: "Label made", in_transit: "In transit", out_for_delivery: "Out for delivery", delivered: "Delivered", available_for_pickup: "At the carrier", return_to_sender: "Returning", failure: "Problem", cancelled: "Cancelled", error: "Problem", unknown: "Label made" };
const RANK: Record<JobState, number> = { ready: 0, partial: 1, issue: 2, way: 3, none: 4, checked: 5 };
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** the next working day after a day (Mon–Fri) */
const nextWork = (day: string) => { const d = new Date(day + "T12:00:00"); do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); return ymd(d); };
const wkd = (day: string) => new Date(day + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" });
const short = (day: string | null) => (day ? new Date(day.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "");

export default function ReceivingDash({ trucks, localDay, onTruck, onIssue, truckAt = null }: { trucks: DashTruckRow[]; localDay: (iso: string | null | undefined) => string; onTruck: () => void; /** when the S&S truck was received today */ truckAt?: string | null; /** open the Issue Center at this issue */ onIssue?: (id: string) => void }) {
  const [jobs, setJobs] = useState<CheckJob[] | null>(null);
  // jobs the press has started (or finished): their goods are on the press, off this list (Nov 11, Nick)
  const [started, setStarted] = useState<Set<string>>(new Set());
  // the day each job is really on the schedule (its first booking not done yet): Schedule mode goes by this, never by
  // a date typed on the order (Nov 11, Nick: "I don't have anything scheduled… everything should show as later")
  const [onSched, setOnSched] = useState<Map<string, string>>(new Map());
  const [err, setErr] = useState("");
  // Schedule · All · Today unless someone was just here: 5 minutes away and it's back (Nov 11, Nick)
  const AWAY = 5 * 60 * 1000;
  const [day, setDay] = useSticky<Day>("receiving.dashDay", "today", AWAY);
  // screen print / embroidery / heat press (Nov 11, Nick, option 1: a full-width switch over the list)
  const [kind, setKind] = useSticky<"all" | JobKind>("receiving.dashKind", "all", AWAY);
  // the days go by the press schedule or the due date (Nov 11, Nick: "we have nothing on the schedule right now")
  const [by, setBy] = useSticky<"schedule" | "due">("receiving.dashBy", "schedule", AWAY);
  const [truckDay, setTruckDay] = useSticky<"today" | "tomorrow">("receiving.truckDay", "today", AWAY);
  const [q, setQ] = useState("");
  // click a column to sort by it, again to reverse (Nov 11, Nick)
  const [sortBy, setSortBy] = useState<{ k: "number" | "customer" | "due" | "supplier" | "pcs" | "status"; dir: 1 | -1 } | null>(null);
  const [count, setCount] = useState<CheckJob | null>(null);
  const [wo, setWo] = useState<CheckJob | null>(null);
  const [msg, setMsg] = useState("");
  // old Printavo jobs (pv:) have no work order of ours
  const woBtn = (j: CheckJob) => j.ref.startsWith("pv:") ? null : <button type="button" className="btn sm rvd-wo" onClick={() => setWo(j)} title="Open this job's work order to print"><PrinterIcon />Work order</button>;
  const today = ymd(new Date()), d1 = nextWork(today), d2 = nextWork(d1);
  // a phone gets its own view (Nick, Nov 12, option A: "needs to be really good on the phone… that's where we will use it")
  const [phone, setPhone] = useState(false);
  useEffect(() => { const m = window.matchMedia("(max-width: 700px)"); const f = () => setPhone(m.matches); f(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  const [ptab, setPtab] = useState<"count" | "trucks" | "issues">("count");

  // this week and next (a Friday's "next day" is Monday)
  const load = useCallback(async () => {
    setErr("");
    const nextWeek = ymd(new Date(Date.now() + 7 * 86400000));
    const rs = await Promise.all([fetch("/api/goods/checkin?open=1", { cache: "no-store" }), fetch(`/api/goods/checkin?week=${nextWeek}`, { cache: "no-store" })].map((p) => p.then((r) => r.json()).catch(() => ({ error: "Couldn't reach the server." }))));
    if (rs[0].error) { setErr(rs[0].error); return; }
    const m = new Map<string, CheckJob>();
    for (const r of rs) for (const j of [...((r.jobs || []) as CheckJob[]), ...((r.problems || []) as CheckJob[])]) if (!m.has(j.ref)) m.set(j.ref, j);
    const list = [...m.values()], ids = list.map((j) => j.ref).filter((x) => !x.startsWith("pv:"));
    const pvIds = list.map((j) => j.ref).filter((x) => x.startsWith("pv:")).map((x) => x.slice(3));
    const on = new Set<string>(), sched = new Map<string, string>();
    const take = (ref: string, x: { status: string; day: string }) => {
      if (x.status === "running" || x.status === "done") on.add(ref);
      if (x.status !== "done" && (!sched.has(ref) || x.day < sched.get(ref)!)) sched.set(ref, x.day);
    };
    const sb = createClient();
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await sb.from("production_slots").select("order_id, status, day").in("order_id", ids.slice(i, i + 200));
      for (const x of (data || []) as { order_id: string; status: string; day: string }[]) take(x.order_id, x);
    }
    for (let i = 0; i < pvIds.length; i += 200) {
      const { data } = await sb.from("production_slots").select("archived_order_id, status, day").in("archived_order_id", pvIds.slice(i, i + 200));
      for (const x of (data || []) as { archived_order_id: string; status: string; day: string }[]) take("pv:" + x.archived_order_id, x);
    }
    setStarted(on); setOnSched(sched); setJobs(list);
  }, []);
  useEffect(() => { load(); }, [load]);

  // each job sits on the day it runs on the press (the Check-In's own day); not on the schedule yet: Later (Nov 11, Nick).
  // A goods problem goes with its job: moved to Friday, it's under Friday's day (Nick, Dec 1 2026, #50046 moved off
  // today for a missing shirt still showed on Today); one not on the schedule stays on Today so it's seen
  const dayOf = (j: CheckJob): Day => {
    const d = by === "due" ? j.due : onSched.get(j.ref) || null;
    return started.has(j.ref) || (d && d <= today) || (j.state === "issue" && !onSched.get(j.ref)) ? "today" : !d ? "later" : d === d1 ? "tomorrow" : d === d2 ? "next" : "later";
  };
  // a started job leaves only once its goods were counted: one on the press that was never counted stays on Today, flagged,
  // so nothing goes missing (Nov 12, #50036 was started on the schedule before its goods came in and vanished from here)
  const all = useMemo(() => (jobs || []).filter((j) => !started.has(j.ref) || j.state !== "checked"), [jobs, started]);
  const stOf = (j: CheckJob) => (started.has(j.ref) && j.state !== "checked" ? { label: "On the press · not counted", tone: "bad" } : STATE[j.state]);
  const kindN = (k: "all" | JobKind) => all.filter((j) => j.state !== "checked" && (k === "all" || j.kind === k)).length;
  const live = useMemo(() => all.filter((j) => kind === "all" || j.kind === kind), [all, kind]);
  const open = useMemo(() => live.filter((j) => j.state !== "checked"), [live]);
  const counted = useMemo(() => live.filter((j) => j.state === "checked"), [live]);
  const n = (d: Day) => (d === "counted" ? counted.length : open.filter((j) => dayOf(j) === d).length);
  // once a job's been counted, what was counted is what shows (Nov 16, Nick: #50061 counted 14 short read "690 of 690
  // delivered" with a full bar): the carrier's boxes delivered say nothing about what's in them
  const countOf = (j: CheckJob) => {
    const c = j.checkins[0];
    if (!c) return null;
    const short = (c.lines || []).reduce((a, l) => a + (l.issue && l.issue !== "over" ? Math.max(0, l.expected - l.received, l.bad || 0) : 0), 0);
    const off = c.status === "issue";
    return { off, pct: Math.min(100, Math.round((c.received / Math.max(1, c.expected)) * 100)), say: `Counted ${c.received} of ${c.expected}${short ? ` · ${short} short or bad` : off ? " · a problem" : " · all here"}` };
  };
  const pcsOf = (j: CheckJob) => j.ordered || j.items.reduce((s2, it) => s2 + Object.values(it.sizes).reduce((a, b) => a + b, 0), 0);
  const supOf = (j: CheckJob) => (j.suppliers.length ? j.suppliers.join(" / ") : "");
  const sort = (a: CheckJob, b: CheckJob) => {
    if (sortBy) {
      const k = sortBy.k, d = sortBy.dir;
      const c = k === "number" ? a.number - b.number : k === "customer" ? a.customer.localeCompare(b.customer, undefined, { sensitivity: "base" }) : k === "due" ? (a.due || "9999").localeCompare(b.due || "9999")
        : k === "supplier" ? (supOf(a) || "~").localeCompare(supOf(b) || "~") : k === "pcs" ? pcsOf(a) - pcsOf(b) : RANK[a.state] - RANK[b.state];
      if (c) return c * d;
    }
    return RANK[a.state] - RANK[b.state] || (a.due || "9999").localeCompare(b.due || "9999") || a.number - b.number;
  };
  // the day's jobs to count, then that day's counted ones grayed (waiting for the press); Counted: every counted job
  const { shown, grayed } = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^#/, "");
    const hit = (j: CheckJob) => `${j.number} ${j.customer} ${j.nickname} ${j.po}`.toLowerCase().includes(s);
    if (s) return { shown: open.filter(hit).sort(sort), grayed: counted.filter(hit).sort(sort) };
    if (day === "counted") return { shown: [] as CheckJob[], grayed: counted.slice().sort((a, b) => (a.day || "").localeCompare(b.day || "") || a.number - b.number) };
    return { shown: open.filter((j) => dayOf(j) === day).sort(sort), grayed: counted.filter((j) => dayOf(j) === day).sort(sort) };
  }, [open, counted, q, day, by, sortBy, onSched]); // eslint-disable-line react-hooks/exhaustive-deps

  const tDay = truckDay === "today" ? today : d1;
  const truckOf = (sup: string) => trucks.filter((r) => r.supplier === sup && localDay(r.at) === tDay && (truckDay === "tomorrow" || r.state !== "arrived" || localDay(r.at) === today));
  const truck = (sup: string, name: string, cls: string) => {
    const rs = truckOf(sup), boxes = rs.reduce((a, r) => a + (r.boxes || 0), 0);
    return (
      <div className={"rvd-sup " + cls}>
        <div className="rvd-sup-h"><span>{name}</span><small>{rs.length ? `${rs.length} ${sup === "other" ? "shipment" : "order"}${rs.length === 1 ? "" : "s"}${boxes ? ` · ${boxes} box${boxes === 1 ? "" : "es"}` : ""}` : "nothing"}</small></div>
        {rs.map((r) => sup === "other" ? (
          // everyone else's (Nov 19, Nick: "customer shipments… just like S&S and SanMar… showing tracking"): who sent it
          // and each tracking number with where it is
          <div key={r.key} className="rvd-sup-r rvd-sup-t">
            <span>{r.number ? <Link className="ordno" href={r.href}>#{r.number}</Link> : null} <span data-notranslate>{r.who}</span>{r.sub ? <small data-notranslate> · {r.sub}</small> : null}</span>
            <small>{r.boxes ? `${r.boxes} box${r.boxes === 1 ? "" : "es"}` : ""}</small>
            {(r.trks || []).filter((k) => k.tracking).slice(0, 3).map((k) => <a key={k.tracking} className="rvd-trk" href={trackingUrl(k.carrier, k.tracking)} target="_blank" rel="noreferrer" data-notranslate>{k.carrier} {k.tracking}<em className={k.delivered ? "ok" : ""}>{k.delivered ? "Delivered" : TRACK_WORD[k.status] || "On the way"}</em></a>)}
          </div>
        ) : <div key={r.key} className="rvd-sup-r"><span>{r.number ? <Link className="ordno" href={r.href}>#{r.number}</Link> : null} <span data-notranslate>{r.who}</span></span><small>{r.boxes} box{r.boxes === 1 ? "" : "es"}</small></div>)}
        {!rs.length && <div className="rvd-sup-r faint">{sup === "other" ? "Nothing tracked to arrive" : "Nothing on the manifests"} {truckDay === "today" ? "today" : `for ${wkd(d1)}`}.</div>}
        {sup === "ss" && truckDay === "today" && <div className="rvd-sup-f"><TruckButton at={truckAt} onClick={onTruck} sm />{truckAt && <button type="button" className="linkbtn rvd-more" onClick={onTruck}>More came later? Receive more</button>}</div>}
      </div>
    );
  };

  const modals = <>
      {wo && <WorkOrderView orderId={wo.ref} number={wo.number} title={[wo.customer, wo.nickname].filter(Boolean).join(" · ")} onClose={() => setWo(null)} />}
      {count && <CheckinModal job={count} onClose={() => setCount(null)} onSaved={(c) => { setCount(null); setMsg(c.status === "issue" ? `#${count.number} checked in with ${c.lines.filter((l) => l.issue).length} problem(s): it's under the issues until resolved.` : `#${count.number} checked in: all ${c.received} here.`); load(); }} />}
  </>;
  // the phone view: a card per job, big Count in, the work order a printer button; Count in / Trucks / Issues tabs at the bottom
  const pcard = (j: CheckJob, done: boolean) => {
    const st = done ? { label: "✓ Counted" + (j.checkins[0] ? " " + new Date(j.checkins[0].created_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : ""), tone: "ok" } : stOf(j);
    const sup = supOf(j);
    return (
      <div key={j.ref} className={"rvm-card " + st.tone + (done ? " done" : "")}>
        <div className="rvm-c1"><Link className="rvm-no" href={j.ref.startsWith("pv:") ? `/shop/archive/${j.ref.slice(3)}` : `/shop/orders/${j.ref}`}>#{j.number}</Link><span className={"rvd-pill " + st.tone}>{st.label}</span></div>
        <div className="rvm-cu" data-notranslate>{j.customer}</div>
        {j.nickname ? <div className="rvm-nk" data-notranslate>{j.nickname}</div> : null}
        <div className="rvm-meta">{j.due ? <span>Due {short(j.due)}</span> : null}<span>{pcsOf(j)} pcs</span>{countOf(j) ? <span className={countOf(j)!.off ? "rvd-off" : ""}>{sup ? `${sup} · ` : ""}{countOf(j)!.say}</span> : sup ? <span>{sup}{j.lines ? ` · ${j.arrived} of ${j.shipped} here` : ""}</span> : <span>No manifest</span>}</div>
        <div className="rvm-acts">
          {!j.ref.startsWith("pv:") && <button type="button" className="btn rvm-pr" aria-label="Work order" title="Work order" onClick={() => setWo(j)}><PrinterIcon /></button>}
          {/* on a phone, the one phone count in (pick a style, hold to count all, stop halfway and finish later; Nov 13) */}
          <a className={"btn rvm-go" + (done ? "" : " primary")} href={`/j/${j.number}?v=checkin`}>{done || j.state === "issue" ? "Recount" : "Count in"}</a>
        </div>
      </div>
    );
  };
  if (phone) return (
    <div className="rvm">
      {ptab === "count" && <>
        <div className="rvm-seg" role="tablist">{([["today", "Today"], ["tomorrow", "Tmrw"], ["next", "Next"], ["later", "Later"]] as [Day, string][]).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={day === k} className={day === k && !q.trim() ? "on" : ""} onClick={() => { setDay(k); setQ(""); }}>{l}<em>{jobs ? n(k) : "…"}</em></button>
        ))}</div>
        <div className="rvm-chips">
          {([["all", "All"], ["sp", "Screen"], ["emb", "Emb"], ["hp", "Heat"]] as ["all" | JobKind, string][]).map(([k, l]) => <button key={k} type="button" className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}
          <button type="button" className={day === "counted" && !q.trim() ? "on" : ""} onClick={() => { setDay("counted"); setQ(""); }}>✓ {jobs ? n("counted") : "…"}</button>
        </div>
        <input className="rvm-q" placeholder="Find an order #, customer…" value={q} onChange={(e) => setQ(e.target.value)} inputMode="search" />
        {msg && <div className="banner rvm-msg">{msg}</div>}
        <div className="rvm-list">
          {err ? <div className="empty">{err}</div> : !jobs ? <div className="empty">Loading…</div> : !shown.length && !grayed.length ? <div className="empty">{q.trim() ? "No order matches." : day === "counted" ? "Nothing counted is waiting for the press." : "Nothing to count in."}</div> : <>
            {/* what's surely here first (Nick, Nov 13): Here · ready to count, Part here, Problem, Not sure, On the way */}
            {countSections<CheckJob>(shown).map((sec) => <Fragment key={sec.key}><SecBar k={sec.key} label={sec.label} n={sec.jobs.length} />{sec.jobs.map((j) => pcard(j, false))}</Fragment>)}
            {grayed.length > 0 && day !== "counted" && <SecBar k="counted" label="Counted · waiting for the press" n={grayed.length} />}
            {grayed.map((j) => pcard(j, true))}
          </>}
        </div>
      </>}
      {ptab === "trucks" && <div className="rvm-list">
        <div className="rvm-chips">{(["today", "tomorrow"] as const).map((k) => <button key={k} type="button" className={truckDay === k ? "on" : ""} onClick={() => setTruckDay(k)}>{k === "today" ? "Today" : "Tomorrow"}</button>)}</div>
        {truck("ss", "S&S", "ss")}
        {truck("sanmar", "SanMar", "sm")}
        {truck("other", "Customer shipments", "cs")}
      </div>}
      {ptab === "issues" && <div className="rvm-list"><GoodsIssues href={(i) => (i.order_id ? `/shop/orders/${i.order_id}` : `/shop/archive/${i.archived_order_id}`)} /></div>}
      <nav className="rvm-nav" aria-label="Goods & Receiving">
        {([["count", "Count in", <svg key="i" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M21 8l-9-5-9 5v8l9 5 9-5z" /><path d="M3 8l9 5 9-5M12 13v8" /></svg>],
          ["trucks", "Trucks", <svg key="i" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><rect x="1" y="6" width="14" height="10" /><path d="M15 10h4l3 3v3h-7z" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></svg>],
          ["issues", "Issues", <svg key="i" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18v.5" /></svg>]] as const).map(([k, l, ic]) => (
          <button key={k} type="button" className={ptab === k ? "on" : ""} onClick={() => setPtab(k)}>{ic}<span>{l}</span></button>
        ))}
      </nav>
      {modals}
    </div>
  );

  /** Boxes here and Pieces counted, two labeled meters side by side on every line (Nick, Dec 1 2026, H3a: "18" read as
   *  counted): what's arrived, then what's been counted, each with its name above and its number under */
  const meter = (label: string, pct: number, tone: string, say: string) => (
    <div className="rvd-mt"><div className="rvd-mt-l">{label}</div><span className={"rvd-mt-b " + tone}><i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></span><div className={"rvd-mt-v " + tone}>{say}</div></div>
  );
  const hereCell = (j: CheckJob) => {
    if (!j.lines) return meter("Boxes here", 0, "gray", j.state === "checked" ? "No tracking · counted" : "Not sure · no tracking");
    const bt = j.boxes || j.lines, bi = j.boxes ? (j.boxesIn ?? 0) : j.delivered, all = bi >= bt && j.state !== "partial";
    return meter("Boxes here", (bi / Math.max(1, bt)) * 100, all ? "blue" : bi ? "amber" : "gray", `${bi} of ${bt}${j.state === "way" && !bi ? " · on the way" : ""}`);
  };
  const cntCell = (j: CheckJob, last?: CheckJob["checkins"][number]) => {
    const c = countOf(j), pcs = pcsOf(j);
    if (c) return meter("Pieces counted", c.pct, c.off ? "red" : "green", c.say.replace(/^Counted /, "") + (last ? ` · ${new Date(last.created_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : ""));
    if (started.has(j.ref)) return meter("Pieces counted", 0, "red", `On the press · not counted · ${pcs} pcs`);
    return meter("Pieces counted", 0, "gray", `Not counted yet · ${pcs} pcs`);
  };
  const DAYS: [Day, string][] = [["today", "Today"], ["tomorrow", "Tomorrow"], ["next", "Next day"], ["later", "Later"]];
  const KINDS: ["all" | JobKind, string][] = [["all", "All"], ["sp", "SP"], ["emb", "EMB"], ["hp", "HP"]];
  return (
    <div className="rvd">
      <div className="rvd-blk">
        <div className="rvd-bh dark"><b>Counting</b><span>Jobs to count in</span></div>
        <div className="rvd-main">
        <section className="panel">
          {/* the days as big cards, each with how many jobs (Nick, Dec 1 2026, T1a: "they get stuck on one tab"), then
              Departments, the search and Days by on one labeled line */}
          <div className="rvd-dcards" role="tablist" aria-label="Day">
            {DAYS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={!q.trim() && day === k} className={"rvd-dc" + (!q.trim() && day === k ? " on" : "")} onClick={() => { setDay(k); setQ(""); }}>
              <b>{l}</b><span>{jobs ? n(k) : "…"} job{jobs && n(k) === 1 ? "" : "s"}</span><small>{k === "today" ? "runs today or late" : k === "tomorrow" ? short(d1) : k === "next" ? short(d2) : `after ${short(d2).split(",")[0]}`}</small></button>)}
            <button type="button" role="tab" aria-selected={!q.trim() && day === "counted"} className={"rvd-dc ok" + (!q.trim() && day === "counted" ? " on" : "")} onClick={() => { setDay("counted"); setQ(""); }}>
              <b>✓ Counted</b><span>{jobs ? n("counted") : "…"} job{jobs && n("counted") === 1 ? "" : "s"}</span><small>waiting for the press</small></button>
          </div>
          <div className="rvd-top">
            <span className="rvd-lbl">Departments</span>
            <div className="rvd-kind" role="tablist">{KINDS.map(([k, l]) => <button key={k} type="button" title={k === "sp" ? "Screen print" : k === "emb" ? "Embroidery" : k === "hp" ? "Heat press" : "Everything"} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}<span className="rvd-n">{jobs ? kindN(k) : "…"}</span></button>)}</div>
            <input className="rvd-q" placeholder="Find an order or filter: All My Sons, 40478…" value={q} onChange={(e) => setQ(e.target.value)} />
            <span className="rvd-lbl">Days by</span>
            <div className="rvd-by" role="group" aria-label="Days by">{([["schedule", "Press day"], ["due", "Due date"]] as const).map(([k, l]) => <button key={k} type="button" className={by === k ? "on" : ""} onClick={() => setBy(k)}>{l}</button>)}</div>
          </div>
          {msg && <div className="banner" style={{ margin: "8px 12px 0" }}>{msg}</div>}
          {err ? <div className="empty">{err}</div> : !jobs ? <div className="empty">Loading…</div> : !shown.length && !grayed.length ? <div className="empty">{q.trim() ? "No order matches." : day === "counted" ? "Nothing counted is waiting for the press." : day === "today" ? "Nothing to count in today." : "Nothing to count in that day."}</div> : (
            <div className="tbl-wrap"><table className="tbl rvd-tbl">
              <thead><tr>{([["number", "Order #"], ["customer", "Customer"], ["due", "Due date"], ["status", "Boxes here"], ["pcs", "Pieces counted"]] as const).map(([k, l]) => (
                <th key={k} className={"rvd-th" + (sortBy?.k === k ? " on" : "")} onClick={() => setSortBy((x) => (x?.k === k ? (x.dir === 1 ? { k, dir: -1 } : null) : { k, dir: 1 }))} title="Sort by this">{l}<span className="rvd-ar" aria-hidden>{sortBy?.k === k ? (sortBy.dir === 1 ? "▲" : "▼") : "↕"}</span></th>
              ))}<th /></tr></thead>
              <tbody>{(sortBy ? [{ key: "all", label: "", hint: "", jobs: shown }] : countSections<CheckJob>(shown)).map((sec) => <Fragment key={sec.key}>{sec.label && <tr className="rvd-secrow"><td colSpan={6}><SecBar k={sec.key} label={sec.label} n={sec.jobs.length} hint={sec.hint} /></td></tr>}{sec.jobs.map((j) => {
                return (
                  <tr key={j.ref} className={day === "today" && !q.trim() && j.state !== "way" && j.state !== "none" ? "rvd-urg" : ""}>
                    <td className="nw rvd-c-no" data-label=""><Link className="ordno" href={j.ref.startsWith("pv:") ? `/shop/archive/${j.ref.slice(3)}` : `/shop/orders/${j.ref}`}>#{j.number}</Link>{j.kind !== "other" && <span className={"rvd-k " + j.kind}>{j.kind.toUpperCase()}</span>}</td>
                    <td className="rvd-c-cu" data-label=""><b data-notranslate>{j.customer}</b><div className="sub" data-notranslate>{[j.nickname, supOf(j) || "No manifest"].filter(Boolean).join(" · ")}</div></td>
                    <td className="rvd-from rvd-c-due" data-label=""><span className="rvd-ph">Due </span>{j.due ? short(j.due) : "—"}</td>
                    <td className="rvd-c-here" data-label="">{hereCell(j)}</td>
                    <td className="rvd-c-cnt" data-label="">{cntCell(j)}</td>
                    <td className="rvd-act" data-label="">{woBtn(j)}<button type="button" className={"btn sm" + (j.state === "ready" || j.state === "partial" || j.state === "none" ? " primary" : "")} onClick={() => setCount(j)}>{j.state === "issue" ? "Recount" : "Count in"}</button></td>
                  </tr>
                );
              })}</Fragment>)}
              {grayed.length > 0 && day !== "counted" && <tr className="rvd-secrow"><td colSpan={6}><SecBar k="counted" label="Counted · waiting for the press" n={grayed.length} hint="drops off when it starts" /></td></tr>}
              {grayed.map((j) => { const last = j.checkins[0]; return (
                <tr key={j.ref} className="rvd-done">
                  <td className="nw rvd-c-no" data-label=""><Link className="ordno" href={j.ref.startsWith("pv:") ? `/shop/archive/${j.ref.slice(3)}` : `/shop/orders/${j.ref}`}>#{j.number}</Link></td>
                  <td className="rvd-c-cu" data-label=""><b data-notranslate>{j.customer}</b><div className="sub" data-notranslate>{[j.nickname, supOf(j) || "No manifest"].filter(Boolean).join(" · ")}</div></td>
                  <td className="rvd-from rvd-c-due" data-label=""><span className="rvd-ph">Due </span>{j.due ? short(j.due) : "—"}</td>
                  <td className="rvd-c-here" data-label="">{hereCell(j)}</td>
                  <td className="rvd-c-cnt" data-label="">{cntCell(j, last)}</td>
                  <td className="rvd-act" data-label="">{woBtn(j)}<button type="button" className="btn sm ghost" onClick={() => setCount(j)}>Recount</button></td>
                </tr>
              ); })}</tbody>
            </table></div>
          )}
        </section>
        </div>
      </div>
      <aside className="rvd-blk rvd-rcv">
        <div className="rvd-bh teal"><b>Receiving</b><span>Trucks and tracking</span></div>
        <div className="rvd-side">
        <section className="panel rvd-trk">
          <div className="panel-h"><h2>Trucks</h2><div className="chips">{(["today", "tomorrow"] as const).map((k) => <button key={k} type="button" className={"chip" + (truckDay === k ? " on" : "")} onClick={() => setTruckDay(k)}>{k === "today" ? "Today" : "Tomorrow"}</button>)}</div></div>
        </section>
        {truck("ss", "S&S", "ss")}
        {truck("sanmar", "SanMar", "sm")}
        {truck("other", "Customer shipments", "cs")}
        <WatchSide trucks={trucks} localDay={localDay} />
        <IssuesSide onIssue={onIssue} />
        </div>
      </aside>
      {modals}
    </div>
  );
}

/**
 * A counting section's heading (Nick, Nov 16 2026, option A: "make those stand out more… a down arrow so people know
 * it's what's underneath"): a full-width bar in the section's color, white words, its count, and an arrow pointing
 * down at its jobs. The same bar on the desk and the phone.
 */
/** what each section means, in a line people can read (Nick, Dec 1 2026: "make the headers easier to read") */
const SEC_WHY: Record<string, string> = {
  here: "Everything came. Count it in.", part: "Some boxes came. More are on the way, count what's here.",
  issue: "Short, damaged or wrong. Worked in the Issue Center.", unknown: "No tracking to go by. It may be on the shelf.",
  way: "Not delivered yet.", counted: "Counted. It drops off when the press starts it.",
};
const SEC_IC: Record<string, string> = { here: "📦", part: "◐", issue: "⚠", unknown: "?", way: "🚚", counted: "✓" };
function SecBar({ k, label, n, hint }: { k: string; label: string; n: number; hint?: string }) {
  return (
    <div className={"rvd-bar rvd-bar-" + k}>
      <span className="rvd-bar-i" aria-hidden>{SEC_IC[k] || "↓"}</span>
      <b>{label}</b><span className="rvd-bar-n">{n} job{n === 1 ? "" : "s"}</span>
      <span className="rvd-bar-h">{SEC_WHY[k] || hint}</span>
    </div>
  );
}

/**
 * The open goods issues in a few lines on the right (Nick, Nov 16 2026: "instead of… this big long issues list… a small
 * right panel that just says issues and list them out quickly"); each opens the Issue Center at that issue, where
 * they're worked.
 */
function IssuesSide({ onIssue }: { onIssue?: (id: string) => void }) {
  const [list, setList] = useState<GoodsIssue[] | null>(null);
  useEffect(() => { void issuesFor({}).then((r) => setList(r.ok ? r.issues.filter((i) => !i.closed_at) : [])); }, []);
  return (
    <section className="panel rvd-isd">
      <div className="panel-h"><h2>Issues</h2><span className="faint">{list ? (list.length ? `${list.length} open` : "none open") : "…"}</span></div>
      <div className="rvd-isd-b">
        {list && !list.length && <div className="faint rvd-isd-none">All good · no issues</div>}
        {(list || []).map((i) => (
          <button key={i.id} type="button" className="rvd-isd-r" onClick={() => onIssue?.(i.id)}>
            <span className="rvd-isd-1"><b>#{i.number}</b><span>{i.title}</span><span className={"rvd-isd-t" + (i.status === "open" ? " us" : "")}>{i.status === "open" ? "Needs us" : i.status === "replacing" ? "Fix coming" : "Told them"}</span></span>
            <span className="rvd-isd-2">{i.nickname || i.detail}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/**
 * Watch (Nick, Nov 19 2026, "yes to all"): what needs a look on the shipments, beside the trucks. Late: on the way and
 * arriving after it's needed, or its delivery day went by. Here today: delivered today. Problems: a carrier exception or
 * a label never scanned. Each row opens its job; Shipments has the full lists.
 */
function WatchSide({ trucks, localDay }: { trucks: DashTruckRow[]; localDay: (iso: string | null | undefined) => string }) {
  const [tab, setTab] = useSticky<"late" | "here" | "prob">("receiving.watch", "late");
  const t0 = localDay(new Date().toISOString());
  const lists = {
    late: trucks.filter((r) => r.state !== "arrived" && r.late),
    here: trucks.filter((r) => r.state === "arrived" && localDay(r.deliveredAt) === t0),
    prob: trucks.filter((r) => r.state === "problem"),
  };
  const TABS: ["late" | "here" | "prob", string][] = [["late", "Late"], ["here", "Here today"], ["prob", "Problems"]];
  const day = (iso: string | null) => (iso ? new Date(iso.slice(0, 10) + "T12:00").toLocaleDateString([], { weekday: "short", month: "numeric", day: "numeric" }) : "");
  const rows = lists[tab];
  return (
    <section className="panel rvw">
      <div className="panel-h"><h2>Watch</h2></div>
      <div className="rvw-seg" role="tablist">{TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={(tab === k ? "on " : "") + k} onClick={() => setTab(k)}>{l}<em>{lists[k].length}</em></button>)}</div>
      <div className="rvw-b">
        {!rows.length && <div className="faint rvw-none">{tab === "late" ? "Nothing running late." : tab === "here" ? "Nothing delivered yet today." : "No delivery problems."}</div>}
        {rows.slice(0, 12).map((r) => (
          <div key={r.key} className="rvw-r">
            <span className="rvw-1">{r.number ? <Link className="ordno" href={r.href}>#{r.number}</Link> : <span className="rvw-nl">not linked</span>} <span data-notranslate>{r.who}</span></span>
            <span className="rvw-2"><span data-notranslate>{r.sub || "—"}{r.boxes ? ` · ${r.boxes} box${r.boxes === 1 ? "" : "es"}` : ""}</span><em className={tab === "here" ? "ok" : "bad"}>{tab === "here" ? (r.deliveredAt && r.deliveredAt.length > 10 ? new Date(r.deliveredAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "Here") : tab === "late" ? (r.at ? `arrives ${day(r.at)}` : "no date") : r.problem || "Problem"}</em></span>
          </div>
        ))}
        {rows.length > 12 && <div className="faint rvw-none">+{rows.length - 12} more under Shipments</div>}
      </div>
    </section>
  );
}

/** the S&S truck's button, the same wherever it shows (the page's top, the S&S box): Receive the S&S truck, or once it's
 *  in today, ✓ Truck received · 10:42a on one line (Nick, Dec 1 2026) */
export function TruckButton({ at, onClick, sm }: { at: string | null; onClick: () => void; sm?: boolean }) {
  if (at) return <span className={"rvd-trk-ok" + (sm ? " sm" : "")} title="The S&S truck was received today">✓ Truck received · {new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s?([AP])M/, (_, a: string) => a.toLowerCase())}</span>;
  return <button type="button" className={"btn primary" + (sm ? " sm" : "")} onClick={onClick}>🚚 Receive the S&amp;S truck</button>;
}

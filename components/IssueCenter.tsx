"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSticky } from "@/lib/useSticky";
import { issueBall, issueCenter, issueFix, issueReopen, issueTell, issueVendor, type CenterCtx, type CenterIssue, type FixHow } from "@/app/shop/issue-center-actions";
import { issueEmail, mailto, supplierName, TALKS_TO_US, type IssueItem } from "@/lib/goodsIssueShared";
import { fmtPhone } from "@/lib/phone";
import { openOrderGoodsForOrder } from "@/components/tools/OrderGoodsTool";

/**
 * The Issue Center (Goods & Receiving; Nick, Nov 16 2026, reworked Dec 1 2026, option O3): every goods problem, worked
 * through to done. The list splits by who's working it (We're on it / Customer's on it / Closed: "nobody on it doesn't
 * make sense"), each saying where it stands ("Nobody's told them yet", "Told them Nov 30"). The picked one: the problem
 * in a red strip with who's on it, a timeline of what happened (delivered, counted in by whom with their note and photos,
 * issue opened, told them, fixes), and under it the next step: the message already written, then how it gets fixed.
 * Server side: app/shop/issue-center-actions.ts.
 */
const AWAY = 2 * 3600 * 1000;
const day = (d: string | null) => (d ? new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "");
const wk = (d: string | null) => (d ? new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" }) : "");
const tm = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s?([AP])M/, (_, a: string) => a.toLowerCase());
const when = (iso: string) => {
  const d = new Date(iso), today = new Date().toDateString() === d.toDateString();
  return today ? `Today · ${tm(iso)}` : `${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} · ${tm(iso)}`;
};
const shortDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const lineOf = (it: IssueItem) => [it.style, it.color, it.size].filter(Boolean).join(" ");
const first = (s: string) => (s || "").split(/\s+/)[0];
/** who's working it: set by hand, else us until a customer is told about goods that are theirs to chase */
export const ballOf = (i: CenterIssue): "us" | "customer" => i.ball || (i.told_at && i.owner === "customer" ? "customer" : "us");
const todayYmd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** the problem in a few words, big: "1 short", "3 damaged", "12 short · 2 wrong" */
function headline(i: CenterIssue) {
  const sum = (f: (it: IssueItem) => boolean, n: (it: IssueItem) => number) => i.items.filter(f).reduce((a, it) => a + n(it), 0);
  const short = sum((it) => it.issue === "short", (it) => it.owed || Math.max(0, it.expected - it.received));
  const bad = sum((it) => it.issue === "damaged", (it) => it.owed || it.bad || 0);
  const wrong = sum((it) => it.issue === "mispick", (it) => it.owed || it.bad || 0);
  const over = sum((it) => it.issue === "over", (it) => Math.max(0, it.received - it.expected));
  const parts = [short && `${short} short`, bad && `${bad} damaged`, wrong && `${wrong} wrong`, over && `${over} extra`].filter(Boolean) as string[];
  return parts.length ? parts.join(" · ") : i.kind === "tracking" ? "Shipment problem" : i.kind === "missing" ? "Missing" : "A problem";
}
/** what's wrong, in lines a customer reads */
function problem(i: CenterIssue) {
  const parts = i.items.map((it) => it.issue === "short" ? `${lineOf(it)}: ${it.owed} short (we got ${it.received} of ${it.expected})`
    : it.issue === "over" ? `${lineOf(it)}: ${it.received - it.expected} extra`
    : `${lineOf(it)}: ${it.owed || it.bad} ${it.issue === "mispick" ? "wrong" : "damaged"}`);
  return parts.length ? parts : [i.detail];
}
function draft(i: CenterIssue, shop: string) {
  const f = first(i.contact);
  const owed = i.items.reduce((a, it) => a + (it.owed || 0), 0);
  const job = `#${i.number}${i.nickname ? ` · ${i.nickname}` : ""}`;
  const ask = i.kind === "over" && !owed ? "Do you want the extras sent back, or should we hold them for you?"
    : i.kind === "tracking" ? "Can you check on it with the carrier?"
    : owed ? `Can you send ${owed} more, or should we print it short?` : "How would you like us to handle it?";
  const p = problem(i);
  const what = p.length === 1 ? `came in with a problem: ${p[0]}.` : `came in with a problem:\n${p.map((x) => `- ${x}`).join("\n")}\n`;
  return `Hi${f ? ` ${f}` : ""}, it's ${shop}. The goods for your job ${job} ${what}${i.runs ? ` It's set to run ${day(i.runs)}.` : ""} ${ask}`.replace(/\n /g, "\n");
}
/** when we last reached out about it: told the customer, or emailed the supplier */
const vendorAt = (i: CenterIssue) => [...i.log].reverse().find((e) => /^Emailed /.test(e.what))?.at || null;
const SIZE_WORD: Record<string, string> = { XS: "X-Small", S: "Small", M: "Medium", L: "Large", XL: "X-Large" };
/** the first thing wrong in words: "Royal/White · Large · 1 piece" */
function itemLine(i: CenterIssue) {
  const it = i.items[0];
  if (!it) return i.detail;
  const n = it.issue === "over" ? Math.max(0, it.received - it.expected) : it.owed || it.bad || Math.max(0, it.expected - it.received);
  return [[it.style, it.color].filter(Boolean).join(" "), it.size ? SIZE_WORD[it.size.toUpperCase()] || it.size : "", `${n} piece${n === 1 ? "" : "s"}`].filter(Boolean).join(" · ") + (i.items.length > 1 ? ` · +${i.items.length - 1} more` : "");
}
/** where it stands, in the list */
function standing(i: CenterIssue): { t: string; tone: "bad" | "warn" | "ok" | "" } {
  if (i.closed_at) return { t: `Closed ${shortDay(i.closed_at)}${i.closed_how ? ` · ${i.closed_how}` : ""}`, tone: "ok" };
  const v = vendorAt(i);
  if (!i.told_at && v) return { t: `Emailed ${supplierName(i.supplier)} ${shortDay(v)}`, tone: "" };
  if (!i.told_at) return { t: ballOf(i) === "us" && i.owner === "shop" ? `Nobody's contacted ${supplierName(i.supplier)} yet` : "Nobody's told them yet", tone: "bad" };
  if (i.status === "replacing") return { t: `Fix on the way · told them ${shortDay(i.told_at)}`, tone: "" };
  return { t: `Told them ${shortDay(i.told_at)}${ballOf(i) === "customer" ? " · waiting on them" : ""}`, tone: "warn" };
}

export default function IssueCenter({ onCount, start, onCounts }: { onCount?: (n: number) => void; /** open at this issue */ start?: string; onCounts?: (n: { us: number; customer: number }) => void }) {
  const [d, setD] = useState<CenterCtx | null>(null), [err, setErr] = useState("");
  const [tab, setTab] = useSticky<"us" | "customer" | "closed">("receiving.issueBall", "us", AWAY);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<string>(start || "");
  // a phone shows the list, or the picked one with a way back
  const [phone, setPhone] = useState(false), [showOne, setShowOne] = useState(!!start);
  useEffect(() => { const m = window.matchMedia("(max-width: 760px)"); const f = () => setPhone(m.matches); f(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  const load = useCallback(async () => { const r = await issueCenter(); if (r.ok) { setD(r); setErr(""); } else setErr(r.error); }, []);
  useEffect(() => { void load(); }, [load]);
  const open = useMemo(() => (d?.issues || []).filter((i) => !i.closed_at), [d]);
  const ours = open.filter((i) => ballOf(i) === "us"), theirs = open.filter((i) => ballOf(i) === "customer");
  useEffect(() => { onCount?.(open.length); onCounts?.({ us: ours.length, customer: theirs.length }); }, [open.length, ours.length, theirs.length, onCount, onCounts]);
  // an issue picked from elsewhere opens on its own tab
  useEffect(() => { if (!start || !d) return; const i = d.issues.find((x) => x.id === start); if (i) { setTab(i.closed_at ? "closed" : ballOf(i)); setPick(start); } }, [start, d]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => {
    if (!d) return [];
    const t = q.trim().toLowerCase().replace(/^#/, "");
    const base = tab === "closed" ? d.issues.filter((i) => i.closed_at) : tab === "customer" ? theirs : ours;
    const found = t ? base.filter((i) => `${i.number} ${i.nickname} ${i.customer} ${i.detail} ${i.items.map(lineOf).join(" ")}`.toLowerCase().includes(t)) : base;
    // nobody told yet first, then the one that runs soonest
    return [...found].sort((a, b) => Number(!b.told_at) - Number(!a.told_at) || (a.runs || "9999").localeCompare(b.runs || "9999") || b.created_at.localeCompare(a.created_at));
  }, [d, tab, q, ours, theirs]);
  const cur = list.find((i) => i.id === pick) || (phone ? null : list[0]) || null;

  if (err) return <div className="banner bad">{err}</div>;
  if (!d) return <div className="empty">Loading the issues…</div>;
  const soon = [...open].filter((i) => i.runs).sort((a, b) => a.runs!.localeCompare(b.runs!))[0];
  const week = Date.now() - 7 * 864e5;
  const t0 = todayYmd();
  const tabs: ["us" | "customer" | "closed", string, number | null][] = [["us", "Ours", ours.length], ["customer", "Customer's", theirs.length], ["closed", "Closed", null]];
  return (
    <div className="isc">
      {/* the same summary card as Counting's and Shipments', so the three line up */}
      <div className="rvd-dcards isc-cards" role="tablist" aria-label="Issues">
        <button type="button" role="tab" aria-selected={tab === "us"} className={"rvd-dc" + (tab === "us" ? " on" : "") + (ours.some((i) => !i.told_at) ? " st-issue" : "")} onClick={() => { setTab("us"); setShowOne(false); }}><b>We&apos;re on it</b><span>{ours.length}</span><small>{ours.filter((i) => !i.told_at).length} nobody told yet</small></button>
        <button type="button" role="tab" aria-selected={tab === "customer"} className={"rvd-dc" + (tab === "customer" ? " on" : "")} onClick={() => { setTab("customer"); setShowOne(false); }}><b>Customer&apos;s on it</b><span>{theirs.length}</span><small>told them, waiting</small></button>
        <button type="button" className="rvd-dc" onClick={() => { if (soon) { setTab(soon.closed_at ? "closed" : ballOf(soon)); setPick(soon.id); setShowOne(true); } }}><b>Runs soonest</b><span>{soon ? (soon.runs! <= t0 ? "Today" : wk(soon.runs)) : "—"}</span><small>{soon ? `#${soon.number}${soon.nickname ? ` · ${soon.nickname}` : ""}` : "nothing on the schedule"}</small></button>
        <button type="button" role="tab" aria-selected={tab === "closed"} className={"rvd-dc ok" + (tab === "closed" ? " on" : "")} onClick={() => { setTab("closed"); setShowOne(false); }}><b>Closed this week</b><span>{d.issues.filter((i) => i.closed_at && Date.parse(i.closed_at) > week).length}</span><small>fixed and counted</small></button>
      </div>
      <div className={"isc-grid" + (phone && showOne && cur ? " one" : "")}>
        <section className="panel isc-list">
          <div className="toolbar">
            {/* a one-line switch, short words (the cards above say it in full) */}
            <div className="isc-seg" role="tablist" aria-label="Who's working it">
              {tabs.map(([k, l, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); setShowOne(false); }}>{l}{n !== null && <em>{n}</em>}</button>)}
            </div>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Job, customer, style" aria-label="Search issues" />
          </div>
          {!list.length && <div className="isc-none">{tab === "closed" ? "Nothing closed this week." : tab === "customer" ? "Nothing waiting on a customer." : "Nothing for us to work. Everything counted came in right."}</div>}
          {list.map((i) => { const st = standing(i), late = !!i.runs && !i.closed_at && i.runs < t0; return (
            <button key={i.id} type="button" className={"isc-row" + (cur?.id === i.id ? " on" : "")} onClick={() => { setPick(i.id); setShowOne(true); if (phone) window.scrollTo({ top: 0 }); }}>
              <span className="isc-r1"><b>#{i.number}</b><span className={"isc-run" + (late ? " late" : "")}>{i.runs ? (late ? `ran ${wk(i.runs)} · late` : i.runs === t0 ? "runs today" : `runs ${wk(i.runs)}`) : "not scheduled"}</span></span>
              <span className="isc-nm" data-notranslate>{i.nickname || i.title || "Goods"}</span>
              <span className="isc-cu" data-notranslate>{i.customer}</span>
              <span className="isc-pb"><b>{headline(i)}</b>{i.items[0] ? ` · ${[i.items[0].style, i.items[0].color].filter(Boolean).join(" ")}${i.items[0].size ? ` · ${i.items[0].size}` : ""}${i.items.length > 1 ? ` +${i.items.length - 1}` : ""}` : ""}</span>
              <span className={"isc-st " + st.tone}>{st.t}</span>
            </button>
          ); })}
        </section>
        {cur ? <Detail key={cur.id} i={cur} ctx={d} reload={load} onBack={phone ? () => setShowOne(false) : undefined} onBall={(b) => { setPick(cur.id); setTab(b); }} /> : !phone ? <section className="panel isc-detail"><div className="isc-none">Pick an issue.</div></section> : null}
      </div>
    </div>
  );
}

type Ev = { at: string; t: string; s?: string; tone: "blue" | "red" | "gray" | "green" | "amber" | "dim"; pics?: string[] };

function Detail({ i, ctx, reload, onBack, onBall }: { i: CenterIssue; ctx: CenterCtx; reload: () => Promise<void>; onBack?: () => void; /** it moved to Ours or Customer's: follow it there */ onBall: (b: "us" | "customer") => void }) {
  const [how, setHow] = useState<"portal" | "text">(i.order_id ? "portal" : "text");
  const [msg, setMsg] = useState(() => draft(i, ctx.shop));
  const [busy, setBusy] = useState(""), [say, setSay] = useState(""), [bad, setBad] = useState("");
  const [fix, setFix] = useState<FixHow | null>(null), [words, setWords] = useState("");
  const [noteT, setNoteT] = useState("");
  // who works it: we contact the supplier, or the customer does (Nick, Dec 1 2026: "toggle between contacting S&S and
  // contacting the customer"); picking one is who's on it
  const [who, setWho] = useState<"vendor" | "customer">(i.ball === "customer" ? "customer" : i.ball === "us" ? "vendor" : i.owner === "shop" ? "vendor" : "customer");
  const mail0 = issueEmail(i, { shipTo: ctx.shipTo, signer: ctx.shop });
  const [vSubj, setVSubj] = useState(mail0.subject), [vBody, setVBody] = useState(mail0.body);
  const pickWho = (w: "vendor" | "customer") => { if (w === who) return; setWho(w); onBall(w === "vendor" ? "us" : "customer"); void issueBall(i.id, w === "vendor" ? "us" : "customer").then(() => reload()); };
  const go = async (k: string, f: () => Promise<{ ok: boolean; error?: string }>, done: string) => {
    setBusy(k); setBad(""); setSay("");
    const r = await f(); setBusy("");
    if (!r.ok) { setBad(r.error || "Couldn't."); return false; }
    setSay(done); await reload(); return true;
  };
  const name = first(i.contact) || "the customer";
  const rep = ctx.reps.find((r) => r.supplier === (i.supplier || "other"))?.email || "";
  const sup = supplierName(i.supplier);
  const theyWontTalk = i.owner === "customer" && !TALKS_TO_US[i.supplier];
  const phone = i.phone ? fmtPhone(i.phone) : "";
  const smsHref = i.phone ? `sms:${i.phone.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(msg)}` : "";
  const whose = i.owner === "shop" ? `our order${i.supplier ? ` from ${supplierName(i.supplier)}` : ""}` : `their goods${i.supplier ? ` from ${supplierName(i.supplier)}` : ""}`;
  const it0 = i.items[0];
  const staffName = (e: string) => ctx.staff.find((p) => p.email === e)?.name || e.split("@")[0];
  const fixes: { k: FixHow; t: string; s: string }[] = [
    { k: "sending", t: "They're sending more", s: "stays open until it's counted in" },
    { k: "short", t: "Print it short", s: "they OK'd it · closes it" },
    { k: "ordering", t: "We order them", s: "Order goods · stays open" },
    { k: "extras", t: "Used our extras", s: "from the blanks · closes it" },
    { k: "recount", t: "Counted again, it's fine", s: "closes it" },
    { k: "other", t: "Something else", s: "write what happened" },
  ];

  // what's happened, oldest first
  const evs: Ev[] = [];
  if (i.delivered) evs.push({ at: i.delivered.at, t: "Delivered", s: [i.delivered.how, i.delivered.boxes ? `${i.delivered.boxes} box${i.delivered.boxes === 1 ? "" : "es"}` : ""].filter(Boolean).join(", "), tone: "blue" });
  if (i.counted) evs.push({ at: i.counted.at, t: `Counted in by ${i.counted.by || "someone"}`, s: [`${i.counted.received} of ${i.counted.expected}`, i.counted.boxes ? `${i.counted.boxes} box${i.counted.boxes === 1 ? "" : "es"}` : "", i.counted.note ? `“${i.counted.note}”` : ""].filter(Boolean).join(" · "), tone: "red", pics: i.photoUrls });
  evs.push({ at: i.created_at, t: "Issue opened", s: i.source === "checkin" ? "automatically, from the count" : i.source === "tracking" ? "automatically, from the tracking" : i.reported_by ? `by ${staffName(i.reported_by)}` : "", tone: "gray", pics: i.counted ? undefined : i.photoUrls });
  for (const e of i.log) {
    const told = /^Told them|^Texted them/.test(e.what);
    evs.push({ at: e.at, t: told ? (e.what.startsWith("Texted") ? `Texted ${name}` : `Told ${name}${/email/.test(e.what) ? " (portal + email)" : " (portal)"}`) : e.what.replace(/:\s*".*$/s, ""), s: `by ${staffName(e.by)}`, tone: told ? "amber" : /^Closed|Printing it short|Used our|Counted again/.test(e.what) ? "green" : "gray" });
  }
  if (i.closed_at && !i.log.some((e) => e.at === i.closed_at)) evs.push({ at: i.closed_at, t: `Closed${i.closed_how ? `: ${i.closed_how}` : ""}`, tone: "green" });
  evs.sort((a, b) => a.at.localeCompare(b.at));

  return (
    <section className="panel isc-detail">
      <div className="isc-dh">
        {onBack && <button type="button" className="btn sm isc-back" onClick={onBack}>‹ All issues</button>}
        <div className="isc-dt">
          <h2 data-notranslate>#{i.number}{i.nickname ? ` · ${i.nickname}` : ""}</h2>
          <span className="faint" data-notranslate>{[i.customer, i.runs ? `runs ${day(i.runs)}${i.press ? ` on ${i.press}` : ""}` : "not on the schedule yet"].filter(Boolean).join(" · ")}</span>
        </div>
        {(i.order_id || i.archived_order_id) && <Link className="btn" href={i.order_id ? `/shop/orders/${i.order_id}` : `/shop/archive/${i.archived_order_id}`}>Open job</Link>}
      </div>

      <div className={"isc-strip" + (i.closed_at ? " closed" : "")}>
        <div className="isc-strip-t">
          <b>{headline(i)}</b>
          <span className="isc-strip-l">{itemLine(i)}</span>
          <span>{[it0 && it0.issue !== "over" ? `got ${it0.received} of ${it0.expected}` : "", whose].filter(Boolean).join(" · ")}</span>
        </div>
      </div>

      {i.items.length > 1 && <div className="tbl-wrap"><table className="tbl isc-tbl">
        <thead><tr><th>Garment</th><th>Size</th><th className="r">Should be</th><th className="r">Counted</th><th>Problem</th></tr></thead>
        <tbody>{i.items.map((it, k) => <tr key={k}><td>{[it.style, it.color].filter(Boolean).join(" ")}</td><td>{it.size}</td><td className="r">{it.expected}</td><td className="r">{it.received}</td><td className="isc-owed">{it.issue === "over" ? `${it.received - it.expected} extra` : `${it.owed || it.bad} ${it.issue === "short" ? "short" : it.issue === "mispick" ? "wrong" : "damaged"}`}{it.note ? <span className="sub"> · {it.note}</span> : null}</td></tr>)}</tbody>
      </table></div>}

      <div className="isc-sec">
        <div className="isc-k">What&apos;s happened</div>
        <ol className="isc-tl">
          {evs.map((e, k) => <li key={k} className={"t-" + e.tone}><b>{e.t}</b><span className="sub">{[when(e.at), e.s].filter(Boolean).join(" · ")}</span>
            {e.pics?.length ? <span className="isc-pics">{e.pics.map((u, n) => <a key={n} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`Photo ${n + 1}`} /></a>)}</span> : null}</li>)}
          {!i.closed_at && !i.told_at && !vendorAt(i) && <li className="t-dim"><b>Nobody contacted yet</b></li>}
        </ol>
        <div className="isc-act isc-note">
          <input type="text" value={noteT} onChange={(e) => setNoteT(e.target.value)} placeholder="Add a note: a call, what they said…" aria-label="Add a note"
            onKeyDown={(e) => { if (e.key === "Enter" && noteT.trim() && !busy) void go("note", () => issueFix(i.id, "note", noteT), "Note added.").then((ok) => ok && setNoteT("")); }} />
          <button type="button" className="btn" disabled={!!busy || !noteT.trim()} onClick={() => void go("note", () => issueFix(i.id, "note", noteT), "Note added.").then((ok) => ok && setNoteT(""))}>Add</button>
        </div>
      </div>

      {!i.closed_at ? <div className="isc-next">
        <div className="isc-k">Next step · who&apos;s going to work it?</div>
        <div className="isc-who" role="radiogroup" aria-label="Who works it">
          <button type="button" role="radio" aria-checked={who === "vendor"} className={who === "vendor" ? "on" : ""} onClick={() => pickWho("vendor")}><b>Contact {sup}</b><small>{i.owner === "shop" ? "our order: we chase it" : "we chase it for them"}</small></button>
          <button type="button" role="radio" aria-checked={who === "customer"} className={who === "customer" ? "on" : ""} onClick={() => pickWho("customer")}><b>Contact {name === "the customer" ? "the customer" : name}</b><small>{i.owner === "customer" ? "their goods: they chase it" : "tell them what's up"}</small></button>
        </div>
        {who === "vendor" ? <>
          {theyWontTalk && <div className="isc-warn">{sup} won&apos;t talk to us about orders on the customer&apos;s account. Contact {name === "the customer" ? "the customer" : name} so they can.</div>}
          <div className="isc-k">Email {sup}{rep ? ` · ${rep}` : " · no rep email on file yet"}</div>
          <input className="isc-subj" value={vSubj} onChange={(e) => setVSubj(e.target.value)} aria-label="Subject" />
          <textarea value={vBody} onChange={(e) => setVBody(e.target.value)} rows={Math.min(14, Math.max(6, vBody.split("\n").length + 1))} aria-label={`Email to ${sup}`} />
          <div className="isc-act">
            <a className="btn primary" href={mailto(rep, vSubj, vBody)}>Open in my email</a>
            <button type="button" className="btn" onClick={() => void navigator.clipboard?.writeText(`${vSubj}\n\n${vBody}`).then(() => setSay("Copied."))}>Copy</button>
            <button type="button" className="btn" disabled={!!busy} onClick={() => void go("vend", () => issueVendor(i.id, sup, vSubj), `Marked: emailed ${sup}.`).then((ok) => ok && onBall("us"))} title="After you've sent it">I emailed {sup}</button>
          </div>
        </> : <>
          <div className="isc-k">{how === "portal" ? `Tell ${name} · portal + email` : `Text ${name}${phone ? ` · ${phone}` : ""}`}</div>
          <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={Math.min(10, Math.max(4, msg.split("\n").length + 2))} aria-label={`Message to ${name}`} />
          <div className="isc-act">
            {how === "portal"
              ? <>
                <button type="button" className="btn primary" disabled={!!busy || !msg.trim()} onClick={() => void go("tell", () => issueTell(i.id, "portal", msg), `Sent to ${name}'s portal (and email, by their settings).`).then((ok) => ok && onBall("customer"))}>{busy === "tell" ? "Sending…" : `Send to ${name === "the customer" ? "them" : name}`}</button>
                <button type="button" className="btn" onClick={() => setHow("text")}>Text instead</button>
              </>
              : <>
                {smsHref ? <a className="btn primary" href={smsHref}>Open in Messages</a> : <span className="faint">No phone on the account.</span>}
                <button type="button" className="btn" onClick={() => void navigator.clipboard?.writeText(msg).then(() => setSay("Copied."))}>Copy</button>
                <button type="button" className="btn" disabled={!!busy || !msg.trim()} onClick={() => void go("tell", () => issueTell(i.id, "text", msg), "Marked as texted.").then((ok) => ok && onBall("customer"))} title="After you've sent it from the phone">I texted it</button>
                {i.order_id && <button type="button" className="btn ghost" onClick={() => setHow("portal")}>Portal instead</button>}
              </>}
          </div>
        </>}
        <div className="isc-then">
          <span className="isc-k">Then</span>
          {fixes.map((f) => <button key={f.k} type="button" disabled={!!busy} className={"btn" + (fix === f.k ? " on" : "")} title={f.s} onClick={() => { setFix(fix === f.k ? null : f.k); setWords(""); }}>{f.t}</button>)}
        </div>
        {fix && <div className="isc-act">
          <input type="text" value={words} onChange={(e) => setWords(e.target.value)} placeholder={fix === "other" ? "What happened" : "A note (optional): tracking, who OK'd it…"} aria-label="Note" style={{ flex: "1 1 240px", minWidth: 0 }} />
          <button type="button" className="btn primary" disabled={!!busy || (fix === "other" && !words.trim())} onClick={() => void go("fix", () => issueFix(i.id, fix, words), "Saved.").then((ok) => ok && setFix(null))}>Save · {fixes.find((f) => f.k === fix)?.s}</button>
          {fix === "ordering" && i.order_id && <button type="button" className="btn" onClick={() => openOrderGoodsForOrder(i.order_id!)}>Order goods</button>}
        </div>}
      </div> : <div className="isc-act"><span>Closed {shortDay(i.closed_at)}{i.closed_how ? `: ${i.closed_how}` : ""}</span><button type="button" className="btn" disabled={!!busy} onClick={() => void go("re", () => issueReopen(i.id), "Opened again.")}>Open again</button></div>}

      {say && <div className="isc-ok" role="status">{say}</div>}
      {bad && <div className="isc-bad" role="alert">{bad}</div>}
    </section>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSticky } from "@/lib/useSticky";
import { getTextTo, makePressCheck, saveTextTo } from "./actions";
import SendProofTool from "@/components/tools/SendProofTool";
import type { TextTo } from "@/lib/textOutbox";

type Line = { from: "ai" | "crew" | "staff"; who: string; text: string; at: string };
type Row = { id: string; order_id: string; number: number | null; job: string; location: string; status: "checking" | "more" | "ok" | "ask" | "customer" | "approved" | "held"; sewout_id?: string | null; url: string; ref: string; closeups?: { what: string; url?: string }[];
  by_name: string | null; press: string | null; created_at: string; decided_by: string | null; thread: Line[];
  ai: { verdict: "ok" | "ask" | "more"; summary: string; checks: { ok: boolean; warn?: boolean; text: string }[]; fix: string[] } | null };
const WORD: Record<Row["status"], string> = { checking: "Checking", more: "Asked the press for close-ups", customer: "Press check: waiting on the customer", ok: "Passed by AI", ask: "Waiting on you", approved: "Approved", held: "Held" };
const when = (s: string) => new Date(s).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });

/** the office's side of the first-shirt check: approve or hold, and write back to the press */
export default function FirstShirts({ pick }: { pick: string }) {
  const [rows, setRows] = useState<Row[]>([]), [sel, setSel] = useState(pick), [err, setErr] = useState("");
  const [tab, setTab] = useSticky<"waiting" | "all">("firstshirts.tab", "waiting");
  const [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  // who's texted (from the shop's Mac mini) when a first shirt waits on a person 2 minutes (lib/textOutbox.ts)
  const [tt, setTt] = useState<TextTo[]>([]), [ttMsg, setTtMsg] = useState("");
  useEffect(() => { getTextTo().then(setTt); }, []);
  const load = useCallback(async () => {
    const r = await fetch("/api/jobs/first-shirt?list=1", { cache: "no-store" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) return setErr(j.error || "Couldn't load.");
    setRows(j.checks || []);
  }, []);
  useEffect(() => { load(); const i = setInterval(load, 15_000); return () => clearInterval(i); }, [load]);
  const waiting = rows.filter((r) => r.status === "ask" || (r.status === "customer" && !r.sewout_id));
  const list = tab === "waiting" ? waiting : rows;
  const cur = rows.find((r) => r.id === sel) || list[0] || null;

  async function post(body: Record<string, unknown>) {
    if (!cur) return;
    setBusy(true); setErr("");
    const r = await fetch("/api/jobs/first-shirt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: cur.id, ...body }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : { error: "Offline." };
    setBusy(false);
    if (!r?.ok) return setErr(j.error || "Couldn't save.");
    setNote(""); await load();
  }

  return (
    <div className="page">
      <div className="page-head"><div><h1>First Shirts</h1><div className="eyebrow">The first shirt off each screen print spot, checked by AI against what the customer approved before the run</div></div></div>
      <div className="stats">
        <button type="button" className="stat" onClick={() => setTab("waiting")}><span className={"v" + (waiting.length ? " alert" : "")}>{waiting.length}</span><span className="k">Waiting on you</span></button>
        <button type="button" className="stat" onClick={() => setTab("all")}><span className="v">{rows.filter((r) => r.status === "ok" || r.status === "approved").length}</span><span className="k">Passed · last 3 days</span></button>
        <button type="button" className="stat" onClick={() => setTab("all")}><span className="v">{rows.filter((r) => r.status === "held").length}</span><span className="k">Held</span></button>
      </div>
      <div className="toolbar"><div className="chips">
        <button type="button" className={"chip" + (tab === "waiting" ? " on" : "")} onClick={() => setTab("waiting")}>Waiting on you{waiting.length ? ` (${waiting.length})` : ""}</button>
        <button type="button" className={"chip" + (tab === "all" ? " on" : "")} onClick={() => setTab("all")}>Last 3 days</button>
      </div></div>
      {err && <p className="err">{err}</p>}
      <div className="fsx">
        <div className="panel fsx-list"><div className="panel-b">
          {!list.length && <p className="faint">{tab === "waiting" ? "Nothing waiting. Every first shirt so far passed." : "No first shirts in the last 3 days."}</p>}
          {list.map((r) => (
            <button key={r.id} type="button" className={"fsx-row" + (cur?.id === r.id ? " on" : "")} onClick={() => setSel(r.id)}>
              <img src={r.url} alt="" />
              <span><b>#{r.number} {r.job}</b><small>{r.location} · {r.by_name || "Press"}{r.press ? ` · ${r.press}` : ""} · {when(r.created_at)}</small>
                <i className={"fsx-st " + r.status}>{WORD[r.status]}</i></span>
            </button>
          ))}
        </div></div>
        {cur && <div className="panel fsx-one">
          <div className="panel-h"><h2>#{cur.number} {cur.job} · {cur.location}</h2><span className="faint">{cur.by_name || "Press"}{cur.press ? ` on ${cur.press}` : ""} · {when(cur.created_at)} · <Link href={`/shop/orders/${cur.order_id}`}>Open the order</Link></span></div>
          <div className="panel-b">
            <div className="fsx-two">
              <figure><img src={cur.ref} alt="" /><figcaption>What the customer approved</figcaption></figure>
              <figure><a href={cur.url} target="_blank" rel="noreferrer"><img src={cur.url} alt="" /></a><figcaption>First shirt off the press</figcaption></figure>
            </div>
            {(cur.closeups || []).length > 0 && <div className="fsx-cps">{(cur.closeups || []).map((x, i) => <figure key={i}><a href={x.url} target="_blank" rel="noreferrer"><img src={x.url} alt="" /></a><figcaption>{x.what}</figcaption></figure>)}</div>}
            <div className={"fsx-verdict " + cur.status}>{WORD[cur.status]}{cur.ai?.summary ? `: ${cur.ai.summary}` : ""}</div>
            {cur.ai?.checks?.length ? <ul className="fsx-chk">{cur.ai.checks.map((c, i) => <li key={i} className={c.ok ? (c.warn ? "w" : "") : "x"}>{c.text}</li>)}{(cur.ai.fix || []).map((c, i) => <li key={"f" + i} className="w">{c}</li>)}</ul> : null}
            {cur.thread.length > 0 && <div className="fsx-thread">{cur.thread.map((l, i) => <p key={i} className={l.from}><b>{l.who}</b> {l.text}</p>)}</div>}
            <div className="field"><label htmlFor="fsx-note">Note to the press (optional)</label>
            <input id="fsx-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tighten the registration on the pink" /></div>
            {/* a press check job: the first shirt goes to the customer to approve (Nick, Dec 8 2026), sent like a sew-out */}
            {cur.status === "customer" && <div className="fsx-press">
              <b>Press check</b><span className="faint">{cur.sewout_id ? "Made: send it, or it's out and waiting on their answer. The press waits until they approve." : "This job needs the customer's OK on the first shirt. Send them this photo."}</span>
              <div className="fsx-btns">
                {cur.sewout_id
                  ? <SendProofTool target={{ kind: "sewout", orderId: cur.order_id, sewoutId: cur.sewout_id }} label="Send the press check" onDone={() => void load()} />
                  : <button type="button" className="btn primary" disabled={busy} onClick={async () => { setBusy(true); const r = await makePressCheck(cur.id); setBusy(false); if (!r.ok) return setErr(r.error); await load(); }}>Make the press check</button>}
                <button type="button" className="btn" disabled={busy} onClick={() => post({ decide: "approved", note: "!" + (note || "Approved for the customer") })}>They approved it another way</button>
              </div>
            </div>}
            <div className="fsx-btns">
              <button type="button" className="btn primary" disabled={busy || cur.status === "approved"} onClick={() => post({ decide: "approved", note })}>Approve, run it</button>
              <button type="button" className="btn" disabled={busy || cur.status === "held"} onClick={() => post({ decide: "held", note })}>Hold: fix first</button>
              <button type="button" className="btn" disabled={busy || !note.trim()} onClick={() => post({ say: note })}>Just write back</button>
            </div>
            <p className="faint">What you decide here is kept: the next check sees when a person approved something it flagged, or held something it passed.</p>
          </div>
        </div>}
      </div>
      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-h"><h2>Texts when one waits</h2><span className="faint">Who approves first shirts (a to-do and a phone notice right away, a text from the shop&apos;s Mac mini after 2 minutes). Untick someone who&apos;s away</span></div>
        <div className="panel-b fsx-tt">
          {tt.map((p, i) => (
            <div key={i} className="fsx-ttr">
              <label className="fsx-tton"><input type="checkbox" checked={p.on} onChange={(e) => setTt(tt.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} /> {p.name}</label>
              <input value={p.phone} placeholder="Phone number" inputMode="tel" onChange={(e) => setTt(tt.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)))} />
            </div>
          ))}
          <div className="fsx-btns"><button type="button" className="btn" onClick={async () => { const r = await saveTextTo(tt); setTtMsg(r.ok ? "Saved." : r.error || "Couldn't save."); setTt(await getTextTo()); }}>Save</button>{ttMsg && <span className="faint">{ttMsg}</span>}</div>
        </div>
      </div>
    </div>
  );
}

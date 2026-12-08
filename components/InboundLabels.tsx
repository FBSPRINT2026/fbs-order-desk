"use client";
import { useEffect, useMemo, useState } from "react";
import { printLabelPages } from "@/lib/labelPrint";
import { printRoute } from "@/lib/printRoute";
import PrintsOn from "@/components/PrintsOn";
import { nudged, setZbpNudge, zbpNudge, zbpPrinter, zbpState, zbpWrite, type Nudge } from "@/lib/zebraBrowserPrint";

/**
 * Inbound labels (Nick, Dec 7 2026: "when the truck comes in we take each box and put a little label on each box that
 * puts it towards a job… an easy selection on that right side of the receiving page"). Opens in the Shipments pane in
 * place of the list: from a truck's group (S&S, SanMar, customer shipments) with that truck's jobs, or for any job
 * (search a customer, job name or #). Each job: how many labels, Print. Every label of a job is the same (2" × 1": QR,
 * job #, name, customer, the day it came in); no box numbers and nothing counted (Nick: "I don't like how it adds a box
 * each time"), so printing again only prints more. Prints through the browser's own print window on the computer's Zebra.
 */
/** a job's "Inbound label" button anywhere on the Receiving page sends this; the Shipments pane opens its labels tab with it */
export const INBOUND_LABEL_EVENT = "fbs:inbound-label";
export function askInboundLabel(j: { number: number; who: string; sub?: string }) { window.dispatchEvent(new CustomEvent(INBOUND_LABEL_EVENT, { detail: j })); }
export type InboundRow = { number: number; who: string; sub?: string; boxes?: number };
type Job = { number: string; name: string; customer: string };

const post = (job: string) => fetch("/api/print", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "inbound", job }) })
  .then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) })).catch(() => ({ ok: false, j: { error: "Offline. Try again." } as Record<string, unknown> }));
const SIZE = { w: "3in", h: "1.5in" };
const plural = (n: number) => `${n} label${n === 1 ? "" : "s"}`;

export default function InboundLabels({ title, rows }: { title: string; rows: InboundRow[]; /** no longer used: the pane's tabs go back */ onClose?: () => void }) {
  const [svg, setSvg] = useState<Record<string, string>>({});
  const [count, setCount] = useState<Record<string, number>>(() => Object.fromEntries(rows.filter((r) => r.number).map((r) => [String(r.number), Math.max(1, r.boxes || 1)])));
  const [sel, setSel] = useState<string>(rows[0] ? String(rows[0].number) : "");
  const [busy, setBusy] = useState(""), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [q, setQ] = useState("");
  // this computer's Zebra (Zebra Browser Print), when it has one
  const [zebra, setZebra] = useState(""), [zbNote, setZbNote] = useState("");
  // move where this computer's Zebra prints, by hand (Nick, Dec 8 2026: "it's way off-center"): 1/20" a click
  const [adj, setAdj] = useState(false), [nud, setNud] = useState<Nudge>({ x: 0, y: 0 });
  useEffect(() => { setNud(zbpNudge()); }, []);
  const move = (dx: number, dy: number) => setNud((n) => { const v = { x: Math.max(-120, Math.min(120, n.x + dx)), y: Math.max(-120, Math.min(120, n.y + dy)) }; setZbpNudge(v); return v; });
  const inch = (d: number) => `${d < 0 ? "−" : ""}${(Math.abs(d) / 203).toFixed(2)}"`;
  async function testPrint() {
    const zb = await zbpPrinter(); const num = sel || start[0]?.number || hits?.open[0]?.number;
    if (!zb || !num) return setMsg({ ok: false, text: "Pick a job first." });
    const r = await post(num); const z = r.ok ? String(r.j.zpl || "") : "";
    try { await zbpWrite(zb, nudged(z)); setMsg({ ok: true, text: "1 test label sent." }); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "The Zebra didn't take it." }); }
  }
  const lookZebra = () => { setZbNote("Looking for the Zebra…"); void zbpPrinter().then((d) => { setZebra(d?.name || ""); setZbNote(d ? "" : zbpState === "noprinter" ? "Zebra Browser Print has no default printer: pick one in its settings." : ""); }); };
  useEffect(lookZebra, []); // eslint-disable-line react-hooks/exhaustive-deps

  const start: Job[] = useMemo(() => rows.filter((r) => r.number).map((r) => ({ number: String(r.number), name: r.sub || "", customer: r.who })), [rows]);

  // each job's label, drawn once (the same for every box)
  async function label(n: string): Promise<string> {
    if (svg[n]) return svg[n];
    const r = await post(n);
    const s = r.ok ? String(r.j.svg || "") : "";
    if (s) setSvg((m) => ({ ...m, [n]: s }));
    return s;
  }

  // search: open jobs still coming in (not printing, not done), not counted first, already counted under them
  // (lib/inboundBoxes.ts inboundFind; Nick, Dec 8 2026)
  type Hit = Job & { due: string | null; counted: null | { day: string; got: number; of: number; issue: boolean } };
  const [hits, setHits] = useState<{ open: Hit[]; counted: Hit[] } | null>(null);
  
  useEffect(() => {
    const t = q.trim();
    if (t.replace(/^#/, "").length < 2) { setHits(null); return; }
    let live = true;
    const h = setTimeout(() => {
      void fetch("/api/print", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "inboundFind", q: t }) })
        .then((r) => r.json()).then((j) => { if (live && j.ok) setHits({ open: j.open || [], counted: j.counted || [] }); }).catch(() => {});
    }, 250);
    return () => { live = false; clearTimeout(h); };
  }, [q]);
  const md = (d: string | null) => (d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : "");

  // print the given jobs' labels in one print window
  async function print(nums: string[]) {
    setBusy(nums.length > 1 ? "all" : nums[0]); setMsg(null);
    // this computer's Zebra through Zebra Browser Print (free, on the computer): straight to it, no print window
    const zb = await zbpPrinter();
    if (zb) {
      try {
        let n = 0;
        for (const num of nums) {
          const k = count[num] ?? 1; if (!k) continue;
          const r = await post(num);
          const z = r.ok ? String(r.j.zpl || "") : "";
          if (!z) throw new Error(`#${num}: couldn't make its label.`);
          await zbpWrite(zb, nudged(z).repeat(k)); n += k;
        }
        setBusy("");
        return setMsg({ ok: true, text: `${plural(n)} sent to ${zb.name}.` });
      } catch (e) { setBusy(""); return setMsg({ ok: false, text: e instanceof Error ? e.message : "The Zebra didn't take it." }); }
    }
    // a Zebra picked for this computer (PrintNode): straight to it, no print window
    const to = printRoute().labels;
    if (to) {
      const jobs = nums.map((n) => ({ job: n, copies: count[n] ?? 1 })).filter((x) => x.copies > 0);
      const r = await fetch("/api/print", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "inboundPn", printer: to, jobs }) })
        .then(async (x) => ({ ok: x.ok, j: await x.json().catch(() => ({})) })).catch(() => ({ ok: false, j: { error: "Offline. Try again." } as Record<string, unknown> }));
      setBusy("");
      return setMsg(r.ok ? { ok: true, text: `${plural(+r.j.printed || 0)} sent to the label printer.` } : { ok: false, text: String(r.j.error || "Couldn't print.") });
    }
    const pages: { svg: string }[] = [];
    for (const n of nums) {
      const k = count[n] ?? 1; if (!k) continue;
      const s = await label(n);
      if (!s) { setBusy(""); return setMsg({ ok: false, text: `#${n}: couldn't make its label.` }); }
      for (let i = 0; i < k; i++) pages.push({ svg: s });
    }
    setBusy("");
    if (!pages.length) return;
    try { await printLabelPages(pages, `${nums.length > 1 ? title : `#${nums[0]}`} inbound labels`, SIZE); setMsg({ ok: true, text: `${plural(pages.length)} sent to print.` }); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't print." }); }
  }
  // one simple list (Nick, Dec 8 2026: "simple search and print… it's like you're adding to a queue"): a search shows its
  // jobs, each with its count and Print (counted ones grayed under the rest); with no search, the jobs it was opened with
  const searching = !!hits;
  const list: (Job & { due?: string | null; counted?: Hit["counted"] })[] = searching ? [...hits!.open, ...hits!.counted] : start;
  const total = list.reduce((a, j) => a + (count[j.number] ?? 1), 0);

  return (
    <div className="ibl">
      <div className="ibl-h">
        <b>{searching ? "Search" : rows.length ? title : "Inbound labels"}</b>
        {zebra ? <span className="ibl-zb" title="Zebra Browser Print on this computer">Prints straight to {zebra} · <button type="button" className="ibl-adjb" onClick={() => setAdj((a) => !a)}>{adj ? "Done" : "Adjust"}</button></span> : <>
          {zbNote ? <span className="ibl-zbn">{zbNote}</span> : <button type="button" className="ibl-zbn" onClick={lookZebra} title="Zebra Browser Print on this computer sends labels straight to the Zebra">Print window · look for the Zebra</button>}
          <PrintsOn kind="labels" /></>}
      </div>
      {zebra && adj && <div className="ibl-adj">
        <span>Move the print on the label</span>
        <div className="ibl-pad">
          <button type="button" aria-label="Up" onClick={() => move(0, -10)}>↑</button>
          <button type="button" aria-label="Left" onClick={() => move(-10, 0)}>←</button>
          <button type="button" aria-label="Right" onClick={() => move(10, 0)}>→</button>
          <button type="button" aria-label="Down" onClick={() => move(0, 10)}>↓</button>
        </div>
        <small>{nud.x || nud.y ? `${nud.x ? `${inch(Math.abs(nud.x))} ${nud.x > 0 ? "right" : "left"}` : ""}${nud.x && nud.y ? ", " : ""}${nud.y ? `${inch(Math.abs(nud.y))} ${nud.y > 0 ? "down" : "up"}` : ""}` : "Where it's drawn"} · this computer only</small>
        <button type="button" className="btn sm" onClick={() => void testPrint()}>Print 1 test</button>
        {(nud.x || nud.y) ? <button type="button" className="btn sm ghost" onClick={() => { setNud({ x: 0, y: 0 }); setZbpNudge({ x: 0, y: 0 }); }}>Reset</button> : null}
      </div>}


      <div className="ibl-find">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: customer, job name, PO or #" aria-label="Find a job" />
      </div>

      {searching && !list.length ? <div className="shp-none">No open jobs coming in for that.</div>
        : !list.length ? <div className="shp-none">Search a customer, job name, PO or job # above.</div>
        : <div className="ibl-list">
        {list.map((j, i) => {
          const k = count[j.number] ?? 1, done = !!j.counted;
          const set = (v: number) => setCount((c) => ({ ...c, [j.number]: Math.max(0, Math.min(99, Math.round(v || 0))) }));
          return (
            <div key={j.number} className={"ibl-r" + (done ? " done" : "") + (done && !list[i - 1]?.counted ? " first-done" : "")}>
              <div className="ibl-w">
                <span><b className="ordno">#{j.number}</b> <span data-notranslate>{searching ? j.name : j.customer}</span></span>
                <small data-notranslate>{searching ? j.customer : j.name}{j.due ? ` · due ${md(j.due)}` : ""}{done ? ` · counted ${j.counted!.day}${j.counted!.issue ? " · problem" : ""}` : ""}</small>
              </div>
              <div className="ibl-n">
                <button type="button" aria-label="One label fewer" onClick={() => set(k - 1)}>−</button>
                <input type="number" min={0} max={99} value={k} aria-label={`Labels for #${j.number}`} onChange={(e) => set(+e.target.value)} onFocus={(e) => e.target.select()} />
                <button type="button" aria-label="One label more" onClick={() => set(k + 1)}>+</button>
              </div>
              <button type="button" className={"btn sm" + (done ? "" : " primary")} disabled={!k || !!busy} onClick={() => { setSel(j.number); void print([j.number]); }}>{busy === j.number ? "…" : `Print ${k || ""}`.trim()}</button>
            </div>
          );
        })}
      </div>}


      {msg && <p className={"ibl-msg" + (msg.ok ? " ok" : " bad")} role="status">{msg.text}</p>}
      {!searching && list.length > 1 && <button type="button" className="btn primary ibl-all" disabled={!total || !!busy} onClick={() => void print(list.map((j) => j.number))}>{busy === "all" ? "…" : `Print all ${plural(total)}`}</button>}
    </div>
  );
}

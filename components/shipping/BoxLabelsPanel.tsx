"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import BoxLabelTool from "@/components/tools/BoxLabelTool";
import { customLabelSvg } from "@/lib/zpl";
import { printLabelPages } from "@/lib/labelPrint";
import { recentLabelPrints, recordLabelPrint, type LabelPrint } from "@/app/shop/box-label/actions";

/**
 * Outbound's Box labels panel, under Search / filter (Nick, Dec 3 2026: "a drop-down like the 10 most recent and say
 * like reprint and then just like new box label will make it a pop-up"). The 10 most recent custom labels printed
 * anywhere (Shop Tools → Box Label or here), Reprint for the one picked, exactly as it was, and + New box label opens
 * the one Box Label tool (components/tools/BoxLabelTool.tsx) as a pop-up.
 */
const KIND: Record<string, string> = { sizes: "Sizes", list: "List", writein: "Write-in", simple: "Simple" };
const when = (iso: string) => {
  const d = new Date(iso), now = new Date(), t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(" AM", "a").replace(" PM", "p");
  const day = (x: Date) => x.toDateString(), y = new Date(now); y.setDate(now.getDate() - 1);
  return day(d) === day(now) ? `today ${t}` : day(d) === day(y) ? "yesterday" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};
const who = (e: string) => { const n = (e || "").split("@")[0]; return n ? n[0].toUpperCase() + n.slice(1) : ""; };

export default function BoxLabelsPanel() {
  const [list, setList] = useState<LabelPrint[] | null>(null), [pick, setPick] = useState(""), [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const load = () => void recentLabelPrints(10).then((r) => { if (r.ok) { setList(r.list); setPick((p) => (r.list.some((x) => x.id === p) ? p : r.list[0]?.id || "")); } });
  useEffect(load, []);
  const cur = list?.find((x) => x.id === pick);
  async function reprint() {
    if (!cur) return;
    setBusy(true); setMsg(null);
    try {
      const n = Math.max(1, cur.count || 1);
      await printLabelPages(Array.from({ length: n }, (_, i) => ({ svg: customLabelSvg(cur.spec, cur.numbered ? i + 1 : 0, cur.numbered ? n : 0) })), cur.title);
      void recordLabelPrint(cur.spec, n, cur.numbered).then(load);
      setMsg({ ok: true, t: `${n} label${n === 1 ? "" : "s"} in the print window.` });
    } catch (e) { setMsg({ ok: false, t: e instanceof Error ? e.message : "Couldn't print." }); }
    setBusy(false);
  }
  return (
    <section className="obl-recent">
      <div className="obl-rh"><span>Box labels</span><small>the 10 most recent</small></div>
      {list && !list.length ? <div className="faint obl-none">No custom labels printed yet.</div> : (
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Recent box labels" disabled={!list}>
          {!list && <option>Loading…</option>}
          {(list || []).map((x) => <option key={x.id} value={x.id}>{x.title} · {KIND[x.spec.kind] || "Label"} · {x.count} label{x.count === 1 ? "" : "s"} · {when(x.created_at)}{who(x.printed_by) ? ` · ${who(x.printed_by)}` : ""}</option>)}
        </select>
      )}
      <div className="obl-ra">
        <button type="button" className="btn" disabled={!cur || busy} onClick={() => void reprint()}>Reprint</button>
        <button type="button" className="btn primary" onClick={() => setOpen(true)}>+ New box label</button>
      </div>
      {msg && <div className={msg.ok ? "faint" : "pv-err"}>{msg.t}</div>}
      {/* on the page itself, not inside Outbound's right column, so nothing on top (the shop computer's search bar) covers it */}
      {open && createPortal(<div className="dla-bg obl-pop" onClick={() => setOpen(false)}>
        <div className="obl-popb" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="New box label">
          <BoxLabelTool popup onClose={() => setOpen(false)} onPrinted={load} />
        </div>
      </div>, document.body)}
    </section>
  );
}

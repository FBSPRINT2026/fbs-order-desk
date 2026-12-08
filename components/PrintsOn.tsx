"use client";
import { useEffect, useState } from "react";
import { pnList, printRoute, setPrintRoute, type PnPrinter, type PrintRoute } from "@/lib/printRoute";

/**
 * "Prints on" for one kind of print (labels or work orders) on this computer (Nick, Dec 8 2026: inbound labels straight to
 * the label printer, work orders to the receiving printer). Shown only once PrintNode is set up: its printers, by computer,
 * plus "Print window" (the browser's own, as before). The pick stays with this computer's browser.
 */
export default function PrintsOn({ kind, onChange }: { kind: keyof PrintRoute; onChange?: (id: number | undefined) => void }) {
  const [list, setList] = useState<PnPrinter[] | null>(null), [err, setErr] = useState("");
  const [pick, setPick] = useState<number | undefined>(undefined);
  useEffect(() => {
    setPick(printRoute()[kind]);
    void pnList().then((r) => { if (r.on) { setList(r.printers); setErr(r.error || ""); } });
  }, [kind]);
  if (!list) return null;
  const set = (v: string) => { const id = v ? +v : undefined; setPrintRoute({ ...printRoute(), [kind]: id }); setPick(id); onChange?.(id); };
  const cur = list.find((p) => p.id === pick);
  return (
    <label className="pon">
      <span>Prints on</span>
      <select value={pick ? String(pick) : ""} onChange={(e) => set(e.target.value)} aria-label={`Where ${kind === "labels" ? "labels" : "work orders"} print`}>
        <option value="">Print window</option>
        {list.map((p) => <option key={p.id} value={p.id}>{p.name}{p.computer ? ` · ${p.computer}` : ""}{p.online ? "" : " (offline)"}</option>)}
      </select>
      {err && <small className="pon-bad">{err}</small>}
      {cur && !cur.online && <small className="pon-bad">That printer's computer is off or PrintNode isn't running on it.</small>}
    </label>
  );
}

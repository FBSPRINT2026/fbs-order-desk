"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { labelFileZpl } from "@/lib/labelRaster";
import { myPrinter } from "@/lib/labelPrinter";
import type { Shipment } from "@/lib/shipping";

/**
 * Reprint a label (Nick, Dec 1 2026: "reprint a label in case it gets messed up… ask what label do you need to reprint"):
 * on Shipped, which label (the shipping label, our box label, both, or the work order) and which boxes, to this
 * computer's Zebra. Nothing is bought again: a label we bought comes back from EasyPost (/api/shipping/reprint), a
 * customer's own label from its file (lib/labelRaster.ts), our box label from the job (/api/print "box").
 */
type Kind = "ship" | "box" | "both" | "wo";
const post = (u: string, b: Record<string, unknown>) => fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => ({ error: "Offline. Try again." }));

export default function ReprintLabel({ s, label, onClose, onDone }: { s: Shipment; label: string; onClose: () => void; onDone: (msg: string) => void }) {
  const boxes = s.boxes || [], n = boxes.length;
  const [kind, setKind] = useState<Kind>("ship");
  const [pick, setPick] = useState<number[]>(n === 1 ? [1] : []);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const orderId = s.order_id;
  const canShip = boxes.some((b) => b.tracking || b.file), canBox = !!orderId;
  const tail = (t?: string) => (t ? "…" + t.replace(/\s/g, "").slice(-7) : "");
  const toggle = (i: number) => setPick(pick.includes(i) ? pick.filter((x) => x !== i) : [...pick, i].sort((a, b) => a - b));

  async function go() {
    if (kind === "wo") { if (orderId) window.open(`/print/${orderId}?work=1`, "_blank"); onClose(); return; }
    if (!pick.length) return setErr("Pick a box.");
    setBusy(true); setErr("");
    try {
      let sent = 0;
      if (kind === "ship" || kind === "both") {
        const theirs = pick.filter((i) => boxes[i - 1]?.file), ours = pick.filter((i) => !boxes[i - 1]?.file);
        for (const i of ours) { const r = await post("/api/shipping/reprint", { shipmentId: s.id, box: i, printer: myPrinter() }); if (r.error) throw new Error(`Box ${i}: ${r.error}`); sent++; }
        if (theirs.length) {
          const sb = createClient();
          const dpi = (await post("/api/print", { action: "dpi" })).dpi || 203;
          const zpls: { title: string; zpl: string }[] = [];
          for (const i of theirs) {
            const f = boxes[i - 1].file!;
            const { data } = await sb.storage.from("proofs").createSignedUrl(f.path, 600);
            if (!data?.signedUrl) throw new Error(`Couldn't open ${f.name}.`);
            for (const z of await labelFileZpl(data.signedUrl, /\.pdf$/i.test(f.name) || /\.pdf$/i.test(f.path), dpi, f.page)) zpls.push({ title: `${label} their label ${i} of ${n} (reprint)`, zpl: z });
          }
          const r = await post("/api/print", { action: "zpl", labels: zpls, order_id: orderId, printer: myPrinter() });
          if (!r || r.error) throw new Error(r?.error || "The label printer didn't answer.");
          sent += theirs.length;
        }
      }
      if ((kind === "box" || kind === "both") && orderId) {
        for (const i of pick) { const r = await post("/api/print", { action: "box", job: { kind: "o", id: orderId }, boxes: n, known: true, only: i, printer: myPrinter() }); if (r.error) throw new Error(r.error); sent++; }
      }
      onDone(`${label}: ${sent} label${sent === 1 ? "" : "s"} sent to the Zebra again`);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  }

  const count = kind === "both" ? pick.length * 2 : pick.length;
  return (
    <div className="rpl-bg" onClick={onClose}>
      <div className="rpl" role="dialog" aria-label="Reprint a label" onClick={(e) => e.stopPropagation()}>
        <h3>Reprint a label · {label}</h3>
        <p className="faint">Prints on this computer&apos;s Zebra. Nothing is charged again.</p>
        <div className="rpl-l">Which label?</div>
        <div className="rpl-seg">
          {([["ship", "Shipping", canShip], ["box", "Box label", canBox], ["both", "Both", canShip && canBox], ["wo", "Work order", canBox]] as [Kind, string, boolean][]).map(([k, w, ok]) =>
            <button key={k} type="button" className={kind === k ? "on" : ""} disabled={!ok} onClick={() => setKind(k)}>{w}</button>)}
        </div>
        {kind !== "wo" && <>
          <div className="rpl-l">Which box? <small>tap one or more</small>{n > 1 && <button type="button" className="linkbtn" onClick={() => setPick(pick.length === n ? [] : boxes.map((_, i) => i + 1))}>{pick.length === n ? "None" : "All"}</button>}</div>
          <div className="rpl-boxes">
            {boxes.map((b, i) => <button key={i} type="button" className={"rpl-b" + (pick.includes(i + 1) ? " on" : "")} onClick={() => toggle(i + 1)}><i aria-hidden /><span>Box {i + 1} of {n}</span><small>{tail(b.tracking)}</small></button>)}
          </div>
        </>}
        {err && <div className="rpl-err">{err}</div>}
        <div className="rpl-ft"><span className="spacer" /><button type="button" className="btn sm" onClick={onClose}>Cancel</button>
          <button type="button" className="btn sm primary" disabled={busy || (kind !== "wo" && !pick.length)} onClick={() => void go()}>{busy ? "Printing…" : kind === "wo" ? "Open work order" : `Reprint ${count || ""} label${count === 1 ? "" : "s"}`.replace("  ", " ")}</button></div>
      </div>
    </div>
  );
}

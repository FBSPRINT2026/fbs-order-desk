"use client";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { saveSlip, slipStart, type SlipStart } from "@/app/shop/packing-actions";
import { sizesOf, slipDiffs, slipPcs, type SlipRest, type SlipRows } from "@/lib/packingSlips";

/**
 * Packing slip (Amanda, Dec 3 2026; lib/packingSlips.ts): Production ▾ → Packing slip. Before it prints, every row of the
 * order (ECOMM, FOUNDER, GIFTING…) shows the pieces going in the boxes, size by size, ready to change: start from what's
 * left to ship, the crew's final count, or blank. A changed box turns amber with the number it was under it; each group
 * says how it stands ("509 of 512 · 3 short"); a Why note and what happens to what isn't shipping (to follow, won't ship,
 * just noted) go on the printed slip. Save for later keeps it as a draft anyone can finish; Print saves it as shipped
 * and opens the slip (/print/<order>/packing?slip=<id>).
 */
type From = "left" | "count" | "blank";
const clone = (r: SlipRows): SlipRows => JSON.parse(JSON.stringify(r));

export default function PackingSlipTool({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const [st, setSt] = useState<SlipStart | null>(null), [err, setErr] = useState("");
  const [from, setFrom] = useState<From>("left"), [rows, setRows] = useState<SlipRows>({});
  const [why, setWhy] = useState(""), [rest, setRest] = useState<SlipRest>("follow"), [boxes, setBoxes] = useState("");
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  useEffect(() => {
    void slipStart(orderId).then((r) => {
      if (!r.ok) { setErr(r.error); return; }
      const s = r.start; setSt(s);
      if (s.draft) { setRows(clone(s.draft.rows)); setWhy(s.draft.why); setRest(s.draft.rest); setBoxes(s.draft.boxes ? String(s.draft.boxes) : ""); setFrom("left"); }
      else if (s.counted) { setRows(clone(s.counted)); setFrom("count"); }
      else setRows(clone(s.left));
    });
  }, [orderId]);
  const d = useMemo(() => (st ? slipDiffs(st.groups, st.left, rows) : null), [st, rows]);
  const pick = (f: From) => { if (!st) return; setFrom(f); setRows(f === "count" && st.counted ? clone(st.counted) : f === "blank" ? {} : clone(st.left)); };
  const setQ = (lid: string, s: string, v: string) => setRows((r) => ({ ...r, [lid]: { ...(r[lid] || {}), [s]: Math.max(0, Math.round(+v.replace(/[^\d]/g, "") || 0)) } }));
  async function go(print: boolean) {
    if (!st) return;
    setBusy(true); setMsg("");
    const r = await saveSlip(orderId, { id: st.draft?.id, rows, boxes: +boxes || null, why, rest, print });
    setBusy(false);
    if (!r.ok) { setMsg(r.error); return; }
    if (print) window.open(`/print/${orderId}/packing?slip=${r.id}`, "_blank");
    onClose();
  }
  const ship = Object.values(rows).reduce((a, m) => a + slipPcs(m), 0), left = st ? Object.values(st.left).reduce((a, m) => a + slipPcs(m), 0) : 0;
  return createPortal(
    <div className="dla-bg" role="dialog" aria-modal="true" aria-labelledby="pks-t" onClick={onClose}>
      <div className="dla pks" onClick={(e) => e.stopPropagation()}>
        {err ? <><h3 id="pks-t">Packing slip</h3><p className="dla-sub">{err}</p><div className="dla-acts"><button type="button" className="btn" onClick={onClose}>Close</button></div></> : !st ? <p className="dla-sub">Loading…</p> : <>
          <h3 id="pks-t">Packing slip · #{st.number}{st.n > 1 ? ` · shipment ${st.n}` : ""}</h3>
          <p className="dla-sub">{st.name}{st.shippedPcs ? ` · ${st.shippedPcs} pcs shipped on earlier slips` : ""}{st.draft ? " · picking up the saved draft" : ""}</p>
          <div className="pks-seg" role="radiogroup" aria-label="Start from">
            <button type="button" role="radio" aria-checked={from === "left"} className={from === "left" ? "on" : ""} onClick={() => pick("left")}>{st.printed ? "What's left" : "The order"}</button>
            <button type="button" role="radio" aria-checked={from === "count"} className={from === "count" ? "on" : ""} disabled={!st.counted} title={st.counted ? "The crew's count after printing" : "No count after printing yet"} onClick={() => pick("count")}>Final count</button>
            <button type="button" role="radio" aria-checked={from === "blank"} className={from === "blank" ? "on" : ""} onClick={() => pick("blank")}>Blank</button>
          </div>
          <p className="pks-hint">Every box is what&apos;s going in the boxes. Change any of them; a changed box turns amber and keeps the number it was under it.</p>
          {st.groups.map((g) => {
            const sz = sizesOf(g.lines.flatMap((l) => [st.left[l.id] || {}, rows[l.id] || {}]));
            const gl = g.lines.reduce((a, l) => a + slipPcs(st.left[l.id]), 0), gs = g.lines.reduce((a, l) => a + slipPcs(rows[l.id]), 0);
            return (
              <div key={g.id} className="pks-g">
                <div className="pks-gh"><b>{g.name}</b><span className={gs !== gl ? "pks-off" : ""}>{gs} of {gl}{gs < gl ? ` · ${gl - gs} short` : gs > gl ? ` · ${gs - gl} over` : ""}</span></div>
                <table className="pks-t" data-nofit><thead><tr><th />{sz.map((s) => <th key={s}>{s}</th>)}<th>Shipping</th></tr></thead>
                  <tbody>{g.lines.map((l) => {
                    const a = slipPcs(st.left[l.id]), b = slipPcs(rows[l.id]);
                    return (
                      <tr key={l.id}>
                        <td className="pks-l"><b>{l.label || l.color || "Garment"}</b>{l.label && <small>{[l.style, l.color].filter(Boolean).join(" · ")}</small>}</td>
                        {sz.map((s) => {
                          const was = st.left[l.id]?.[s] || 0, now = rows[l.id]?.[s] || 0, inPlay = was > 0 || now > 0;
                          return <td key={s}>{inPlay && <><input className={"pks-in" + (now !== was ? " ch" : "")} inputMode="numeric" aria-label={`${l.label || l.color} ${s}`} value={String(now)} onChange={(e) => setQ(l.id, s, e.target.value)} />{now !== was && <span className="pks-was">of {was}</span>}</>}</td>;
                        })}
                        <td className="pks-tot">{b}{b !== a && <small>{b > a ? "+" : "−"}{Math.abs(b - a)}</small>}</td>
                      </tr>);
                  })}</tbody></table>
              </div>);
          })}
          <label className="pks-why"><span className="lbl">Why it differs</span><input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="2 L misprints; 1 extra 3XL; gifting XLs follow next week" /></label>
          {d && d.short > 0 && <div className="pks-rest"><b>{d.short} not shipping</b>{d.over ? <span className="faint"> ({d.over} over elsewhere)</span> : null}
            <div className="pks-seg" role="radiogroup" aria-label="What happens to them">
              <button type="button" role="radio" aria-checked={rest === "follow"} className={rest === "follow" ? "on" : ""} onClick={() => setRest("follow")}>To follow</button>
              <button type="button" role="radio" aria-checked={rest === "wont"} className={rest === "wont" ? "on" : ""} onClick={() => setRest("wont")}>Won&apos;t ship</button>
              <button type="button" role="radio" aria-checked={rest === "note"} className={rest === "note" ? "on" : ""} onClick={() => setRest("note")}>Just note it</button>
            </div>
            <p className="pks-hint">{rest === "follow" ? "The next packing slip starts from these pieces." : rest === "wont" ? "The slip says they won't ship. The invoice isn't changed: adjust it on the order if it should be." : "The slip lists them as a difference, nothing more."}</p>
          </div>}
          {msg && <div className="pv-err">{msg}</div>}
          <div className="pks-f">
            <label className="pks-box"><span className="lbl">Boxes</span><input inputMode="numeric" value={boxes} onChange={(e) => setBoxes(e.target.value.replace(/[^\d]/g, ""))} placeholder="__" /></label>
            <span className="pks-sum">{ship} of {left} pcs</span>
            <span className="pks-sp" />
            <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="button" className="btn" onClick={() => void go(false)} disabled={busy}>Save for later</button>
            <button type="button" className="btn primary" onClick={() => void go(true)} disabled={busy || !ship}>{busy ? "One moment…" : "Print packing slip"}</button>
          </div>
        </>}
      </div>
    </div>, document.body);
}

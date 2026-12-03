import { DOC_CSS } from "../docCss";
import PrintButton from "../PrintButton";
import { sizesOf, slipDiffs, slipPcs, type PackingSlip, type SlipGroup, type SlipRows } from "@/lib/packingSlips";

/** the packing slip as printed (lib/packingSlips.ts; page.tsx loads it): option A, Amanda, Dec 3 2026 */
export type SheetOrder = { number: number; po_number?: string | null; delivery_method?: string | null; ship_to?: string | null; ship_method?: string | null };
export default function SlipSheet({ o, cu, sh, groups, left, s, many0 }: { o: SheetOrder; cu: { company?: string | null; name?: string | null; address?: string | null; phone?: string | null } | null; sh: { name: string; address?: string; phone?: string; logoUrl?: string }; groups: SlipGroup[]; left: SlipRows; s: PackingSlip; many0: boolean }) {
  const d = slipDiffs(groups, left, s.rows);
  const shipped = Object.values(s.rows).reduce((a, m) => a + slipPcs(m), 0), ordered = groups.flatMap((g) => g.lines).reduce((a, l) => a + slipPcs(l.ordered), 0);
  const leftPcs = Object.values(left).reduce((a, m) => a + slipPcs(m), 0);
  const ship = o.delivery_method === "ship" || o.delivery_method === "deliver";
  const to = (ship && String(o.ship_to || "").trim()) || [cu?.company, cu?.address].filter(Boolean).join("\n");
  const when = new Date(s.printed_at || s.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
  const via = o.delivery_method === "pickup" ? "Pickup" : o.delivery_method === "deliver" ? "Delivery" : String(o.ship_method || "Ship");
  const many = s.n > 1 || many0 || (d.short > 0 && s.rest === "follow");
  const fileName = [String(o.number), (cu?.company || cu?.name || "").slice(0, 24), "Packing slip", many ? `${s.n}` : ""].filter(Boolean).join(" - ");
  const restWord = (l: string) => d.follow[l] ? (s.rest === "follow" ? `${d.follow[l]} to follow` : s.rest === "wont" ? `${d.follow[l]} won't ship` : `${d.follow[l]} not in this shipment`) : "";
  return (
    <div className="pdoc">
      <style dangerouslySetInnerHTML={{ __html: DOC_CSS + PKD_CSS }} />
      <title>{fileName}</title>
      <div className="print-bar"><PrintButton fileName={fileName} /></div>
      <section className="sheet pkd">
        <div className="pkd-head"><img src={sh.logoUrl || "/brand/fbs-logo.svg"} alt={sh.name} /><div className="pkd-title"><h1>PACKING SLIP</h1><div>Order #{o.number}{o.po_number ? ` · PO ${o.po_number}` : ""}{many ? ` · Shipment ${s.n}` : ""}</div></div></div>
        <div className="pkd-meta">
          <div><span className="pkd-lbl">Ship date</span><b>{when}</b></div>
          <div><span className="pkd-lbl">{o.delivery_method === "pickup" ? "Going by" : "Ship via"}</span><b>{via}</b></div>
          <div><span className="pkd-lbl">Boxes</span><b>{s.boxes || "__"}</b></div>
          <div><span className="pkd-lbl">{shipped === ordered && !many ? "Pieces" : "This shipment"}</span><b>{shipped === ordered && !many ? shipped : `${shipped} of ${many ? leftPcs : ordered} pcs`}</b></div>
        </div>
        <div className="pkd-who">
          <div><span className="pkd-lbl">{o.delivery_method === "pickup" ? "For" : "Ship to"}</span>{to.split("\n").map((x, i) => i === 0 ? <b key={i}>{x}</b> : <span key={i}>{x}</span>)}{!ship && cu?.phone ? <span>{cu.phone}</span> : null}</div>
          <div><span className="pkd-lbl">From</span><b>{sh.name}</b>{String(sh.address || "").split(/,\s*(?=[^,]*,\s*[A-Z]{2}\s)|\n/).map((x, i) => <span key={i}>{x}</span>)}{sh.phone ? <span>{sh.phone}</span> : null}</div>
        </div>
        {groups.map((g) => {
          const sz = sizesOf(g.lines.flatMap((l) => [l.ordered, s.rows[l.id] || {}]));
          return (
            <div className="pkd-g" key={g.id}>
              <div className="pkd-gh"><b>{g.name}</b>{g.print && <span className="pkd-lbl">{g.print}</span>}</div>
              <table><thead><tr><th>Row</th>{sz.map((x) => <th key={x} className="n">{x}</th>)}<th className="n">Ordered</th><th className="n">Shipped</th></tr></thead>
                <tbody>{g.lines.flatMap((l) => {
                  const got = s.rows[l.id] || {}, was = left[l.id] || {};
                  const changed = sz.some((x) => (got[x] || 0) !== (was[x] || 0));
                  const tag = restWord(l.id);
                  return [
                    <tr key={l.id}><td className="pkd-row">{l.label || [l.style, l.color].filter(Boolean).join(" ") || "Garment"}{tag && <span className="pkd-tag">{tag}</span>}{l.label && <small>{[l.style, l.color].filter(Boolean).join(" · ")}</small>}</td>
                      {sz.map((x) => <td key={x} className={"n" + ((got[x] || 0) !== (was[x] || 0) ? " pkd-ch" : "")}>{got[x] || ((was[x] || 0) ? 0 : "")}</td>)}
                      <td className="n">{slipPcs(l.ordered)}</td><td className="n"><b>{slipPcs(got)}</b></td></tr>,
                    changed ? <tr key={l.id + "w"} className="pkd-was"><td>{many0 ? "left to ship" : "ordered"}</td>{sz.map((x) => <td key={x} className="n">{(got[x] || 0) !== (was[x] || 0) ? was[x] || 0 : ""}</td>)}<td /><td /></tr> : null,
                  ];
                })}</tbody></table>
            </div>);
        })}
        <div className="pkd-tot"><span>Shipped</span><b>{shipped}</b>{shipped !== ordered && <span>of {ordered} ordered</span>}</div>
        {(d.words.length > 0 || s.why) && <div className="pkd-diff"><span className="pkd-lbl">Differences from your order</span>
          {d.words.length > 0 && <div>{d.words.join(". ")}.{d.short ? (s.rest === "follow" ? ` ${d.short} to follow in a later shipment.` : s.rest === "wont" ? ` ${d.short} won't ship.` : "") : ""}</div>}
          {s.why && <div className="pkd-why">{s.why}</div>}</div>}
        <div className="pkd-foot">
          <div className="pkd-note"><span className="pkd-lbl">Notes</span>Please count on arrival and let us know within 3 business days if anything is short or damaged.</div>
          <div><span className="pkd-lbl">Packed by</span><div className="pkd-line" /></div>
          <div><span className="pkd-lbl">Received by</span><div className="pkd-line" /></div>
        </div>
      </section>
    </div>
  );
}

const PKD_CSS = `
.pkd{font-family:var(--body,'Public Sans',sans-serif);color:#16202b;font-size:12.5px}
.pkd .n{text-align:right;white-space:nowrap}
.pkd-lbl{display:block;font-size:9.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#6b7684}
.pkd-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #16202b;padding-bottom:12px}
.pkd-head img{height:54px}
.pkd-title{text-align:right}.pkd-title h1{margin:0;font:800 26px var(--display,Archivo),sans-serif;letter-spacing:.02em}.pkd-title div{margin-top:3px;color:#6b7684}
.pkd-meta{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid #d9dee5;border-radius:6px;margin-top:14px}
.pkd-meta>div{padding:7px 10px;border-left:1px solid #d9dee5}.pkd-meta>div:first-child{border-left:0}
.pkd-meta b{display:block;font-size:13px;margin-top:2px;white-space:nowrap}
.pkd-who{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px}
.pkd-who>div{border:1px solid #d9dee5;border-radius:6px;padding:9px 12px;line-height:1.45;display:flex;flex-direction:column}
.pkd-who b{font-size:13.5px}
.pkd-g{margin-top:14px;break-inside:avoid}
.pkd-gh{display:flex;justify-content:space-between;gap:10px;align-items:baseline;background:#f5f7f9;border:1px solid #d9dee5;border-bottom:0;border-radius:6px 6px 0 0;padding:6px 10px}
.pkd-gh b{font-size:13.5px}
.pkd-g table{width:100%;border-collapse:collapse;border:1px solid #d9dee5}
.pkd-g th{font-size:9.5px;text-transform:uppercase;letter-spacing:.05em;color:#6b7684;padding:5px 8px;border-bottom:1px solid #d9dee5;text-align:left}
.pkd-g th.n{text-align:right}
.pkd-g td{padding:6px 8px;border-top:1px solid #eef1f4}
.pkd-row{font-weight:700}.pkd-row small{display:block;font-weight:400;color:#6b7684;font-size:10.5px}
.pkd-tag{display:inline-block;font-size:9.5px;font-weight:700;padding:1px 7px;border-radius:99px;background:#fff1d6;color:#8a5600;margin-left:8px;vertical-align:1px;white-space:nowrap}
.pkd-ch{color:#b06f00;font-weight:700}
.pkd-was td{border-top:0;padding-top:0;color:#b06f00;font-size:11px}
.pkd-was td:first-child{color:#6b7684;font-weight:400}
.pkd-tot{display:flex;justify-content:flex-end;align-items:baseline;gap:14px;margin-top:12px;font-size:13.5px}.pkd-tot b{font-size:18px}
.pkd-diff{margin-top:12px;border:1px solid #f0c674;background:#fff8e8;border-radius:6px;padding:9px 12px;line-height:1.5;break-inside:avoid}
.pkd-diff .pkd-lbl{color:#8a5600}.pkd-why{color:#6b7684}
.pkd-foot{margin-top:auto;padding-top:24px;display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:20px;align-items:end}
.pkd-note{font-size:11px;color:#6b7684;line-height:1.45}
.pkd-line{border-bottom:1px solid #16202b;height:24px}
`;

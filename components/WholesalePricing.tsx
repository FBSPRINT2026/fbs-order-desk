"use client";
import MoneyField from "@/components/MoneyField";
import { dtfGridOn } from "@/lib/dtfGrid";
import DtfGridTable from "@/components/DtfGridTable";
import { PUFF_PRICE, SUPPLIED_PRESS, PATCH_APPLY, uid, type Finishing, type PriceList } from "@/lib/pricing";
import { FBS_CONTRACT_2024 } from "@/lib/contractPricing";

/**
 * Settings → Price lists → Wholesale, laid out like the FBS contract sheet: screen printing (prices, then its fees),
 * embroidery (prices, then its fees and extras), finishing, and DTF (not on the sheet). Edits the draft settings;
 * nothing is kept until Save changes.
 */
const n = (v: string) => (v === "" || isNaN(+v) ? 0 : +v);
const money = (v: number) => `$${(+v || 0).toFixed(2)}`;

function ExtrasList({ list, onChange, placeholder, more }: { list: Finishing[]; onChange: (fn: (l: Finishing[]) => Finishing[]) => void; placeholder: string; /** show "Sometimes used" (the finishing list) */ more?: boolean }) {
  return (
    <div className="stack" style={{ gap: 6 }}>
      {list.map((f, i) => (
        <div key={f.id} className={"fee-row" + (more ? " fin-row" : "")}>
          <input type="text" aria-label="Name" placeholder={placeholder} value={f.name} onChange={(e) => onChange((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
          <input type="number" step="0.05" aria-label="Price per piece" value={f.price} onChange={(e) => onChange((l) => l.map((x, j) => (j === i ? { ...x, price: n(e.target.value) } : x)))} />
          {more && <label className="check" style={{ fontSize: 12.5, whiteSpace: "nowrap" }} title="Kept under + More on orders instead of shown every time"><input type="checkbox" checked={!!f.more} onChange={(e) => onChange((l) => l.map((x, j) => (j === i ? { ...x, more: e.target.checked || undefined } : x)))} /> Sometimes used</label>}
          <button className="btn icon ghost" type="button" aria-label="Remove" onClick={() => onChange((l) => l.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <button className="btn sm" type="button" style={{ alignSelf: "flex-start" }} onClick={() => onChange((l) => [...l, { id: uid(), name: "", price: 0 }])}>+ Add</button>
    </div>
  );
}

export default function WholesalePricing({ pl, upd, noLoad }: { pl: PriceList; upd: (fn: (d: PriceList) => void) => void; /** a customer's own list (CustomerPriceList): no "Load the FBS contract" */ noLoad?: boolean }) {
  const cols = Math.max(8, ...pl.screen.map((r) => r.length));
  const at500 = pl.tiers.findIndex((t) => t >= 500);
  const inkBase = pl.specialtyInk?.[0] ?? 0, ink500 = at500 >= 0 ? pl.specialtyInk?.[at500] ?? inkBase : inkBase;
  const setInk = (base: number, big: number) => upd((d) => { d.specialtyInk = d.tiers.map((t) => (t >= 500 ? big : base)); });
  return (
    <div className="ws">
      {!noLoad && <div className="row ws-load">
        <button type="button" className="btn sm" onClick={() => upd((d) => { Object.assign(d, JSON.parse(JSON.stringify(FBS_CONTRACT_2024))); })}>Load the FBS contract price list (2026 V1)</button>
        <span className="faint">Fills this tab from the contract sheet. Check it, then Save changes at the top.</span>
      </div>}

      <section className="ws-sec">
        <h3>Screen printing</h3>
        <div className="grid g4">
          <div className="field"><label htmlFor="ws-min">Minimum order (pieces)</label><input id="ws-min" type="number" step="1" value={pl.minQty ?? 12} onChange={(e) => upd((d) => { d.minQty = n(e.target.value) || undefined; })} /><small className="faint">A smaller job is billed as this many.</small></div>
        </div>
        <div className="lbl">PRICE PER PIECE, PER LOCATION</div>
        <div className="matrix-wrap"><table className="matrix">
          <thead><tr><th>Qty from</th>{Array.from({ length: cols }, (_, c) => <th key={c}>{c + 1} color{c ? "s" : ""}</th>)}</tr></thead>
          <tbody>{pl.tiers.map((t, i) => (
            <tr key={"s" + i}>
              <td className="tier"><input type="number" min="1" aria-label={`Break ${i + 1}: from`} value={t} onChange={(e) => upd((d) => { d.tiers[i] = n(e.target.value); })} /></td>
              {Array.from({ length: cols }, (_, j) => <td key={j}><MoneyField aria-label={`${t}+ pieces, ${j + 1} colors`} value={pl.screen[i]?.[j] ?? 0} onChange={(e) => upd((d) => { (d.screen[i] ||= [])[j] = n(e.target.value); })} /></td>)}
            </tr>
          ))}</tbody>
        </table></div>
        <label className="check"><input type="checkbox" checked={!!pl.darkAddsColor} onChange={(e) => upd((d) => { d.darkAddsColor = e.target.checked; })} /> Add one color to dark garments for the underbase</label>
        <div className="field"><label htmlFor="ws-light">Garment colors that print without an underbase</label><input id="ws-light" type="text" value={(pl.lightColors || []).join(", ")} onChange={(e) => upd((d) => { d.lightColors = e.target.value.split(",").map((x) => x.trim()).filter(Boolean); })} /></div>
        <div className="lbl">SCREEN PRINTING FEES</div>
        <div className="ws-fees">
          <div className="field"><label htmlFor="ws-scr">Screen setup, per color</label><input id="ws-scr" type="number" step="0.5" value={pl.screenFee} onChange={(e) => upd((d) => { d.screenFee = n(e.target.value); })} /></div>
          <div className="field"><label htmlFor="ws-remake">Screen remake, per color</label><input id="ws-remake" type="number" step="0.5" value={pl.remakeFee ?? 0} onChange={(e) => upd((d) => { d.remakeFee = n(e.target.value); })} /><small className="faint">When the screens are on file (ticked on the group).</small></div>
          <div className="field"><label htmlFor="ws-chg">Color change, per color</label><input id="ws-chg" type="number" step="0.5" value={pl.inkChangeFee} onChange={(e) => upd((d) => { d.inkChangeFee = n(e.target.value); })} /></div>
          <div className="field"><label htmlFor="ws-sew">Sew-out (their own DST)</label><MoneyField id="ws-sew" value={pl.sewoutFee ?? 15} onChange={(e) => upd((d) => { d.sewoutFee = n(e.target.value); })} /></div>
          <div className="field"><label htmlFor="ws-pms">PMS matching (non-standard ink), per color</label><input id="ws-pms" type="number" step="0.5" value={pl.pmsFee ?? 0} onChange={(e) => upd((d) => { d.pmsFee = n(e.target.value); })} /></div>
          <div className="field"><label htmlFor="ws-ink">Specialty ink (polyester, nylon, dyed), per location</label>
            <div className="row" style={{ gap: 6 }}><input id="ws-ink" type="number" step="0.05" value={inkBase} onChange={(e) => setInk(n(e.target.value), ink500)} /><span className="faint">500+</span><input type="number" step="0.05" aria-label="Specialty ink at 500 pieces and up" value={ink500} onChange={(e) => setInk(inkBase, n(e.target.value))} /></div></div>
          <div className="field"><label htmlFor="ws-puff">Puff print (puff ink, not embroidery 3D puff), per location</label><input id="ws-puff" type="number" step="0.25" value={pl.puffPrice ?? PUFF_PRICE} onChange={(e) => upd((d) => { d.puffPrice = n(e.target.value); })} /></div>
              {/* pressing their own transfers is the DTF grid's pressing row now (lib/dtfGrid.ts); this flat price is used only with the grid off */}
              {!dtfGridOn(pl) && <div className="field"><label htmlFor="ws-dtfsup" title="Customer supplied transfers: we press them. Added to each piece, per location. A program can set its own.">Pressing customer supplied transfers, per piece per location</label><input id="ws-dtfsup" type="number" step="0.25" value={pl.dtfSupplied ?? SUPPLIED_PRESS} onChange={(e) => upd((d) => { d.dtfSupplied = n(e.target.value); })} /></div>}
              <div className="field"><label htmlFor="ws-patch" title="A patch heat pressed on (the Patch button on a heat press print). Added to each piece. A program can set its own.">Patch application fee, per piece</label><input id="ws-patch" type="number" step="0.25" value={pl.patchApply ?? PATCH_APPLY} onChange={(e) => upd((d) => { d.patchApply = n(e.target.value); })} /></div>
          <div className="field"><label htmlFor="ws-free" title="No screen charge on a print of this many colors or fewer, on this many pieces or more">Screens free from (pieces), up to (colors)</label>
            <div className="row" style={{ gap: 6 }}><input id="ws-free" type="number" step="100" min="0" placeholder="Off" value={pl.freeScreens?.qty ?? ""} onChange={(e) => upd((d) => { const q = n(e.target.value); d.freeScreens = q > 0 ? { qty: q, maxColors: d.freeScreens?.maxColors ?? 4 } : null; })} /><input type="number" step="1" min="1" aria-label="Up to this many colors" value={pl.freeScreens?.maxColors ?? 4} disabled={!pl.freeScreens} onChange={(e) => upd((d) => { if (d.freeScreens) d.freeScreens.maxColors = n(e.target.value) || 1; })} /></div></div>
          <div className="field"><label htmlFor="ws-sp">Special imprint (sleeve, pocket, side), per location</label><input id="ws-sp" type="number" step="0.05" value={pl.specialLocPrice ?? 0} onChange={(e) => upd((d) => { d.specialLocPrice = n(e.target.value); })} /></div>
        </div>
        <div className="field"><label htmlFor="ws-sploc">Special imprint locations</label><input id="ws-sploc" type="text" value={(pl.specialLocations || []).join(", ")} onChange={(e) => upd((d) => { d.specialLocations = e.target.value.split(",").map((x) => x.trim()).filter(Boolean); })} /></div>
      </section>

      <section className="ws-sec">
        <h3>Embroidery</h3>
        <div className="lbl">PRICE PER PIECE, PER LOCATION</div>
        <div className="matrix-wrap"><table className="matrix">
          <thead><tr><th>Qty from</th><th>0-{(pl.embStitches ?? 6000) / 1000}K stitches</th><th title="Fleece, hats, beanies, bags, backpacks: any non-standard flat garment">Specialty items +</th></tr></thead>
          <tbody>{(pl.embTiers || pl.tiers).map((t, i) => (
            <tr key={"e" + i}>
              <td className="tier"><input type="number" min="1" aria-label={`Embroidery break ${i + 1}: from`} value={t} onChange={(e) => upd((d) => { if (!d.embTiers) d.embTiers = [...d.tiers]; d.embTiers[i] = n(e.target.value); })} /></td>
              <td><input type="number" step="0.05" aria-label={`${t}+ embroidery`} value={pl.embroidery[i] ?? 0} onChange={(e) => upd((d) => { d.embroidery[i] = n(e.target.value); })} /></td>
              <td><input type="number" step="0.05" aria-label={`${t}+ specialty items`} value={pl.embSpecialty?.[i] ?? 0} onChange={(e) => upd((d) => { (d.embSpecialty ||= [])[i] = n(e.target.value); })} /></td>
            </tr>
          ))}</tbody>
        </table></div>
        <div className="lbl">EMBROIDERY FEES</div>
        <div className="ws-fees">
          <div className="field"><label htmlFor="ws-st">Stitches included</label><input id="ws-st" type="number" step="500" value={pl.embStitches ?? 6000} onChange={(e) => upd((d) => { d.embStitches = n(e.target.value); })} /></div>
          <div className="field"><label htmlFor="ws-1k">Each extra 1,000 stitches</label><input id="ws-1k" type="number" step="0.05" value={pl.embPer1k ?? 0} onChange={(e) => upd((d) => { d.embPer1k = n(e.target.value); })} /></div>
          <div className="field"><label htmlFor="ws-dig">Digitizing, per design</label><input id="ws-dig" type="number" step="1" value={pl.digitizing} onChange={(e) => upd((d) => { d.digitizing = n(e.target.value); })} /><small className="faint">Basic $40-$60; complex / puff $80+ (set on the job).</small></div>          <div className="field"><label htmlFor="ws-dig-st">Digitizing: stitches included</label><input id="ws-dig-st" type="number" step="500" value={pl.digStitches ?? 6000} onChange={(e) => upd((d) => { d.digStitches = n(e.target.value); })} /></div>
          <div className="field"><label htmlFor="ws-dig-k">Digitizing: each 1,000 more</label><input id="ws-dig-k" type="number" step="0.5" value={pl.digPer1k ?? 1} onChange={(e) => upd((d) => { d.digPer1k = n(e.target.value); })} /><small className="faint">A complex logo&apos;s price is set on the job.</small></div>

        </div>
        <div className="lbl">EMBROIDERY EXTRAS, PER PIECE</div>
        <ExtrasList list={pl.embExtras || []} placeholder="Specialty thread" onChange={(fn) => upd((d) => { d.embExtras = fn(d.embExtras || []); })} />
      </section>

      <section className="ws-sec">
        <h3>Finishing</h3>
        <div className="faint" style={{ fontSize: 12.5 }}>Per piece, ticked on a group. Wholesale jobs use this list.</div>
        <ExtrasList more list={pl.finishing || []} placeholder="Fold" onChange={(fn) => upd((d) => { d.finishing = fn(d.finishing || []); })} />
      </section>

      <section className="ws-sec">
        <h3>DTF transfers we order</h3>
        <div className="faint" style={{ fontSize: 12.5 }}>The transfer each, by print size and pieces (about a 40% margin on DTF Dallas&apos;s wholesale price), and pressing by pieces: added on top of the transfer, and the price for pressing their own transfers.</div>
        <div className="matrix-wrap"><DtfGridTable grid={pl.dtfGrid} onChange={(g) => upd((d) => { d.dtfGrid = g; })} /></div>
      </section>

      {pl.contractNotes && <div className="muted ws-notes">{pl.contractNotes}</div>}
      <div className="faint" style={{ fontSize: 12 }}>Example: 100 pieces, 1 color on a dark shirt = {money((pl.screen[pl.tiers.reduce((a, t, i) => (100 >= t ? i : a), 0)]?.[pl.darkAddsColor ? 1 : 0]) || 0)} each per location.</div>
    </div>
  );
}

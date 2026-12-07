import { persOf, SIZES, type GLine, type Imprint } from "@/lib/pricing";

/**
 * A group's names & numbers, one row per shirt: its size, the name and the number, and where each prints (Amanda, Nov 30
 * 2026, #50215: "production being able to tell what names and numbers go on what jerseys"). The prints of a group with a
 * list (Imprint.roster) are read together: the same player on the back and the left chest is one row. Sorted by size so
 * each size's stack is printed down the list. Used on the order (GroupEditor) and the work order (Docs).
 */
type Row = { size: string; name: string; number: string; spots: string[] };

export function rosterRows(imprints: Imprint[]): Row[] {
  const out: Row[] = [];
  for (const im of imprints) {
    const r = im.roster; if (!r?.rows?.length) continue;
    const spot = `${im.location}${r.show === "name" ? " (name)" : r.show === "number" ? " (number)" : ""}`;
    for (const x of r.rows) {
      // the same player on another print: the row that has their number (or name), not yet marked for this print
      const hit = out.find((o) => !o.spots.includes(spot) && (o.size || "") === (x.size || "").trim().toUpperCase() && ((x.number && o.number === x.number.trim()) || (!x.number && x.name && o.name === x.name.trim().toUpperCase())));
      if (hit) { if (!hit.name && x.name && r.show !== "number") hit.name = x.name.trim().toUpperCase(); hit.spots.push(spot); continue; }
      out.push({ size: (x.size || "").trim().toUpperCase(), name: r.show === "number" ? "" : (x.name || "").trim().toUpperCase(), number: r.show === "name" ? "" : (x.number || "").trim(), spots: [spot] });
    }
  }
  const at = (z: string) => { const i = (SIZES as readonly string[]).indexOf(z); return i < 0 ? 999 : i; };
  return out.sort((a, b) => at(a.size) - at(b.size));
}

export default function RosterTable({ imprints, className }: { imprints: Imprint[]; className?: string }) {
  const rows = rosterRows(imprints);
  if (!rows.length) return null;
  const spots = [...new Set(rows.flatMap((r) => r.spots))];
  const same = rows.every((r) => r.spots.length === spots.length);
  return (
    <table className={"rost-tb " + (className || "")} data-notranslate>
      <thead><tr><th>Size</th><th>Name</th><th>Number</th>{!same && <th>Prints</th>}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}><td className="rost-z">{r.size || "—"}</td><td>{r.name || "—"}</td><td className="rost-n">{r.number || "—"}</td>{!same && <td>{r.spots.join(", ")}</td>}</tr>)}</tbody>
      {same && <tfoot><tr><td colSpan={3}>{rows.length} shirts · {spots.join(" · ")}</td></tr></tfoot>}
    </table>
  );
}

/**
 * Every name to sew or print on a group's pieces (GLine.persList, "Add personalization"), one row each: its size, the name,
 * how many, where, and the garment (Amanda, Nov 30 2026: "the personalization information… clearly listed on the work
 * order… you can't see it anywhere": over 10 names the work order only said how many). Sorted by size. The work order.
 */
export function PersTable({ lines, className }: { lines: GLine[]; className?: string }) {
  const at = (z: string) => { const i = (SIZES as readonly string[]).indexOf(z); return i < 0 ? 999 : i; };
  const rows = lines.flatMap((l) => persOf(l).map((e) => ({ ...e, garment: [l.style, l.color].filter(Boolean).join(" · ") })));
  if (!rows.length) return null;
  const many = new Set(rows.map((r) => r.garment)).size > 1;
  rows.sort((a, b) => (many ? a.garment.localeCompare(b.garment) : 0) || at(a.size) - at(b.size));
  return (
    <table className={"rost-tb " + (className || "")} data-notranslate>
      <thead><tr><th>Size</th><th>Personalization</th><th>Qty</th><th>Where</th>{many && <th>Garment</th>}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id}><td className="rost-z">{r.size || "—"}</td><td>{r.text}</td><td className="rost-n">{r.qty || 1}</td><td>{r.loc || "Right Chest"}</td>{many && <td>{r.garment}</td>}</tr>)}</tbody>
      <tfoot><tr><td colSpan={many ? 5 : 4}>{rows.reduce((a, r) => a + (r.qty || 1), 0)} personalized pieces</td></tr></tfoot>
    </table>
  );
}

/* ───────── the names on an order, for the work order and the proof (Amanda, Dec 7 2026, #40415, option C) ─────────
 * "there's no indication on the work order that this has personalization, nor the names that go on particular garments
 * or sizes… it should also show up on the proof PDF for the client so that they can verify". Every GLine.persList name,
 * by garment and size: under each garment on the work order (PersChips), and a name sheet (NameSheet) on its own page:
 * a box to tick as each is sewn on the work order, a plain list for the customer to check on the proof. */
export type NameRow = { id: string; size: string; text: string; qty: number };
export type NameBlock = { key: string; style: string; garment: string; color: string; loc: string; rows: NameRow[]; /** carried on from the column before */ cont?: boolean };
const sizeAt = (z: string) => { const i = (SIZES as readonly string[]).indexOf(z); return i < 0 ? 999 : i; };
const pcsOf = (l: GLine) => Object.values(l.sizes || {}).reduce((a: number, n) => a + (+(n || 0)), 0);

/** each garment with names, its names sorted by size then name */
export function nameBlocks(groups: { lines: GLine[] }[]): NameBlock[] {
  return groups.flatMap((g) => (g.lines || []).filter((l) => pcsOf(l) > 0).map((l) => {
    const ps = persOf(l);
    return {
      key: l.id, style: l.style || "", garment: l.garment || l.brand || "", color: l.color || "", loc: ps[0]?.loc || "Right Chest",
      rows: ps.map((e) => ({ id: e.id, size: e.size || "", text: e.text, qty: e.qty || 1 })).sort((a, b) => sizeAt(a.size) - sizeAt(b.size) || a.text.localeCompare(b.text)),
    };
  })).filter((b) => b.rows.length);
}
/** the garments that get no name ("PC90 Navy XL 1"), when some others do */
export function noNames(groups: { lines: GLine[] }[]): string[] {
  return groups.flatMap((g) => (g.lines || []).filter((l) => pcsOf(l) > 0 && !persOf(l).length).map((l) =>
    [l.style, l.color, SIZES.filter((z) => +(l.sizes?.[z] || 0) > 0).map((z) => `${z} ${l.sizes?.[z]}`).join(" ") || `${pcsOf(l)}`].filter(Boolean).join(" · ")));
}
/** the name sheet's pages: two columns a page, each holding about `room` rows; a garment never splits unless it's longer
 *  than a column, then it carries on in the next one ("cont."). Laid out here, not by CSS columns, so nothing runs off
 *  the bottom of a printed page (Amanda, Dec 7 2026: #40415's J327 names were cut off) */
export function namePages(blocks: NameBlock[], room = 34): NameBlock[][][] {
  const cols: NameBlock[][] = [];
  let cur: NameBlock[] = [], used = 0;
  const push = () => { if (cur.length) cols.push(cur); cur = []; used = 0; };
  for (const b of blocks) {
    let rows = b.rows, part = 0;
    while (rows.length) {
      const head = 3, fit = Math.max(1, room - used - head);
      if (cur.length && rows.length > fit && rows.length + head <= room) { push(); continue; }
      const take = rows.slice(0, room - used - head > 0 ? room - used - head : rows.length);
      cur.push({ ...b, key: `${b.key}:${part}`, rows: take, cont: part > 0 } as NameBlock);
      used += take.length + head; rows = rows.slice(take.length); part++;
      if (rows.length || used >= room - 4) push();
    }
  }
  push();
  const pages: NameBlock[][][] = [];
  for (let i = 0; i < cols.length; i += 2) pages.push(cols.slice(i, i + 2));
  return pages;
}
/** a garment's names under it on the work order, by size: "L SMALLS · 2XL THURMAN" */
export function PersChips({ l }: { l: GLine }) {
  const ps = [...persOf(l)].sort((a, b) => sizeAt(a.size || "") - sizeAt(b.size || "") || a.text.localeCompare(b.text));
  if (!ps.length) return null;
  return (
    <div className="pn-chips" data-notranslate>
      {ps.map((e) => <span key={e.id} className="pn-chip">{e.size ? <i>{e.size}</i> : null}<b>{e.text}</b>{(e.qty || 1) > 1 ? <i>×{e.qty}</i> : null}</span>)}
    </div>
  );
}
/** the name sheet: a table per garment (size, name, a box to tick when `check`), two columns */
export function NameSheet({ cols, rest, check }: { cols: NameBlock[][]; rest?: string[]; check?: boolean }) {
  return (
    <>
      <div className="pn-cols" data-notranslate>
        {[0, 1].map((ci) => (
          <div key={ci} className="pn-col">
            {(cols[ci] || []).map((b) => (
              <table key={b.key} className="pn-tb">
                <thead>
                  <tr><th colSpan={check ? 3 : 2}><div className="pn-gh"><b>{[b.style, b.color].filter(Boolean).join(" · ")}{b.cont ? " (cont.)" : ""}</b><span>{b.loc}</span></div>{b.garment && !b.cont && <div className="pn-gn">{b.garment}</div>}</th></tr>
                  <tr><th className="pn-z">Size</th><th>Name</th>{check && <th className="pn-ck">Sewn</th>}</tr>
                </thead>
                <tbody>{b.rows.map((r) => <tr key={r.id}><td className="pn-z"><b>{r.size || "—"}</b></td><td><b>{r.text}</b>{r.qty > 1 ? <span className="pn-q"> ×{r.qty}</span> : null}</td>{check && <td className="pn-ck"><span className="pn-box" /></td>}</tr>)}</tbody>
              </table>
            ))}
          </div>
        ))}
      </div>
      {rest && rest.length > 0 && <div className="pn-rest"><b>No name (logo only):</b> {rest.join("  ·  ")}</div>}
    </>
  );
}

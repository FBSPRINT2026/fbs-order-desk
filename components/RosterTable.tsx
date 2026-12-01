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

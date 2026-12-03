import { inkNames, orderGroups, SIZES, type Group, type Order } from "@/lib/pricing";

/**
 * Packing slips (Amanda, Dec 3 2026: "sometimes we might not send the exact count… we need some way to incorporate
 * adjustments"). One slip is one shipment of an order: for every garment line (a PO row: ECOMM, FOUNDER, GIFTING…) the
 * pieces going in the boxes, size by size, which start from what's left to ship (the order less what printed slips
 * already shipped), the crew's final count, or blank, and can be changed before it prints. What didn't ship is to follow
 * (the next slip starts from it), won't ship, or just noted. Opened from Production ▾ → Packing slip
 * (components/tools/PackingSlipTool.tsx), printed at /print/<order>/packing?slip=<id>.
 */
export type SlipRows = Record<string, Record<string, number>>; // line id → size → pieces
export type SlipRest = "follow" | "wont" | "note";
export type PackingSlip = { id: string; order_id: string; n: number; rows: SlipRows; boxes: number | null; why: string; rest: SlipRest; status: "draft" | "printed"; created_by: string; created_at: string; printed_at: string | null };
export type SlipLine = { id: string; label: string; style: string; garment: string; color: string; ordered: Record<string, number> };
export type SlipGroup = { id: string; name: string; print: string; lines: SlipLine[] };

const pcs = (m: Record<string, number> | undefined) => Object.values(m || {}).reduce((a, b) => a + (+b || 0), 0);
export const slipPcs = pcs;
/** the sizes in play, in the shop's size order, then any others */
export const sizesOf = (maps: Record<string, number>[]) => {
  const have = new Set(maps.flatMap((m) => Object.keys(m).filter((s) => +m[s] > 0)));
  return [...SIZES.filter((s) => have.has(s)), ...[...have].filter((s) => !(SIZES as readonly string[]).includes(s))];
};

/** the order's garments as the slip lists them: one block per group, one row per line with pieces (shop-use lines left out) */
export function slipGroups(o: Pick<Order, "groups" | "lines">): SlipGroup[] {
  return orderGroups(o).map((g: Group, gi) => ({
    id: g.id, name: g.name || `Group ${gi + 1}`,
    print: g.imprints.map((im) => [inkNames(im.inks).join(", "), im.location].filter(Boolean).join(" · ")).filter(Boolean).join("; "),
    lines: g.lines.filter((l) => !l.shopUse && pcs(l.sizes) > 0).map((l) => ({
      id: l.id, label: (l.note || "").trim(), style: l.style || "", garment: l.garment || "", color: l.color || "",
      ordered: Object.fromEntries(Object.entries(l.sizes || {}).filter(([, q]) => +q > 0).map(([s, q]) => [s, +q])),
    })),
  })).filter((g) => g.lines.length);
}

/** what earlier printed slips shipped, line by line */
export function shippedBefore(slips: Pick<PackingSlip, "rows" | "status">[]): SlipRows {
  const out: SlipRows = {};
  for (const s of slips.filter((x) => x.status === "printed")) for (const [lid, m] of Object.entries(s.rows || {})) {
    const o = (out[lid] ||= {});
    for (const [sz, q] of Object.entries(m)) o[sz] = (o[sz] || 0) + (+q || 0);
  }
  return out;
}

/** start: what's left to ship (ordered less shipped before, never under 0) */
export function leftToShip(gs: SlipGroup[], before: SlipRows): SlipRows {
  return Object.fromEntries(gs.flatMap((g) => g.lines).map((l) => [l.id, Object.fromEntries(Object.entries(l.ordered).map(([s, q]) => [s, Math.max(0, q - (before[l.id]?.[s] || 0))]))]));
}

/**
 * start: the crew's final count (post_counts, by style, color and size): each style/color/size's counted pieces shared
 * over the rows that ordered it. Rows get what's left to ship for them in order; a shortage comes off the first (biggest)
 * row and extras go on it, so FOUNDER and GIFTING keep their exact pieces.
 */
export function fromFinalCount(gs: SlipGroup[], left: SlipRows, counted: { style: string; color: string; size: string; post: number }[]): SlipRows {
  const k = (st: string, c: string, s: string) => `${st.trim().toLowerCase()}|${c.trim().toLowerCase()}|${s.trim().toUpperCase()}`;
  const have = new Map<string, number>();
  for (const c of counted) have.set(k(c.style, c.color, c.size), (have.get(k(c.style, c.color, c.size)) || 0) + (+c.post || 0));
  const out: SlipRows = JSON.parse(JSON.stringify(left));
  const lines = gs.flatMap((g) => g.lines);
  const keys = new Set(lines.flatMap((l) => Object.keys(out[l.id] || {}).map((s) => k(l.style, l.color, s))));
  for (const key of keys) {
    if (!have.has(key)) continue; // not counted: leave what's left to ship
    const rows = lines.filter((l) => Object.keys(out[l.id] || {}).some((s) => k(l.style, l.color, s) === key)).sort((a, b) => pcs(left[b.id]) - pcs(left[a.id]));
    const size = (l: SlipLine) => Object.keys(out[l.id]).find((s) => k(l.style, l.color, s) === key)!;
    const want = rows.reduce((a, l) => a + (out[l.id][size(l)] || 0), 0), got = have.get(key)!;
    const first = rows[0];
    out[first.id][size(first)] = Math.max(0, (out[first.id][size(first)] || 0) + (got - want));
    // a shortage bigger than the first row's pieces comes off the next rows
    let owe = Math.max(0, want - got - (left[first.id][size(first)] || 0));
    for (const l of rows.slice(1)) { if (!owe) break; const s = size(l), take = Math.min(owe, out[l.id][s] || 0); out[l.id][s] -= take; owe -= take; }
  }
  return out;
}

/** the differences from what was left to ship, in plain words ("Maroon ECOMM: L 140 of 142") */
export function slipDiffs(gs: SlipGroup[], left: SlipRows, rows: SlipRows): { short: number; over: number; words: string[]; follow: Record<string, string> } {
  let short = 0, over = 0;
  const words: string[] = [], follow: Record<string, string> = {};
  for (const g of gs) for (const l of g.lines) {
    const ch: string[] = [], fol: string[] = [];
    for (const s of sizesOf([left[l.id] || {}, rows[l.id] || {}])) {
      const want = left[l.id]?.[s] || 0, got = rows[l.id]?.[s] || 0;
      if (got === want) continue;
      ch.push(`${s} ${got} of ${want}`);
      if (got < want) { short += want - got; fol.push(`${s} ${want - got}`); } else over += got - want;
    }
    if (ch.length) words.push(`${[l.color || g.name, l.label].filter(Boolean).join(" ")}: ${ch.join(", ")}`);
    if (fol.length) follow[l.id] = fol.join(", ");
  }
  return { short, over, words, follow };
}

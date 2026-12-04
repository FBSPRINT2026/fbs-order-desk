/**
 * The shelf sorted like a recipe reads (Nick, Dec 3 2026: "sort them by type… grains, crystal… hops… a noble hop
 * versus…"): every ingredient falls in a group worked out from what it is (its type, color, use, origin and name), not a
 * list kept by hand, so anything new lands in the right place by itself. Used by the dashboard's Inventory and Stock.
 */
type Item = { kind: string; name: string; data?: Record<string, unknown> | null };
const has = (s: string, re: RegExp) => re.test(s.toLowerCase());
const NOBLE = /saaz|tettnang|mittelfr|spalt|hersbruck|lublin/;

export const GROUP_ORDER: Record<string, string[]> = {
  fermentable: ["Base malts", "Specialty", "Crystal & caramel", "Roasted", "Sugars & syrups"],
  hop: ["Bittering", "Noble", "American & New World", "European & other"],
  yeast: ["Yeast"],
  misc: ["Spices & flavor", "Enzymes", "Yeast health", "Other"],
};

export function shelfGroup(i: Item): string {
  const d = (i.data || {}) as Record<string, unknown>;
  const n = i.name;
  if (i.kind === "fermentable") {
    const type = String(d.type || "").toLowerCase(), color = Number(d.color) || 0, max = Number(d.maxPct) || 0;
    if (type === "sugar" || type === "extract" || has(n, /syrup|sugar|honey(?! malt)|dextrose|molasses/)) return "Sugars & syrups";
    if (color >= 200 || has(n, /roast|chocolate|black|carafa|midnight/)) return "Roasted";
    if (has(n, /crystal|caramel|caramunich|caravienn|cara ?red|cara ?amber|special b|drc/) && !has(n, /carapils|carafoam|dextrin/)) return "Crystal & caramel";
    // a dextrin or cara- malt is never base, whatever its name holds ("Carapils" read as a Pilsner)
    if (has(n, /\bcara|dextrin|acid|sauer|melan|biscuit|victory|aromatic|honey/)) return "Specialty";
    if (color <= 10 && (max >= 60 || has(n, /pils|2-row|2 row|pale|munich|vienna|wheat|maris|golden promise/))) return "Base malts";
    return "Specialty";
  }
  if (i.kind === "hop") {
    if (has(n, NOBLE)) return "Noble";
    const use = String(d.use || "").toLowerCase(), origin = String(d.origin || "").toLowerCase();
    if (use === "bittering" || has(n, /magnum|warrior|columbus|ctz|apollo|bravo|nugget/)) return "Bittering";
    if (/u\.?s|united states|america|australia|new zealand|nz/.test(origin) || has(n, /citra|mosaic|galaxy|idaho|sabro|amarillo|el dorado|simcoe|chinook|cascade|centennial|nelson|strata/)) return "American & New World";
    return "European & other";
  }
  if (i.kind === "misc") {
    if (has(n, /zyme|aldc|glucabust|enzyme|amylase/)) return "Enzymes";
    if (has(n, /starter|nutrient|servomyces|bread yeast|active dry yeast|wyeast nutrient/)) return "Yeast health";
    if (has(n, /coriander|peel|spice|zest|vanilla|cacao|nib|cinnamon|ginger|chamomile|pepper/)) return "Spices & flavor";
    return "Other";
  }
  return "Yeast";
}

/** items in their groups, in recipe order; within a group by name, then oldest crop year first */
export function groupShelf<T extends Item>(items: T[]): { group: string; items: T[] }[] {
  const by = new Map<string, T[]>();
  for (const i of items) { const g = shelfGroup(i); by.set(g, [...(by.get(g) || []), i]); }
  const yr = (i: T) => Number((i.data as { year?: number } | null)?.year) || 9999;
  const order = [...new Set([...(GROUP_ORDER[items[0]?.kind] || []), ...by.keys()])];
  return order.filter((g) => by.has(g)).map((g) => ({ group: g, items: by.get(g)!.sort((a, b) => a.name.localeCompare(b.name) || yr(a) - yr(b)) }));
}

import { sewKindOf } from "@/lib/brands";
import { guessHex } from "@/lib/mockup";
import { lineQty, printSizeKey, type Group, type Imprint } from "@/lib/pricing";
import { paleShirt } from "@/lib/separate";

/**
 * Garments that carry the same prints are ONE group (Dec 2 2026, Nick on #50280: crewnecks, tanks and tees with the same
 * GLORY front came in as three groups: "should be one group"). The reader is told so, but splits by garment anyway when
 * the paperwork lists them apart (a Printavo work order, a PO by style). This checks the result itself: groups whose
 * prints are all the same art (the design, else the same art file) at the same spot, method and size are merged.
 *  - the inks of the group with the most pieces are the print's; another group's inks with the same number of colors
 *    become a color change by garment color (Imprint.inkBy), as on any order;
 *  - a different number of inks on garments of the same shade (dark with dark) is a reading slip: the main group's wins;
 *    on a pale vs a dark garment it's a real different version, and those stay apart;
 *  - caps and bags never go in with shirts for embroidery; two inks for one garment color stay apart; two named versions
 *    of a logo (Full Color, All White) stay apart; a sample group is never merged.
 * `artOf` gives a print's art file when it has no design yet (a new job's art). Returns the new list and, for each old
 * group, the group it went into. Logos on file are left to mergeLogoGroups; embroidery, DTF and the rest merge only with
 * the same inks (a thread change there is another sew file).
 */
export function mergeSamePrintGroups(groups: Group[], artOf: (im: Imprint) => string = () => ""): { groups: Group[]; into: Map<Group, Group> } {
  const into = new Map<Group, Group>();
  const ck = (s: string) => (s || "").trim().toLowerCase();
  const artKey = (im: Imprint) => im.design_id || artOf(im) || "";
  const kindOf = (g: Group) => { const k = sewKindOf(g.lines || []); return k === "cap" || k === "bag" ? k : ""; };
  // a version of the logo by name (Full Color, All White: MEI) is its own print, never merged into another
  const keyOf = (im: Imprint) => `${im.method}|${ck(im.location)}|${artKey(im)}|${printSizeKey(im)}|${ck(im.colorway || "")}`;
  // logos on file are mergeLogoGroups' (their brand's threads decide); a sample is never merged
  const ok = (g: Group) => !g.sample && g.imprints.length > 0 && g.imprints.every((im) => artKey(im) && !im.roster && !im.fromBrand);
  const sig = (g: Group) => g.imprints.map(keyOf).sort().join("~") + `#${g.imprints.some((im) => im.method === "embroidery") ? kindOf(g) : ""}`;
  const pcs = (g: Group) => g.lines.reduce((s, l) => s + lineQty(l), 0);
  const pale = (c: string) => { try { return paleShirt(guessHex(c)); } catch { return false; } };
  const nOf = (x: string) => (x || "").split(/\s*,\s*/).filter(Boolean).length;

  const bySig = new Map<string, Group[]>();
  for (const g of groups) if (ok(g)) { const k = sig(g); bySig.set(k, [...(bySig.get(k) || []), g]); }
  const out: Group[] = [];
  const done = new Set<Group>();
  for (const g of groups) {
    if (done.has(g)) continue;
    const set = ok(g) ? bySig.get(sig(g)) || [g] : [g];
    if (set.length < 2) { out.push(g); into.set(g, g); done.add(g); continue; }
    const main = [...set].sort((a, b) => pcs(b) - pcs(a))[0];
    const base: Group = JSON.parse(JSON.stringify(main));
    let clash = false;
    for (const im of base.imprints) {
      const k = keyOf(im);
      const inkBy: NonNullable<Imprint["inkBy"]> = { ...(im.inkBy || {}) };
      const seen = new Map<string, string>();
      for (const l of main.lines) seen.set(ck(l.color), ck(im.inks));
      const mainPale = main.lines.some((l) => pale(l.color));
      for (const x of set) {
        if (x === main) continue;
        const xi = x.imprints.find((y) => keyOf(y) === k);
        if (!xi) { clash = true; break; }
        if (ck(xi.inks) === ck(im.inks)) continue;
        // a thread or a transfer is its own file: only a screen print takes a color change
        if (im.method !== "screen") { clash = true; break; }
        if (nOf(xi.inks) !== nOf(im.inks)) {
          // fewer or more inks: a slip when the garments are the same shade, a different version when they aren't
          if (x.lines.some((l) => pale(l.color) !== mainPale)) { clash = true; break; }
          continue;
        }
        const from = im.inks.split(/\s*,\s*/), to = xi.inks.split(/\s*,\s*/);
        const m: Record<string, string> = {};
        from.forEach((f, i) => { if (to[i] && ck(to[i]) !== ck(f)) m[f] = to[i]; });
        for (const l of x.lines) {
          const was = seen.get(ck(l.color));
          if (was != null && was !== ck(xi.inks)) { clash = true; break; }
          seen.set(ck(l.color), ck(xi.inks));
          if (Object.keys(m).length) inkBy[ck(l.color)] = m;
        }
        if (clash) break;
      }
      if (clash) break;
      if (Object.keys(inkBy).length) im.inkBy = inkBy;
    }
    if (clash) { for (const x of set) if (!done.has(x)) { out.push(x); into.set(x, x); done.add(x); } continue; }
    // the lines in the order the paperwork listed them
    base.lines = set.flatMap((x) => x.lines);
    base.finishing = [...new Set(set.flatMap((x) => x.finishing || []))];
    const descs = [...new Set(set.map((x) => (x.description || "").trim()).filter(Boolean))];
    if (descs.length) base.description = descs.join(" · "); else delete base.description;
    // named for what they share: the main group's name only when it isn't one garment's
    const styles = new Set(set.flatMap((x) => x.lines.map((l) => ck(l.style))));
    if (styles.size > 1 && set.some((x) => (x.name || "").trim() && x.lines.some((l) => l.style && ck(x.name || "").includes(ck(l.style))))) base.name = [...new Set(base.imprints.map((im) => im.location))].join(" + ");
    out.push(base);
    for (const x of set) { into.set(x, base); done.add(x); }
  }
  return { groups: out, into };
}

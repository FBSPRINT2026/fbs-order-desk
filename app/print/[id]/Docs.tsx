import { hasSpotChange, spotLines, spotOf, spotsOf } from "@/lib/spotChange";
import { choicesOf, optionName, withPicked } from "@/lib/quoteOptions";
import { samplePieces, samplePiecesText, sampleOnLines, offTheTop } from "@/lib/samples";
import { billBlock, billToOf } from "@/lib/billTo";
import { colorwayOnColor, cwLetter, hasColorwayArt, printArtUrl, printOnColor, withLiveSew, withSewFile, withSewThreads } from "@/lib/brands";
import { persOf, PERS_SHOW, printedLines, effectsOn, hasEffect, type EffectInk } from "@/lib/pricing";
import { isThirdParty, thirdPartyLabel } from "@/lib/thirdParty";
import { threadByName } from "@/lib/embroidery";
import { changeVersions, inkChanges, baseColor, inkChangesText, inkKey, inkKeyOf, inksFor, inksOnColor, keyLabel, livePrint, liveInkBy, versionOfLine } from "@/lib/inkBy";
import { needleThreads, stopColors } from "@/lib/needleThreads";
import { colorHex, WILFLEX_HEX } from "@/lib/inkColors";
import { dtfPart } from "@/lib/pricing";
import { paperSize, twoSided, type SimpleSpec } from "@/lib/simpleOrders";
import { calcOrder, changeWord, inkWord, shopNotes, matchPrevText, printHow, termsText, inkNames, isLightColor, isPmsInk, lineQty, needsUnderbase, sizeLabel, youthSplit, youthPcs, screenSizes, FULL_COLOR, METHODS, methodLabel, methodShort, SIZES, YOUTH_SIZES, ADULT_SIZES, type Customer, type Design, type Group, type Imprint, type Order, type Payment, type Settings } from "@/lib/pricing";
import { money, parseDate, unitMoney } from "@/lib/format";
import { qrSvg } from "@/lib/qr";
import { jobLink } from "@/lib/zpl";
import { guessHex, lineColor, lineHex, spotFor } from "@/lib/mockup";
import { printSize } from "@/lib/groupLook";
import { fmtPhone } from "@/lib/phone";
import PaintedArt from "./PaintedArt";
import WoFit from "./WoFit";
import ArtFit from "./ArtFit";
import InkFit from "./InkFit";
import { inkShort, threadShort } from "@/lib/inkShort";
import { isRelabel, setFor, type NeckLabelSet } from "@/lib/neckLabels";
import { Fragment, type ReactNode } from "react";
import DstPicture from "@/components/DstPicture";
import RosterTable, { NameSheet, PersChips, PersTable, nameBlocks, namePages, noNames, rosterRows } from "@/components/RosterTable";
import { PrintThumb } from "@/components/LogoThumb";
/** what a customer reads for a visual-only print (Oct 20, Nick: "the customer would only see the mockup, a dumb mockup") */

/**
 * The invoice / quote PDF and the work order (Oct 15, Nick: "completely reimagine both. The work order will be the
 * physical paper that follows the job around: all the art large and easy to read counts"). Approved from examples:
 * work order = the job page (big mockup, prints, counts with "Counted in / By" and "Final count / By") then one page
 * per print up close (the art at 75% on the shirt color with its measurements, press fill-ins, inks); no sign-offs.
 */
export type DocData = {
  o: Order; cust: Partial<Customer>; groups: Group[]; c: ReturnType<typeof calcOrder>; settings: Settings; pays: Payment[];
  designs: Record<string, Design>; designUrls: Record<string, string>;
  /** vector art (EPS / PDF / AI / SVG): a signed link to the original file, drawn at full resolution in the saved PDF */ designFiles?: Record<string, string>;
  /** per group: signed mockup pictures (photos only), the first is the big one */ mockups: string[][];
  /** per group, per garment line: that line's own mockup picture ("" when it has none) */ byLine?: string[][];
  /** per group: the shirt color behind the art */ hexes: string[];
  /** each garment color's shirt color (lower-case letters and digits → hex) */ colorHexes?: Record<string, string>;
  /** per group, per print: the largest it can print (inches) and on which size */ maxes: ({ w: number; h: number; on: string } | null)[][];
  printavo: boolean;
  /** the order's "Blacklight view" production files (signed pictures), shown beside the daylight mockup on the proof */ blacklight?: string[];
  /** paper printing items' front and back pictures by line id (the paper proof) */ paper?: Record<string, { front?: string; back?: string }>;
  /** each effect ink's view pictures by its key (blacklight, glow), beside the daylight mockup on the proof */ effectViews?: Record<string, string[]>;
};

const DELIVERY: Record<string, string> = { pickup: "Pickup", ship: "Ship", deliver: "Delivery", tbd: "Pickup / ship: TBD" };
const day = (s: string | null | undefined, f: Intl.DateTimeFormatOptions) => { const d = parseDate(s); return d ? d.toLocaleDateString("en-US", f).replace(",", "") : ""; };

const colorsLabel = (d: Imprint) => (d.method === "dtf" && d.patch ? "Patch" : d.method === "dtf" || d.colors >= FULL_COLOR ? "Full color" : `${d.colors || 1} color${d.colors === 1 || !d.colors ? "" : "s"}`);
const dropLabel = (d: Imprint) => (d.drop ? `${d.drop}" drop` : "Standard drop");
const inkLine = (n: string) => (WILFLEX_HEX[n] ? "Wilflex Epic Rio RFU" : isPmsInk(n) ? "PMS match" : "");
const isDark = (hex: string) => {
  const h = hex.replace("#", ""); if (h.length !== 6) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 120;
};
/** the screens it really takes on press: set by hand, else its colors plus an underbase on dark garments */
function screensOf(d: Imprint, allLight: boolean) {
  if (d.method !== "screen") return null;
  if (d.colors >= FULL_COLOR) return { n: d.screens && d.screens > 0 ? d.screens : 0, under: !allLight };
  const under = !allLight && needsUnderbase(d);
  return { n: d.screens && d.screens > 0 ? d.screens : Math.max(1, d.colors || 1) + (under ? 1 : 0), under };
}
const Swatch = ({ c }: { c: string }) => <span className="sw" style={{ background: c }} />;

/**
 * The art in its measured box. A logo with empty margins (art_box: where the art really sits in the file) is cropped to
 * them, so the drawn width × height lines meet the art's edges (Oct 20: the back art sat small inside its 11" × 14.67").
 */
/** the garment colors (other than the first) a print changes ink on, with the swap for each (Imprint.inkBy, Oct 26) */
const ckey = (c: string) => (c || "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** a garment color's shade on the printed pages (Oct 31, #40311: the press sheet drew Grey Steel darker than page 1):
 *  the line's own color (lineColor: picked in the Mockup Creator, the mockup's shade), then the stocked/catalog color,
 *  then the name's guess, the same way every swatch and close-up reads it */
function colorBg(lines: Group["lines"], color: string, colorHexes?: Record<string, string>) {
  const c = (color || "").split(",")[0].trim();
  if (!c) return "";
  const l = lines.find((x) => ckey(x.color) === ckey(c));
  return (l ? lineHex(l) : "") || colorHexes?.[ckey(c)] || guessHex(c) || "";
}
/** a color change version's background, the one picked for its picture on the order page (Group.mockupBgBy, keyed by its
 *  colorway or its new thread/ink; Amanda, Dec 21 2026, #50419: B's navy-on-white showed on a gray tile on the proof) */
function verBg(g: Group | undefined, v: { ink?: string; cw?: string; swap?: Record<string, string> | null }) {
  const by = g?.mockupBgBy || {};
  const keys = [v.cw, ...(v.ink || "").split(","), ...Object.values(v.swap || {})].map((x) => (x || "").trim().toLowerCase()).filter(Boolean);
  for (const k of keys) if (by[k]) return by[k];
  return "";
}
/** garments on the full work order's first page; the rest go on pages of 10 */
const WO_FIRST = 6;
// many products, a few pieces each (Nick, Nov 13 2026, option B: GearGoLive's 13 one-piece garments took 3 pages): the
// garments in two columns of one line each, about 30 on the job page and 70 on each page after
/** a letter page's room inside its margins and footer, in inches */
const WO_ROOM = 9.68;
/**
 * Garments two to a row split into pages by their real height (Nov 17 2026, #40405: a fixed 30 garments a page cut 8
 * off the bottom when each had a name under it): `h` is a garment's own height (taller with a second line), `head` the
 * heading that starts a fresh row before it (a logo version, a spot), asked with no garment before it at the top of a
 * page so a heading repeats there. The first page holds what fits in `first`, each after in `rest`; at least one each.
 */
function pageSplit<T>(ls: T[], h: (l: T) => number, head: (l: T, prev: T | null) => number, first: number, rest: number): T[][] {
  // one garment a row, full width (Dec 18 2026, Amanda, #50274: two columns were too hard to read): each row takes its own room
  const out: T[][] = [];
  let cur: T[] = [], room = first, used = 0;
  for (const l of ls) {
    let add = head(l, cur.length ? cur[cur.length - 1] : null) + h(l);
    if (cur.length && used + add > room) { out.push(cur); cur = []; room = rest; used = 0; add = head(l, null) + h(l); }
    cur.push(l); used += add;
  }
  if (cur.length || !out.length) out.push(cur);
  return out;
}
/** a compact garment row's height (inches): a line under it for notes, extras, names or a spot, and a long name wraps now
 *  that it's shown whole (about 62 characters a line beside its sizes) */
const compactH = (g: Group, l: Group["lines"][number]) => {
  const name = `${l.style || ""} ${l.garment || (!l.style ? l.brand || "" : "")} · ${l.color || ""}`;
  return (l.note?.trim() || l.extras || l.shopUse || persOf(l).length || movedSpots(g, l).length || decoSpots(g, l) ? 0.37 : 0.25)
    + Math.max(0, Math.ceil(name.length / 62) - 1) * 0.17;
};
/** the compact garments split into pages (with a heading where each logo version starts) */
function compactPages<T extends Group["lines"][number]>(g: Group, ls: T[], designs: Record<string, Design>, first: number, rest: number): T[][] {
  return pageSplit(ls, (l) => compactH(g, l), (l, prev) => { const v = versionHead(g, l, designs)?.key || ""; return v && (!prev || (versionHead(g, prev, designs)?.key || "") !== v) ? 0.3 : 0; }, first - 0.25, rest - 0.25);
}
/** a group's garments go compact when it has more than 8 and they average 3 pieces or fewer */
const compactLines = (ls: { sizes?: unknown }[], qty: number) => ls.length > 8 && qty <= ls.length * 3;
export type Variant = { color: string; swap: Record<string, string>; /** a colorway change: the colorway this sheet runs */ cw?: string };
function variantsOf(d: Imprint, colors: string[]): Variant[] {
  if (d.visualOnly) return [];
  return colors.slice(1).map((color) => {
    const m = Object.entries(d.inkBy || {}).find(([k]) => ckey(k) === ckey(color))?.[1] || {};
    const swap: Record<string, string> = {};
    for (const [a, b] of Object.entries(m)) if (b && b.trim().toLowerCase() !== a.trim().toLowerCase()) swap[a.trim().toLowerCase()] = b.trim();
    return { color: baseColor(color), swap };
  }).filter((v) => Object.keys(v.swap).length);
}
const swapInk = (k: string, sw?: Record<string, string> | null) => { if (!sw) return k; const nk = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, ""); return sw[k.trim().toLowerCase()] || Object.entries(sw).find(([a]) => nk(a) === nk(k))?.[1] || k; };
/**
 * The press sheets a group's prints get: one each, and a print with a colorway change (Imprint.colorwayBy, Oct 31) one
 * per colorway, each as that colorway runs (lib/brands.ts printOnColor: its own sew file, threads, stitches and picture)
 * with the garments and pieces it goes on. A colorway is a different file on the machine, not a thread swap.
 */
type Sheet = { d: Imprint; di: number; variant?: Variant; qty?: number };
function sheetsOf(g: Group, designs: Record<string, Design>): Sheet[] {
  return g.imprints.flatMap((d, di): Sheet[] => {
    const des = d.design_id ? designs[d.design_id] : null;
    const by = Object.entries(d.colorwayBy || {});
    if (!des || !by.length || d.visualOnly || d.supplied) return [{ d, di }];
    const ls = g.lines.filter((l) => (l.color || "").trim() && lineQty(l) > 0);
    const cwOf = (color: string) => by.find(([c]) => ckey(c) === ckey(color))?.[1] || "";
    const names = ["", ...new Set(by.map(([, n]) => n))];
    return names.map((name) => {
      const on = ls.filter((l) => ckey(cwOf(l.color)) === ckey(name));
      const colors = [...new Set(on.map((l) => l.color))];
      const x = name ? printOnColor(d, des, colors[0] || "") : { ...d, inkBy: Object.fromEntries(Object.entries(d.inkBy || {}).filter(([c]) => !cwOf(c))) };
      return { d: x, di, qty: on.reduce((a, l) => a + lineQty(l), 0), variant: { color: colors.join(", "), swap: {}, cw: x.colorway || name } };
    }).filter((x) => x.qty > 0)
      // in the colorways' letter order (A, then B), whichever is the print's own, as on the order page
      .sort((a, b) => cwLetter(des, { name: a.variant?.cw || "" }).localeCompare(cwLetter(des, { name: b.variant?.cw || "" })));
  });
}

/** each color stop's thread (the worksheet's, else the print's threads in turn), for drawing its DST */
function dstColorsOf(d: Imprint): string[] {
  return stopColors(d.emb?.file?.ws, d.inks || "");
}
function ArtPic({ d, des, pic, style, hires, swap }: { d: Imprint; des: Design | null; pic: string; style: { top: string; width: string; height: string }; hires?: string; swap?: Record<string, string> | null }) {
  const b = des?.art_box;
  const alt = des ? `D-${des.number}` : "";
  // the painted picture comes back already cut to the art; the file's art box only cuts it until then (Oct 26)
  const crop = b && b.w && b.h && b.of?.w && b.of?.h && !(b.w >= b.of.w * 0.98 && b.h >= b.of.h * 0.98) ? { x: b.x, y: b.y, w: b.w, h: b.h, of: { w: b.of.w, h: b.of.h } } : null;
  return <PaintedArt className="pic" src={pic} imp={d} inkMap={d.inkMap} designId={d.design_id} alt={alt} style={style} hires={hires} hiresName={des?.file_name} crop={crop} swap={swap} />;
}

/**
 * The work order's neck label line (Private Label): which set, its content, ink and width, and how many of each size's
 * label to print (Oct 20, Nick: "each size gets its own neck label").
 */
function neckLine(cust: Partial<Customer>, g: Group, fins: { id: string; name: string }[]): string {
  if (!fins.some(isRelabel)) return "";
  const ns = setFor((cust as { neck_labels?: NeckLabelSet[] }).neck_labels, g.neckLabel);
  const n: Record<string, number> = {};
  for (const l of g.lines) for (const [z, q] of Object.entries(l.sizes || {})) if (+(q as number) > 0) n[z] = (n[z] || 0) + +(q as number);
  const counts = SIZES.filter((z) => n[z]).map((z) => `${z} ${n[z]}`).join(" · ");
  if (!ns) return `NECK LABELS: cut the maker's tag out and print their label. No label set picked: check the customer's Brand standards → Neck labels. ${counts}`;
  const missing = ns.mode === "per_size" ? SIZES.filter((z) => n[z] && !ns.files?.[z]) : ns.template ? [] : ["the design"];
  return [`NECK LABELS: cut the maker's tag out, print "${ns.name || "neck label"}"${ns.content ? ` (${ns.content})` : ""}${ns.ink ? ` in ${ns.ink}` : ""}${ns.widthIn ? `, ${ns.widthIn}" wide` : ""}.`,
    `Print: ${counts}`, missing.length ? `No art on file for: ${missing.join(", ")}` : "", ns.note || ""].filter(Boolean).join(" ");
}

// ───────────────────────────── work order ─────────────────────────────
type WoProps = DocData & { notes: string; shopNotes: { tag: string; body: string; by_name: string; created_at: string }[]; printed: string;
  /** an order whose order training is set to the simple work order (Cedar's store carts, All My Sons) */ simple?: boolean;
  /** a run's pre-production sample, by the run group's id: "1 pc · M 1" (set by WorkOrderDoc) */ sampleFirst?: Record<string, string>;
  /** its garments, by the run group's id: a boxed "Pre-production sample" on top of the run's garments */ sampleLines?: Record<string, Group["lines"]> };
/**
 * A pre-production sample of the run (GroupSample.follows) prints from the run's own pages: no pages of its own, a
 * SAMPLE FIRST tag on the run's page with its pieces (Nick, Nov 17 2026, #50122: "we're just running one first and then
 * sending it to them. And then the rest would just come, same artwork, same everything"). Every per-group list is kept
 * in step with the groups left.
 */
function sampleFolded(p: WoProps): WoProps {
  const keep = p.groups.map((g, i) => (g.sample?.kind === "pre" && g.sample.follows ? -1 : i)).filter((i) => i >= 0);
  if (keep.length === p.groups.length) return p;
  const first: Record<string, string> = {};
  const lines: Record<string, Group["lines"]> = {};
  for (const g of p.groups) if (g.sample?.kind === "pre" && g.sample.follows) { const n = samplePieces(g); first[g.sample.follows] = `${n} pc${n === 1 ? "" : "s"} · ${samplePiecesText(g)}${g.sample.stage && g.sample.stage !== "planned" ? ` · ${g.sample.stage}` : ""}`; lines[g.sample.follows] = [...(lines[g.sample.follows] || []), ...g.lines]; }
  // the run prints what's left once the sample's pieces come off the top (Nick, Nov 17: the sample boxed on top of the run)
  const top = offTheTop(p.groups);
  const less = (g: Group): Group => (g.lines.some((l) => top.has(l.id)) ? { ...g, lines: g.lines.map((l) => { const m = top.get(l.id); return m ? { ...l, sizes: Object.fromEntries(Object.entries(l.sizes || {}).map(([k, v]) => [k, Math.max(0, (+(v || 0)) - (m[k] || 0))])) as Group["lines"][number]["sizes"] } : l; }) } : g);
  const pick = <T,>(xs: T[] | undefined) => (xs ? keep.map((i) => xs[i]) : xs) as T[];
  return { ...p, groups: pick(p.groups).map(less), o: { ...p.o, groups: pick(p.o.groups).map(less) }, c: { ...p.c, groups: pick(p.c.groups) }, mockups: pick(p.mockups), byLine: p.byLine ? pick(p.byLine) : undefined, hexes: pick(p.hexes), maxes: pick(p.maxes), sampleFirst: first, sampleLines: lines };
}
/**
 * The work order. A program's simple orders (Nick, Nov 17 2026: "cart orders for Peter… All My Sons, those really simple
 * orders… should have its own work order where it's very simple… The normal work order should stay the same for all
 * their clients") get the cart work order: the whole job first, a card per group as on the order screen, no prices.
 * Every other order keeps the full work order. Which is which is set on the order training (Settings → Order training →
 * Work order: Simple), matched by the words in the job's name like every training, never a customer named in code.
 */
export function WorkOrderDoc(pIn: WoProps) {
  const p0 = sampleFolded(pIn);
  if (p0.simple) return <CartWorkOrder {...p0} />;
  const p = withSewing(p0), vp = versionPlan(p);
  return vp ? <VersionWorkOrder p={p} vp={vp} /> : <FullWorkOrder {...p0} />;
}
/** the order as the work order shows it: each embroidered print with the sew file it sews (its logo's when it has none
 *  of its own), each needle on the thread we really run, ghost lines left off */
function withSewing<T extends DocData>(p0: T): T {
  return { ...p0, groups: p0.groups.map((g) => ({ ...g, lines: printedLines(g.lines), imprints: (g.imprints || []).map((im) => withSewThreads(withLiveSew(withSewFile(im, im.design_id ? p0.designs[im.design_id] : null, g.lines || []), im.design_id ? p0.designs[im.design_id] : null))) })) };
}

/**
 * The work order by logo version (Nov 17 2026, Amanda on #40405: "an image on the top where it's just big enough to
 * read… the imprint card to the right… the threads and all that… maroon with white on one page, and then separate it
 * into left and right. And then on the next page, do another"). For an order whose every group is one print of the
 * same logo, run in two or more of its versions (white text on dark garments, black text on light ones): a page per
 * version, its picture and its card on top, its garments under it by the spot they're sewn on, wherever they sit in
 * the order's groups; then each version's close-up. Any other order keeps the full work order.
 */
type VGarment = { gi: number; l: Group["lines"][number]; spot: string };
type Version = { key: string; name: string; letter: string; d: Imprint; des: Design; gi: number; di: number; items: VGarment[] };
function versionPlan(p: DocData): Version[] | null {
  const gs = p.groups.filter((g) => g.lines.some((l) => lineQty(l) > 0));
  if (!gs.length || gs.some((g) => (g.imprints || []).length !== 1)) return null;
  const ids = new Set(gs.map((g) => g.imprints[0].design_id || ""));
  if (ids.size !== 1 || ids.has("")) return null;
  const des = p.designs[[...ids][0]];
  if (!des || gs.some((g) => { const d = g.imprints[0]; return !!(d.supplied || d.visualOnly || d.custSeps); })) return null;
  const k = (x: string) => (x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const by = new Map<string, Version>();
  p.groups.forEach((g, gi) => {
    const d0 = g.imprints?.[0];
    if (!d0) return;
    for (const l of g.lines) {
      if (lineQty(l) <= 0) continue;
      const cw = colorwayOnColor(d0, des, l.color || "")?.name || d0.colorway || "";
      let v = by.get(k(cw));
      if (!v) { v = { key: k(cw), name: cw, letter: cw ? cwLetter(des, { name: cw }) || "" : "", d: printOnColor(d0, des, l.color || ""), des, gi, di: 0, items: [] }; by.set(v.key, v); }
      v.items.push({ gi, l, spot: spotOf(d0, l) || d0.location || "" });
    }
  });
  if (by.size < 2) return null;
  const vs = [...by.values()];
  // in each version, its garments by spot, the spots in the order they first come
  for (const v of vs) { const order = [...new Set(v.items.map((x) => x.spot))]; v.items.sort((a, b) => order.indexOf(a.spot) - order.indexOf(b.spot)); }
  // the version with the most pieces first
  return vs.sort((a, b) => b.items.reduce((n, x) => n + lineQty(x.l), 0) - a.items.reduce((n, x) => n + lineQty(x.l), 0) || a.letter.localeCompare(b.letter));
}
function VersionWorkOrder({ p, vp }: { p: WoProps; vp: Version[] }) {
  const { o, cust, groups } = p;
  const who = [cust.company, cust.name && cust.name !== cust.company ? cust.name : "", o.po_number ? `PO ${o.po_number}` : ""].filter(Boolean) as string[];
  const footL = `#${o.number} ${o.nickname}${cust.company || cust.name ? ` · ${cust.company || cust.name}` : ""}`;
  const due = day(o.due_date, { weekday: "short", month: "short", day: "numeric" }).toUpperCase();
  const dueSub = [o.production_date ? `Print ${day(o.production_date, { weekday: "short", month: "short", day: "numeric" })}` : "", DELIVERY[o.delivery_method] || "Pickup"].filter(Boolean).join(" · ");
  const pcs = (xs: VGarment[]) => xs.reduce((a, x) => a + lineQty(x.l), 0);
  // the order's notes, once, under the last version's garments (a note that only repeats the ship method dropped)
  const shipM = (o.ship_method || "").trim().toLowerCase();
  const SHIP = /^\s*ship(ping)?\s*(via|method|by)?:?\s*/i;
  const notes = [
    (p.notes || "").split("\n").filter((ln) => !(shipM && SHIP.test(ln) && ln.toLowerCase().replace(SHIP, "").replace(/[.\s]+$/, "") === shipM)).join("\n").replace(/\n{3,}/g, "\n\n").trim(),
    o.delivery_method !== "pickup" && o.ship_to ? `${o.delivery_method === "ship" ? "Ship to" : "Deliver to"}: ${o.ship_to.split(/\s*\n+\s*/).filter(Boolean).join(", ")}${o.ship_method || isThirdParty(o) ? ` (${[o.ship_method, isThirdParty(o) ? thirdPartyLabel(o.third_party, true) : ""].filter(Boolean).join(", ")})` : ""}` : "",
  ].filter(Boolean).join("\n\n");
  const rules = p.cust.brand_print?.rules || [];
  const hasNotes = !!(notes || rules.length || p.shopNotes.length);
  const notesH = hasNotes ? 0.5 + notes.split("\n").reduce((n, ln) => n + Math.max(1, Math.ceil(ln.length / 105)), 0) * 0.19 + (rules.length ? 0.25 : 0) + p.shopNotes.length * 0.3 : 0;
  // each version's pages: the picture and card on the first, its garments by spot as many pages as they take
  const plans = vp.map((v, vi) => {
    const last = vi === vp.length - 1;
    return pageSplit(v.items, (x) => compactH(groups[x.gi], x.l), (x, prev) => (!prev || prev.spot !== x.spot ? 0.45 : 0), WO_ROOM - 1.15 - 2.35 - 0.45 - (last ? notesH : 0), WO_ROOM - 0.75 - 0.45 - (last ? notesH : 0));
  });
  const vBlocks = nameBlocks(groups), vPages = namePages(vBlocks), vRest = vBlocks.length ? noNames(groups) : [];
  const nV = plans.reduce((a, x) => a + x.length, 0), total = nV + Math.ceil(vp.length / 2) + vPages.length;
  const starts: number[] = [];
  plans.reduce((a, x, i) => { starts[i] = a; return a + x.length; }, 1);
  const cuPage = (vi: number) => nV + 1 + Math.floor(vi / 2);
  const qr = qrSvg(jobLink(o.number), 2).svg;
  const light = (l: Group["lines"][number]) => isLightColor(l.color, p.settings.wholesale);
  // which version goes on the dark garments and which on the light ones: the garments' own colors compared, darker
  // against lighter (a brown or a kelly green is dark next to white, but it's the light side next to black)
  const lum = (l: Group["lines"][number]) => { const h = ((lineHex(l) || "") || p.colorHexes?.[ckey(l.color)] || colorHex(l.color) || guessHex(l.color || "") || "#888888").replace("#", ""); const n = (i: number) => parseInt(h.slice(i, i + 2), 16) || 0; return h.length === 6 ? 0.299 * n(0) + 0.587 * n(2) + 0.114 * n(4) : 128; };
  const avg = vp.map((v) => { const q = pcs(v.items) || 1; return v.items.reduce((a, x) => a + lum(x.l) * lineQty(x.l), 0) / q; });
  const shadeOf = vp.map((_v, i) => (vp.length !== 2 ? "" : avg[i] < avg[1 - i] ? "Dark garments" : "Light garments"));
  const colorsOf = (v: Version) => [...new Set(v.items.map((y) => y.l.color))].join(", ");
  const cu = (v: Version, vi: number, half: boolean) => <CloseUp key={v.key} half={half} d={v.d} di={v.di} n={1} p={p} gi={v.gi} allLight={v.items.every((x) => light(x.l))} colors={colorsOf(v)} qty={pcs(v.items)} page={cuPage(vi)} total={total} footL={footL} variant={v.name ? { color: colorsOf(v), swap: {}, cw: v.name } : undefined} />;
  return (
    <>
      <WoFit />
      {vp.map((v, vi) => plans[vi].map((items, pi) => {
        const firstPage = pi === 0, d = v.d, sz = printSize(d, v.des), th = inkNames(d.inks);
        const spots = [...new Set(v.items.map((x) => x.spot))];
        const label = `${v.letter ? `${v.letter} · ` : ""}${v.name || "As printed"}`;
        const vLines = v.items.map((x) => x.l);
        const onWhat = shadeOf[vi];
        const last = vi === vp.length - 1 && pi === plans[vi].length - 1;
        // its garments by spot: a heading where a spot starts (again at the top of a continued page)
        const blocks: VGarment[][] = [];
        for (const x of items) { const b = blocks[blocks.length - 1]; if (b && b[0].spot === x.spot) b.push(x); else blocks.push([x]); }
        return (
          <section className="sheet wo1 wo-ver" key={`${v.key}:${pi}`}>
            <div className="wv-in">
              {firstPage ? <>
                <div className="w2-top">
                  <div className="w2-t">
                    <div className="lbl">Work order · #{o.number} · {label}{onWhat ? ` · ${onWhat.toLowerCase()}` : ""}</div>
                    <h1 className="disp">{o.nickname || "Untitled job"}</h1>
                    {who.length > 0 && <div className="w2-who"><b>{who[0]}</b>{who.slice(1).map((x) => <span key={x} className="nw"> · {x}</span>)}</div>}
                  </div>
                  <div className="w2-due"><span className="lbl">In hands</span><b className="disp">{due || "NOT SET"}</b>{dueSub && <small>{dueSub}</small>}</div>
                  <div className="codes"><div className="qr" dangerouslySetInnerHTML={{ __html: qr }} /><small>Scan: setup, notes, photos, time</small></div>
                </div>
                {(o.rush || o.priority || p.printavo || Object.keys(p.sampleFirst || {}).length > 0 || groups.some((_g, gi) => p.c.groups[gi]?.wholesale)) && <div className="flags">
                  {o.rush && <span className="flag rush">RUSH</span>}
                  {o.priority && <span className="flag prio">HIGH PRIORITY{o.priority_note ? ` · ${o.priority_note.toUpperCase()}` : ""}</span>}
                  {groups.some((_g, gi) => p.c.groups[gi]?.wholesale) && <span className="flag cs">CUSTOMER SUPPLIED GOODS</span>}
                  {Object.keys(p.sampleFirst || {}).length > 0 && <span className="flag cs">PRE-PRODUCTION SAMPLE</span>}
                  {p.printavo && <span className="flag pv">RUN FROM PRINTAVO</span>}
                </div>}
                {/* the logo big enough to read, its card beside it */}
                <div className="wv-hero">
                  <div className="wv-art"><PrintThumb d={v.des} url={printArtUrl(p.designUrls, v.des.id, d)} colorwayArt={hasColorwayArt(p.designUrls, v.des.id, d)} print={d} lines={vLines} /><span>{onWhat || "On its garments"} · as sewn{sz.label ? `, ${sz.label}` : ""}</span></div>
                  <div className="wo-pc">
                    <div className="h"><b className="disp">{label.toUpperCase()}</b><span>{pcs(v.items)} pcs · close-up p. {cuPage(vi)}</span></div>
                    <div className="kv">
                      <i>Logo</i><span><b>D-{v.des.number} {v.des.name}</b></span>
                      {onWhat && <><i>Goes on</i><span><b>{onWhat}</b></span></>}
                      <i>Method</i><span>{methodLabel(d)} · <b>{colorsLabel(d)}</b></span>
                      {d.emb?.file?.name && <><i>Sew file</i><span><b>{d.emb.file.name}</b></span></>}
                      {th.length > 0 && <><i>{inkWord(d.method, th.length)}</i><span className="wv-th">{th.map((t) => <span key={t}><Swatch c={colorHex(t) || "#ccc"} /><b>{d.method === "embroidery" ? threadShort(t) : t}</b></span>)}</span></>}
                      <i>Size</i><span>{sz.label ? <b>{sz.label}</b> : "—"} · {dropLabel(d).toLowerCase()}</span>
                      {d.stitches ? <><i>Stitches</i><span>{d.stitches.toLocaleString()}</span></> : null}
                      <i>Spots</i><span className="wv-th">{spots.map((s) => <span key={s}><b>{s || "Print"}</b> {pcs(v.items.filter((x) => x.spot === s))} pcs</span>)}</span>
                      {d.emb?.backing && <><i>Backing</i><span>{d.emb.backing}</span></>}
                    </div>
                    {(d.confirm?.size || d.confirm?.ink) && <div className="warn">CONFIRM {[d.confirm.size && "SIZE", d.confirm.ink && (d.method === "embroidery" ? "THREAD" : "INK")].filter(Boolean).join(" & ")} BEFORE {d.method === "embroidery" ? "SEWING" : "PRINTING"}</div>}
                  </div>
                </div>
              </> : <div className="p2h"><div className="t disp">{o.nickname} · #{o.number}</div><div className="r">{label} · continued</div></div>}
              {blocks.map((b, bi) => {
                const all = v.items.filter((x) => x.spot === b[0].spot);
                const cont = bi === 0 && !firstPage && plans[vi][pi - 1]?.some((x) => x.spot === b[0].spot);
                return <Fragment key={b[0].l.id}>
                  <div className="wv-loc"><b className="disp">{b[0].spot || "Print"}</b><span>{pcs(all)} pcs · {all.length} garment{all.length === 1 ? "" : "s"}{cont ? " · continued" : ""}</span></div>
                  <div className="wo-cg wv-g">{b.map((x) => <CompactLine key={x.l.id} l={x.l} colorHexes={p.colorHexes} />)}</div>
                </Fragment>;
              })}
              <div className="cnt2-by"><span>Counted in by <i /></span><span>Final count by <i /></span></div>
              {last && hasNotes && <>
                <h2>Notes</h2>
                <div className="notes">{notes}
                  {rules.length > 0 && <div className="sn"><b>BRAND RULES: </b>{rules.join(" · ")}</div>}
                  {p.shopNotes.map((n, i) => <div className="sn" key={i}>{n.tag ? <b>{n.tag.toUpperCase()}: </b> : null}{n.body} <small>({n.by_name}, {new Date(n.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" })})</small></div>)}
                </div>
              </>}
            </div>
            <div className="foot"><span>{footL}</span><span>Page {starts[vi] + pi} of {total}{firstPage && vi === 0 ? ` · printed ${p.printed}` : ""}</span></div>
          </section>
        );
      }))}
      {/* each version's close-up, two a page */}
      {vp.map((v, vi) => (vi % 2 ? null : vp[vi + 1]
        ? <section key={"cu" + vi} className="sheet cu-pair">{cu(v, vi, true)}{cu(vp[vi + 1], vi, true)}<div className="foot"><span>{footL}</span><span>Page {cuPage(vi)} of {total}</span></div></section>
        : <div key={"cu" + vi} style={{ display: "contents" }}>{cu(v, vi, false)}</div>))}
      {vPages.map((blocks, i) => (
        <section className="sheet wo1 wo-names" key={"names" + i}>
          <div className="p2h"><div className="t disp">{o.nickname} · #{o.number}</div><div className="r">Name sheet{vPages.length > 1 ? ` ${i + 1} of ${vPages.length}` : ""}</div></div>
          <h2>Personalization: {vBlocks.reduce((a, b) => a + b.rows.reduce((c, r) => c + r.qty, 0), 0)} names</h2>
          <NameSheet cols={blocks} rest={i === vPages.length - 1 ? vRest : []} check />
          <div className="foot"><span>{footL}</span><span>Page {total - vPages.length + i + 1} of {total}</span></div>
        </section>
      ))}
    </>
  );
}
function CartWorkOrder(p0: WoProps) {
  // each embroidered print with the sew file it sews, its logo's when it has none of its own (lib/brands.ts withSewFile),
  // each needle on the thread we really run as the logo has it now (withLiveSew)
  // ghost prints aren't printed: never on the work order (GLine.ghost)
  const p = { ...p0, groups: p0.groups.map((g) => ({ ...g, lines: printedLines(g.lines), imprints: (g.imprints || []).map((im) => withSewThreads(withLiveSew(withSewFile(im, im.design_id ? p0.designs[im.design_id] : null, g.lines || []), im.design_id ? p0.designs[im.design_id] : null))) })) };
  const { o, cust, groups, c } = p;
  // the work order is the order screen without prices (Nov 17 2026, Amanda: "make it look more like this order entry
  // screen, but… without the pricing"): the whole job first, every group as a card (its number and name, its picture,
  // its prints, its garments under their colorways and spots, a box to write each count in), as many pages as it takes
  // and never a group cut in half unless it's longer than a page; then each group's mockups big and its close-ups
  const plans = groups.map((g, gi) => {
    // grouped by colorway (Nov 10, Amanda: "group the garments on the work order… group A and then list the garments,
    // and group B…"), and inside a colorway by the spot it sews (a location change, lib/spotChange.ts), A first
    const v0 = byVersion(g, g.lines.filter((l) => lineQty(l) > 0 || g.lines.length === 1), p.designs);
    const vk = (l: Group["lines"][number]) => cwLetters(g, l, p.designs).join(" "), sk = (l: Group["lines"][number]) => spotHead(g, l)?.key || "";
    const lines = v0.map((l, i) => ({ l, i })).sort((a, b) => vk(a.l).localeCompare(vk(b.l)) || sk(a.l).localeCompare(sk(b.l)) || a.i - b.i).map((x) => x.l);
    const gc = c.groups[gi];
    const compact = compactLines(lines, lines.reduce((a, l) => a + lineQty(l), 0));
    // only the customer's own transfers (Oct 27, Nick): one placement page, no press sheets
    const allSup = g.imprints.length > 0 && g.imprints.every((d) => d.supplied);
    // a logo mockup (our logo on the shirt color) is the same picture as the close-ups: no page of its own (Oct 30, Nick)
    const logoMk = g.mockupKind === "logo" && !allSup;
    const mk = logoMk ? [] : (p.mockups[gi] || []).slice(0, allSup ? 1 : 8);
    // …but it still shows on the group's card (Oct 30, #40284)
    const firstMk = logoMk ? (p.mockups[gi] || []).slice(0, 1) : mk;
    const colorList = [...new Set(lines.filter((l) => l.color).map((l) => inkKeyOf(l)))] as string[];
    const vars = g.imprints.map((d) => variantsOf(d, colorList));
    // the customer's own separations (Nov 12, Nick, #40382): no press sheets, their mockup big
    const theirSeps = !allSup && g.imprints.length > 0 && g.imprints.every((d) => d.custSeps || d.supplied);
    const printPages = allSup || theirSeps ? 0 : Math.ceil(sheetsOf(g, p.designs).length / 2);
    // the group's own notes on its card: what it is, its finishing, its neck labels
    const gnotes = [g.description?.trim() || "", gc?.finishing.length ? `Finishing: ${gc.finishing.map((f) => f.name).join(", ")}` : "", neckLine(cust, g, gc?.finishing || [])].filter(Boolean);
    return { lines, mk, firstMk, vars, allSup, theirSeps, compact, gnotes, n: mk.length + printPages };
  });
  // the order's notes, once, at the end of the job pages: its notes, where it goes, the shop's notes and brand rules
  // (the ship-to on one line, and a note that only repeats the ship method dropped: Oct 31, #40336)
  const shipM = (o.ship_method || "").trim().toLowerCase();
  const notes0 = p.notes ? p.notes.split("\n").filter((ln) => !(shipM && /^\s*ship(ping)?\s*(via|method|by)?:?\s*/i.test(ln) && ln.toLowerCase().replace(/^\s*ship(ping)?\s*(via|method|by)?:?\s*/, "").replace(/[.\s]+$/, "") === shipM)).join("\n").replace(/\n{3,}/g, "\n\n").trim() : "";
  const noteParts = [
    notes0,
    o.delivery_method !== "pickup" && o.ship_to ? `${o.delivery_method === "ship" ? "Ship to" : "Deliver to"}: ${o.ship_to.split(/\s*\n+\s*/).filter(Boolean).join(", ")}${o.ship_method || isThirdParty(o) ? ` (${[o.ship_method, isThirdParty(o) ? thirdPartyLabel(o.third_party, true) : ""].filter(Boolean).join(", ")})` : ""}` : "",
  ].filter(Boolean);
  const rules = p.cust.brand_print?.rules || [];
  const noteText = noteParts.join("\n\n");
  const vis = noteText.split("\n").reduce((n, ln) => n + Math.max(1, Math.ceil(ln.length / 105)), 0);

  // ── the job pages: each group's card measured (inches, on the safe side) and packed onto letter pages ──
  const ROOM1 = 8.05, ROOM = 9.0, GAP = 0.14, CONT = 0.42;
  const est = groups.map((g, gi) => {
    const x = plans[gi];
    const allLight = !g.lines.some((l) => lineQty(l) > 0 && !isLightColor(l.color, p.settings.wholesale));
    const card = (d: Imprint) => {
      const inks = inkNames(d.inks).length, ways = Object.keys(d.colorwayBy || {}).length ? new Set(Object.values(d.colorwayBy || {})).size + 1 : 0;
      const rows = 2 + (inks > 2 ? Math.ceil(inks / 2) : inks) + ways * 2 + Object.keys(liveInkBy(d, g.lines) || {}).length + (screensOf(d, allLight) || d.stitches ? 1 : 0);
      return 0.36 + rows * 0.19 + (d.method === "embroidery" && !d.digitized && !d.emb?.file ? 0.18 : 0) + (d.confirm?.size || d.confirm?.ink ? 0.18 : 0);
    };
    const prints = g.imprints.length > 4 ? 0.3 + Math.ceil(g.imprints.length / 2) * 0.2 : g.imprints.reduce((a, d) => a + card(d) + 0.08, 0.05);
    const head = 0.5 + Math.max(x.firstMk.length > 1 ? 2.0 : 1.75, prints) + x.gnotes.reduce((a, t) => a + 0.08 + Math.ceil(t.length / 115) * 0.19, 0) + 0.2
      // the names & numbers and personalization lists under the group (components/RosterTable.tsx): a row each, header and footer
      + ((n) => (n ? 0.5 + n * 0.21 : 0))(rosterRows(g.imprints).length) + ((n) => (n ? 0.5 + n * 0.21 : 0))(x.lines.filter((l) => lineQty(l) > 0).reduce((a, l) => a + persOf(l).length, 0));
    const sizes = SIZES.filter((z) => x.lines.some((l) => l.sizes?.[z]));
    const stacked = sizes.length > 5;
    const rows = x.lines.map((l, i) => {
      const prev = i ? x.lines[i - 1] : null;
      const v = versionHead(g, l, p.designs), pv = prev ? versionHead(g, prev, p.designs) : null;
      const s = spotHead(g, l), ps = prev ? spotHead(g, prev) : null;
      const vNew = !!v && (!pv || pv.key !== v.key), sNew = !!s && (vNew || !ps || ps.key !== s.key);
      const extra = (vNew ? 0.28 : 0) + (sNew ? 0.24 : 0) + (prev && (vNew || sNew) ? 0.22 : 0);
      if (x.compact) return extra + 0.12;
      const subs = (l.garment ? 1 : 0) + (l.note?.trim() ? 1 : 0) + (l.extras || l.shopUse ? 1 : 0) + (persOf(l).length ? 1 : 0);
      return extra + (stacked ? 0.52 : 0.34) + Math.max(0, subs - 1) * 0.15;
    });
    return { head, rows, tbl: x.compact ? 0.2 : 0.27, allLight, sizes, stacked };
  });
  type Chunk = { gi: number; from: number; to: number; head: boolean };
  const jobPages: { chunks: Chunk[]; notes?: boolean }[] = [{ chunks: [] }];
  let left = ROOM1;
  const newPage = () => { jobPages.push({ chunks: [] }); left = ROOM; };
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  groups.forEach((_g, gi) => {
    const x = est[gi];
    const all = x.head + x.tbl + sum(x.rows);
    // a group that doesn't fit what's left starts a page of its own (never cut in half unless it's longer than a page)
    if (all > left && jobPages[jobPages.length - 1].chunks.length && (all <= ROOM || left < x.head + x.tbl + sum(x.rows.slice(0, 3)))) newPage();
    let i = 0, head = true;
    for (;;) {
      let use = (head ? x.head : CONT) + x.tbl, j = i;
      while (j < x.rows.length && use + x.rows[j] <= left) use += x.rows[j++];
      if (j === i && i < x.rows.length) {
        if (jobPages[jobPages.length - 1].chunks.length) { newPage(); continue; }
        use += x.rows[j++];
      }
      jobPages[jobPages.length - 1].chunks.push({ gi, from: i, to: j, head });
      left -= use + GAP; i = j; head = false;
      if (i >= x.rows.length) break;
      newPage();
    }
  });
  const notesH = 0.55 + (noteText ? 0.5 + vis * 0.2 : 0) + (rules.length ? 0.25 : 0) + p.shopNotes.length * 0.3;
  if (notesH > left && jobPages[jobPages.length - 1].chunks.length) newPage();
  jobPages[jobPages.length - 1].notes = true;
  const J = jobPages.length;
  const pageOf = groups.map((_g, gi) => jobPages.findIndex((pg) => pg.chunks.some((ch) => ch.gi === gi && ch.head)) + 1);
  const total = J + plans.reduce((a, x) => a + x.n, 0);
  const starts: number[] = [];
  plans.reduce((a, x, i) => { starts[i] = a; return a + x.n; }, J + 1);
  const who = [cust.company, cust.name && cust.name !== cust.company ? cust.name : "", o.po_number ? `PO ${o.po_number}` : ""].filter(Boolean) as string[];
  const footL = `#${o.number} ${o.nickname}${cust.company || cust.name ? ` · ${cust.company || cust.name}` : ""}`;
  const due = day(o.due_date, { weekday: "short", month: "short", day: "numeric" }).toUpperCase();
  const dueSub = [o.production_date ? `Print ${day(o.production_date, { weekday: "short", month: "short", day: "numeric" })}` : "", DELIVERY[o.delivery_method] || "Pickup"].filter(Boolean).join(" · ");
  // the job's QR at the top, and each group's own on its card (Nick, Nov 16 2026, #40382's five groups: "each work order
  // page should have its own QR code for each group"): the phone's press timer opens on that group
  const jobQr = qrSvg(jobLink(o.number), 2).svg;
  const qrs = groups.map((_, gi) => (groups.length > 1 ? qrSvg(`${jobLink(o.number)}?g=${gi + 1}`, 2).svg : ""));
  // pieces by how they're made, across the job ("Heat press · 9 pcs", "Embroidery · 4 pcs")
  const byMethod = new Map<string, number>();
  groups.forEach((g, gi) => { for (const m of new Set(g.imprints.map((d) => methodLabel(d)))) byMethod.set(m, (byMethod.get(m) || 0) + (c.groups[gi]?.allQty || 0)); });
  const allPcs = groups.reduce((a, _g, gi) => a + (c.groups[gi]?.allQty || 0), 0);
  const top = (sub: string) => <div className="p2h"><div className="t disp">{o.nickname} · #{o.number}</div><div className="r">{sub}</div></div>;

  // the close-up page each print's card points at
  const gx = groups.map((g, gi) => {
    const { mk, allSup, theirSeps } = plans[gi];
    const pgMk = starts[gi], pgPrint = pgMk + mk.length;
    const sheets = sheetsOf(g, p.designs);
    const printPg: number[] = [];
    sheets.forEach((sh, k) => { if (printPg[sh.di] == null) printPg[sh.di] = pgPrint + Math.floor(k / 2); });
    if (allSup || theirSeps) g.imprints.forEach((_d, di) => { printPg[di] = mk.length ? pgMk : pageOf[gi]; });
    return { pgMk, pgPrint, sheets, printPg };
  });

  // one group's card (or the rest of its garments, continued)
  const card = (ch: Chunk) => {
    const { gi, from, to, head } = ch;
    const g = groups[gi], gc = c.groups[gi], x = plans[gi], e = est[gi], { pgMk, sheets, printPg } = gx[gi];
    const { lines, firstMk, mk, compact, gnotes } = x;
    const ls = lines.slice(from, to);
    const sizes = e.sizes, allLight = e.allLight, hex = p.hexes[gi] || "#9aa1ab";
    const colorList = [...new Set(lines.map((l) => l.color).filter(Boolean))] as string[];
    const mkColor = (i: number) => (mk.length === colorList.length ? colorList[i] : "");
    const sup = g.imprints.find((d) => d.supplied)?.supplied || null;
    const where = g.imprints.map((d) => d.supplied?.where || "").find(Boolean) || "";
    const tags = [...new Set(g.imprints.map((d) => methodShort(d)))];
    // the headings in a run of garments: a colorway's letter and what it sews / prints in, the spot it sews on, and a
    // "Colorway split" / "Location change" line between them (as in the preview Amanda OK'd, Nov 17)
    const heads = (l: Group["lines"][number], li: number) => {
      const prev = li ? ls[li - 1] : null;
      const v = versionHead(g, l, p.designs), pv = prev ? versionHead(g, prev, p.designs) : null;
      const s = spotHead(g, l), ps = prev ? spotHead(g, prev) : null;
      const vNew = !!v && (!pv || pv.key !== v.key), sNew = !!s && (vNew || !ps || ps.key !== s.key);
      return { v, s, vNew, sNew, split: prev && vNew ? "Colorway split" : prev && sNew ? "Location change" : "" };
    };
    const span = sizes.length + 3;
    return (
      <div className={"wj-g" + (head ? "" : " cont")} key={`${gi}:${from}`}>
        <div className="wj-h">
          <span className="wj-n">{gi + 1}</span>
          <b className="wj-t disp">{g.name || [...new Set(lines.map((l) => l.garment || l.style).filter(Boolean))].slice(0, 2).join(" · ") || `Group ${gi + 1}`}{head ? "" : " · continued"}</b>
          {tags.map((t) => <span key={t} className={"wj-tag " + t.toLowerCase().replace(/[^a-z]/g, "")}>{t}</span>)}
          {head && gc?.wholesale && <span className="wj-tag cs">Customer supplied goods</span>}
          {head && sup && <span className="wj-tag cs">Their transfers</span>}
          <b className="wj-pcs">{gc?.allQty || 0} pcs</b>
        </div>
        {head && <div className={"wj-b" + (qrs[gi] ? " q" : "")}>
          <div className="wj-pic">
            {firstMk.length ? <div className={"wj-mks n" + Math.min(4, firstMk.length)}>{firstMk.slice(0, 4).map((u, i) => (
              <div key={u}><img src={u} alt="Mockup" />
                <span>{sup && !(g.mockupThumbs || []).length ? <>{where || "Placement"}{mk.length ? ` · p. ${pgMk + i}` : ""}</> : <>{mkColor(i) || (firstMk.length === 1 ? colorList.slice(0, 2).join(", ") : "")}{mk.length ? ` · big p. ${pgMk + i}` : ""}</>}</span>
              </div>))}</div>
              : (() => {
                // no mockup: each print's logo on the garment, never a blank box (Nick, Nov 17 2026, #40390)
                const logos = g.imprints.filter((d) => d.design_id && p.designs[d.design_id]).slice(0, 2);
                return logos.length ? <div className="wj-mks n1">{logos.map((d) => {
                  const des = p.designs[d.design_id!];
                  return <div key={d.id || d.location} className="lg wo-lg"><PrintThumb d={des} url={printArtUrl(p.designUrls, des.id, d)} colorwayArt={hasColorwayArt(p.designUrls, des.id, d)} print={d} lines={lines} /><span>{spotsLabel(d, lines) || d.location} · logo only</span></div>;
                })}</div> : <div className="wj-none" style={{ background: hex }}>No mockup yet</div>;
              })()}
          </div>
          <div className="wj-prints">
            {g.imprints.length === 0 && <div className="wo-none">No prints on this group.</div>}
            {g.imprints.length > 4
              ? <div className="wo-plist">{g.imprints.map((d, di) => <span key={d.id}><b>{sideOf(d, g.imprints)}</b> {colorsLabel(d)}{inkNames(d.inks).length ? ` · ${inkNames(d.inks).join(", ")}` : ""} <i>p. {printPg[di]}</i></span>)}</div>
              : g.imprints.map((d, di) => <PrintCard key={d.id} d={d} des={d.design_id ? p.designs[d.design_id] : null} all={g.imprints} allLight={allLight} page={printPg[di]} lines={g.lines} grp={g}
                  ways={sheets.filter((sh) => sh.di === di && sh.variant?.cw).map((sh) => ({ name: sh.variant!.cw!, on: sh.variant!.color, qty: sh.qty || 0, file: sh.d.emb?.file?.name || "", threads: inkNames(sh.d.inks) }))} />)}
          </div>
          {qrs[gi] && <div className="wj-qr"><div className="qr" dangerouslySetInnerHTML={{ __html: qrs[gi] }} /><small>Group {gi + 1}</small></div>}
        </div>}
        {head && gnotes.map((t) => <div key={t} className="wj-gn">{t}</div>)}
        {head && <RosterTable imprints={g.imprints} className="wo-rost" />}
        {head && <PersTable lines={g.lines.filter((l) => lineQty(l) > 0)} className="wo-rost" />}
        {compact
          ? <div className="wo-cg">{ls.map((l, li) => {
              const h = heads(l, li);
              return <Fragment key={l.id}>
                {h.split && <div className="wj-split">{h.split}</div>}
                {h.v && h.vNew && <div className="wo-cg-h"><span className="w2-cw">{h.v.key}</span> {h.v.desc}</div>}
                {h.s && h.sNew && <div className="wj-spot cg"><span>{h.s.key}</span>{h.s.label}</div>}
                <CompactLine l={l} colorHexes={p.colorHexes} />
              </Fragment>;
            })}</div>
          : <table className={"cnt2 wj-tb" + (e.stacked ? "" : " inl")}>
              <thead><tr><th>Garment</th>{sizes.map((z) => <th key={z} className="sz">{sizeLabel(z)}</th>)}<th className="sz tot">Total</th><th className="sz fin">Final</th></tr></thead>
              {ls[0] === lines[0] && (p.sampleLines?.[g.id] || []).length > 0 && <tbody className="wo-smp">
                <tr className="wo-smp-h"><td colSpan={span}><b>Pre-production sample</b> print first, send for their OK, then the run</td></tr>
                {p.sampleLines![g.id].map((l) => <LineRow key={l.id} l={l} sizes={sizes} hex={hex} single={false} colorHexes={p.colorHexes} />)}
              </tbody>}
              <tbody>{ls.map((l, li) => {
                const h = heads(l, li);
                return <Fragment key={l.id}>
                  {h.split && <tr className="wj-split"><td colSpan={span}><span>{h.split}</span></td></tr>}
                  {h.v && h.vNew && <tr className="w2-cwh"><td colSpan={span}><span className="w2-cw">{h.v.key}</span> {h.v.desc}</td></tr>}
                  {h.s && h.sNew && <tr className="wj-spot"><td colSpan={span}><span>{h.s.key}</span>{h.s.label}</td></tr>}
                  <LineRow l={l} sizes={sizes} hex={hex} single={lines.length === 1} colorHexes={p.colorHexes} />
                </Fragment>;
              })}</tbody>
            </table>}
        {to < lines.length && <div className="wj-more">{lines.length - to} more garment{lines.length - to === 1 ? "" : "s"} on the next page</div>}
      </div>
    );
  };

  return (
    <>
      <WoFit />
      {/* 1. the job: every group, as on the order screen, without prices */}
      {jobPages.map((pg, pi) => (
        <section className="sheet wo1 wo-job" key={"job" + pi}>
          <div className="wj-in">
            {pi === 0 ? <>
              <div className="w2-top">
                <div className="w2-t">
                  <div className="lbl">Work order · #{o.number} · {allPcs} pieces{groups.length > 1 ? ` · ${groups.length} groups` : ""}</div>
                  <h1 className="disp">{o.nickname || "Untitled job"}</h1>
                  {who.length > 0 && <div className="w2-who"><b>{who[0]}</b>{who.slice(1).map((x) => <span key={x} className="nw"> · {x}</span>)}</div>}
                </div>
                <div className="w2-due"><span className="lbl">In hands</span><b className="disp">{due || "NOT SET"}</b>{dueSub && <small>{dueSub}</small>}</div>
                <div className="codes"><div className="qr" dangerouslySetInnerHTML={{ __html: jobQr }} /><small>Scan: setup, notes, photos, time</small></div>
              </div>
              <div className="flags wj-flags">
                {o.rush && <span className="flag rush">RUSH</span>}
                {o.priority && <span className="flag prio">HIGH PRIORITY{o.priority_note ? ` · ${o.priority_note.toUpperCase()}` : ""}</span>}
                {[...byMethod].map(([m, q]) => <span key={m} className="wj-tag big">{m} · {q} pcs</span>)}
                {groups.some((_g, gi) => c.groups[gi]?.wholesale) && <span className="flag cs">CUSTOMER SUPPLIED GOODS</span>}
                {Object.keys(p.sampleFirst || {}).length > 0 && <span className="flag cs">PRE-PRODUCTION SAMPLE</span>}
                {groups.some((g) => g.imprints.some((d) => d.supplied)) && <span className="flag cs">CUSTOMER SUPPLIED TRANSFERS</span>}
                {p.printavo && <span className="flag pv">RUN FROM PRINTAVO</span>}
              </div>
            </> : top(`Work order · page ${pi + 1} of ${J}`)}
            {pg.chunks.map(card)}
            {pg.notes && <>
              <div className="cnt2-by wj-by"><span>Counted in by <i /></span><span>Final count by <i /></span></div>
              <h2>Notes</h2>
              <div className="notes">
                {noteText || (!rules.length && !p.shopNotes.length ? <span className="faint">No notes.</span> : null)}
                {rules.length > 0 && <div className="sn"><b>BRAND RULES: </b>{rules.join(" · ")}</div>}
                {p.shopNotes.map((n, i) => <div className="sn" key={i}>{n.tag ? <b>{n.tag.toUpperCase()}: </b> : null}{n.body} <small>({n.by_name}, {new Date(n.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" })})</small></div>)}
              </div>
            </>}
          </div>
          <div className="foot"><span>{footL}</span><span>Page {pi + 1} of {total}{pi === J - 1 && total > J ? " · mockups and close-ups follow" : ""}{pi === 0 ? ` · printed ${p.printed}` : ""}</span></div>
        </section>
      ))}
      {groups.map((g, gi) => {
        const gc = c.groups[gi];
        const { lines, mk, vars, allSup, theirSeps } = plans[gi];
        const { pgMk, pgPrint, sheets, printPg } = gx[gi];
        const allLight = est[gi].allLight;
        const colorList = [...new Set(lines.map((l) => l.color).filter(Boolean))] as string[];
        const colors = colorList.join(", ");
        const hex = p.hexes[gi] || "#9aa1ab";
        const mkColor = (i: number) => (mk.length === colorList.length ? colorList[i] : "");
        const mkHex = (i: number) => (mkColor(i) && colorHex(mkColor(i))) || hex;
        const where = g.imprints.map((d) => d.supplied?.where || "").find(Boolean) || "";
        const gname = groups.length > 1 ? `Group ${gi + 1}${g.name ? ` · ${g.name}` : ""} · ` : "";
        return (
          <div key={g.id}>
            {/* 2. each mockup big, its prints blown up under it */}
            {mk.map((u, i) => {
              const col = mkColor(i), bg = col ? colorBg(lines, col, p.colorHexes) || mkHex(i) : mkHex(i);
              const qty = col ? lines.filter((l) => l.color === col).reduce((a, l) => a + lineQty(l), 0) : gc?.allQty || 0;
              return (
                <section className="sheet wo1" key={"mk" + i}>
                  {top(gname + [col || colors, `${qty} pcs`, mk.length > 1 ? `mockup ${i + 1} of ${mk.length}` : ""].filter(Boolean).join(" · "))}
                  <div className="wo-big"><img src={u} alt="Mockup" /></div>
                  {allSup && <>
                    <div className="wo-place"><b className="disp">{where || "Placement as shown"}</b><span>Customer supplied transfers{[g.imprints[0].supplied?.by, g.imprints[0].supplied?.ref ? `order ${g.imprints[0].supplied.ref}` : ""].filter(Boolean).length ? ` · ${[g.imprints[0].supplied?.by, g.imprints[0].supplied?.ref ? `order ${g.imprints[0].supplied.ref}` : ""].filter(Boolean).join(" · ")}` : ""} · press them where they are in this picture</span></div>
                    <div className="specs wo-place-f">{["Press temp", "Time", "Pressure", "Peel"].map((k) => <div className="sp" key={k}><div className="lbl">{k}</div><div className="v fill" /></div>)}</div>
                  </>}
                  {g.imprints.length > 0 && !allSup && (
                    <div className={"wo-cubes n" + Math.min(3, g.imprints.length) + (theirSeps ? " wo-cs" : "")}>
                      {g.imprints.map((d0, di) => {
                        const des = d0.design_id ? p.designs[d0.design_id] : null;
                        // on this mockup's garment color: a colorway change runs that colorway (its own picture), else the print
                        const dc = col ? printOnColor(d0, des, col) : d0, d = dc;
                        const pic = des ? printArtUrl(p.designUrls, des.id, d) : "", sz = printSize(d, des);
                        const v = col && dc === d0 ? vars[di].find((x) => ckey(x.color) === ckey(col)) : undefined;
                        return (
                          <div className="wo-cube" key={d.id}>
                            {!theirSeps && <div className={"a" + (isDark(bg) ? " dark" : "")} style={{ background: bg }}>
                              {pic ? <PaintedArt src={pic} imp={d} inkMap={d.inkMap} designId={d.design_id} swap={v?.swap} alt={des ? `D-${des.number}` : ""} /> : <span className="none">No art yet</span>}
                            </div>}
                            <div className="s"><b className="disp">{sideOf(d, g.imprints)}</b> {d.visualOnly ? "· run it like last time" : `· ${[d.colorway && des ? `${cwLetter(des, { name: d.colorway }) || ""} ${d.colorway}`.trim() : "", sz.label, inkNames(d.inks).map((k) => swapInk(k, v?.swap)).join(", ")].filter(Boolean).join(" · ")}`}{v ? <span className="wo-cc">{changeWord(d.method)}</span> : dc !== d0 ? <span className="wo-cc">Colorway</span> : null}</div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {i === 0 && g.imprints.length > 4 && <div className="wo-cards">{g.imprints.map((d, di) => <PrintCard key={d.id} d={d} des={d.design_id ? p.designs[d.design_id] : null} all={g.imprints} allLight={allLight} page={printPg[di]} lines={g.lines} grp={g} />)}</div>}
                  <div className="foot"><span>{footL}</span><span>Page {pgMk + i} of {total}</span></div>
                </section>
              );
            })}
            {/* 3. each print's press sheet */}
            {!allSup && !theirSeps && sheets.map((sh, k) => (k % 2 ? null : sheets[k + 1]
              ? (
                <section key={sh.d.id + k} className="sheet cu-pair">
                  {[sh, sheets[k + 1]].map((x, j) => <CloseUp key={x.d.id + (k + j)} half d={x.d} di={x.di} n={g.imprints.length} p={p} gi={gi} allLight={allLight} colors={x.variant ? x.variant.color : colors} qty={x.qty ?? (gc?.allQty || 0)} page={pgPrint + Math.floor(k / 2)} total={total} footL={footL} variant={x.variant} />)}
                  <div className="foot"><span>{footL}</span><span>Page {pgPrint + Math.floor(k / 2)} of {total}</span></div>
                </section>
              )
              : <div key={sh.d.id + k} style={{ display: "contents" }}><CloseUp d={sh.d} di={sh.di} n={g.imprints.length} p={p} gi={gi} allLight={allLight} colors={sh.variant ? sh.variant.color : colors} qty={sh.qty ?? (gc?.allQty || 0)} page={pgPrint + Math.floor(k / 2)} total={total} footL={footL} variant={sh.variant} /></div>))}
          </div>
        );
      })}
    </>
  );
}

/** a garment's spot heading on the work order when an embroidery print sews at more than one spot (a location change,
 *  lib/spotChange.ts): its letter (A the print's own spot, B…) and the spot, or null when no print moves */
function spotHead(g: Group, l: Group["lines"][number]): { key: string; label: string } | null {
  const ps = g.imprints.filter((d) => hasSpotChange(d, g.lines));
  if (!ps.length) return null;
  const xs = ps.map((d) => { const all = spotsOf(d, g.lines), s = spotOf(d, l); return { d, s, letter: String.fromCharCode(65 + Math.max(0, all.indexOf(s))) }; });
  return { key: xs.map((x) => x.letter).join(""), label: xs.map((x) => `${ps.length > 1 ? `${sideOf(x.d, g.imprints)}: ` : ""}${x.s}`).join(" · ") };
}

function FullWorkOrder(p0: WoProps) {
  // how many garments fit on each group's first page (a garment with its names under it takes more room)
  const fullFirst = new Map<number, number>();
  // each embroidered print with the sew file it sews, its logo's when it has none of its own (lib/brands.ts withSewFile),
  // each needle on the thread we really run as the logo has it now (withLiveSew)
  // ghost prints aren't printed: never on the work order (GLine.ghost)
  const p = { ...p0, groups: p0.groups.map((g) => ({ ...g, lines: printedLines(g.lines), imprints: (g.imprints || []).map((im) => withSewThreads(withLiveSew(withSewFile(im, im.design_id ? p0.designs[im.design_id] : null, g.lines || []), im.design_id ? p0.designs[im.design_id] : null))) })) };
  const { o, cust, groups, c } = p;
  // each group's pages (Oct 26, Nick: "the mock-ups aren't nearly big enough, and the little print cubes are too big… the
  // first page… small versions… then a larger mock-up and its printing underneath"; "make it fill the space… variable";
  // "4 items… is probably the max… more than that, create a second page"):
  //   1. the job: header, the mockups filling whatever room is left, the prints as a strip, up to 4 garments' counts, notes
  //   2. more garments' counts (8 a page) when there are over 4
  //   3. each mockup big, with its prints blown up under it (the full notes on the first when they're long)
  //   4. each print's press sheet
  const plans = groups.map((g, gi) => {
    // grouped by colorway (Nov 10, Amanda: "group the garments on the work order… group A and then list the garments,
    // and group B…"): when a print sews or prints differently on some garments, each version's garments together, A first
    const lines = byVersion(g, g.lines.filter((l) => lineQty(l) > 0 || g.lines.length === 1), p.designs);
    const first = gi === 0;
    const gc = c.groups[gi];
    // the ship-to on one line, and a note that only says the ship method it already says dropped (Oct 31, #40336: "Ship
    // FedEx Ground." over a five-line ship-to that ended "(FedEx Ground)" spilled the notes onto a second page)
    const shipM = (o.ship_method || "").trim().toLowerCase();
    const notes0 = first && p.notes ? p.notes.split("\n").filter((ln) => !(shipM && /^\s*ship(ping)?\s*(via|method|by)?:?\s*/i.test(ln) && ln.toLowerCase().replace(/^\s*ship(ping)?\s*(via|method|by)?:?\s*/, "").replace(/[.\s]+$/, "") === shipM)).join("\n").replace(/\n{3,}/g, "\n\n").trim() : "";
    const noteParts = [
      notes0,
      gc?.finishing.length ? `Finishing: ${gc.finishing.map((f) => f.name).join(", ")}` : "",
      neckLine(cust, g, gc?.finishing || []),
      first && o.delivery_method !== "pickup" && o.ship_to ? `${o.delivery_method === "ship" ? "Ship to" : "Deliver to"}: ${o.ship_to.split(/\s*\n+\s*/).filter(Boolean).join(", ")}${o.ship_method || isThirdParty(o) ? ` (${[o.ship_method, isThirdParty(o) ? thirdPartyLabel(o.third_party, true) : ""].filter(Boolean).join(", ")})` : ""}` : "",
    ].filter(Boolean);
    const extra = first ? p.shopNotes.length + (p.cust.brand_print?.rules || []).length : 0;
    const noteText = noteParts.join("\n\n");
    // how many printed lines the notes take (a long line wraps at about 100 characters), not how many lines they're typed in
    const vis = noteText.split("\n").reduce((n, ln) => n + Math.max(1, Math.ceil(ln.length / 100)), 0);
    const longNotes = noteText.length + extra * 120 > 520 || vis + extra * 2 > 8;
    const more: (typeof lines)[] = [];
    const compact = compactLines(lines, lines.reduce((a, l) => a + lineQty(l), 0));
    if (compact) {
      // the compact list goes by the room each page really has, never a fixed count (Nov 17 2026, #40405: 30 garments
      // with a name under each didn't fit under the logo rows, and garments 23–30 were cut off the bottom of page 1)
      const sheets0 = sheetsOf(g, p.designs).length;
      const notesH = noteText || extra ? 0.45 + Math.min(longNotes ? 1.05 : 9, 0.25 + vis * 0.19 + extra * 0.3) : 0;
      const room1 = WO_ROOM - 1.85 - (g.description?.trim() ? 0.25 + Math.ceil(g.description.trim().length / 110) * 0.2 : 0)
        - Math.max(1.7, 0.35 + sheets0 * 0.62) - 0.95 - notesH;
      for (const ls of compactPages(g, lines, p.designs, room1, WO_ROOM - 1.7)) more.push(ls);
    } else {
      // a garment with its names under it takes more room: about a row more for every 9 names
      const wt = (l: (typeof lines)[number]) => 1 + Math.ceil(persOf(l).length / 9) * 0.6;
      let i = 0, w = 0;
      while (i < lines.length && (i === 0 || w + wt(lines[i]) <= WO_FIRST)) { w += wt(lines[i]); i++; }
      fullFirst.set(gi, i);
      while (i < lines.length) { const ls: typeof lines = []; let u = 0; while (i < lines.length && (!ls.length || u + wt(lines[i]) <= 10)) { u += wt(lines[i]); ls.push(lines[i]); i++; } more.push(ls); }
    }
    const firstLs = compact ? more.shift() || [] : lines.slice(0, fullFirst.get(gi) ?? WO_FIRST);
    const firstN = firstLs.length;
    // only the customer's own transfers (Oct 27, Nick: "you need really just two, a count in and then… the mock-up large,
    // for placement"): one placement page, no press sheets
    const allSup = g.imprints.length > 0 && g.imprints.every((d) => d.supplied);
    // a logo mockup (our logo on the shirt color, made in the logo builder) is the same picture as the close-ups: no page
    // of its own (Oct 30, Nick: "you've got too many boxes… the same thing repeating like 5 times")
    const logoMk = g.mockupKind === "logo" && !allSup;
    const mk = logoMk ? [] : (p.mockups[gi] || []).slice(0, allSup ? 1 : 8);
    // …but it still shows on the first page (Oct 30, #40284 said "No mockup yet" with a mockup made): the picture, no page
    const firstMk = logoMk ? (p.mockups[gi] || []).slice(0, 1) : mk;
    // notes too long to sit under the mockup get their own page (Oct 27, Nick: "they're flowing over… going everywhere")
    const veryLong = noteText.length + extra * 120 > 900 || vis + extra * 2 > 13;
    const notesPage = longNotes && (!mk.length || veryLong);
    const colorList = [...new Set(lines.filter((l) => l.color).map((l) => inkKeyOf(l)))] as string[];
    const vars = g.imprints.map((d) => variantsOf(d, colorList));
    // one press sheet per print: a color change is noted on it, not a second set of pages (Oct 26, Nick: "if the art
    // doesn't change, you just need one close-up")
    // two close-ups a page (Oct 30, Nick: "a close-up of the left chest with the details on it, and then below it, close-up of
    // the full back"): a front and back print share one page
    // the customer's own separations (Nov 12, Nick, #40382: "you would just blow up the visual mock-up to be as big as it
    // could be… the page three would skip"): every print runs from their films, so no press sheets (they'd be empty black
    // boxes) and the mockup page is their mockup, big, with each print's inks as a line under it
    const theirSeps = !allSup && g.imprints.length > 0 && g.imprints.every((d) => d.custSeps || d.supplied);
    const printPages = allSup || theirSeps ? 0 : Math.ceil(sheetsOf(g, p.designs).length / 2);
    return { lines, noteParts, longNotes, more, mk, firstMk, notesPage, vars, allSup, theirSeps, compact, firstN, n: 1 + more.length + mk.length + (notesPage ? 1 : 0) + printPages };
  });
  // the name sheet (every name by garment and size, a box to tick as it's sewn) after everything else
  const nBlocks = nameBlocks(groups), nPages = namePages(nBlocks), nRest = nBlocks.length ? noNames(groups) : [];
  const total = plans.reduce((a, x) => a + x.n, 0) + nPages.length;
  const starts: number[] = [];
  plans.reduce((a, x, i) => { starts[i] = a; return a + x.n; }, 1);
  const who = [cust.company, cust.name && cust.name !== cust.company ? cust.name : "", o.po_number ? `PO ${o.po_number}` : ""].filter(Boolean) as string[];
  const footL = `#${o.number} ${o.nickname}${cust.company || cust.name ? ` · ${cust.company || cust.name}` : ""}`;
  const due = day(o.due_date, { weekday: "short", month: "short", day: "numeric" }).toUpperCase();
  const dueSub = [o.production_date ? `Print ${day(o.production_date, { weekday: "short", month: "short", day: "numeric" })}` : "", DELIVERY[o.delivery_method] || "Pickup"].filter(Boolean).join(" · ");
  // each group's page carries its own QR (Nick, Nov 16 2026, #40382's five groups: "each work order page should have its
  // own QR code for each group"): the phone's press timer opens on that group
  const qrs = groups.map((_, gi) => qrSvg(groups.length > 1 ? `${jobLink(o.number)}?g=${gi + 1}` : jobLink(o.number), 2).svg);
  return (
    <>
      <WoFit />
      {groups.map((g, gi) => {
        const gc = c.groups[gi];
        const { lines, noteParts, longNotes, more, mk, firstMk, notesPage, vars, allSup, theirSeps, compact, firstN } = plans[gi];
        const allLight = !g.lines.some((l) => lineQty(l) > 0 && !isLightColor(l.color, p.settings.wholesale));
        const sizes = SIZES.filter((z) => lines.some((l) => l.sizes?.[z]));
        const colorList = [...new Set(lines.map((l) => l.color).filter(Boolean))] as string[];
        const colors = colorList.join(", ");
        const hex = p.hexes[gi] || "#9aa1ab";
        const first = gi === 0;
        // a mockup's garment color: one mockup per color, in the order of the lines
        const mkColor = (i: number) => (mk.length === colorList.length ? colorList[i] : "");
        const mkHex = (i: number) => (mkColor(i) && colorHex(mkColor(i))) || hex;
        // customer supplied transfers: the mockup is their placement reference
        const sup = g.imprints.find((d) => d.supplied)?.supplied || null;
        const pg = starts[gi];
        const pgMore = pg + 1, pgMk = pgMore + more.length, pgNotes = pgMk + mk.length, pgPrint = pgNotes + (notesPage ? 1 : 0);
        // each print's press sheet, then one more for each color change
        const printPg: number[] = [];
        const sheets = sheetsOf(g, p.designs);
        sheets.forEach((sh, k) => { if (printPg[sh.di] == null) printPg[sh.di] = pgPrint + Math.floor(k / 2); });
        // their transfers: the print box points at the placement page
        if (allSup || theirSeps) g.imprints.forEach((_d, di) => { printPg[di] = mk.length ? pgMk : pg; });
        const where = g.imprints.map((d) => d.supplied?.where || "").find(Boolean) || "";
        const notesBlock = (
          <>
            {noteParts.join("\n\n")}
            {first && (p.cust.brand_print?.rules || []).length > 0 && <div className="sn"><b>BRAND RULES: </b>{p.cust.brand_print!.rules!.join(" · ")}</div>}
            {first && p.shopNotes.map((n, i) => <div className="sn" key={i}>{n.tag ? <b>{n.tag.toUpperCase()}: </b> : null}{n.body} <small>({n.by_name}, {new Date(n.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" })})</small></div>)}
          </>
        );
        const top = (sub: string) => <div className="p2h"><div className="t disp">{o.nickname} · #{o.number}</div><div className="r">{sub}</div></div>;
        // the garments: one compact row each, the ordered pieces with a box under each to write the count in (Oct 31, Nick:
        // "you want to be able to write counts in, but it doesn't need to take up half the page")
        const countTable = (ls: typeof lines) => (
          <>
            <table className="cnt2">
              <thead><tr><th>Garment</th>{sizes.map((z) => <th key={z} className="sz">{sizeLabel(z)}</th>)}<th className="sz tot">Total</th><th className="sz fin">Final</th></tr></thead>
              {/* the run's pre-production sample, boxed on top of its garments (Nick, Nov 17 2026) */}
              {ls[0] === lines[0] && (p.sampleLines?.[g.id] || []).length > 0 && <tbody className="wo-smp">
                <tr className="wo-smp-h"><td colSpan={sizes.length + 3}><b>Pre-production sample</b> print first, send for their OK, then the run</td></tr>
                {p.sampleLines![g.id].map((l) => <LineRow key={l.id} l={l} sizes={sizes} hex={p.hexes[gi]} single={false} colorHexes={p.colorHexes} />)}
              </tbody>}
              <tbody>{ls.map((l, li) => {
                // a heading row where a colorway starts (and again at the top of a continued page): its letter and what it sews / prints in
                const v = versionHead(g, l, p.designs), prev = li ? versionHead(g, ls[li - 1], p.designs) : null;
                return <Fragment key={l.id}>
                  {v && (!prev || prev.key !== v.key) && <tr className="w2-cwh"><td colSpan={sizes.length + 3}><span className="w2-cw">{v.key}</span> {v.desc}</td></tr>}
                  <LineRow l={l} sizes={sizes} hex={p.hexes[gi]} single={lines.length === 1} colorHexes={p.colorHexes} spots={movedSpots(g, l)} at={decoSpots(g, l)} />
                </Fragment>;
              })}</tbody>
            </table>
            <div className="cnt2-by"><span>Counted in by <i /></span><span>Final count by <i /></span></div>
          </>
        );
        // the compact garments (option B): one column (Dec 18), one line each, its sizes and a box for the count
        const countGrid = (ls: typeof lines) => (
          <>
            {ls[0] === lines[0] && (p.sampleLines?.[g.id] || []).length > 0 && <div className="wo-smp wo-smp-cg"><div className="wo-smp-h"><b>Pre-production sample</b> print first, send for their OK, then the run</div><div className="wo-cg">{p.sampleLines![g.id].map((l) => <CompactLine key={l.id} l={l} colorHexes={p.colorHexes} />)}</div></div>}
            <div className="wo-cg">{ls.map((l, li) => {
              const v = versionHead(g, l, p.designs), prev = li ? versionHead(g, ls[li - 1], p.designs) : null;
              return <Fragment key={l.id}>
                {v && (!prev || prev.key !== v.key) && <div className="wo-cg-h"><span className="w2-cw">{v.key}</span> {v.desc}</div>}
                <CompactLine l={l} colorHexes={p.colorHexes} spots={movedSpots(g, l)} at={decoSpots(g, l)} />
              </Fragment>;
            })}</div>
            <div className="wo-cg-tot">Total <b>{ls.reduce((a, l) => a + lineQty(l), 0)}</b><i /></div>
            <div className="cnt2-by"><span>Counted in by <i /></span><span>Final count by <i /></span></div>
          </>
        );
        const counts = compact ? countGrid : countTable;
        return (
          <div key={g.id}>
            {/* 1. the job */}
            {/* the job page (Oct 31, Nick: "the job name is huge… no room to view the mock-up… reimagine it"): a short top,
                the mockup large on the left with the prints beside it, the garments in compact rows, the notes */}
            <section className="sheet wo1 wo-first wo2">
              <div className="w2-top">
                <div className="w2-t">
                  <div className="lbl">Work order · #{o.number}{groups.length > 1 ? ` · group ${gi + 1} of ${groups.length}` : ""}</div>
                  <h1 className="disp">{o.nickname || "Untitled job"}</h1>
                  {who.length > 0 && <div className="w2-who"><b>{who[0]}</b>{who.slice(1).map((x) => <span key={x} className="nw"> · {x}</span>)}</div>}
                </div>
                <div className="w2-due"><span className="lbl">In hands</span><b className="disp">{due || "NOT SET"}</b>{dueSub && <small>{dueSub}</small>}</div>
                <div className="codes"><div className="qr" dangerouslySetInnerHTML={{ __html: qrs[gi] }} /><small>Scan: setup, notes, photos, time</small></div>
              </div>
              {/* the tags on one line across the page, under the header (Oct 30, Nick: "these can be on the same line") */}
              <div className="flags">
                {o.rush && <span className="flag rush">RUSH</span>}
                {o.priority && <span className="flag prio">HIGH PRIORITY{o.priority_note ? ` · ${o.priority_note.toUpperCase()}` : ""}</span>}
                {groups.length > 1 && <span className="flag grp">{(g.name || `Group ${gi + 1}`).toUpperCase()}</span>}
                {g.imprints.filter((d) => hasSpotChange(d, g.lines)).map((d) => <span key={`loc-${d.id}`} className="flag loc">LOCATION CHANGE · {spotMoves(d, g.lines).toUpperCase()}</span>)}
                {(() => { const n = g.lines.filter((l) => lineQty(l) > 0).reduce((a, l) => a + persOf(l).reduce((b, e) => b + (e.qty || 1), 0), 0); return n > 0 ? <span className="flag pers">PERSONALIZATION · {n} NAME{n === 1 ? "" : "S"} · SEE NAME SHEET</span> : null; })()}
                {gc?.wholesale && <span className="flag cs">CUSTOMER SUPPLIED GOODS</span>}
                {p.sampleFirst?.[g.id] && <span className="flag cs">PRE-PRODUCTION SAMPLE</span>}
                {g.imprints.some((d) => d.supplied) && <span className="flag cs">CUSTOMER SUPPLIED TRANSFERS</span>}
                {p.printavo && <span className="flag pv">RUN FROM PRINTAVO</span>}
              </div>
              {g.description?.trim() && <div className="gdesc wo">{g.description.trim()}</div>}
              {compact ? (
                // many garments, a few pieces each (Nick, Nov 17 2026, #40405: "a small blown up image just enough where you can
                // read it comfortably… then a long list below of the different logo… and on the bottom of the page the list"):
                // the logo once, big enough to read; every version of it a row (letter, file, threads, what it goes on); then the garments
                <div className="wo-cmp">
                  <div className="wo-cmp-pics">
                    {(() => {
                      const logos = g.imprints.filter((d) => d.design_id && p.designs[d.design_id]).slice(0, 3);
                      if (logos.length) return logos.map((d) => { const des = p.designs[d.design_id!]; return <div className="wo-cmp-pic" key={d.id || d.location}><PrintThumb d={des} url={printArtUrl(p.designUrls, des.id, d)} colorwayArt={hasColorwayArt(p.designUrls, des.id, d)} print={d} lines={lines} /><span><b className="wo-st">{sideOf(d, g.imprints)}</b>{des.name}</span></div>; });
                      return firstMk[0] ? <div className="wo-cmp-pic"><img src={firstMk[0]} alt="Mockup" /><span>{firstMk.length > 1 ? `Mockups big on pages ${pgMk}–${pgMk + mk.length - 1}` : mk.length ? `Big on page ${pgMk}` : ""}</span></div> : <div className="wo-cmp-pic none" style={{ background: hex }}>No mockup yet</div>;
                    })()}
                  </div>
                  <div className="wo-cmp-list">
                    <div className="lbl">{g.imprints.length > 1 || sheets.length > 1 ? "Logos · one row each version" : "Logo"}</div>
                    {g.imprints.length === 0 && <div className="wo-none">No prints on this group.</div>}
                    {sheets.map((sh, k) => {
                      const d = sh.d, des = d.design_id ? p.designs[d.design_id] : null, cw = sh.variant?.cw || "";
                      const L = des && cw ? cwLetter(des, { name: cw }) : "", th = inkNames(d.inks), sz = printSize(d, des);
                      return (
                        <div className="wo-cmp-row" key={d.id + k}>
                          <span className="wo-cmp-l">{L ? <span className="w2-cw">{L}</span> : null}<b>{sideOf(g.imprints[sh.di], g.imprints)}</b>{cw ? ` · ${cw}` : ""}</span>
                          <span className="wo-cmp-m">{methodLabel(d)}{d.emb?.file?.name ? <> · <b>{d.emb.file.name}</b></> : null}{sz.label ? ` · ${sz.label}` : ""}{d.stitches ? ` · ${d.stitches.toLocaleString()} st` : ""}</span>
                          <span className="wo-cmp-t">{th.map((t) => <span key={t}><Swatch c={colorHex(t) || "#ccc"} />{d.method === "embroidery" ? threadShort(t) : t}</span>)}</span>
                          <span className="wo-cmp-on">On {sh.variant?.color || colors || "every garment"} <b>({sh.qty ?? (gc?.allQty || 0)})</b> · close-up p. {pgPrint + Math.floor(k / 2)}</span>
                          {(d.confirm?.size || d.confirm?.ink) && !d.visualOnly ? <span className="warn">Confirm {[d.confirm.size && "size", d.confirm.ink && "ink"].filter(Boolean).join(" & ")} before printing</span> : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
              <div className={"w2-hero" + (g.imprints.length > 2 ? " many" : "")}>
                  {/* the mockup as big as the page allows (up to 4; each also big on its own page). A logo mockup (or no mockup)
                      whose print changes ink on some garments shows each version's logo in its own ink, lettered as the
                      garment lines are (Dec 28, Amanda, #50482: "it only shows one of the colorways… a thumbnail of that, just
                      like you do in the portal") */}
                  {(() => { const vt = (g.mockupKind === "logo" || !firstMk.length) ? versionTiles(g, p.designs, p.designUrls) : []; return vt.length > 1 ? (
                    <div className={"wo-mks n" + Math.min(4, vt.length)}>
                      {vt.slice(0, 4).map((t) => (
                        <div className="wo-m wo-lg" key={t.v.letter}>
                          <PrintThumb d={t.des} url={t.url} colorwayArt={t.cwArt} print={{ inkMap: t.map ? { map: t.map } : undefined }} lines={t.ls} />
                          <span className="wo-vt-l"><b className="wo-st">{t.v.letter}</b>{t.v.ink} · {tileOn(t)} <b>({t.qty} pcs)</b>{t.lost ? " · shown on gray" : ""}</span>
                        </div>
                      ))}
                    </div>
                  ) : null; })() || (
                  <div className={"wo-mks n" + Math.min(4, Math.max(1, firstMk.length))}>
                    {firstMk.length ? firstMk.slice(0, 4).map((u, i) => (
                      <div className="wo-m" key={u}>
                        <img src={u} alt="Mockup" />
                        {/* the style number with the color (Oct 27, Nick: "so that they can sync it in case they don't speak English") */}
                        {sup && !(g.mockupThumbs || []).length ? <span>{where ? <b className="wo-st">{where}</b> : null}Placement reference · big on page {pgMk + i}</span> : <span>{(() => { const st = mkColor(i) ? lines.find((l) => ckey(l.color) === ckey(mkColor(i)))?.style : lines.length && new Set(lines.map((l) => l.style)).size === 1 ? lines[0].style : ""; return st ? <b className="wo-st">{st}</b> : null; })()}{mkColor(i) || (i === 0 && colors ? colors : "")}{mk.length > 1 || mkColor(i) ? ` · big on page ${pgMk + i}` : ""}</span>}
                      </div>
                    )) : (() => {
                      // no mockup: each print's logo on the garment, never a blank box (Nick, Nov 17 2026, #40390's Military
                      // Green tees ran from Printavo with "No mockup yet" though the stacked logo was on the print)
                      const logos = g.imprints.filter((d) => d.design_id && p.designs[d.design_id]).slice(0, 4);
                      return logos.length ? logos.map((d) => {
                        const des = p.designs[d.design_id!];
                        return (
                          <div className="wo-m wo-lg" key={d.id || d.location}>
                            <PrintThumb d={des} url={printArtUrl(p.designUrls, des.id, d)} colorwayArt={hasColorwayArt(p.designUrls, des.id, d)} print={d} lines={lines} />
                            <span><b className="wo-st">{spotsLabel(d, lines) || d.location}</b>Logo only · no mockup</span>
                          </div>
                        );
                      }) : <div className="wo-m none" style={{ background: hex }}>No mockup yet</div>;
                    })()}
                  </div>)}
                  {/* the prints: one card each, the same rows in the same order (Oct 26, Nick) */}
                  <div className="w2-prints">
                    <div className="lbl">Prints</div>
                    {g.imprints.length === 0 && <div className="wo-none">No prints on this group.</div>}
                    {g.imprints.length > 4
                      ? <div className="wo-plist">{g.imprints.map((d, di) => <span key={d.id}><b>{sideOf(d, g.imprints)}</b> {colorsLabel(d)}{inkNames(d.inks).length ? ` · ${inkNames(d.inks).join(", ")}` : ""} <i>p. {printPg[di]}</i></span>)}</div>
                      : g.imprints.map((d, di) => <PrintCard key={d.id} d={d} des={d.design_id ? p.designs[d.design_id] : null} all={g.imprints} allLight={allLight} page={printPg[di]} lines={g.lines} grp={g}
                          ways={sheets.filter((sh) => sh.di === di && sh.variant?.cw).map((sh) => ({ name: sh.variant!.cw!, on: sh.variant!.color, qty: sh.qty || 0, file: sh.d.emb?.file?.name || "", threads: inkNames(sh.d.inks) }))} />)}
                  </div>
                </div>
              )}
              <h2>Garments <span>{gc?.allQty || 0} pieces · write the counts in the boxes{more.length ? ` · ${lines.length - firstN} more garment${lines.length - firstN === 1 ? "" : "s"} on page ${pgMore}` : ""}</span></h2>
              {counts(lines.slice(0, firstN))}
              {!!(noteParts.length > 0 || (first && (p.shopNotes.length || (p.cust.brand_print?.rules || []).length))) && <>
                <h2>Notes {longNotes && <span>continued on page {notesPage ? pgNotes : pgMk}</span>}</h2>
                <div className={"notes" + (longNotes ? " clip" : "")}>{notesBlock}</div>
              </>}
              <div className="foot"><span>{footL}</span><span>Page {pg} of {total} · printed {p.printed}</span></div>
            </section>
            {/* 2. more garments (8 a page) */}
            {more.map((ls, mi) => (
              <section className="sheet wo1" key={"more" + mi}>
                {(() => { const from = firstN + more.slice(0, mi).reduce((a, x) => a + x.length, 0); return top(`Garments ${from + 1}–${from + ls.length} of ${lines.length}`); })()}
                <h2>Garments <span>write the counts in the boxes</span></h2>
                {counts(ls)}
                <div className="foot"><span>{footL}</span><span>Page {pgMore + mi} of {total}</span></div>
              </section>
            ))}
            {/* 3. each mockup big, its prints blown up under it */}
            {mk.map((u, i) => {
              const col = mkColor(i), bg = col ? colorBg(lines, col, p.colorHexes) || mkHex(i) : mkHex(i);
              const qty = col ? lines.filter((l) => l.color === col).reduce((a, l) => a + lineQty(l), 0) : gc?.allQty || 0;
              return (
                <section className="sheet wo1" key={"mk" + i}>
                  {top([col || colors, `${qty} pcs`, mk.length > 1 ? `mockup ${i + 1} of ${mk.length}` : ""].filter(Boolean).join(" · "))}
                  <div className="wo-big"><img src={u} alt="Mockup" /></div>
                  {allSup && <>
                    <div className="wo-place"><b className="disp">{where || "Placement as shown"}</b><span>Customer supplied transfers{[g.imprints[0].supplied?.by, g.imprints[0].supplied?.ref ? `order ${g.imprints[0].supplied.ref}` : ""].filter(Boolean).length ? ` · ${[g.imprints[0].supplied?.by, g.imprints[0].supplied?.ref ? `order ${g.imprints[0].supplied.ref}` : ""].filter(Boolean).join(" · ")}` : ""} · press them where they are in this picture</span></div>
                    <div className="specs wo-place-f">{["Press temp", "Time", "Pressure", "Peel"].map((k) => <div className="sp" key={k}><div className="lbl">{k}</div><div className="v fill" /></div>)}</div>
                  </>}
                  {g.imprints.length > 0 && !allSup && (
                    <div className={"wo-cubes n" + Math.min(3, g.imprints.length) + (theirSeps ? " wo-cs" : "")}>
                      {g.imprints.map((d0, di) => {
                        const des = d0.design_id ? p.designs[d0.design_id] : null;
                        // on this mockup's garment color: a colorway change runs that colorway (its own picture), else the print
                        const dc = col ? printOnColor(d0, des, col) : d0, d = dc;
                        const pic = des ? printArtUrl(p.designUrls, des.id, d) : "", sz = printSize(d, des);
                        const v = col && dc === d0 ? vars[di].find((x) => ckey(x.color) === ckey(col)) : undefined;
                        return (
                          <div className="wo-cube" key={d.id}>
                            {!theirSeps && <div className={"a" + (isDark(bg) ? " dark" : "")} style={{ background: bg }}>
                              {pic ? <PaintedArt src={pic} imp={d} inkMap={d.inkMap} designId={d.design_id} swap={v?.swap} alt={des ? `D-${des.number}` : ""} /> : <span className="none">No art yet</span>}
                            </div>}
                            <div className="s"><b className="disp">{sideOf(d, g.imprints)}</b> {d.visualOnly ? "· run it like last time" : `· ${[d.colorway && des ? `${cwLetter(des, { name: d.colorway }) || ""} ${d.colorway}`.trim() : "", sz.label, inkNames(d.inks).map((k) => swapInk(k, v?.swap)).join(", ")].filter(Boolean).join(" · ")}`}{v ? <span className="wo-cc">{changeWord(d.method)}</span> : dc !== d0 ? <span className="wo-cc">Colorway</span> : null}</div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {i === 0 && g.imprints.length > 4 && <div className="wo-cards">{g.imprints.map((d, di) => <PrintCard key={d.id} d={d} des={d.design_id ? p.designs[d.design_id] : null} all={g.imprints} allLight={allLight} page={printPg[di]} lines={g.lines} grp={g} />)}</div>}
                  {i === 0 && longNotes && !notesPage && <><h2>Notes</h2><div className="notes wo-mk-notes">{notesBlock}</div></>}
                  <div className="foot"><span>{footL}</span><span>Page {pgMk + i} of {total}</span></div>
                </section>
              );
            })}
            {notesPage && (
              <section className="sheet wo1">
                {top("Notes")}
                <h2>Notes</h2>
                <div className="notes">{notesBlock}</div>
                <div className="foot"><span>{footL}</span><span>Page {pgNotes} of {total}</span></div>
              </section>
            )}
            {/* 4. each print's press sheet */}
            {!allSup && !theirSeps && sheets.map((sh, k) => (k % 2 ? null : sheets[k + 1]
              ? (
                <section key={sh.d.id + k} className="sheet cu-pair">
                  {[sh, sheets[k + 1]].map((x, j) => <CloseUp key={x.d.id + (k + j)} half d={x.d} di={x.di} n={g.imprints.length} p={p} gi={gi} allLight={allLight} colors={x.variant ? x.variant.color : colors} qty={x.qty ?? (gc?.allQty || 0)} page={pgPrint + Math.floor(k / 2)} total={total} footL={footL} variant={x.variant} />)}
                  <div className="foot"><span>{footL}</span><span>Page {pgPrint + Math.floor(k / 2)} of {total}</span></div>
                </section>
              )
              : <div key={sh.d.id + k} style={{ display: "contents" }}><CloseUp d={sh.d} di={sh.di} n={g.imprints.length} p={p} gi={gi} allLight={allLight} colors={sh.variant ? sh.variant.color : colors} qty={sh.qty ?? (gc?.allQty || 0)} page={pgPrint + Math.floor(k / 2)} total={total} footL={footL} variant={sh.variant} /></div>))}
          </div>
        );
      })}
      {nPages.map((blocks, i) => (
        <section className="sheet wo1 wo-names" key={"names" + i}>
          <div className="p2h"><div className="t disp">{o.nickname} · #{o.number}</div><div className="r">Name sheet{nPages.length > 1 ? ` ${i + 1} of ${nPages.length}` : ""}</div></div>
          <h2>Personalization: {nBlocks.reduce((a, b) => a + b.rows.reduce((c, r) => c + r.qty, 0), 0)} names</h2>
          <NameSheet cols={blocks} rest={i === nPages.length - 1 ? nRest : []} check />
          <div className="foot"><span>{footL}</span><span>Page {total - nPages.length + i + 1} of {total}</span></div>
        </section>
      ))}
    </>
  );
}

/** which side of the garment a print is on: FRONT, BACK or SLEEVE (the location's own name only when two share a side) */
function sideOf(d: Imprint, all: Imprint[]): string {
  const side = (x: Imprint) => (/sleeve/i.test(x.location || "") ? "SLEEVE" : spotFor(x.location || "").view === "back" ? "BACK" : "FRONT");
  const me = side(d);
  return all.filter((x) => side(x) === me).length > 1 && d.location ? `${me} · ${d.location}` : me;
}

/** a print on the work order's first page: the same rows in the same order on every card */
function PrintCard({ d, des, all, allLight, page, ways = [], lines = [], grp }: { d: Imprint; des: Design | null; all: Imprint[]; allLight: boolean; page: number; /** its group: two sets of screens by size (youth screens) */ grp?: Group; /** the group's garments, for the change letters */ lines?: Group["lines"];
  /** a colorway split: each colorway with its sew file, threads and the garments it's on (one press sheet each) */ ways?: { name: string; on: string; qty: number; file: string; threads: string[] }[] }) {
  const sz = printSize(d, des), sc = screensOf(d, allLight), inks = d.visualOnly || ways.length ? [] : inkNames(d.inks);
  // each change's version letter, the same as on the garment lines and the close-up page
  const vers = lines.length ? changeVersions(d, lines) : [];
  const verOf = (k: string) => (vers.length > 1 ? versionOfLine(vers, k)?.letter || "" : "");
  const changes = d.visualOnly || ways.length ? [] : Object.entries(liveInkBy(d, lines) || {}).map(([k, m]) => [k, Object.entries(m || {}).filter(([a, b]) => b && b.trim().toLowerCase() !== a.trim().toLowerCase())] as const).filter(([, ch]) => ch.length);
  const warns = [
    d.visualOnly ? "VISUAL MOCKUP ONLY: RUN IT LIKE LAST TIME, THEN CONFIRM THE SPECS" : "",
    d.method === "embroidery" && !d.digitized && !d.emb?.file ? "NEEDS DIGITIZING: STITCHES AND SIZE CONFIRMED AFTER THE SEW-OUT" : "",
    Object.keys(d.byColor?.skip || {}).length ? `BY SHIRT COLOR: ${Object.entries(d.byColor!.skip).map(([c, n]) => `${c.toUpperCase()} SKIPS ${n.join(" + ").toUpperCase()}`).join(" · ")}` : "",
    !d.visualOnly && (d.confirm?.size || d.confirm?.ink) ? `CONFIRM ${[d.confirm.size && "SIZE", d.confirm.ink && "INK"].filter(Boolean).join(" & ")} BEFORE PRINTING` : "",
  ].filter(Boolean);
  // their own transfers: who made them and where they go, nothing to set up (Oct 27, Nick)
  if (d.supplied) return (
    <div className="wo-pc">
      <div className="h"><b className="disp">{(d.location || "Heat press").toUpperCase()}</b><span>their transfers</span></div>
      <div className="kv">
        <i>Method</i><span>Heat press · <b>customer supplied transfers</b></span>
        <i>Transfers</i><span>{[d.supplied.by, d.supplied.ref ? `order ${d.supplied.ref}` : ""].filter(Boolean).join(" · ") || "From the customer"}</span>
        <i>Placement</i><span>{d.supplied.where ? `${d.supplied.where}, ` : ""}as on page {page}</span>
      </div>
    </div>
  );
  return (
    <div className="wo-pc">
      <div className="h"><b className="disp">{sideOf(d, all)}</b><span>close-up p. {page}</span></div>
      <div className="kv">
        <i>Method</i><span>{methodLabel(d)} · <b>{colorsLabel(d)}</b>{d.printStyle === "fashion" ? " · fashion hit" : ""}{d.softHand ? " · soft hand" : ""}</span>
        {inks.length > 0 && <><i>{inkWord(d.method, inks.length)}</i>
          {/* one line each (Oct 31, Nick: "the number is the most important"): a thread's maker short, its number and name */}
          <div className={"inks" + (inks.length > 2 ? " two" : "")}>{inks.map((k, n) => <span key={k} title={k}><Swatch c={colorHex(k) || "#ccc"} />{inks.length > 1 && d.method !== "embroidery" && <b>{n + 1} </b>}<b>{d.method === "embroidery" ? threadShort(k) : k}</b></span>)}</div></>}
        {ways.map((w) => <span key={w.name} style={{ display: "contents" }}><i>{des ? cwLetter(des, { name: w.name }) || "Colorway" : "Colorway"}</i>
          <span className="w2-way">{/* the garments and how many; the threads' swatches below say the colors (Oct 31, Nick: "Maroon and Black thread"
                over the Maroon and Black swatches was the same thing twice) */}
            <span><b>{w.on}</b>{w.threads.length ? null : <> with {andList(w.name.split(/\s*\/\s*/))} {d.method === "embroidery" ? "thread" : "ink"}</>}{w.qty ? <span className="faint"> ({w.qty})</span> : null}</span>
            {w.file ? <span className="w2-file">{w.file}</span> : null}
            <span className="w2-th">{w.threads.map((k) => <span key={k} title={k}><Swatch c={colorHex(k) || "#ccc"} />{threadShort(k)}</span>)}</span></span></span>)}
        {/* garment colors with the same change are one row: "B · Madeira 1643 Navy (thread change…) on sail, white, fossil…"
            (Dec 21, Amanda, #50419: sixteen light colors were sixteen rows, each label "B · On medium heather grey/…",
            squeezing the box to a sliver down the whole page) */}
        {(() => {
          const rows = new Map<string, { v: string; ch: [string, string][]; on: string[] }>();
          for (const [k, ch] of changes) { const v = verOf(k) || "", key = v + "|" + JSON.stringify(ch); const r = rows.get(key); if (r) r.on.push(k); else rows.set(key, { v, ch: ch as [string, string][], on: [k] }); }
          return [...rows.values()].map((r) => <span key={r.v + r.on[0]} style={{ display: "contents" }}><i>{r.v || "Change"}</i><span>{r.ch.map(([a, b]) => <span key={a}><Swatch c={colorHex(b) || "#ccc"} /><b>{b}</b> ({changeWord(d.method).toLowerCase()}, not {a}) </span>)}<span className="faint">on {r.on.map((k) => keyLabel(k, lines)).join(", ")}</span></span></span>);
        })()}
        {/* a location change (same file, another spot on some garments): on the job page, not only the close-up (Nick,
            Nov 17 2026, #40390: the fleece's Right Chest was only on page 6) */}
        {lines.length > 0 && hasSpotChange(d, lines) && <><i>Location</i><span className="w2-spots">{spotLines(d, lines).map((x) => <span key={x.letter}><b>{x.letter} · {x.spot}</b> {x.what}</span>)}<span className="faint">same file</span></span></>}
        {grp && !d.visualOnly && youthSplit(grp, d) ? (() => {
          // two sets of screens: each set's sizes and print size on page 1 too (Dec 1, Nick, #50258)
          const ss = screenSizes(grp), ysz = printSize({ ...d, size: d.youth?.size || "" }, des);
          return <><i>Size</i><span><b>{ss.adult}</b>: <b>{sz.label || "—"}</b> · <b>{ss.youth}</b>: <b>{ysz.label || "—"}</b> (own screens) · {dropLabel(d).toLowerCase()}</span></>;
        })() : <><i>Size</i><span>{d.visualOnly ? <b>Set on press (reorder)</b> : <>{sz.label ? <b>{sz.label}</b> : "—"} · {dropLabel(d).toLowerCase()}</>}</span></>}
        {d.method === "embroidery" ? (d.stitches ? <><i>Stitches</i><span>{d.stitches.toLocaleString()}</span></> : null)
          : sc ? <><i>Screens</i><span>{sc.n ? (grp && youthSplit(grp, d) ? `${sc.n} + ${sc.n} small` : sc.n) : "see separations"} · {d.printStyle === "fashion" ? "no underbase" : sc.under ? "underbase" : "no underbase"}</span></> : null}
      </div>
      {warns.map((w) => <div className="warn" key={w}>{w}</div>)}
    </div>
  );
}

/** a garment on the work order (Oct 31): its pieces by size with a box under each to write the count in, its total, a
 *  box for the final count, and its notes and names under it, all in one row */
/** "Maroon and Black", "Maroon, Black and Gold" */
const andList = (xs: string[]) => { const a = xs.map((x) => x.trim()).filter(Boolean); return a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`; };
/** a garment's colorway letters on the work order: each split print's colorway on its color (as the order page tags it) */
function cwLetters(g: Group, l: Group["lines"][number], designs: Record<string, Design>): string[] {
  // a print split into colorways: its colorway's letter; a print with a thread / ink change on some garment colors
  // (Nov 10, Amanda: "on the garment lines… indicate the colorways"): its version letter (A as printed, B the change…),
  // the same letters as the close-up pages (changeVersions, lib/inkBy.ts). Prints that disagree say which print.
  const tags = g.imprints.map((d) => {
    if (Object.keys(d.colorwayBy || {}).length && d.design_id && designs[d.design_id]) { const des = designs[d.design_id]; return { d, x: cwLetter(des, colorwayOnColor(d, des, l.color || "")) }; }
    return { d, x: versionOn(d, g.lines, l) };
  }).filter((t) => t.x);
  const same = new Set(tags.map((t) => t.x)).size <= 1;
  return [...new Set(tags.map((t) => (same ? t.x : `${sideOf(t.d, g.imprints)} ${t.x}`)))];
}
/** a garment's colorway heading on the work order: its letter(s) and what it sews / prints in, or null when no print changes */
function versionHead(g: Group, l: Group["lines"][number], designs: Record<string, Design>): { key: string; desc: string } | null {
  const key = cwLetters(g, l, designs).join(" ");
  if (!key) return null;
  const k = (c: string) => (c || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const parts = g.imprints.map((d) => {
    // a colorway: its name, and for embroidery the sew file it runs on these garments ("All Black · sews D10313E3.DST")
    if (Object.keys(d.colorwayBy || {}).length && d.design_id && designs[d.design_id]) {
      const des = designs[d.design_id], cw = colorwayOnColor(d, des, l.color || "")?.name || "";
      return { d, t: cw, f: cw && d.method === "embroidery" ? printOnColor(d, des, l.color || "").emb?.file?.name || "" : "", cw: true };
    }
    const v = versionOfLine(changeVersions(d, g.lines), l);
    return { d, t: v ? (v.letter === "A" ? inkNames(d.inks).join(", ") : v.ink) : "", f: "", cw: false };
  }).filter((x) => x.t);
  const one = (x: (typeof parts)[number]) => `${x.t}${x.f ? ` · sews ${x.f}` : ""}`;
  const same = new Set(parts.map(one)).size <= 1;
  const word = parts.some((x) => x.cw) ? "" : g.imprints.every((d) => d.method === "embroidery") ? "thread" : g.imprints.every((d) => d.method !== "embroidery") ? "ink" : "";
  return { key, desc: same ? (parts[0] ? `${parts[0].t}${word ? ` ${word}` : ""}${parts[0].f ? ` · sews ${parts[0].f}` : ""}` : "") : parts.map((x) => `${sideOf(x.d, g.imprints)}: ${one(x)}`).join(" · ") };
}
/** the garments in colorway order (A's garments, then B's…), each keeping its order on the order; unchanged when no print changes */
function byVersion<T extends Group["lines"][number]>(g: Group, ls: T[], designs: Record<string, Design>): T[] {
  const keys = ls.map((l) => cwLetters(g, l, designs).join(" "));
  if (!keys.some(Boolean)) return ls;
  return ls.map((l, i) => ({ l, i, k: keys[i] })).sort((a, b) => a.k.localeCompare(b.k) || a.i - b.i).map((x) => x.l);
}
/** each version of a group's first print that changes ink on some garments: its logo in that version's ink (the print's
 *  ink map with the swap painted in), the garments it's on and how many (Dec 28, Amanda, #50482). Empty when no print changes. */
function versionTiles(g: Group, designs: Record<string, Design>, urls: Record<string, string>) {
  const d = g.imprints.find((x) => x.design_id && designs[x.design_id] && !x.visualOnly && changeVersions(x, g.lines).length > 1);
  if (!d) return [];
  const des = designs[d.design_id!], vs = changeVersions(d, g.lines), m = d.inkMap?.map;
  // the swap's keys are inkKey'd (lib/inkBy.ts): "PMS 291 C" is "pms291c" (Dec 28, #50482: the B tile stayed blue)
  const sw = (v: (typeof vs)[number], name: string) => Object.entries(v.swap || {}).find(([k]) => inkKey(k) === inkKey(name))?.[1];
  return vs.map((v) => {
    const ls = g.lines.filter((l) => lineQty(l) > 0 && versionOfLine(vs, l)?.letter === v.letter);
    const map = m && v.swap ? Object.fromEntries(Object.entries(m).map(([k, x]) => { const to = sw(v, x.name); return [k, to ? { ...x, hex: colorHex(to) || (/white/i.test(to) ? "#FFFFFF" : x.hex), name: to } : x]; })) : m;
    const on = [...new Set(ls.map((l) => [l.style, l.color].filter(Boolean).join(" ")))].join(", ");
    // a light ink on a light shirt (white on white) is drawn on gray so it can be seen; the label says the real shirt
    const lum = (c: string) => { const h = (/^#[0-9a-f]{6}$/i.test(c) ? c : colorHex(c) || guessHex(c) || "#888888").slice(1); const [r, gg, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); return (0.299 * r + 0.587 * gg + 0.114 * b) / 255; };
    const inks = Object.values(map || {}).map((x) => x.hex || x.name), shirt = ls[0] ? lineColor(ls[0]) || ls[0].color || "" : "";
    const lost = !!shirt && inks.length > 0 && inks.every((n) => lum(n) > 0.85) && lum(shirt) > 0.85;
    return { v, des, ls: lost ? [{ ...ls[0], color: "Gray", hex: "#8A919C" }] : ls, map, on, qty: ls.reduce((a, l) => a + lineQty(l), 0), url: printArtUrl(urls, des.id, d), cwArt: hasColorwayArt(urls, des.id, d), lost };
  });
}
/**
 * What a version tile says it's on: the garment when it's one or two, else how many (Amanda, Dec 29 2026, #50419: 22
 * garments listed under each tile filled the box and hid the logo; the garment list below already letters each line)
 */
function tileOn(t: { ls: Group["lines"] }): string {
  const names = [...new Set(t.ls.map((l) => [l.style, l.color].filter(Boolean).join(" ")))];
  return names.length <= 2 ? names.join(", ") : `${names.length} garments`;
}
/** a print's version letter on a garment (A as printed, B… a change), or "" when the print has no changes */
function versionOn(d: Imprint, lines: Group["lines"], l: Group["lines"][number]): string {
  const vs = changeVersions(d, lines);
  if (vs.length < 2) return "";
  const k = (c: string) => (c || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return versionOfLine(vs, l)?.letter || "";
}
/** where a garment's prints go when a print's location change moves it ("Right Chest"), or "" when it's at the print's own spot */
function movedSpots(g: Group, l: Group["lines"][number]): string[] {
  return [...new Set(g.imprints.filter((d) => hasSpotChange(d, g.lines)).map((d) => spotOf(d, l)).filter((x) => x && !g.imprints.some((d) => d.location === x)))];
}
/** every spot a print sews, "Left Chest + Left Sleeve" (Amanda, Dec 9 2026, #50121: "the quote PDF and proof PDF… does not
 *  indicate that some of the garments are getting a left sleeve… These are not all left chest"): every printed page names
 *  a print by all its spots, never only its own (A) location, when a location change sends some garments elsewhere */
function spotsLabel(d: Imprint, lines: Group["lines"]): string {
  return hasSpotChange(d, lines) ? spotsOf(d, lines).filter(Boolean).join(" + ") : d.location || "";
}
/** "Left Sleeve on Perth Essential Performance Quarter-Zip (45)" for each spot other than the print's own, or "" */
function spotMoves(d: Imprint, lines: Group["lines"]): string {
  return hasSpotChange(d, lines) ? spotLines(d, lines).slice(1).map((x) => `${x.spot} on ${x.what}`).join("; ") : "";
}
/** where each of a garment's prints goes, when the group has a location change (Amanda, Dec 3 2026, #50231: "say under
 *  each garment type the location that it's being decorated"): every garment says its spots, moved or not, so nobody has
 *  to work out which garment stays at the print's own spot. "" when the group has no location change. */
function decoSpots(g: Group, l: Group["lines"][number]): string {
  if (!g.imprints.some((d) => hasSpotChange(d, g.lines))) return "";
  return [...new Set(g.imprints.map((d) => spotOf(d, l) || d.location).filter(Boolean))].join(", ");
}
function LineRow({ l, sizes, hex, single, colorHexes, cw = [], spots = [], at = "" }: { /** where its prints go, when the group has a location change */ at?: string; l: Group["lines"][number]; sizes: readonly string[]; hex: string; single: boolean; colorHexes?: Record<string, string>; /** its colorway letters (A, B…), as on the order */ cw?: string[]; /** a location change: where this garment's print goes instead */ spots?: string[] }) {
  const own = (lineHex(l) || "") || colorHexes?.[ckey(l.color)] || colorHex(l.color) || (l.color ? guessHex(l.color) : "");
  const q = lineQty(l);
  const pers = persOf(l);
  return (
    <tr>
      <td className="g">
        <div className="g1"><Swatch c={single ? hex : own || "#c9ced6"} /><b>{[l.style, l.brand].filter(Boolean).join(" · ") || "Garment"}</b>{l.color ? <span> · {l.color}</span> : null}{cw.map((x) => <span key={x} className="w2-cw" title={`Colorway ${x}`}>{x}</span>)}</div>
        {l.garment && <div className="g2">{l.garment}</div>}
        {at ? <div className={"lnote" + (spots.length ? " w2-spot" : "")}><b>Decorated at:</b> {at}{spots.length ? " (location change)" : ""}</div>
          : spots.length > 0 && <div className="lnote w2-spot"><b>Location change:</b> {spots.join(", ")}</div>}
        {l.shopUse ? <div className="lnote"><b>{l.extrasPrint === false ? "Ours, not printed" : "Ours, printed"}</b> (not on the customer&apos;s invoice)</div> : l.extras && <div className="lnote"><b>{l.extrasPrint === false ? "Not printed extras" : "Printed extras"}</b>{l.extrasFree === false ? "" : " (no charge)"}</div>}
        {l.note?.trim() && <div className="lnote">{l.note.trim()}</div>}
        {pers.length > 0 && <div className="lnote pn-note"><b>Personalization · {pers[0].loc || "Right Chest"}:</b> {pers.reduce((a, e) => a + (e.qty || 1), 0)} name{pers.length === 1 ? "" : "s"}, by size (on the name sheet too)</div>}
        <PersChips l={l} />
      </td>
      {sizes.map((z) => { const n = l.sizes?.[z as keyof typeof l.sizes]; return <td key={z} className="sz">{n ? <><b>{n}</b><i /></> : null}</td>; })}
      <td className="sz tot"><b>{q}</b><i /></td>
      <td className="sz fin"><b className="blank">0</b><i /></td>
    </tr>
  );
}

/** a garment on a compact work order (option B, Nov 13): swatch, style, name and color, its sizes ("XL 1", "S 2 · M 1"),
 *  a box for the count; extras, notes and names in a small second line */
function CompactLine({ l, colorHexes, spots = [], at = "" }: { at?: string; l: Group["lines"][number]; colorHexes?: Record<string, string>; /** a location change: where its print goes instead */ spots?: string[] }) {
  const own = (lineHex(l) || "") || colorHexes?.[ckey(l.color)] || colorHex(l.color) || (l.color ? guessHex(l.color) : "");
  const q = lineQty(l);
  const sz = SIZES.filter((z) => l.sizes?.[z as keyof typeof l.sizes]).map((z) => `${sizeLabel(z)} ${l.sizes?.[z as keyof typeof l.sizes]}`);
  const pers = persOf(l), name = l.garment || (!l.style ? l.brand || "Garment" : "");
  const x = [
    at ? `Decorated at: ${at}${spots.length ? " (location change)" : ""}` : spots.length ? `Location change: ${spots.join(", ")}` : "",
    l.shopUse ? (l.extrasPrint === false ? "Ours, not printed" : "Ours, printed") : l.extras ? (l.extrasPrint === false ? "Not printed extras" : "Printed extras") : "",
    pers.length ? `${pers.reduce((a, e) => a + (e.qty || 1), 0)} name${pers.length === 1 ? "" : "s"} on the ${pers[0].loc || "Right Chest"}` : "",
    l.note?.trim() || "",
  ].filter(Boolean).join(" · ");
  return (
    <div className="wo-cl">
      <Swatch c={own || "#c9ced6"} />
      <span className="n">{l.style ? <b>{l.style}</b> : null}{name ? ` ${name}` : ""}{l.color ? <small> · {l.color}</small> : null}</span>
      <span className="q">{sz.length ? sz.join(" · ") : q}</span>
      <i />
      {x && <span className="x">{x}</span>}
    </div>
  );
}

function CloseUp({ d, di, n, p, gi, allLight, colors, qty, page, total, footL, variant, half }: { d: Imprint; di: number; n: number; p: DocData; gi: number; allLight: boolean; colors: string; qty: number; page: number; total: number; footL: string; /** one of two close-ups on a page (CloseUpPair): no page of its own, no footer */ half?: boolean; /** this print's color change on another garment color (Oct 26) */ variant?: Variant }) {
  const { o, groups } = p;
  const des = d.design_id ? p.designs[d.design_id] : null, pic = des ? printArtUrl(p.designUrls, des.id, d) : "";
  const sz0 = printSize(d, des), sc = screensOf(d, allLight), max = p.maxes[gi]?.[di] || null;
  // visual only: no guessed size or inks on the press sheet; the press writes what ran
  const sz = d.visualOnly ? { ...sz0, label: "" } : sz0;
  const vc = variant ? variant.color.split(",")[0].trim() : "";
  const hex = vc ? verBg(groups[gi], { cw: variant?.cw, swap: variant?.swap }) || colorBg(groups[gi]?.lines || [], vc, p.colorHexes) || p.hexes[gi] || "#9aa1ab" : p.hexes[gi] || "#9aa1ab";
  // the art at 75%: scaled so it fills about three quarters of the panel, with its real measurements drawn on
  const s = sz.w && sz.h ? Math.min(4.8 / sz.w, 3.3 / sz.h) : sz.w ? 4.8 / sz.w : 0;
  const aw = s ? sz.w * s : 4.8, ah = s && sz.h ? sz.h * s : 3.3, top = 0.42;
  const inks = d.visualOnly ? [] : inkNames(d.inks).map((k) => swapInk(k, variant?.swap));
  // embroidery's own facts from the Mockup Creator (Oct 23): backing, topping, the digitized file
  const emb = d.method === "embroidery" ? d.emb || {} : null;
  const fills = d.method === "embroidery" ? ["Machine", "Hoop", ...(emb?.backing ? [] : ["Backing"]), "Trims"] : d.method === "dtf" ? ["Press temp", "Time", "Pressure", "Peel"] : ["Press", "Platen", "Flash / cure", "Off-contact"];
  const specs: [string, string][] = d.method === "embroidery"
    ? [["Size", sz.label || "—"], ["Drop", d.drop ? `${d.drop}"` : "Standard"], ["Stitches", d.stitches ? `${d.stitches.toLocaleString()}${emb?.stitchesFrom === "file" ? "" : emb?.stitchesFrom === "estimate" ? " (est.)" : ""}` : "—"], ["Threads", String(d.colors || inks.length || "—")],
      ...(emb?.backing ? [["Backing", `${emb.backing}${emb.topping && emb.topping !== "None" ? ` + ${emb.topping.replace(/ \(.*\)$/, "")}` : ""}`] as [string, string]] : []),
      ...(emb?.file ? [["File", emb.file.name] as [string, string]] : []),
      ...(emb?.puff || emb?.metallic ? [["Effects", [emb.puff && (emb.puffNote && !/all of it/.test(emb.puffNote) ? emb.puffNote : "3D puff"), emb.metallic && "Metallic"].filter(Boolean).join(", ")] as [string, string]] : [])]
    : d.supplied
      ? [["Transfers", "Customer supplied"], ["Made by", d.supplied.by || "—"], ["Their order", d.supplied.ref || "—"], ["Pieces", String(qty)]]
    : d.method === "dtf"
      ? [["Print size", sz.label || "—"], ["Drop", d.drop ? `${d.drop}"` : "Standard"], d.patch ? ["Patch", "Patch application"] : ["Transfer", "Full color"], ["Pieces", String(qty)]]
      : [["Print size", sz.label || "—"], ["Drop", d.drop ? `${d.drop}"` : "Standard"], ["Screens", sc?.n ? String(sc.n) : "—"], ["Underbase", d.printStyle === "fashion" ? "NO · fashion hit" : sc?.under ? "Yes" : "No"]];
  // the logo's colorway the print is (Swap on the order, Oct 31): its letter and name, first, so the press and the
  // machine run the right version
  if (d.colorway && des) { const L = cwLetter(des, { name: d.colorway }); specs.unshift(["Colorway", `${L ? `${L} · ` : ""}${d.colorway}`]); }
  // youth screens: the press sees both sizes and their pieces (Oct 31, Nick picked the table, option C)
  const grp = groups[gi];
  if (grp && !d.visualOnly && youthSplit(grp, d)) {
    const ysz = printSize({ ...d, size: d.youth?.size || "" }, des);
    // which sizes go on which screens (Dec 1, Nick, #50258: "YXS and YS get a setup, then YM and up get the larger size…
    // it needs to be on the work order"): each set's sizes, its pieces and its print size
    const yp = grp.lines.reduce((a, l) => a + youthPcs(grp, l), 0), ap = grp.lines.reduce((a, l) => a + lineQty(l), 0) - yp, ss = screenSizes(grp);
    const at = specs.findIndex(([k]) => k === "Print size" || k === "Size");
    if (at >= 0) specs.splice(at, 1, [`${ss.adult || "Adult"} · ${ap} pcs`, `${sz.label || "—"}${d.method === "screen" ? " · large screens" : ""}`], [`${ss.youth || "Youth"} · ${yp} pcs`, `${ysz.label || "—"}${d.method === "screen" ? " · small screens" : ""}`]);
  }
  // some sizes on DTF transfers (Nov 25 2026, #50048): the press skips them; the transfers are the same art at their size
  const dtfP = grp && !d.visualOnly && d.method === "screen" ? dtfPart(grp, d) : null;
  if (dtfP) specs.push(["DTF transfers", `${dtfP.text} · press skips these`]);
  const inkRows = d.method === "dtf" ? [] : inks.length ? inks : Array.from({ length: d.colors >= FULL_COLOR ? 0 : Math.max(1, d.colors || 1) }, () => "");
  return (
    <Wrap half={half}>
      <div className="p2h"><div className="t disp">{o.nickname} · #{o.number}</div><div className="r">Print {di + 1} of {n} · {qty} pcs{colors ? ` · ${colors}` : ""}{groups.length > 1 ? ` · ${groups[gi].name || `Group ${gi + 1}`}` : ""}</div></div>
      <div className="loc"><div className="n disp">{(spotsLabel(d, groups[gi]?.lines || []) || "Print").toUpperCase()}</div><div className="m">{methodLabel(d)} · {colorsLabel(d)} · {dropLabel(d)}</div>{hasSpotChange(d, groups[gi]?.lines || []) && <div className="m"><b>Location change:</b> {spotLines(d, groups[gi].lines).map((x) => `${x.letter} · ${x.spot}: ${x.what}`).join("  ⟳  ")} · same file</div>}{variant && <div className="doc-cctag">{variant.cw ? `COLORWAY ${des ? `${cwLetter(des, { name: variant.cw })} ` : ""}· ${variant.cw.toUpperCase()} · ON ${variant.color.toUpperCase()}` : `${changeWord(d.method).toUpperCase()} · ${variant.color.toUpperCase()}`}</div>}</div>
      {d.supplied ? (
        // their placement reference, big: the press follows it (Oct 27, Nick)
        <div className="art" style={{ background: "#fff" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {(p.mockups[gi] || [])[0] ? <img src={p.mockups[gi][0]} alt="Placement reference" style={{ position: "absolute", inset: "0.1in", width: "calc(100% - 0.2in)", height: "calc(100% - 0.2in)", objectFit: "contain" }} /> : <div className="none">No placement reference uploaded</div>}
        </div>
      ) : <div className={"art" + (isDark(hex) ? " dark" : "")} style={{ background: hex }}>
        {max && s > 0 && <div className="area" style={{ top: `${top}in`, width: `${max.w * s}in`, height: `${max.h * s}in` }}><span>max {max.w}&quot; × {max.h}&quot;{max.on ? ` on the ${max.on}` : ""}</span></div>}
        {pic && d.method === "embroidery" && emb?.file?.path
          // embroidery with its DST: the logo as it sews, thread by thread (Oct 27, Nick), the art until it's drawn
          ? <DstPicture path={emb.file.path} colors={dstColorsOf(d)} art={pic} className="wo-dst" style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", top: `${top}in`, width: `${aw}in`, height: `${ah}in` }}
              fallback={<ArtPic d={d} des={des} pic={pic} hires={des ? p.designFiles?.[des.id] : undefined} swap={variant?.swap} style={{ top: `${top}in`, width: `${aw}in`, height: `${ah}in` }} />} />
          : pic ? <ArtPic d={d} des={des} pic={pic} hires={des ? p.designFiles?.[des.id] : undefined} swap={variant?.swap} style={{ top: `${top}in`, width: `${aw}in`, height: `${ah}in` }} /> : <div className="none">No art picked for this print</div>}
        {pic && sz.w > 0 && <div className="dimw" style={{ top: `${top + ah + 0.06}in`, width: `${aw}in` }}>{sz.w.toFixed(2)}&quot;</div>}
        {pic && sz.h > 0 && <div className="dimh" style={{ top: `${top}in`, height: `${ah}in`, left: `calc(50% + ${aw / 2 + 0.14}in)` }}>{sz.h.toFixed(2)}&quot;</div>}
      </div>}
      <div className="specs">
        {specs.map(([k, v]) => <div className="sp" key={k}><div className="lbl">{k}</div><div className="v">{v}</div></div>)}
        {fills.map((k) => <div className="sp" key={k}><div className="lbl">{k}</div><div className="v fill" /></div>)}
      </div>
      {d.method === "embroidery" && emb?.file?.ws?.threads.length ? (
        // the digitizer's worksheet: each thread on its needle, then the stops in order (Oct 23, PBF: 12 threads, 58 stops)
        <>
          <table className="ink">
            <thead><tr><th style={{ width: ".55in" }}>Needle</th><th>Thread</th><th className="w">Stitches</th><th className="w">Stops</th><th style={{ width: ".7in" }}>Threaded</th></tr></thead>
            <tbody>{needleThreads(emb.file.ws, d.inks || "").map((nt) => { const t = emb.file!.ws!.threads.find((x) => x.needle === nt.needle)!; return <tr key={nt.needle + nt.label}><td><b>{nt.needle}</b></td><td><Swatch c={nt.hex} /><b>{nt.label}</b>{nt.from !== "sheet" && t?.name ? <small>worksheet: {t.name}</small> : null}</td><td>{t?.stitches.toLocaleString()}</td><td>{t?.stops}</td><td><span className="cb" /></td></tr>; })}</tbody>
          </table>
          {emb.file.ws.sequence.length > 1 && <div className="n2"><b>Stop order (needles):</b> {emb.file.ws.sequence.map((x) => x.needle).join(" → ")} <span className="faint">· {emb.file.ws.stops} stops, {emb.file.ws.trims} trims</span></div>}
        </>
      ) : d.method === "embroidery" ? (
        <table className="ink">
          <thead><tr><th style={{ width: ".4in" }}>#</th><th>Thread</th><th className="w">Needle</th><th style={{ width: ".7in" }}>Done</th></tr></thead>
          <tbody>{inkRows.map((k, i) => <tr key={i}><td><b>{i + 1}</b></td><td>{k ? <><Swatch c={threadByName(k)?.hex || colorHex(k) || "#ccc"} /><b>{k}</b>{threadByName(k)?.pms.length ? <small>PMS {threadByName(k)!.pms[0].replace(/^PMS\s*/i, "")}</small> : null}</> : null}</td><td /><td><span className="cb" /></td></tr>)}</tbody>
        </table>
      ) : inkRows.length > 0 || sc?.under ? (
        <table className="ink">
          <thead><tr><th style={{ width: ".4in" }}>#</th><th>Ink</th><th className="w">Mesh</th><th className="w">Squeegee</th><th className="w">Strokes</th><th style={{ width: ".7in" }}>Mixed</th></tr></thead>
          <tbody>
            {sc?.under && <tr><td><b>UB</b></td><td><Swatch c="#ffffff" /><b>White underbase</b><small>flash after</small></td><td /><td /><td /><td><span className="cb" /></td></tr>}
            {inkRows.map((k, i) => <tr key={i}><td><b>{i + 1}</b></td><td>{k ? <><Swatch c={colorHex(k) || "#ccc"} /><b>{k}</b>{inkLine(k) && <small>{inkLine(k)}</small>}{d.printStyle === "fashion" && <small>print · flash · print</small>}</> : null}</td><td /><td /><td /><td><span className="cb" /></td></tr>)}
          </tbody>
        </table>
      ) : null}
      {/* a fashion hit / soft hand: what the press does differently (Oct 16, Nick) */}
      {(d.printStyle === "fashion" || d.softHand) && <div className="n2 hit">{d.printStyle === "fashion" && <><span className="flag">FASHION HIT</span> No underbase. Print, flash, print each color through the same screen (2 hits).</>}{d.softHand && <>{d.printStyle === "fashion" ? " " : ""}<span className="flag">SOFT HAND</span> Mix soft hand additive into each ink.</>}</div>}
      {/* puff ink (Oct 30): what the press does differently */}
      {d.method === "screen" && d.puff && <div className="n2 hit"><span className="flag">PUFF INK</span> Puff print. {needsUnderbase(d) ? "Underbase set on this print." : "No underbase."}</div>}
      {d.oversize && <div className="n2 hit"><span className="flag">OVERSIZED</span> {d.size || "Past the normal max"}: harder to run. Check the platen and registration.</div>}
      {/* a color change (Oct 24): this print in another ink on a garment color */}
      {inkChanges(livePrint(d, o.groups[gi]?.lines)).length > 0 && <div className="n2"><b>{changeWord(d.method).toUpperCase()}:</b> {inkChangesText(livePrint(d, o.groups[gi]?.lines))}</div>}
      {/* a color change across variations (Oct 27): the same screens as a print in another group */}
      {!d.visualOnly && d.changeOf && (() => {
        const g = p.groups.find((x) => (x.imprints || []).some((y) => y.id === d.changeOf!.imprint));
        const ch = Object.entries(d.changeOf.inks || {});
        return <div className="n2"><b>{changeWord(d.method).toUpperCase()}:</b> same screens as {g?.name || "another group"}{g?.lines?.[0]?.color ? ` (${g.lines[0].color})` : ""}. {ch.map(([a, b]) => (!b.trim() ? `${a} not printed` : b.trim().toLowerCase() === a.trim().toLowerCase() ? `${a} stays` : `${b} instead of ${a}`)).join("; ")}.</div>;
      })()}
      {/* prints differently by shirt color (Oct 21, Nick): the screens left off on some colors */}
      {Object.keys(d.byColor?.skip || {}).length > 0 && <div className="n2 warn">BY SHIRT COLOR: {Object.entries(d.byColor!.skip).map(([c, n]) => `${c} shirts: skip ${n.join(" + ")} (pull the screen or don't flood it)`).join(". ")}</div>}
      {(d.confirm?.size || d.confirm?.ink) && <div className="n2 warn">CONFIRM {[d.confirm.size && "SIZE", d.confirm.ink && "INK"].filter(Boolean).join(" & ")} BEFORE PRINTING{d.confirm.why ? `: ${d.confirm.why}` : ""}</div>}
      {shopNotes(d.notes) && <div className="n2"><b>Notes:</b> {shopNotes(d.notes)}</div>}
      {(d.artChanges || []).length > 0 && <div className="n2"><b>Art changed for this print:</b> {d.artChanges!.join("; ")}</div>}
      {!half && <div className="foot"><span>{footL}</span><span>Page {page} of {total}</span></div>}
    </Wrap>
  );
}
/** a close-up as its own page, or half of a page shared with the next print's */
function Wrap({ half, children }: { half?: boolean; children?: ReactNode }) {
  return half ? <div className="cu-half">{children}</div> : <section className="sheet">{children}</section>;
}

// ───────────────────────────── art proof ─────────────────────────────
/**
 * The art proof PDF for the customer to approve (Oct 20, Nick: "a good proof, very visual, that has the images all
 * blown up, shows the imprint size and color… very similar to the work order, except much larger images, and it doesn't
 * need the count"). Per group: a cover with the first mockup, the prints, the garments and the approval box; the other
 * mockups two to a page; then each print up close on the shirt color with its size, placement and inks. No prices,
 * no quantities.
 */
/**
 * The proof for paper printing (Nick, Nov 25 2026, #50226 business cards: "the outside of the box needs to have like a
 * black line… shows like front, back, basically on paper printing"): one page per item, the front and the back side by
 * side at the piece's own shape, a black line where it's cut, the bleed (red, dashed) and the safe area (blue, dashed),
 * then its size, stock, ink and quantity.
 */
function PaperProof(p: DocData & { printed: string; version?: number }) {
  const { o, cust, groups } = p;
  const who = [cust.company || cust.name, cust.company && cust.name && cust.name !== cust.company ? cust.name : ""].filter(Boolean).join(" · ");
  const items = groups.flatMap((g) => g.lines).filter((l) => (l.spec as SimpleSpec | undefined)?.kind === "paper");
  return (<>
    <style>{`
      .pp-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(3.2in,1fr));gap:.35in;margin-top:.25in}
      .pp-cards.stack{grid-template-columns:1fr;justify-items:center;gap:.25in}
      .pp-cards.stack > div{width:100%}
      .pp-side{font-size:10pt;color:#555;margin:0 0 .06in}
      .pp-bleed{position:relative;padding:.12in;border:1px dashed #c33}
      .pp-card{position:relative;border:1.5px solid #111;background:#fff;overflow:hidden}
      .pp-card img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
      .pp-safe{position:absolute;inset:.12in;border:1px dashed #3a7bd5;pointer-events:none;z-index:1}
      .pp-none{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#999;font-size:10pt}
      .pp-dim{font-size:9pt;color:#555;text-align:center;margin-top:.05in}
      .pp-key{display:flex;gap:.25in;flex-wrap:wrap;font-size:8.5pt;color:#555;margin-top:.2in}
      .pp-kv{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.12in;margin-top:.2in;font-size:10pt}
      .pp-kv span{display:block;color:#777;font-size:8.5pt}
      .pp-ok{margin-top:.3in;border-top:1px solid #ddd;padding-top:.12in;font-size:10pt;color:#555;display:flex;gap:.4in}
    `}</style>
    {items.map((l, i) => {
      const s = (l.spec || {}) as SimpleSpec, sz = paperSize(s.size), pics = p.paper?.[l.id] || {};
      const ratio = sz ? `${sz.w} / ${sz.h}` : "3.5 / 2", dim = sz ? `${sz.w}" × ${sz.h}"` : s.size || "";
      const both = twoSided(s) || !!pics.back;
      // a wide piece (a business card, a postcard): front over back, each as big as the page takes (Nick, Nov 25: "stacked
      // on front and back so that they can be bigger and fill the whole page"); a tall one (a flyer) side by side
      const wide = !sz || sz.w >= sz.h, cardW = wide ? Math.min(6.4, 3.0 * (sz ? sz.w / sz.h : 1.75)) : 0;
      const side = (label: string, url?: string, blank?: string) => (
        <div>
          <p className="pp-side" style={cardW ? { width: `${cardW}in`, margin: "0 auto .06in" } : undefined}>{label}</p>
          <div className="pp-bleed" style={cardW ? { width: `${cardW}in`, margin: "0 auto" } : undefined}><div className="pp-card" style={{ aspectRatio: ratio }}>
            {url ? <img src={url} alt={label} /> : <div className="pp-none">{blank || "Art coming"}</div>}
            <div className="pp-safe" />
          </div></div>
          {dim && <div className="pp-dim">{dim}</div>}
        </div>
      );
      return (
        <section className="sheet pf" key={l.id}>
          <div className="p2h"><div className="t disp">{l.garment || "Item"}</div><div className="r">Proof{p.version ? ` v${p.version}` : ""} · #{o.number} · page {i + 1} of {items.length}</div></div>
          {who && <div style={{ fontSize: "10pt", color: "#555" }}>{who}{o.nickname ? ` · ${o.nickname}` : ""}</div>}
          <div className={"pp-cards" + (wide ? " stack" : "")}>
            {side("Front", pics.front)}
            {both ? side("Back", pics.back, "Back art coming") : side("Back", undefined, "Blank")}
          </div>
          <div className="pp-key"><span><b style={{ color: "#111" }}>━</b> trim (where it&apos;s cut)</span><span style={{ color: "#c33" }}>┄ bleed: color runs past here</span><span style={{ color: "#3a7bd5" }}>┄ safe area: keep words inside</span></div>
          <div className="pp-kv"><div><span>Size</span>{dim || "—"}</div><div><span>Stock</span>{s.stock || "—"}</div><div><span>Ink</span>{s.ink || "—"}</div><div><span>Quantity</span>{lineQty(l).toLocaleString()}</div></div>
          {s.details && <div style={{ fontSize: "10pt", marginTop: ".1in" }}>{s.details}</div>}
          <div className="pp-ok"><span>Approved by ______________________</span><span>Date ________</span></div>
        </section>
      );
    })}
  </>);
}

export function ProofDoc(p: DocData & { printed: string; version?: number }) {
  const { o, cust, groups } = p;
  // paper printing (business cards, postcards, flyers): its own proof, front and back of each piece
  if (groups.some((g) => g.lines.some((l) => (l.spec as SimpleSpec | undefined)?.kind === "paper")) && groups.every((g) => g.lines.every((l) => (l.spec as SimpleSpec | undefined)?.kind === "paper"))) return <PaperProof {...p} />;
  const sh = p.settings.shop;
  const who = [cust.company || cust.name, cust.company && cust.name && cust.name !== cust.company ? cust.name : ""].filter(Boolean).join(" · ");
  const due = day(o.due_date, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  // pages: per group a cover, then the mockups after the first (two to a page), then one per print
  const plan = groups.map((g, gi) => {
    const mk = p.mockups[gi] || [];
    const extra: string[][] = [];
    // every mockup on its own page, the full width of the page, all the same size (Oct 20, Nick: "I'd like the shirt
    // images to be larger")
    // one page per garment, not per line: lines of the same style and color (Hutchins' Frisco and McKinney, both
    // Heather Autumn) are the same picture (Oct 22, Nick on #40096: "there's two black shirts… two autumn shirts")
    const shown0 = g.lines.filter((l) => l.style || l.color);
    const key = (i: number) => { const l = shown0[i]; return l ? `${(l.style || "").trim().toLowerCase()}|${(l.color || "").trim().toLowerCase()}` : `#${i}`; };
    // which garments each picture shows. A logo mockup (Group.mockupKind "logo") is one picture per version of the
    // print, the garments that print the same way sharing it, in the order the Mockup Creator saves them (Nov 23,
    // Amanda, #50195: 2 pictures for 3 garments, so the hoodie's white version was captioned "Graphite Heather" and the
    // hoodie had no page); any other mockup is one picture per garment, in the lines' order
    const sold = shown0.filter((l) => lineQty(l) > 0 || shown0.length === 1);
    const verKey = (l: Group["lines"][number]) => g.imprints.map((im) => JSON.stringify(inksFor(im.inkBy, inkKeyOf(l)) || {})).join("|");
    const vers: Group["lines"][number][][] = [];
    if (g.mockupKind === "logo") for (const l of sold) { const v = vers.find((x) => verKey(x[0]) === verKey(l)); if (v) v.push(l); else vers.push([l]); }
    const picLines = (i: number): Group["lines"][number][] => g.mockupKind === "logo" ? (vers[i] || []) : shown0[i] ? [shown0[i]] : [];
    const seen = new Set([key(0)]), idx: number[] = [];
    for (let i = 1; i < mk.length; i++) { const k = g.mockupKind === "logo" ? `v${i}` : key(i); if (seen.has(k)) continue; seen.add(k); idx.push(i); extra.push([mk[i]]); }
    const pcols = [...new Set(g.lines.filter((l) => lineQty(l) > 0 && l.color).map((l) => inkKeyOf(l)))] as string[];
    const pvars = g.imprints.map((d) => variantsOf(d, pcols));
    return { mk, extra, idx, prints: g.imprints.length, pvars, picLines };
  });
  // a group with a blacklight ink gets one more page: the mockup in daylight beside how it looks under a blacklight
  // (Nick, Nov 24 2026, #50225: "it just needs to show to the customer somehow that we're doing that")
  // (and one for each effect ink: glow in the dark beside blacklight, Nick Nov 25 2026)
  const effsOf = (g: Group): EffectInk[] => (g.sample?.follows ? [] : [...new Map(g.imprints.filter((d) => !d.visualOnly).flatMap((d) => effectsOn(d)).map((e) => [e.key, e])).values()]);
  // the names for the customer to check, by garment and size (Amanda, Dec 7 2026, #40415)
  const pBlocks = nameBlocks(groups.filter((g) => !g.sample?.follows)), pPages = namePages(pBlocks), pRest = pBlocks.length ? noNames(groups) : [];
  const total = plan.reduce((a, x, gi) => a + 1 + x.extra.length + x.prints + effsOf(groups[gi]).length, 0) + pPages.length;
  let page = 0;
  const foot = () => { page++; return <div className="foot"><span>Art proof{p.version ? ` v${p.version}` : ""} · #{o.number} {o.nickname}{who ? ` · ${who}` : ""}</span><span>Page {page} of {total}</span></div>; };
  /** one print's line under a mockup: on the cover every garment's sizes (adult and youth); on a garment's own page, the
   *  size it prints at on that garment (Oct 31, Nick: the youth page "with nothing on it… put the youth information below") */
  const printLine = (g: Group, d: Imprint, on?: Group["lines"][number]) => {
    const des = d.design_id ? p.designs[d.design_id] : null, ink = d.visualOnly ? [] : on ? inksOnColor(d, inkKeyOf(on)).map((x) => x.name) : inkNames(d.inks);
    const split = youthSplit(g, d), yOn = on ? youthPcs(g, on) : 0, kid = !!on && yOn > 0 && yOn >= lineQty(on), both = !!on && yOn > 0 && !kid;
    const ss = split ? screenSizes(g) : null;
    const sz = printSize(split && kid ? { ...d, size: d.youth?.size || "" } : d, des);
    const yLabel = (d.youth?.size || "").replace(/\s*wide$/, "");
    const tail = d.visualOnly ? null : !on
      ? (split ? <> · {ss?.youth || "Youth"} <b>{yLabel}</b> (own screen)</> : g.youthSet && d.youth?.same ? " · youth same screen" : null)
      : split ? (both ? <> · {ss?.youth} at <b>{yLabel}</b> on the small screens</> : kid ? " · youth screen" : " · adult screen") : g.youthSet && d.youth?.same && kid ? " · same screen as adult" : null;
    return (
      <div className="pf-pr" key={d.id}>
        <b>{spotsLabel(d, g.lines) || d.location}</b> · {d.visualOnly ? matchPrevText(d) : <>{printHow(d)}{sz.label ? <> · {split && (!on || both) ? `${ss?.adult || "Adult"} ` : ""}<b>{sz.label}</b></> : null}{tail}</>}
        {ink.length > 0 && <div className="pf-inks">{ink.map((k) => <span key={k}><Swatch c={colorHex(k) || "#ccc"} />{k}</span>)}</div>}
      </div>
    );
  };
  const blPage = (g: Group, gi: number, mk: string[], gname: string) => {
    const effs = effsOf(g);
    if (!effs.length) return null;
    const hex = p.hexes[gi] || "#9aa1ab";
    return <>{effs.map((e) => {
      const views = p.effectViews?.[e.key] || (e.key === "blacklight" ? p.blacklight : undefined) || [];
      const where = g.imprints.filter((d) => hasEffect(d, e.key)).map((d) => d.location).join(", ");
      const how = e.key === "glow" ? "It charges in light and glows in the dark." : "It glows under UV (black) light and is clear or faint in daylight.";
      return (
        <section className="sheet pf" key={e.key}>
          <div className="p2h"><div className="t disp">{e.view}{gname ? ` · ${gname}` : ""}</div><div className="r">#{o.number} · {o.nickname}</div></div>
          <div className="pf-bl">
            <figure>{mk[0] ? <img src={mk[0]} alt="In daylight" /> : <div className="none" style={{ background: hex }}>Mockup coming</div>}<figcaption>In daylight</figcaption></figure>
            <figure className="uv">{views[0] ? <img src={views[0]} alt={e.view} /> : <div className="none">{e.view} view coming</div>}<figcaption>{e.view}</figcaption></figure>
          </div>
          {views.slice(1).map((u) => <div className="pf-mk sumd one" key={u}><img src={u} alt={e.view} /></div>)}
          <div className="pf-pr"><Swatch c={colorHex(e.ink)} /><b>{e.ink} ink</b>{where ? ` · ${where}` : ""}: printed on its own screen. {how}</div>
          {foot()}
        </section>
      );
    })}</>;
  };
  const approved = o.approved_at ? `${o.approved_name || "Approved"}, ${new Date(o.approved_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" })}` : "";
  return (
    <>
      <ArtFit />
      {groups.map((g, gi) => {
        // a run's pre-production sample is the run's own art: no proof page of its own
        if (g.sample?.follows) return null;
        const { mk, extra, idx, picLines } = plan[gi];
        const vtiles0 = g.mockupKind === "logo" ? versionTiles(g, p.designs, p.designUrls) : [];
        const vtiles = vtiles0.length > 1 && mk.length < vtiles0.length ? vtiles0 : [];
        const hex = p.hexes[gi] || "#9aa1ab";
        const shown = g.lines.filter((l) => l.style || l.color);
        const lines = shown.filter((l) => lineQty(l) > 0 || shown.length === 1);
        // each mockup picture is one garment (in the order they were saved)
        // a picture of many garments (a logo mockup over a whole job: #50419's 125 garments, Amanda, Dec 21: "very messed
        // up… so you could read the items, preferably in one column") is summed up under it, and the garments are listed
        // on pages of their own, one column, one line each (MANY_G)
        const MANY_G = 8;
        // lines of one garment are added up, but a garment color's own version (GLine.cw, other inks) is its own garment with
        // its own count (Dec 28, Amanda, #50482: the 169 PMS 291 and 223 white F260 White showed as one 392)
        const gKey = (l: Group["lines"][number]) => `${l.brand}|${l.style}|${inkKeyOf(l)}`.toLowerCase();
        const distinctOf = (ls: Group["lines"]) => ls.filter((l, k, a) => a.findIndex((y) => gKey(y) === gKey(l)) === k);
        const capOf = (i: number) => { const ls = picLines(i), dl = distinctOf(ls); if (dl.length > MANY_G) { const st = new Set(dl.map((l) => (l.style || l.brand || "").toLowerCase())).size, pcs = ls.reduce((a, l) => a + lineQty(l), 0); return `${dl.length} garments · ${st} style${st === 1 ? "" : "s"} · ${pcs} pcs`; } const by = new Map<string, string[]>(); for (const l of ls) { const k = [l.brand, l.style].filter(Boolean).join(" "); by.set(k, [...(by.get(k) || []), ...(l.color && !(by.get(k) || []).includes(l.color) ? [l.color] : [])]); } return [...by].map(([k, cs]) => [k, cs.join(", ")].filter(Boolean).join(" · ")).join(" / "); };
        const gname = groups.filter((x) => !x.sample?.follows).length > 1 ? (g.name?.trim() || `Group ${gi + 1}`) : "";
        const sameG = (y: Group["lines"][number], l: Group["lines"][number]) => gKey(y) === gKey(l);
        /** a garment's sizes, every line of the same garment and color added up: "S 1 · M 2 · L 6 · 16 pcs" */
        // a one-size garment sold in fitted sizes (a cap's S/M and L/XL: each its own line, "Size S/M" in its note) shows by
        // that size, not "OS 30" (Amanda, Dec 14, #50350: "we need to show both sizes")
        const fitted = (y: Group["lines"][number]) => (y.note || "").match(/^\s*size\s+([A-Za-z0-9/+-]{1,10})\b/i)?.[1]?.toUpperCase() || "";
        const sizesOf = (l: Group["lines"][number]) => { const same = g.lines.filter((y) => sameG(y, l)); const sz: (readonly [string, number])[] = SIZES.map((z) => [z, same.filter((y) => z !== "OS" || !fitted(y)).reduce((a, y) => a + (+(y.sizes?.[z] || 0)), 0)] as const).filter(([, n]) => n > 0); for (const y of same) { const f = fitted(y), q = +(y.sizes?.OS || 0); if (f && q > 0) { const at = sz.findIndex(([z]) => z === f); if (at >= 0) sz[at] = [f, sz[at][1] + q]; else sz.push([f, q]); } } return sz.length ? `${sz.map(([z, n]) => `${z} ${n}`).join(" · ")} · ${sz.reduce((a, [, n]) => a + n, 0)} pcs` : ""; };
        /** the garment on this page: "Garment 1 of 3", its name and color, its sizes */
        const garmentBox = (l: Group["lines"][number], i: number, n: number) => <>
          <div className="lbl">{n > 1 ? `Garment ${i + 1} of ${n}` : "Garment"}</div>
          <div className="pf-pr"><Swatch c={(lineHex(l) || "") || colorHex(l.color) || guessHex(l.color) || "#ccc"} /><b className="nw">{[l.brand, l.style].filter(Boolean).join(" ") || "Garment"}</b>{l.color ? <> <span className="nw">· {l.color}</span></> : ""}</div>
          {sizesOf(l) && <div className="pf-pr faint pf-szs">{sizesOf(l).split(" · ").map((x, k) => <span key={k}>{k ? " · " : ""}<span className="nw">{x}</span></span>)}</div>}
        </>;
        // every garment on the pictures, once, for "Garment 2 of 3"
        const allG = mk.flatMap((_, i) => picLines(i)).filter((l, i, a) => a.findIndex((y) => sameG(y, l)) === i);
        const manyG = distinctOf(lines).length > MANY_G;
        const boxes = (i: number) => {
          const ls = picLines(i).filter((l, k, a) => a.findIndex((y) => sameG(y, l)) === k);
          if (ls.length > MANY_G) return <><div className="lbl">Garments</div><div className="pf-pr"><b>{capOf(i)}</b></div><div className="pf-pr faint">Every garment, its color and sizes are listed on the pages after this one.</div></>;
          return ls.map((l) => <div key={l.id}>{garmentBox(l, allG.findIndex((y) => sameG(y, l)), Math.max(allG.length, 1))}</div>);
        };
        /** a garment's name without its style number at the end ("Carhartt Gilliam Vest", not "… CT102286") */
        const gName = (l: Group["lines"][number]) => { const st = (l.style || "").trim(); let n = (l.garment || l.brand || "").trim(); if (st && n.toLowerCase().endsWith(st.toLowerCase())) n = n.slice(0, n.length - st.length).replace(/[\s.]+$/, ""); return n; };
        /** the whole list, one column, one line a garment (style, color, sizes, pieces), about 32 to a page */
        const listRows = distinctOf(lines);
        const listPages: (typeof listRows)[] = [];
        for (let k = 0; k < listRows.length; k += 32) listPages.push(listRows.slice(k, k + 32));
        const listSheets = manyG ? listPages.map((rows, pi) => (
          <section className="sheet pf" key={"gl" + pi}>
            <div className="p2h"><div className="t disp">Garments{listPages.length > 1 ? ` · ${pi + 1} of ${listPages.length}` : ""}{gname ? ` · ${gname}` : ""}</div><div className="r">#{o.number} · {o.nickname}</div></div>
            <table className="pf-gl"><thead><tr><th>#</th><th>Garment</th><th>Color</th><th>Sizes</th><th>Pcs</th></tr></thead>
              <tbody>{rows.map((l, k) => { const sz = sizesOf(l).split(" · "); const pcs = sz.pop() || ""; return (
                <tr key={l.id}><td className="faint">{pi * 32 + k + 1}</td><td><b>{l.style || ""}</b> <span className="faint">{gName(l)}</span></td>
                  <td><Swatch c={(lineHex(l) || "") || colorHex(l.color) || guessHex(l.color) || hex} /> {l.color}</td><td className="nw">{sz.join(" · ")}</td><td className="nw">{pcs.replace(/ pcs$/, "")}</td></tr>); })}</tbody>
            </table>
            {foot()}
          </section>
        )) : null;
        return (
          <div key={g.id}>
            <section className="sheet pf pf-cover">
              <div className="top">
                <div className="brand"><img src={sh.logoUrl || "/brand/fbs-logo.svg"} alt={sh.name} />
                  {(sh.phone || sh.email) && <div className="sub">{[fmtPhone(sh.phone), sh.email].filter(Boolean).join(" · ")}</div>}</div>
                <div className="doc"><div className="k disp">Art Proof</div><div className="n">#{o.number}{p.version ? ` · Version ${p.version}` : ""}{gname ? ` · ${gname}` : ""}</div><div className="meta">Prepared {p.printed}</div>
                  {approved && <div className="stamp">APPROVED</div>}</div>
              </div>
              <div className="pf-who">
                <div><div className="lbl">For</div><b>{cust.company || cust.name || "—"}</b><div className="faint">{[cust.company && cust.name && cust.name !== cust.company ? cust.name : "", cust.email].filter(Boolean).join(" · ")}</div></div>
                <div><div className="lbl">Job</div><b>{o.nickname || "—"}</b>{o.po_number && <div className="faint">PO {o.po_number}</div>}</div>
                <div><div className="lbl">In hands</div><b>{due || "To be set"}</b><div className="faint">{DELIVERY[o.delivery_method] || "Pickup"}</div></div>
              </div>
              {/* the first garment's mockup on the cover (Oct 20, Nick: "I still want the first garment selected to be the
                  mock-up on the first page"); the other garments follow, one to a page, full width */}
              {/* a logo mockup with fewer pictures than versions (a version made after the pictures were saved, #50482): each
                  version's logo in its own ink, lettered as on the work order, instead of one stale picture */}
              {vtiles.length > 1 ? (
                <div className={"pf-hero pf-vt n" + Math.min(4, vtiles.length)}>
                  {vtiles.slice(0, 4).map((t) => (
                    <div className="pf-vt-c" key={t.v.letter}>
                      <PrintThumb d={t.des} url={t.url} colorwayArt={t.cwArt} print={{ inkMap: t.map ? { map: t.map } : undefined }} lines={t.ls} />
                      <span className="wo-vt-l"><b className="pf-vt-l">{t.v.letter}</b>{t.v.ink} · {tileOn(t)} ({t.qty} pcs){t.lost ? " · shown on gray" : ""}</span>
                    </div>
                  ))}
                </div>
              ) : <div className="pf-hero">
                {mk[0] ? <img src={mk[0]} alt="Mockup" /> : <div className="none" style={{ background: hex }}>Mockup coming</div>}
                {mk[0] && capOf(0) && <span>{capOf(0)}</span>}
              </div>}
              <div className="pf-sum">
                <div>
                  <div className="lbl">Prints</div>
                  {g.imprints.length === 0 && <div className="pf-pr">No prints on this group.</div>}
                  {g.imprints.map((d) => printLine(g, d))}
                </div>
                <div>
                  {/* each page shows only the garment on it, numbered (Nov 6, Nick: "each page should just have the only
                      garment that's on there… garment one, athletic heather, these sizes"); with no mockup yet, all of them */}
                  {vtiles.length > 1 ? <><div className="lbl">Garments</div>{distinctOf(lines).map((l) => { const t = vtiles.find((x) => x.ls.some((y) => gKey(y) === gKey(l))); return <div key={l.id}><div className="pf-pr">{t ? <b className="pf-vt-l">{t.v.letter}</b> : null}<Swatch c={(lineHex(l) || "") || colorHex(l.color) || guessHex(l.color) || hex} /><b className="nw">{[l.brand, l.style].filter(Boolean).join(" ") || "Garment"}</b>{l.color ? <> <span className="nw">· {l.color}</span></> : ""}{t ? <span className="faint"> · {t.v.ink}</span> : null}</div>{sizesOf(l) && <div className="pf-pr faint pf-szs">{sizesOf(l).split(" · ").map((x, k) => <span key={k}>{k ? " · " : ""}<span className="nw">{x}</span></span>)}</div>}</div>; })}</>
                  : mk[0] && picLines(0).length ? boxes(0) : manyG ? <><div className="lbl">Garments</div><div className="pf-pr"><b>{listRows.length} garments · {lines.reduce((a, l) => a + lineQty(l), 0)} pcs</b></div><div className="pf-pr faint">Listed on the pages after this one.</div></> : <>
                    <div className="lbl">Garments</div>
                    {lines.filter((l, i) => lines.findIndex((y) => sameG(y, l)) === i).map((l) => <div key={l.id}><div className="pf-pr"><Swatch c={(lineHex(l) || "") || colorHex(l.color) || guessHex(l.color) || hex} /><b className="nw">{[l.brand, l.style].filter(Boolean).join(" ") || "Garment"}</b>{l.color ? <> <span className="nw">· {l.color}</span></> : ""}</div>{sizesOf(l) && <div className="pf-pr faint pf-szs">{sizesOf(l).split(" · ").map((x, k) => <span key={k}>{k ? " · " : ""}<span className="nw">{x}</span></span>)}</div>}</div>)}
                  </>}
                </div>
              </div>
              {/* no approval box on the PDF (Oct 29, Nick: "take the approval out… we're going to use this system"): the
                  customer approves on their proof page (/proof/…); the mockup takes the room */}
              {approved && <div className="pf-appr">Approved: {approved}</div>}
              {foot()}
            </section>
            {listSheets}
            {(vtiles.length ? [] : extra).map((pair, xi) => (
              <section className="sheet pf" key={"m" + xi}>
                <div className="p2h"><div className="t disp">{capOf(idx[xi]) || "Mockup"}{gname ? ` · ${gname}` : ""}</div><div className="r">#{o.number} · {o.nickname}</div></div>
                {pair.map((u) => <div className={"pf-mk sumd" + (pair.length === 1 ? " one" : "")} key={u}><img src={u} alt="Mockup" /></div>)}
                {(() => {
                  // this garment's own prints and sizes under its picture, like the cover's
                  const l = picLines(idx[xi])[0];
                  return l && (
                    <div className="pf-sum">
                      <div><div className="lbl">Prints</div>{g.imprints.length === 0 ? <div className="pf-pr">No prints on this group.</div> : g.imprints.map((d) => printLine(g, d, l))}</div>
                      <div>{boxes(idx[xi])}</div>
                    </div>
                  );
                })()}
                {foot()}
              </section>
            ))}
            {blPage(g, gi, mk, gname)}
            {g.imprints.map((d, di) => (
              <div key={d.id} style={{ display: "contents" }}>
                <ProofPrint d={d} di={di} n={g.imprints.length} p={p} gi={gi} gname={gname} foot={foot()} />
              </div>
            ))}
          </div>
        );
      })}
      {pPages.map((blocks, i) => (
        <section className="sheet pf pf-names" key={"names" + i}>
          <div className="p2h"><div className="t disp">Names to check{pPages.length > 1 ? ` · ${i + 1} of ${pPages.length}` : ""}</div><div className="r">#{o.number} · {o.nickname}</div></div>
          {i === 0 && <p className="pn-intro">Every name we&apos;ll put on your garments, by garment and size. Please check each one before you approve, and tell us if anything needs to change.</p>}
          <NameSheet cols={blocks} rest={i === pPages.length - 1 ? pRest : []} />
          {foot()}
        </section>
      ))}
    </>
  );
}

function ProofPrint({ d, di, n, p, gi, gname, foot, variant }: { d: Imprint; di: number; n: number; p: DocData; gi: number; gname: string; foot: ReactNode; /** the same print in its changed ink on another garment color */ variant?: Variant }) {
  const { o } = p;
  const des = d.design_id ? p.designs[d.design_id] : null, pic = des ? printArtUrl(p.designUrls, des.id, d) : "";
  const sz = printSize(d, des), max = p.maxes[gi]?.[di] || null;
  const hex = variant ? verBg(o.groups[gi], { cw: variant.cw, swap: variant.swap }) || colorBg(o.groups[gi]?.lines || [], variant.color, p.colorHexes) || p.hexes[gi] || "#9aa1ab" : p.hexes[gi] || "#9aa1ab";
  // the art as big as the panel takes, with room left for its measurements drawn beside and under it (Oct 23, Nick: "the
  // measurements are spilling out over the red box")
  const inks = d.visualOnly ? [] : inkNames(d.inks).map((k) => swapInk(k, variant?.swap));
  // the color change's versions (A as printed, then each change) with the garments each goes on (lib/inkBy.ts)
  const ccVers = variant ? [] : changeVersions(d, o.groups[gi]?.lines || []).sort((a, b) => (a.colorway && b.colorway && des ? cwLetter(des, { name: a.colorway }).localeCompare(cwLetter(des, { name: b.colorway })) : 0)).map((v) => ({ ...v, hex: v.letter === "A" ? o.groups[gi]?.mockupBgBy?._a || p.hexes[gi] || "#9aa1ab" : verBg(o.groups[gi], { cw: v.colorway, ink: v.ink, swap: v.swap }) || colorBg(o.groups[gi]?.lines || [], v.colors[0], p.colorHexes) || "#9aa1ab" }));
  // the art fits the panel it's drawn in (Nov 10, Amanda, #40407: with a thread change the panel is shorter, 5.9" instead of
  // 7", for the A / B versions under it, but the art was still sized for 7" and a tall logo ran off the bottom): its
  // height leaves the top gap and the width measurement under it
  const PANEL = ccVers.length > 1 ? 5.9 : 7, top = 0.45;
  const PW = 5.9, PH = Math.min(5.4, PANEL - top - 0.45);
  const s = sz.w && sz.h ? Math.min(PW / sz.w, PH / sz.h) : sz.w ? PW / sz.w : 0;
  const aw = s ? sz.w * s : PW, ah = s && sz.h ? sz.h * s : PH;
  // the tile: the art fit in a 1" square
  const tileW = sz.w && sz.h ? Math.min(0.82, (0.82 * sz.w) / sz.h) : 0.82, tileH = sz.w && sz.h ? Math.min(0.82, (0.82 * sz.h) / sz.w) : 0.82;
  // a visual-only mockup (a reorder production confirms on the print run): the picture, none of our guessed details
  const where = spotsLabel(d, o.groups[gi]?.lines || []) || "—", moves = spotMoves(d, o.groups[gi]?.lines || []);
  const specs: [string, string][] = d.visualOnly ? [["Location", where], ...(moves ? [["Location change", moves]] as [string, string][] : []), ["Print", matchPrevText(d)]] : [
    ["Location", where], ...(moves ? [["Location change", moves]] as [string, string][] : []), ["Print size", (sz.label || "—") + (o.groups[gi] && youthSplit(o.groups[gi], d) ? ` ${screenSizes(o.groups[gi]).adult || "adult"} · ${screenSizes(o.groups[gi]).youth || "youth"} ${(d.youth?.size || "").replace(/\s*wide$/, "")} (own screen)` : o.groups[gi]?.youthSet && d.youth?.same ? " · youth same screen" : "")], ["Placement", d.drop ? `${d.drop}" below the collar` : "Standard"],
    ["Print", printHow(d)],
    ...((): [string, string][] => { const dp = o.groups[gi] && d.method === "screen" ? dtfPart(o.groups[gi], d) : null; return dp ? [["DTF transfers", dp.text]] : []; })(),
  ];
  return (
    <section className="sheet pf">
      <div className="p2h"><div className="t disp">{(spotsLabel(d, o.groups[gi]?.lines || []) || "Print")}</div><div className="r">{variant ? <><b className="doc-cctag">{changeWord(d.method).toUpperCase()} · {variant.color.toUpperCase()}</b> · </> : null}Print {di + 1} of {n}{gname ? ` · ${gname}` : ""} · #{o.number}</div></div>
      <div className={"art pf-art" + (isDark(hex) ? " dark" : "") + (ccVers.length > 1 ? " pf-art-cc" : "")} style={{ background: hex }} data-need={(top + ah + 0.6).toFixed(2)}>
        {/* the drawing, scaled down by ArtFit when the panel is squeezed shorter than it */}
        <div className="pf-art-in">
        {max && s > 0 && max.w * s < 7.4 && <div className="area" style={{ top: `${top}in`, width: `${Math.max(max.w, (sz.w || 0) * 1.06) * s}in`, height: `${Math.max(max.h, (sz.h || 0) * 1.06) * s}in` }} />}
        {pic ? <ArtPic d={d} des={des} pic={pic} hires={des ? p.designFiles?.[des.id] : undefined} swap={variant?.swap} style={{ top: `${top}in`, width: `${aw}in`, height: `${ah}in` }} /> : <div className="none">Art coming</div>}
        {pic && sz.w > 0 && <div className="dimw" style={{ top: `${top + ah + 0.06}in`, width: `${aw}in` }}>{sz.w.toFixed(2)}&quot;</div>}
        {pic && sz.h > 0 && <div className="dimh" style={{ top: `${top}in`, height: `${ah}in`, left: `calc(50% + ${aw / 2 + 0.14}in)` }}>{sz.h.toFixed(2)}&quot;</div>}
        </div>
      </div>
      <div className="specs pf-specs">{specs.map(([k, v]) => <div className="sp" key={k}><div className="lbl">{k}</div><div className="v">{v}</div></div>)}</div>
      {inks.length > 0 && (
        <div className="pf-inkrow">
          <div className="lbl">{d.method === "embroidery" ? "Thread colors" : "Ink colors"}</div>
          <div className="pf-inklist">{inks.map((k) => <span key={k}><i style={{ background: colorHex(k) || "#ccc" }} /><b>{k}</b></span>)}</div>
        </div>
      )}
      {/* a color change is shown on the one proof page, not a second page (Oct 26): each version small, the art in its ink on
          its garment color, a block of that ink under it (Oct 30, Nick: "show a small visual… a small block with the PMS
          color underneath it") */}
      {!variant && ccVers.length > 1 && (
        <div className="pf-cc">
          <div className="lbl">{changeWord(d.method)}</div>
          <div className="pf-cc-row">
            {ccVers.map((v) => (
              <div className="pf-cc-v" key={v.letter}>
                <div className="pf-cc-pic">
                  <div className={"art pf-cc-tile" + (isDark(v.hex) ? " dark" : "")} style={{ background: v.hex }}>
                    {/* a colorway change's version: that colorway's own picture, as it is */}
                    {pic ? (() => { const own = v.colorway && des && hasColorwayArt(p.designUrls, des.id, { colorway: v.colorway }) ? printArtUrl(p.designUrls, des.id, { colorway: v.colorway }) : ""; return <ArtPic d={own ? { ...d, inkMap: undefined } : d} des={des} pic={own || pic} swap={own ? null : v.swap} style={{ top: `${(1 - tileH) / 2}in`, width: `${tileW}in`, height: `${tileH}in` }} />; })() : null}
                  </div>
                  <i className="pf-cc-blk" style={{ background: colorHex(v.ink.split(",")[0].trim()) || "#ccc" }} />
                </div>
                <div className="pf-cc-t">
                  <b>{v.colorway ? `Colorway ${des ? `${cwLetter(des, { name: v.colorway })} · ` : ""}${v.colorway}` : `${v.letter} · ${v.letter === "A" ? "As printed" : changeWord(d.method)}`}</b>
                  <span>on {v.colors.join(", ")}{v.styles ? ` · ${v.styles}` : ""}</span>
                  <span className="pf-cc-ink"><i style={{ background: colorHex(v.ink.split(",")[0].trim()) || "#ccc" }} /><b>{v.ink}</b></span>
                  {v.from && <small>instead of {v.from}</small>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* our own notes aren't the customer's (Oct 23, Nick: "on the PDF proof, we don't need… the notes"); what we changed
          in their art is, as a list */}
      {(d.artChanges || []).length > 0 && <div className="n2 pf-chg"><b>{d.artChanges!.length === 1 ? "A change we made to your art" : "Changes we made to your art"}:</b>
        <ul>{[...new Set(d.artChanges!.map((t) => t.trim().replace(/[.;\s]+$/, "")))].map((t, i) => <li key={i}>{t}</li>)}</ul>
        <span>Approve it, or tell us if it should stay as you sent it.</span></div>}
      {foot}
    </section>
  );
}

// ───────────────────────────── invoice / quote ─────────────────────────────
const SETUP_LABEL = (k: string, q: number, thread = false) => ({
  screens: `Setup: ${q} screen${q === 1 ? "" : "s"}`, remake: `Screen remake: ${q} screen${q === 1 ? "" : "s"}`, digitize: "Digitizing", sewout: "Sew-out (customer's stitch file)",
  pms: `PMS color match${q > 1 ? ` × ${q}` : ""}`, inkchange: `${thread ? "Thread changes" : "Ink changes"}${q > 1 ? ` × ${q}` : ""}`, min: "Minimum order charge",
} as Record<string, string>)[k] || "Setup";

/** a garment's sizes on the quote / invoice, one line (Oct 30, Nick): S to 3XL always (a size not ordered shows 0), YS to YXL
 *  the same for youth, any other size (XS, 4XL, 5XL, baby, toddler, one size) only when it's ordered */
function invoiceSizes(sizes: Record<string, number> | undefined) {
  const has = (z: string) => +(sizes?.[z] || 0) > 0;
  const youth = YOUTH_SIZES.some(has), adult = ADULT_SIZES.some(has) || !SIZES.some(has);
  // baby, toddler and one-size items have no fixed run: only the sizes ordered
  const base = new Set<string>([...(adult ? ["S", "M", "L", "XL", "2XL", "3XL"] : []), ...(youth ? ["YS", "YM", "YL", "YXL"] : [])]);
  // "extra" (blue) only beside the usual run; a baby or one-size item just shows what was ordered
  return SIZES.filter((z) => base.has(z) || has(z)).map((z) => ({ z, n: +(sizes?.[z] || 0), extra: base.size > 0 && !base.has(z) }));
}
const flat = (x: string | null | undefined) => (x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** a print's decoration method as the invoice says it */
const DECO: Record<string, string> = { screen: "Screen printing", embroidery: "Embroidery", dtf: "Heat press", heat: "Heat press", transfer: "Heat press" };
/** a ship-to address made tidy for the invoice's box (Oct 30, Nick: "it just looks like bad text in there"): a label someone
 *  typed into it ("Deliver-TO ADDRESS:") is dropped, a note in brackets ("(Will be couriered)") goes small under it, and
 *  ALL-CAPS lines are written normally (short words like TX, USA, PO and initials with no vowels like PSWM keep their capitals); the first line is the name */
function shipLines(text: string): { lines: string[]; notes: string[] } {
  const lines: string[] = [], notes: string[] = [];
  for (let raw of text.split(/\n+/)) {
    raw = raw.replace(/^\s*(deliver|ship)(ping)?[-\s]*to\s*(address)?\s*:?\s*/i, "").trim();
    const note = raw.match(/\(([^)]+)\)\s*$/);
    if (note) { notes.push(note[1].trim().replace(/^./, (c) => c.toUpperCase())); raw = raw.replace(/\([^)]*\)\s*$/, "").trim(); }
    if (!raw) continue;
    if (raw === raw.toUpperCase() && /[A-Z]{4}/.test(raw)) raw = raw.toLowerCase().replace(/\b([a-z])([a-z]*)/g, (w, a, b) => ((w.length <= 3 && /^(tx|usa|po|llc|inc|ste|apt|ne|nw|se|sw|dfw)$/.test(w)) || /^[bcdfghjklmnpqrstvwxz]{2,}$/.test(w) ? w.toUpperCase() : a.toUpperCase() + b));
    lines.push(raw.replace(/^attn\b:?/i, "Attn:"));
  }
  return { lines, notes };
}

/**
 * The quote / invoice (Oct 30, Nick: "the top part just takes up way too much space. The most important information is the
 * bottom part"), approved as shown:
 *  - top: the logo; on the right two lines, "Quote #40214" and "PO 2231 · Due Fri Nov 14" (the in-hands date);
 *  - Bill to (the company and the contact, no address) and Job (name, pieces, pickup / ship method) side by side;
 *  - each group: its name and pieces, then a row per garment: brand and style in bold · color, Qty / Each / Amount on the
 *    same line (the name wraps inside its column, never into Qty); the garment's name small under it; then the
 *    thumbnail beside one line of sizes and a short line per print (Front, Back…) with its inks as dots and names that
 *    fit inside the page (InkFit: full names, then short names, then two lines, then smaller type; never cut off);
 *    customer supplied garments get a thin "Customer / supplied" stamp up the left of their thumbnail;
 *  - setup charges under each group; the ship-to box (only when it isn't their own address) and the payment terms at the
 *    bottom left, the totals at the bottom right.
 * The same component draws the quote, the invoice, the saved PDF and the customer's view of it.
 */
export function InvoiceDoc(p: DocData) {
  const { o, cust, groups, c, settings, pays } = p;
  // options on a quote (lib/quoteOptions.ts): each option says which it is, and the total says what each comes to
  const choices = choicesOf(groups), optAt = new Map(choices.flatMap((ch) => ch.options.map((x, k) => [x.gi, { ...x, first: k === 0, n: ch.options.length }] as const)));
  const optTotal = (gid: string) => calcOrder(withPicked({ ...o, groups }, gid), settings, pays).total;
  const sh = settings.shop, isQ = o.type === "quote", kind = isQ ? "Quote" : "Invoice";
  const issued = new Date(!isQ && o.invoice_date ? `${o.invoice_date}T12:00:00` : o.sent_at || o.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
  const due = day(o.due_date, { weekday: "short", month: "short", day: "numeric" });
  const paidUp = !isQ && c.paid > 0 && c.balance <= 0.005;
  const bill = billBlock(billToOf(o), cust);
  const how = o.delivery_method === "ship" ? [o.ship_method || "Ship", isThirdParty(o) ? thirdPartyLabel(o.third_party) : ""].filter(Boolean).join(", ") : o.delivery_method === "deliver" ? "Delivery" : o.delivery_method === "tbd" ? "Pickup or ship TBD" : "Pickup";
  // ship to: a box at the bottom, only when it goes somewhere other than their own address (Oct 30, Nick)
  const shipTo = (o.delivery_method === "ship" || o.delivery_method === "deliver") && (o.ship_to || "").trim() && flat(o.ship_to) !== flat(cust.address) ? String(o.ship_to).trim() : "";
  const deposit = cust.payment_terms === "deposit" && !paidUp && c.paid < c.total / 2 - 0.005 ? c.total / 2 - c.paid : 0;
  // the payments in the totals, oldest first, each with its date and how it was paid (only when they add up to what's paid)
  const sorted = pays.slice().sort((a, b) => (a.paid_on || a.created_at || "").localeCompare(b.paid_on || b.created_at || ""));
  const payRows = Math.abs(sorted.reduce((a, x) => a + (+x.amount || 0), 0) - c.paid) < 0.01 ? sorted.map((x, k) => {
    const amt = +x.amount || 0, m = (x.method || "").trim();
    const ref = /check/i.test(m) && (x.note || "").match(/#?\s*(\d{3,})/) ? ` #${(x.note || "").match(/#?\s*(\d{3,})/)![1]}` : "";
    const on = day(x.paid_on || x.created_at, { month: "short", day: "numeric" });
    const first = k === 0 && amt > 0 && cust.payment_terms === "deposit" && amt < c.total - 0.005;
    return { id: x.id, amount: amt, on, label: amt < 0 ? "Refunded" : first ? "Deposit paid" : "Paid", how: [on, m ? m.replace(/^./, (ch) => ch.toUpperCase()) + ref : ""].filter(Boolean).join(" · ") };
  }) : [];
  return (
    <section className="sheet iv2">
      <div className="iv2-head">
        <img className="iv2-logo" src={sh.logoUrl || "/brand/fbs-logo.svg"} alt={sh.name} />
        <div className="iv2-no"><b className="disp">{kind} #{o.number}</b>{(o.po_number || due) && <span>{[o.po_number ? `PO ${o.po_number}` : "", due ? `Due ${due}` : ""].filter(Boolean).join(" · ")}</span>}</div>
      </div>
      <div className="iv2-who">
        {/* the account, or the department this order bills (lib/billTo.ts) */}
        <div><div className="lbl">Bill to</div><b>{bill.name}</b>{bill.lines.map((x, i) => <span key={i}>{x}</span>)}</div>
        <div className="r"><div className="lbl">Job</div><b>{o.nickname || `#${o.number}`}</b><span>{o.product_kind === "general" ? how : `${c.qty} pcs · ${how}`}</span></div>
      </div>
      {/* a generic invoice (lib/simpleOrders.ts "general"): one Printavo-style table, Item # · Description · Qty · Rate ·
          Amount, no groups or pictures; its attachments stay with the shop (Nick, Nov 25 2026) */}
      {o.product_kind === "general" && (
        <div className="iv2-g iv2-gen">
          <div className="iv2-gcols lbl"><span>Item #</span><span>Description</span><span>Qty</span><span>Rate</span><span>Amount</span></div>
          {groups.flatMap((g, gi) => g.lines.map((l, li) => ({ l, lc: c.groups[gi]?.lines[li] }))).filter((x) => x.lc && (x.l.garment?.trim() || x.l.note?.trim() || x.lc.sub)).map(({ l, lc }) => (
            <div className={"iv2-grow" + (l.garment?.trim() ? "" : " nono")} key={l.id}>
              {l.garment?.trim() ? <b>{l.garment.trim()}</b> : null}<span className="iv2-gdesc">{l.note?.trim() || ""}</span><span className="n">{lc!.qty}</span><span className="n">{unitMoney(lc!.each)}</span><span className="n"><b>{money(lc!.sub)}</b></span>
            </div>
          ))}
        </div>
      )}
      {o.product_kind !== "general" && groups.map((g, gi) => {
        const gc = c.groups[gi];
        // a run's pre-production sample is a line in the run's group (GroupSample.follows; Nick, Nov 17 2026, option A)
        if (!gc || g.sample?.follows) return null;
        const runN = groups.filter((x) => !x.sample?.follows).length;
        const fol = groups.map((x, xi) => ({ x, xc: c.groups[xi] })).filter(({ x, xc }) => xc && x.sample?.follows === g.id).map(({ x, xc }) => ({ x, ...sampleOnLines(xc!.lines, xc!.sampleCharges || []) }));
        // a sample's charges show on its own pieces (lib/samples.ts sampleOnLines)
        const sm = g.sample ? sampleOnLines(gc.lines, gc.sampleCharges || []) : null;
        const lines = g.lines.map((l, li) => ({ l, li, lc: (sm ? sm.lines : gc.lines)[li] })).filter((x) => x.lc && (x.lc.qty > 0 || g.lines.length === 1));
        const prints = g.imprints.map((d) => ({ d, inks: d.visualOnly ? [] : inkNames(d.inks) }));
        return (
          <div className={"iv2-g" + (optAt.has(gi) ? " iv2-opt" + (optAt.get(gi)!.first ? "" : " off") : "")} key={g.id}>
            {optAt.has(gi) && (() => { const x = optAt.get(gi)!; return <div className="iv2-opth"><b>{optionName(x)}</b><span>{x.first ? `Pick one of ${x.n} · in the total below` : `Or this instead · total ${money(optTotal(g.id))} if picked`}</span></div>; })()}
            <div className="iv2-gh disp"><span>{g.name?.trim() || (runN > 1 ? `Group ${gi + 1}` : o.nickname || "Items")}{prints.length > 0 && <span className="iv2-gm"> · {[...new Set(prints.map(({ d }) => (d.patch ? "Heat press patch" : DECO[d.method]) || methodLabel(d)).filter(Boolean))].join(" + ")}</span>}</span><small>{gc.lines.reduce((a, x) => a + (x?.qty || 0), 0)} pcs</small></div>
            {g.description?.trim() && <div className="iv2-gd">{g.description.trim()}</div>}
            <div className="iv2-cols lbl"><span>Item</span><span>Qty</span><span>Each</span><span>Amount</span></div>
            {fol.flatMap(({ x, rows }) => rows.map((c2) => <div className="iv2-set" key={"smp" + x.id + c2.id}><span>Sample: {c2.label || "charge"}</span><span>{money(+(c2.amount || 0))}</span></div>))}
            {/* the run's pre-production sample first, laid out like the run's own lines (its art is the run's), with a label
                (Nick, Nov 17 2026: "just make it so that says pre-production sample… you don't need the box… just the label") */}
            {[...fol.flatMap(({ x, lines: sl }) => x.lines.map((l, k) => ({ l, li: Math.max(0, g.lines.findIndex((y) => y.id === l.sampleOf)), lc: sl[k], smp: true })).filter((z) => z.lc && z.lc.qty > 0)), ...lines.map((z) => ({ ...z, smp: false }))].map(({ l, li, lc, smp }) => {
              // the line's own mockup; the group's first only for its own color (never another color's picture); else the print's logo
              // on the garment's color
              const pic = p.byLine?.[gi]?.[li] || (lineColor(l) === lineColor(g.lines[0]) ? p.mockups[gi]?.[0] : "") || "";
              // no mockup picture: the print's logo as it prints, in its inks on this line's garment color (PrintThumb, the one small
              // logo picture; Amanda, Dec 3 2026, #50298: the quote showed the raw art, a dark logo, on shirts it prints white on)
              const logoPrint = g.imprints.find((d) => d.design_id && p.designUrls[d.design_id] && p.designs[d.design_id]);
              const logo = logoPrint ? p.designUrls[logoPrint.design_id!] : "";
              const sz = invoiceSizes(l.sizes as Record<string, number>);
              const name = [l.brand, l.style].filter(Boolean).join(" ") || l.garment || "Garment";
              // a signage / promo / paper item (lib/simpleOrders.ts): a small picture of it at the left of its line, then its
              // name and description (Nov 4, Nick: "the little picture of it to the left of on the invoice")
              if (l.spec) return (
                <div className="iv2-ln iv2-it" key={l.id}>
                  <div className="iv2-row"><span className="iv2-nm iv2-itn">{pic ? <img className="iv2-itp" src={pic} alt="" /> : null}<span><b>{l.garment || "Item"}</b>{l.note?.trim() && <span className="iv2-itd">{l.note.trim()}</span>}</span></span><span>{lc.qty}</span><span>{unitMoney(lc.each)}</span><span><b>{money(lc.sub)}</b></span></div>
                </div>
              );
              const dtfRows = (gc.persItems || []).filter((x) => x.lineId === l.id && x.label === "DTF transfers");
              return (<Fragment key={l.id}>
                <div className={"iv2-ln" + (smp ? " iv2-smp" : "")}>
                  {smp && <div className="iv2-smt">Pre-production sample · printed first, sent for your OK, then the run</div>}
                  <div className="iv2-row"><span className="iv2-nm"><b>{name}</b>{l.color ? <> · {l.color}</> : null}{l.garment && name !== l.garment && <small className="iv2-nsub"> {l.garment}</small>}</span><span>{lc.qty - (lc.dtfQty || 0)}</span><span>{unitMoney(lc.each)}</span><span><b>{money(lc.sub)}</b></span></div>
                  {(l.garment && name !== l.garment) && <div className="iv2-sub">{l.garment}</div>}
                  {l.extras && <div className="iv2-note"><b>{l.extrasPrint === false ? "Not printed extras" : "Printed extras"}</b>{l.extrasFree === false ? "" : " (no charge)"}</div>}
                  {l.note?.trim() && <div className="iv2-note">{l.note.trim()}</div>}
                  {(() => { const all = (gc.persItems || []).filter((x) => x.lineId === l.id && x.label !== "DTF transfers"), its = all.filter((x) => !x.label), own = all.filter((x) => x.label); if (!all.length) return null;
                    // names & numbers (their own labels), then the personalizations
                    const ownRows = own.map((x, k) => <div key={`o${k}`} className="iv2-note"><b>{x.label}:</b> {x.text} · {money(x.unit)} each = {money(x.amount)}</div>);
                    if (its.length > PERS_SHOW) { const q = its.reduce((a, x) => a + x.qty, 0), amt = its.reduce((a, x) => a + x.amount, 0); return <>{ownRows}<div className="iv2-note"><b>Personalization:</b> {q} names · {money(its[0].unit)} each = {money(amt)}</div></>; }
                    return <>{ownRows}{its.map((x, k) => <div key={k} className="iv2-note"><b>Personalization:</b> {x.text}{x.size ? ` · Size ${x.size}` : ""} · Qty {x.qty} · {money(x.unit)} each = {money(x.amount)}</div>)}</>; })()}
                  <div className="iv2-det">
                    {gc.wholesale && <div className="iv2-cs">Customer<br />supplied</div>}
                    {pic ? <img className="iv2-th" src={pic} alt="" /> : <div className={"iv2-th none" + (logo ? " lg" : "")} style={{ ["--sc" as string]: guessHex(lineColor(l)) || "#e8ebf0" }}>{logoPrint && <PrintThumb d={p.designs[logoPrint.design_id!]} url={printArtUrl(p.designUrls, logoPrint.design_id!, logoPrint)} colorwayArt={hasColorwayArt(p.designUrls, logoPrint.design_id!, logoPrint)} print={logoPrint} lines={[l]} />}</div>}
                    <div className="iv2-blk">
                      {!l.spec && <div className={"iv2-sz" + (sz.length > 7 ? " many" : "")}>{sz.map(({ z, n, extra }) => { const toDtf = !!lc.dtfQty && n > 0 && g.imprints.some((d) => d.method === "screen" && d.dtf?.sizes?.includes(z)); return <span key={z} className={toDtf ? "z" : n ? (extra ? "x" : "") : "z"}>{sizeLabel(z)}<b>{n}</b>{toDtf ? <small> →DTF</small> : null}</span>; })}</div>}
                      {prints.length > 0 && (
                        <div className="iv2-prs">
                          {/* how it's decorated, then each spot (Oct 30, Nick: "right underneath sizes… screen printing, embroidery,
                              or heat press, whatever it is, then go into the front") */}
                          <div className="iv2-pr iv2-how"><em>Decoration</em><span>{[...new Set(prints.map(({ d }) => (d.patch ? "Heat press patch" : DECO[d.method]) || methodLabel(d)).filter(Boolean))].join(" + ")}</span></div>
                          {/* each print's inks or threads on this garment's color: a color change or colorway split swaps them in */}
                          {prints.map(({ d, inks: inks0 }) => { const inks = d.visualOnly ? inks0 : [...new Set(inksOnColor(d, inkKeyOf(l)).map((x) => x.name))]; return (
                            <div className="iv2-pr" key={d.id}>
                              <em>{spotOf(d, l) || d.location || "Print"}</em>
                              {inks.length
                                ? <span className="iv2-inks">{inks.map((n) => { const hx = colorHex(n) || guessHex(n); return <span key={n}><i style={{ background: hx || "transparent" }} /><span className="f">{n}</span><span className="s">{inkShort(n)}</span></span>; })}</span>
                                : <span className="iv2-inks"><span>{d.visualOnly ? matchPrevText(d) : printHow(d)}</span></span>}
                            </div>
                          ); })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                {dtfRows.map((x, k2) => <div className="iv2-ln iv2-dtf" key={"dtf" + k2}><div className="iv2-row"><span className="iv2-nm"><b>DTF transfer</b> · {x.text.split(" · same art · ").pop()?.replace(/\s\d+/g, "")}<small className="iv2-nsub"> {x.text.split(" · same art · ")[0]} · same art, transfer pressed on</small></span><span>{x.qty}</span><span>{money(x.unit)}</span><span><b>{money(x.amount)}</b></span></div></div>)}
              </Fragment>);
            })}
            {gc.finishing.length > 0 && <div className="iv2-set fin"><span>Finishing: {gc.finishing.map((f) => { const ns = isRelabel(f) ? setFor((cust as { neck_labels?: NeckLabelSet[] }).neck_labels, g.neckLabel) : null; return ns ? `${f.name} (their ${ns.name || "neck label"} printed inside the neck)` : f.name; }).join(", ")}</span></div>}
            {g.imprints.some((d) => (d.artChanges || []).length) && <div className="iv2-note">Changes we made to your art: {g.imprints.flatMap((d) => d.artChanges || []).join("; ")}</div>}
            {gc.setupItems.map((s, i) => <div className="iv2-set" key={`s${i}`}><span>{s.youth ? "Youth " + SETUP_LABEL(s.kind, s.qty, !!(s as { thread?: boolean }).thread).replace(/^Setup: /, "setup: ").replace(/^Digitizing/, "digitizing") : SETUP_LABEL(s.kind, s.qty, !!(s as { thread?: boolean }).thread)}</span><span>{money(s.amount)}</span></div>)}
            {/* a sample run's own charges (Group.sample; lib/samples.ts) */}
            {(sm ? sm.rows : gc.sampleCharges || []).map((c) => <div className="iv2-set" key={"smp" + c.id}><span>Sample: {c.label || "charge"}</span><span>{money(+(c.amount || 0))}</span></div>)}
            {gc.materials > 0 && <div className="iv2-set"><span>2XL+ materials</span><span>{money(gc.materials)}</span></div>}
          </div>
        );
      })}
      {o.fees.some((f) => +f.amount || (f as { free?: boolean }).free || (f as { tbd?: boolean }).tbd) && (
        <div className="iv2-g iv2-fees">
          {o.fees.filter((f) => +f.amount || (f as { free?: boolean }).free || (f as { tbd?: boolean }).tbd).map((f, i) => <div className="iv2-set" key={i}><span>{(f as { tbd?: boolean }).tbd ? "Shipping" : f.label || "Fee"}</span><span>{(f as { tbd?: boolean }).tbd ? "TBD" : (f as { free?: boolean }).free ? "Free" : money(+f.amount)}</span></div>)}
        </div>
      )}
      {/* the bottom (Oct 30, Nick): the totals right under the items with the payment terms under them; on the left the
          delivery address (only when it's somewhere else), payments, and the customer notes only when "Add customer notes to
          the invoice" is ticked on the order */}
      <div className="iv2-sum">
        <div className="iv2-left">
          {paidUp && <div className="iv2-full">Paid in full{payRows.length ? ` · ${payRows[payRows.length - 1].on}` : ""}</div>}
          {shipTo && (() => { const sl = shipLines(shipTo); return (
            <div className="iv2-ship"><div className="lbl">{o.delivery_method === "ship" ? "Ship to" : "Deliver to"}{o.ship_method ? ` · ${o.ship_method}` : ""}{isThirdParty(o) ? ` · ${thirdPartyLabel(o.third_party)}` : ""}</div>
              {sl.lines.map((x, k) => <div key={k} className={k === 0 ? "nm" : ""}>{x}</div>)}
            </div>); })()}
          {o.notes_on_invoice && o.notes?.trim() && <div className="iv2-terms"><div className="lbl">Notes</div><div style={{ whiteSpace: "pre-wrap" }}>{o.notes}</div></div>}
        </div>
        <div>
          <div className="tot">
            <div className="r"><span>Subtotal</span><span>{money(c.items + c.setup + c.materials + c.fees)}</span></div>
            {c.discount ? <div className="r"><span>Discount{o.discount_type !== "amt" && o.discount_pct ? ` (${o.discount_pct}%)` : ""}</span><span>−{money(c.discount)}</span></div> : null}
            <div className="r"><span>Tax{o.tax_exempt ? "" : ` (${c.rate}%)`}</span><span>{o.tax_exempt ? "Exempt" : money(c.tax)}</span></div>
            <div className="r big"><span>Total{choices.length ? ` with ${choices.map((ch) => `Option ${ch.options[0].letter}`).join(", ")}` : ""}{c.shippingTbd ? " + shipping TBD" : ""}</span><span>{money(c.total)}</span></div>
            {/* every other option: what the order comes to if that's the one they pick */}
            {choices.flatMap((ch) => ch.options.slice(1)).map((x) => <div className="r iv2-optt" key={"opt" + x.g.id}><span>Total with {optionName(x)}</span><span>{money(optTotal(x.g.id))}</span></div>)}
            {/* each payment its own dated row (Oct 30, Nick: "put the date in the payment… if they paid half down… payment paid
                10/30"): "Deposit paid · Oct 30 · Card", a check with its number; a refund as a refund */}
            {payRows.length ? payRows.map((x) => <div className="r iv2-pay" key={x.id}><span>{x.label}<small>{x.how}</small></span><span>{x.amount < 0 ? "+" : "−"}{money(Math.abs(x.amount))}</span></div>)
              : c.paid > 0 && <div className="r iv2-pay"><span>Paid</span><span>−{money(c.paid)}</span></div>}
            {deposit > 0 && <div className="r bal2"><span>Deposit due to start</span><span>{money(deposit)}</span></div>}
            {!isQ && <div className="r bal2"><span>Balance due</span><span>{money(Math.max(0, c.balance))}</span></div>}
          </div>
          <div className="iv2-pt">{cust.id ? termsText(cust.payment_terms, o.delivery_method === "pickup") : sh.terms}<span>Issued {issued}{o.approved_at && o.approved_name ? ` · approved by ${o.approved_name}` : ""}</span></div>
        </div>
      </div>
      <div className="ifoot"><div className="fade" /><div><span>{[sh.name, sh.address, fmtPhone(sh.phone)].filter(Boolean).join(" · ").replace(/\n+/g, ", ")}</span><span className="iv2-ty disp">Thank you for your business</span></div></div>
      <InkFit />
    </section>
  );
}

// ───────────────────────────── sew-out approval ─────────────────────────────
export type SewoutRow = { id: string; imprint_id: string; version: number; status: string; note: string; sent_at: string | null; decided_at: string | null; decided_name: string | null; customer_comment: string; approved_via: string;
  placement_path?: string | null; sewn?: { file?: { path: string; name: string; v?: number; wIn: number; hIn: number; stitches: number } | null; threads: { needle?: number; ordered: string; sewn: string }[] } | null };
/**
 * The sew-out approval PDF (Oct 24, Nick: "take a picture, crop it and say here's your sew out… put it on a PDF that
 * has approval like our proof approval does now… on file for future reference"). Oct 29, Nick: "cropped, with rounded
 * corners and… a drop shadow… here's an actual image of your sew-out for approval… it can bring in the DST as you sewed
 * it… 4x2"; "we might take another photo for placement"; "select the real thread we used". So: the photo big in a
 * rounded, shadowed frame, the placement photo beside it when there is one, the stitch file drawn as sewn with its
 * measured size, the threads really sewn (and what they replaced), the garments, and the approval box. One page.
 */
export function SewoutDoc(p: DocData & { printed: string; sw: SewoutRow; photo: string; placement?: string }) {
  const { o, cust, groups, sw } = p;
  const sh = p.settings.shop;
  const who = [cust.company || cust.name, cust.company && cust.name && cust.name !== cust.company ? cust.name : ""].filter(Boolean).join(" · ");
  const due = day(o.due_date, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const gi = Math.max(0, groups.findIndex((g) => g.imprints.some((d) => d.id === sw.imprint_id)));
  const g = groups[gi], d = g?.imprints.find((x) => x.id === sw.imprint_id);
  const des = d?.design_id ? p.designs[d.design_id] : null;
  // the threads really sewn (the sew-out's own record), else the print's
  const sewnThreads = sw.sewn?.threads?.length ? sw.sewn.threads : (d ? inkNames(d.inks) : []).map((n) => ({ needle: undefined as number | undefined, ordered: n, sewn: n }));
  const shown = (g?.lines || []).filter((l) => l.style || l.color);
  const garments = shown.filter((l, i) => shown.findIndex((y) => `${y.brand}|${y.style}|${y.color}`.toLowerCase() === `${l.brand}|${l.style}|${l.color}`.toLowerCase()) === i);
  const ok = sw.status === "approved" && sw.decided_at
    ? `${sw.decided_name || "Approved"}, ${new Date(sw.decided_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" })}` : "";
  const emb = d?.emb || {};
  // the stitch file sewn: its size and stitches, drawn in the threads sewn (each color stop's needle → the thread on it)
  const file = sw.sewn?.file || (emb.file ? { path: emb.file.path, name: emb.file.name, wIn: emb.file.wIn, hIn: emb.file.hIn, stitches: emb.file.stitches } : null);
  const hexOf = (n: string) => threadByName(n)?.hex || colorHex(n) || "#333333";
  const inch = (n: number) => `${Math.round(n * 100) / 100}"`;
  const art = des ? printArtUrl(p.designUrls, des.id, d) : "";
  return (
    <section className="sheet pf pf-cover so">
      <div className="top">
        <div className="brand"><img src={sh.logoUrl || "/brand/fbs-logo.svg"} alt={sh.name} />
          {(sh.phone || sh.email) && <div className="sub">{[fmtPhone(sh.phone), sh.email].filter(Boolean).join(" · ")}</div>}</div>
        <div className="doc"><div className="k disp">Sew-out Approval</div><div className="n">#{o.number} · Version {sw.version}</div><div className="meta">Prepared {p.printed}</div>
          {ok && <div className="stamp">APPROVED</div>}</div>
      </div>
      <div className="pf-who">
        <div><div className="lbl">For</div><b>{cust.company || cust.name || "—"}</b><div className="faint">{[cust.company && cust.name && cust.name !== cust.company ? cust.name : "", cust.email].filter(Boolean).join(" · ")}</div></div>
        <div><div className="lbl">Job</div><b>{o.nickname || "—"}</b>{o.po_number && <div className="faint">PO {o.po_number}</div>}</div>
        <div><div className="lbl">In hands</div><b>{due || "To be set"}</b><div className="faint">{DELIVERY[o.delivery_method] || "Pickup"}</div></div>
      </div>
      <div className="so-head">
        <h2>Here&apos;s an actual photo of your sew-out for approval</h2>
        <p>Your logo stitched on our machine, the same way the whole run will sew. Please look it over and approve it, or tell us what to change.</p>
      </div>
      {/* the sew-out big, with the art we sent beside it to compare (Oct 29, Nick: "the main thing is the sew out… large and
          in the center… a smaller version that says compared to original file… down below… the placement and threads") */}
      <div className="so-hero">
        <figure className="so-ph">
          {p.photo ? <img src={p.photo} alt="Your sew-out" /> : <div className="none">Sew-out photo</div>}
          <figcaption>The sew-out, close up{d ? ` · ${d.location}` : ""}</figcaption>
        </figure>
        {des && d && art && <figure className="so-org">
          <div className="lbl">Compared to</div>
          <div className="so-org-pic"><PrintThumb d={des} url={art} colorwayArt={hasColorwayArt(p.designUrls, des.id, d)} print={d} lines={g?.lines} /></div>
          <figcaption>The original file</figcaption>
        </figure>}
      </div>
      <div className={"so-below" + (p.placement ? " pl" : "")}>
        {p.placement && <figure className="so-ph so-pl">
          <img src={p.placement} alt="Where it sits on the garment" />
          <figcaption>Placement on the garment</figcaption>
        </figure>}
          <div className="so-facts">
            {file && <div><span>Size</span><b>{inch(file.wIn)} × {inch(file.hIn)}</b></div>}
            {(file?.stitches || d?.stitches) ? <div><span>Stitches</span><b>{(file?.stitches || d?.stitches || 0).toLocaleString()}</b></div> : null}
            {des && <div><span>Logo</span><b>D-{des.number}</b></div>}
            {d && <div><span>Placement</span><b>{d.location}</b></div>}
            <div className="wide"><span>Thread{sewnThreads.length === 1 ? "" : "s"}</span>{sewnThreads.map((t, i) => {
              const th = threadByName(t.sewn); const swapped = t.sewn.toLowerCase() !== t.ordered.toLowerCase();
              return <b key={i} className="so-th"><Swatch c={hexOf(t.sewn)} />{t.needle && sewnThreads.length > 1 ? `${t.needle}. ` : ""}{t.sewn}{th?.pms[0] ? ` (PMS ${th.pms[0].replace(/^PMS\s*/i, "")})` : ""}{swapped && <small> in place of {t.ordered}</small>}</b>;
            })}</div>
            {garments.length > 0 && <div className="full"><span>Garment{garments.length === 1 ? "" : "s"}</span>{garments.map((l) => <b key={l.id} className="so-th"><Swatch c={(lineHex(l) || "") || colorHex(l.color) || guessHex(l.color) || "#9aa1ab"} />{[l.brand, l.style].filter(Boolean).join(" ") || "Garment"}{l.color ? ` · ${l.color}` : ""}</b>)}</div>}
            {(emb.backing || emb.puff || emb.metallic) && <div className="full"><span>Details</span><b>{[emb.backing ? `Backing: ${emb.backing}` : "", emb.puff ? (emb.puffNote && !/all of it/.test(emb.puffNote) ? emb.puffNote : "3D puff") : "", emb.metallic ? "Metallic thread" : ""].filter(Boolean).join(" · ")}</b></div>}
            {sw.note && <div className="full so-note"><b>Note:</b> {sw.note}</div>}
          </div>
      </div>
      {/* no approval box on the PDF (Oct 29, Nick: "take the approval out… we're going to use this system"): the customer
          approves on their proof page; what they said shows here once they have */}
      {ok && <div className="pf-appr">Approved{sw.approved_via === "staff" ? "" : " online"}: {ok}</div>}
      {sw.status === "changes" && sw.customer_comment && <div className="pf-appr bad">Changes asked: {sw.customer_comment}</div>}
      <div className="foot"><span>Sew-out v{sw.version} · #{o.number} {o.nickname}{who ? ` · ${who}` : ""}</span><span>Page 1 of 1</span></div>
    </section>
  );
}

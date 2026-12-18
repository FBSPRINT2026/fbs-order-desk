import { SITE_URL } from "@/lib/config";
import type { JobCard } from "@/lib/jobCard";
import { bySize } from "@/lib/checkinShared";
import { qrSvg } from "@/lib/qr";
import { code128Modules } from "@/lib/barcode";

/**
 * Zebra labels (ZPL) for the ZT231: 4×6 box labels and a test label. Laid out on a 203 dpi grid (812 × 1218 dots)
 * and scaled for 300 dpi printers. The QR code (the job's phone menu) and the Code 128 barcode (order-box, for the
 * shipping scanner and the employee app) are drawn by the printer itself.
 */
export const jobLink = (number: string | number, box?: number | null) => `${SITE_URL}/j/${number}${box ? `-${box}` : ""}`;

/** text for a ^FD field: ^FH lets us hex-escape the characters ZPL uses itself */
/**
 * Plain letters only (Nick, Nov 13: "50000-1 Â· scan", "FedEx Ground Â· Nine18"): the printer read "·" as two odd
 * characters, and any accent, curly quote or dash would do the same. Punctuation becomes its plain twin, accents come off.
 */
export const plain = (s: string) => String(s ?? "")
  .replace(/[·•]/g, "-").replace(/[‐-―−]/g, "-").replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/…/g, "...").replace(/×/g, "x")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "");
const fd = (s: string) => "^FH_^FD" + plain(s).replace(/[_^~\\]/g, (c) => "_" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")).replace(/[\r\n]+/g, " ") + "^FS";

const esc = (s: string) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

/**
 * Draws a label once, two ways: the ZPL the Zebra prints, and an SVG picture of the same label (the Outbound pop-up's
 * preview), so what's shown is always what prints. The SVG is on the 203 dpi grid (812 × 1218).
 */
class Z {
  /** text in a font made narrow (Windows' own Bahnschrift Condensed) instead of Arial squeezed (Dec 8 2026 label test C) */
  narrow = false;
  /** a box label: how many sheets it takes to list every garment (drawBoxLabel) */
  sheets = 1;
  out: string[] = [];
  pic: string[] = [];
  /** filled boxes so far: text drawn reversed (^FR) over one comes out white */
  private fills: { x: number; y: number; w: number; h: number }[] = [];
  constructor(public k: number, public W = 812, public H = 1218) {}
  n = (v: number) => Math.round(v * this.k);
  /** text at x,y (dots at 203 dpi), height h; w = width for wrapping (lines = max lines), align L/C/R */
  text(x: number, y: number, h: number, s: string, o: { w?: number; lines?: number; align?: "L" | "C" | "R"; reverse?: boolean; wide?: number } = {}) {
    const { n } = this;
    this.out.push(`^FO${n(x)},${n(y)}${o.reverse ? "^FR" : ""}^A0N,${n(h)},${n(o.wide ?? h)}${o.w ? `^FB${n(o.w)},${o.lines || 1},0,${o.align || "L"},0` : ""}${fd(s)}`);
    const white = o.reverse && this.fills.some((f) => x >= f.x - 1 && x < f.x + f.w && y >= f.y - 1 && y < f.y + f.h);
    const w = o.w || this.W - x, lines = o.lines || 1, al = o.align === "C" ? "center" : o.align === "R" ? "right" : "left";
    // the Zebra's font is narrow (about half its height per letter): draw Arial squeezed to match, wrapping at the same width
    const sq = 0.74;
    // room under the last line for the tails of g, p, y, j and q (Nick, Dec 8 2026: "G is getting cut off": the box
    // was exactly the lines' height, so a descender past it was clipped)
    // (Arial at this line height: a tail ends ~0.07 of the height under its line; the next line's capitals start ~0.14 under
    // it, so 0.1 shows every tail and never the top of a line that doesn't fit)
    const tall = h * 1.02 * lines + h * 0.1;
    if (this.narrow) {
      this.pic.push(`<foreignObject x="${x}" y="${y}" width="${w}" height="${tall}"><div xmlns="http://www.w3.org/1999/xhtml" style="width:${w}px;font:700 ${h}px/${h * 1.02}px 'Bahnschrift Condensed','Bahnschrift','Arial Narrow','Roboto Condensed',sans-serif;font-stretch:condensed;color:${white ? "#fff" : "#000"};text-align:${al};white-space:${lines > 1 ? "normal" : "nowrap"};overflow:hidden;max-height:${tall}px">${esc(plain(s))}</div></foreignObject>`);
      return;
    }
    this.pic.push(`<foreignObject x="${x}" y="${y}" width="${w}" height="${tall}"><div xmlns="http://www.w3.org/1999/xhtml" style="width:${w / sq}px;font:800 ${h}px/${h * 1.02}px Arial,'Helvetica Neue',sans-serif;color:${white ? "#fff" : "#000"};text-align:${al};white-space:${lines > 1 ? "normal" : "nowrap"};overflow:hidden;max-height:${tall}px;transform:scaleX(${sq});transform-origin:${al === "center" ? "center" : al} top;margin-left:${al === "center" ? (w - w / sq) / 2 : al === "right" ? w - w / sq : 0}px">${esc(plain(s))}</div></foreignObject>`);
  }
  box(x: number, y: number, w: number, h: number, t = 2, fill = false) {
    const { n } = this; this.out.push(`^FO${n(x)},${n(y)}^GB${n(w)},${n(h)},${fill ? n(Math.min(w, h)) : Math.max(1, n(t))}^FS`);
    if (fill) { this.fills.push({ x, y, w, h }); this.pic.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000"/>`); }
    else { const tt = Math.max(1, t); this.pic.push(`<rect x="${x + tt / 2}" y="${y + tt / 2}" width="${Math.max(0, w - tt)}" height="${Math.max(0, h - tt)}" fill="none" stroke="#000" stroke-width="${tt}"/>`); }
  }
  line(x: number, y: number, w: number, h: number) { this.box(x, y, Math.max(w, 2), Math.max(h, 2), Math.min(Math.max(w, 2), Math.max(h, 2)), true); }
  /** zy: where the Zebra code puts the QR's field, when it's known to print right there (the receiving ZT230, Dec 8 2026:
   *  a QR at ^FO 11 printed only ~13 dots lower, not 40, so the inbound label's QR sat high) */
  qr(x: number, y: number, mag: number, data: string, dy = 40, zy?: number) {
    const { n } = this; this.out.push(`^FO${n(x)},${n(zy ?? Math.max(0, y - (40 - dy)))}^BQN,2,${Math.max(2, Math.round(mag * this.k))}^FDMA,${data}^FS`);
    const q = qrSvg(data, 0), m = Math.max(2, Math.round(mag)), size = q.modules * m;
    // the Zebra prints a QR lower than its field origin (about 40 dots on the ZT230: measured off a printed label, Nov 16
    // 2026, where it ran into the size grid); the preview draws it where it really lands, and anything under it starts
    // below that, with room to spare
    this.pic.push(q.svg.replace("<svg ", `<svg x="${x}" y="${y + dy}" width="${size}" height="${size}" `));
    return y + dy + size + 12;
  }
  code128(x: number, y: number, h: number, data: string, module = 2) {
    const { n } = this; this.out.push(`^FO${n(x)},${n(y)}^BY${Math.max(1, Math.round(module * this.k))},3,${n(h)}^BCN,${n(h)},N,N,N^FD${data}^FS`);
    let bx = x; const bars: string[] = [];
    code128Modules(data).forEach((w, i) => { if (i % 2 === 0) bars.push(`<rect x="${bx}" y="${y}" width="${w * module}" height="${h}"/>`); bx += w * module; });
    this.pic.push(`<g fill="#000">${bars.join("")}</g>`);
  }
  /** a picture only the SVG draws (the logo on a custom label, which prints through the print window) */
  raw(svg: string) { this.pic.push(svg); }
  zpl() { return `^XA^CI28^PW${this.n(this.W)}^LL${this.n(this.H)}^LH0,0\n${this.out.join("\n")}\n^XZ`; }
  svg() { return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.W} ${this.H}" shape-rendering="crispEdges"><rect width="${this.W}" height="${this.H}" fill="#fff"/>${this.pic.join("")}</svg>`; }
}

/**
 * The inbound box label (Nick, Dec 7 2026: "when the truck comes in we take each box and put a little label on each box
 * that puts it towards a job"): 2" × 1" (406 × 203 dots at 203 dpi). A big QR (opens the job), the job # (its invoice
 * number), the job name, the customer, and the box's number. Boxes are numbered as they come in, BOX 1, 2, 3 today and BOX
 * 4, 5 when more come later, never "of": a count known only once everything's here would make the first labels wrong
 * (Nick: "if you did one of three and then you got two more later, that would screw everything up"). The day it came in
 * is under the number. `inboundBoxes` in lib/inboundBoxes.ts hands out the numbers.
 */
export type InboundJob = { number: string | number; name: string; customer: string };
export const INBOUND = { w: 609, h: 305, inW: "3in", inH: "1.5in" };
export function inboundLabelZpl(j: InboundJob, day: string, dpi = 203): string {
  return drawInbound(new Z(dpi / 203, INBOUND.w, INBOUND.h), j, day).zpl();
}
export function inboundLabelSvg(j: InboundJob, day: string): string {
  return drawInbound(new Z(1, INBOUND.w, INBOUND.h), j, day).svg();
}
// no box numbers (Nick, Dec 7 2026): the label only ties a box to its job, so any number of them can print any time.
// 3" × 1.5" (Nick, Dec 8: "you don't even need that top part… just the number, the customer on two lines, the name
// underneath"): the QR down the left with a wide margin (a label that sits a little off on the roll still shows all of
// it); on the right, centred top to bottom, the job #, the customer (two lines when it needs them, never cut off) and the
// job name under a rule. Line counts are worked out from Arial Bold's real width (about 0.46 × height a letter, squeezed
// as the Zebra's font is), so a long name takes a second line instead of being clipped at the edge.
const qrModules = (data: string) => qrSvg(data, 0).modules;
function drawInbound(z: Z, j: InboundJob, _day: string): Z {
  // a wide margin all round, the same on every side (Nick, Dec 8: "just make it a wide margin all around"); printed as
  // Zebra code it lands where it's drawn, and each computer can nudge its own Zebra (lib/zebraBrowserPrint.ts zbpNudge)
  const W = INBOUND.w, H = INBOUND.h, P = 36, PL = 36, PR = 36, link = jobLink(j.number);
  const mods = qrModules(link), mag = Math.max(3, Math.min(7, Math.floor((H - 2 * P) / mods))), qs = mods * mag;
  const qy = Math.round((H - qs) / 2);
  // the Zebra prints a QR about 13 dots under its field (measured on the receiving ZT230): the field goes that much higher
  z.qr(PL, qy, mag, link, 0, Math.max(0, qy - 13));
  const X = PL + qs + 16, TW = W - X - PR;
  // how many lines a text takes at a height, by whole words (at most `max`)
  const linesOf = (t: string, h: number, max: number) => {
    const per = Math.max(1, Math.floor(TW / (0.46 * h)));
    let n = 1, cur = 0;
    for (const w of plain(t).split(/\s+/).filter(Boolean)) {
      const len = w.length;
      if (!cur) cur = len; else if (cur + 1 + len <= per) cur += 1 + len; else { n++; cur = len; }
      while (cur > per) { n++; cur -= per; }
    }
    return Math.min(max, n);
  };
  // the customer big (Nick, Dec 8: "the company name seems small"): 50 dots, 44 when it takes two lines
  const NH = 64, JH = 30;
  const cu = j.customer || "", nm = j.name || "";
  const CH = cu && linesOf(cu, 50, 2) > 1 ? 44 : 50;
  // a one-line customer leaves room for a third line of job name (Nick, Dec 8: #50229's second cart # was cut off)
  const cl = cu ? linesOf(cu, CH, 2) : 0, jl = nm ? linesOf(nm, JH, cl > 1 ? 2 : 3) : 0;
  const tall = cl * CH * 1.05 + (jl ? 4 + jl * JH * 1.05 : 0) + 14 + NH;
  let y = Math.max(P, Math.round((H - tall) / 2));
  if (cl) { z.text(X, y, CH, cu, { w: TW, lines: cl }); y += Math.round(cl * CH * 1.05 + (cl > 1 ? CH * 0.15 : 0)); }
  if (jl) { y += 4; z.text(X, y, JH, nm, { w: TW, lines: jl }); y += Math.round(jl * JH * 1.05); }
  z.line(X, y + 4, TW, 3); y += 14;
  z.text(X, y, NH, `#${j.number}`, { w: TW });
  return z;
}

/**
 * One box's label: box `box` of `of` (of = 0 → "BOX __ OF __" to write in). An order with more garments than one 4×6
 * holds prints as many sheets as it takes, every garment listed, each sheet with the whole header and QR ("SHEET 1 OF
 * 2"; Dec 18 2026, Amanda: #50269's 13 styles printed 9 and "+ 4 more items (see the work order)"). The ZPL holds them
 * all, one label after another.
 */
export function boxLabelZpl(j: JobCard, box: number, of: number, dpi = 203): string {
  const first = drawBoxLabel(new Z(dpi / 203), j, box, of, 1), out = [first.zpl()];
  for (let s = 2; s <= first.sheets; s++) out.push(drawBoxLabel(new Z(dpi / 203), j, box, of, s).zpl());
  return out.join("\n");
}
/** The same box label as a picture (SVG), for the preview before it prints: its first sheet (boxLabelSvgs: all of them). */
export function boxLabelSvg(j: JobCard, box: number, of: number, narrow = false, sheet = 1): string {
  const z = new Z(1); z.narrow = narrow;
  return drawBoxLabel(z, j, box, of, sheet).svg();
}
/** every sheet of one box's label, as pictures */
export function boxLabelSvgs(j: JobCard, box: number, of: number, narrow = false): string[] {
  const z = new Z(1); z.narrow = narrow;
  const first = drawBoxLabel(z, j, box, of, 1), out = [first.svg()];
  for (let s = 2; s <= first.sheets; s++) out.push(boxLabelSvg(j, box, of, narrow, s));
  return out;
}

function drawBoxLabel(z: Z, j: JobCard, box: number, of: number, sheet = 1): Z {
  const L = 22, W = 812 - 2 * L;
  // header: job number + who it's from, delivery tag, box count
  z.text(L, 24, 92, `#${j.number}`, { w: 340 });
  // delivery tag, and RUSH under it
  const tag = j.delivery === "ship" ? "SHIP" : j.delivery === "deliver" ? "DELIVERY" : "PICKUP";
  // outlined, never a black bar: a thermal printer prints solid black blotchy and the words in it break up (Nick, Dec 3
  // 2026, option A: "anytime we have like a black box filling in, it's not a good thing")
  z.box(372, 20, 196, 50, 5); z.text(372, 28, 36, tag, { w: 196, align: "C" });
  if (j.rush) { z.box(372, 76, 196, 50, 5); z.text(372, 84, 36, "RUSH", { w: 196, align: "C" }); }
  z.text(590, 18, 34, "BOX", { w: W - 568, align: "R" });
  if (of) z.text(590, 52, 64, `${box} OF ${of}`, { w: W - 568, align: "R" });
  else { z.line(596, 104, 64, 5); z.text(664, 64, 40, "OF", { w: 60, align: "C" }); z.line(W + L - 64, 104, 64, 5); } // box count not known yet: written in
  z.line(L, 132, W, 6);

  // job name + PO on the left, the QR (phone menu) on the right, the barcode under the name
  // the customer, the whole job name and the PO (Nick, Nov 13: the QR scanner reads the square code, so no barcode,
  // and the QR opens everything else: no ship-to, dates or ship method), stacked by how many lines each takes
  const lines = (s: string, h: number, w: number) => Math.max(1, Math.ceil((plain(s).length * 0.42 * h) / w));
  const TW = 550; let y = 150;
  const cust = j.customer || j.brand || "";
  if (cust) { const n = Math.min(2, lines(cust, 50, TW)); z.text(L, y, 50, cust, { w: TW, lines: n }); y += n * 50 + 10; }
  const nm = j.name || "Untitled job", nn = Math.min(3, lines(nm, 38, TW));
  z.text(L, y, 38, nm, { w: TW, lines: nn }); y += nn * 38 + 12;
  if (j.po) { z.text(L, y, 46, `PO ${j.po}`, { w: TW }); y += 46; }
  // just the QR on the right (Nick, Nov 16 2026: the "scan for the job" words ran into it)
  const qrEnd = z.qr(610, 130, 4.2, jobLink(j.number, box || null));

  // the size grid: what was ordered, with room to write what's in this box
  const rows = j.groups.flatMap((g) => g.rows);
  const sizes = [...new Set(rows.flatMap((r) => r.sizes.map((s) => s.label)))].sort((a, b) => bySize(a.toUpperCase(), b.toUpperCase()));
  const gy = Math.max(y, qrEnd) + 18, foot = 1218 - 92;
  // rows grow to fill the label (room to write what's in the box); at least 54 dots each
  // room under the grid's header (42) for the note line (60), so the rows never run into it
  const room = foot - gy - 42 - 60;
  // more garments than fit at 72 dots a row: as many sheets as it takes, the rows split evenly between them
  const fit = Math.max(1, Math.floor(room / 72));
  z.sheets = Math.max(1, Math.ceil(rows.length / fit));
  const per = Math.ceil(rows.length / z.sheets), sh = Math.min(Math.max(1, sheet), z.sheets);
  const mine = rows.slice((sh - 1) * per, sh * per);
  const maxRows = Math.max(1, mine.length);
  const rh = Math.min(320, Math.floor(room / maxRows));
  const itemW = sizes.length > 8 ? 190 : 230, cols = sizes.length + 1, cw = Math.floor((W - itemW) / Math.max(1, cols));
  // the header row outlined with black words, not a black bar (thin lines and fills print badly on the Zebra)
  z.box(L, gy, W, 42, 5);
  z.text(L + 10, gy + 8, 28, "ITEM");
  sizes.forEach((s, i) => { z.line(L + itemW + i * cw, gy, 4, 42); z.text(L + itemW + i * cw, gy + 8, 28, s, { w: cw, align: "C" }); });
  z.line(L + itemW + sizes.length * cw, gy, 4, 42);
  z.text(L + itemW + sizes.length * cw, gy + 8, 28, "TOTAL", { w: cw, align: "C" });
  mine.forEach((r, ri) => {
    const y = gy + 42 + ri * rh - 5;
    z.box(L, y, W, rh + 5, 5);
    z.text(L + 10, y + 10, 30, r.style || r.desc || "Item", { w: itemW - 16 });
    z.text(L + 10, y + 44, 24, r.color, { w: itemW - 16, lines: 2 });
    sizes.forEach((s, i) => {
      const x = L + itemW + i * cw, q = r.sizes.find((v) => v.label === s)?.qty || 0;
      z.line(x, y, 4, rh + 5);
      // what's in this box (Nick, Nov 16 2026, option 1): a small box in the middle with ALL under it, ticked when every
      // one of that size is in it; a line at the bottom to write how many when it's only some
      if (q) {
        // the ordered number big in the middle, then the ALL box, then the line to write how many
        const ck = 36, ly = y + rh - 16;
        if (rh >= 140) z.text(x, y + 10, 40, String(q), { w: cw, align: "C" }); else z.text(x + 8, y + 10, 32, String(q), { w: cw - ck - 16 });
        if (rh >= 140) {
          const cy = y + 62 + Math.max(0, Math.floor((rh - 62 - ck - 24 - 40) / 3));
          z.box(x + Math.floor((cw - ck) / 2), cy, ck, ck, 5);
          z.text(x, cy + ck + 6, 20, "ALL", { w: cw, align: "C" });
        } else z.box(x + cw - ck - 8, y + 10, ck, ck, 5);
        z.line(x + cw * 0.14, ly, cw * 0.72, 5);
      } else z.line(x + cw * 0.3, y + rh / 2, cw * 0.4, 5);
    });
    const tx = L + itemW + sizes.length * cw;
    z.line(tx, y, 4, rh + 5); z.text(tx, y + 10, 40, String(r.total), { w: cw, align: "C" });
  });
  const after = gy + 42 + mine.length * rh + 8;
  if (z.sheets > 1) z.text(L, after, 24, `SHEET ${sh} OF ${z.sheets} · ${sh < z.sheets ? "more garments on the next sheet" : "every garment listed"}`, { w: W });
  else if (!rows.length) z.text(L, after, 24, "No garments on this order yet.");
  z.text(L, foot - 44, 24, "Tick ALL, or write how many on the line.", { w: 520 });
  z.text(L + 520, foot - 46, 30, `Order: ${j.qty} pcs`, { w: W - 520, align: "R" });

  // footer
  z.box(L, foot, W, 74, 5);
  z.text(L + 12, foot + 12, 28, "PACKED BY");
  z.line(L + 470, foot, 5, 74);
  z.text(L + 470, foot + 20, 38, "THANK YOU!", { w: W - 470, align: "C" });
  return z;
}

/** A small label to check the printer, its darkness and that the QR scans. */
export function testLabelZpl(dpi = 203, by = ""): string {
  const z = new Z(dpi / 203);
  z.text(30, 40, 60, "FBS PRINT");
  z.text(30, 110, 34, "Label printer test");
  z.text(30, 156, 26, new Date().toLocaleString("en-US", { timeZone: "America/Chicago" }) + (by ? ` · ${by}` : ""), { w: 750 });
  z.box(30, 210, 752, 4, 4, true);
  z.code128(30, 240, 80, "TEST-1234", 2);
  z.qr(560, 230, 5, `${SITE_URL}/shop/shipping`);
  z.text(30, 340, 26, `${dpi} dpi · 4 x 6`, { w: 500 });
  z.text(30, 380, 22, "Scan the square code with a phone: it opens the Shipping Center.", { w: 500, lines: 2 });
  return z.zpl();
}


/**
 * The Box Label builder's labels (Shop Tools → Box Label; Nick, Dec 3 2026: "an all-around good box label builder, but I
 * want it to be uniform like every time I give someone a label they're always different"). One frame for every kind,
 * the same as the job box label: the name across the top (our logo at its right, or none), the delivery tag and box count
 * under it, PACKED BY / THANK YOU! along the bottom; only the middle changes with the kind:
 *   sizes:   a size grid, each size its number with a check box, just the number, or a blank to write in
 *   list:    what's in the box, one thing per line, with or without a check box
 *   writein: blank lines to fill in by hand
 *   simple:  big words in the middle (SAMPLES, a person's name) and a small line under them
 * Drawn as the picture that prints (lib/labelPrint.ts); no black fills, thick lines (the Zebra prints those cleanly).
 */
export type CustomLabel = {
  kind: "sizes" | "list" | "writein" | "simple";
  title: string; sub?: string; logo: boolean; tag: "" | "PICKUP" | "SHIP" | "DELIVERY"; note?: string;
  /** sizes: the size columns and each line's numbers (blank = not in it) */
  sizes?: string[]; rows?: { item: string; detail?: string; qty: Record<string, number | ""> }[]; cell?: "check" | "number" | "blank";
  /** list: one thing per line */ lines?: string[]; checks?: boolean;
  /** simple: the big words */ big?: string; small?: string;
  /** text size: 0.8 small, 1 normal, 1.25 large, 1.5 extra large (Nick, Dec 3 2026: "make things bigger or smaller");
   *  the frame (tag, box count, footer) stays the same so every label still looks alike */
  scale?: number;
};
const FBS_LOGO = `<g fill="#000"><path d="M24.37,36.09h17.51v9.04h-17.51v61.94h-11.23v-61.94H4.64v-9.04h8.51v-10.28c0-11.24,5.72-16.17,18.45-16.17,3.76,0,7.51.55,10.29,1.51v8.79c-2.29-.82-4.570-1.23-8-1.23-5.88,0-9.51,1.9-9.51,8.62v8.77Z"/><path d="M56,11.15v32.75c2.33-5.34,7.26-9.320,13.98-9.32,8.5,0,14.8,4.38,14.8,19.18v35.63c0,14.8-6.3,19.19-14.8,19.19-7.26,0-12.47-4.66-14.53-10.55l-2.19,9.04h-7.67V11.15h10.41ZM56,87.61c0,6.44,4.39,11.92,10.14,11.92,5.34,0,8.22-2.33,8.22-10.69v-34.53c0-8.36-2.88-10.69-8.22-10.69-5.76,0-10.14,5.48-10.14,11.92v32.070Z"/><path d="M117.18,88.57c0-15.21-28.71-9.87-28.71-34.530v-.27c0-13.15,7.25-19.18,20.01-19.18s19.870,6.17,19.87,20.42v3.43h-10.3v-4.39c0-6.99-2.32-10.96-9.28-10.96s-9.28,3.7-9.28,10.28v.68c0,15.21,28.71,10.42,28.71,34.81v.27c0,13.43-7.25,19.46-19.87,19.46s-19.86-6.17-19.86-20.42v-4.52h10.15v5.48c0,6.99,2.47,10.96,9.28,10.96s9.28-3.7,9.28-10.28v-1.23Z"/><rect x="2.01" y="113.01" width="39.88" height="9.13"/><rect x="45.24" y="113.01" width="39.88" height="9.13"/><rect x="88.47" y="113.01" width="39.88" height="9.13"/></g>`;

export function customLabelSvg(c: CustomLabel, box = 0, of = 0): string {
  const zz = new Z(1), L = 22, W = 812 - 2 * L, foot = 1218 - 96;
  // every word on it in capitals, only the sizes differ (Nick, Dec 3 2026: "everything should just always be capitalized,
  // every field on the label, just different sizes")
  const z = { text: (x: number, y: number, h: number, t: string, o?: Parameters<Z["text"]>[4]) => zz.text(x, y, h, String(t).toUpperCase(), o),
    box: zz.box.bind(zz), line: zz.line.bind(zz), raw: zz.raw.bind(zz), svg: zz.svg.bind(zz) };
  const S = Math.max(0.6, Math.min(1.8, c.scale || 1)), px = (n: number) => Math.round(n * S);
  const lines = (s: string, h: number, w: number) => Math.max(1, Math.ceil((plain(s).length * 0.42 * h) / w));
  // the top: the name (up to two lines), the second line, our logo at the right, only as tall as the name and second
  // line together (Nick, Dec 3 2026: "make the logo smaller so that it fits… when the two lines are typed")
  const title = (c.title || "").trim() || " ", hasSub = !!(c.sub || "").trim();
  const TH = px(72), SH = px(36);
  const block = (tn: number) => tn * TH + (hasSub ? 8 + SH : 0);
  let LS = c.logo ? 110 : 0, TW = c.logo ? W - LS - 16 : W, tn = Math.min(2, lines(title.toUpperCase(), TH, TW));
  if (c.logo) { LS = Math.max(64, Math.min(130, block(tn))); TW = W - LS - 16; tn = Math.min(2, lines(title.toUpperCase(), TH, TW)); }
  let y = 22;
  z.text(L, y, TH, title.toUpperCase(), { w: TW, lines: tn });
  // write-in: a line beside the top words to write a name on ("BOX FOR ______")
  if (c.kind === "writein" && tn === 1) { const tw = Math.min(TW - 120, Math.round(plain(title.toUpperCase()).length * 0.5 * TH) + 24); z.line(L + tw, y + TH - 6, TW - tw - 10, 5); }
  y += tn * TH + 8;
  if (hasSub) { z.text(L, y, SH, c.sub!.trim(), { w: TW, lines: 1 }); y += SH + 6; }
  if (c.logo) z.raw(`<svg x="${812 - L - LS}" y="${22 + Math.max(0, Math.floor((y - 22 - LS) / 2))}" width="${LS}" height="${LS}" viewBox="0 0 132 132">${FBS_LOGO}</svg>`);
  y = Math.max(y, c.logo ? 22 + LS + 4 : 0) + 6;
  z.line(L, y, W, 6); y += 18;
  // the tag and the box count, the same row as the job box label
  if (c.tag) { z.box(L, y, 230, 56, 5); z.text(L, y + 10, 38, c.tag, { w: 230, align: "C" }); }
  if (of) z.text(L + 260, y + 4, 52, `BOX ${box} OF ${of}`, { w: W - 260, align: "R" });
  else { z.text(L + 380, y + 12, 40, "BOX", { w: 90, align: "R" }); z.line(L + 480, y + 50, 90, 5); z.text(L + 574, y + 12, 40, "OF", { w: 60, align: "C" }); z.line(L + W - 90, y + 50, 90, 5); }
  y += 76;
  const bottom = foot - ((c.note || "").trim() ? 92 : 14);

  if (c.kind === "sizes") {
    const sizes = (c.sizes || []).filter(Boolean), rows = (c.rows || []).filter((r) => r.item.trim() || Object.values(r.qty).some((v) => v !== "" && v != null));
    const itemW = sizes.length > 8 ? 170 : 210, cw = Math.floor((W - itemW) / Math.max(1, sizes.length));
    const HH = Math.max(46, px(46)), HT = px(28);
    z.box(L, y, W, HH, 5); z.text(L + 10, y + Math.floor((HH - HT) / 2), HT, "ITEM");
    sizes.forEach((s, i) => { z.line(L + itemW + i * cw, y, 4, HH); z.text(L + itemW + i * cw, y + Math.floor((HH - HT) / 2), HT, s, { w: cw, align: "C" }); });
    const gy = y + HH - 5, n = Math.max(1, rows.length), rh = Math.max(90, Math.min(300, Math.floor((bottom - gy) / n)));
    (rows.length ? rows : [{ item: "", qty: {} }]).forEach((r, ri) => {
      const ry = gy + ri * rh; if (ry + rh > bottom + 4) return;
      z.box(L, ry, W, rh + 5, 5);
      z.text(L + 10, ry + 10, px(30), r.item || "", { w: itemW - 16, lines: 2 });
      if (r.detail) z.text(L + 10, ry + 14 + px(60), px(24), r.detail, { w: itemW - 16, lines: 2 });
      sizes.forEach((s, i) => {
        const x = L + itemW + i * cw, q = r.qty[s];
        z.line(x, ry, 4, rh + 5);
        const has = q !== "" && q != null;
        // blank: every size a line to write the count on; otherwise an empty size is a dash
        if (c.cell === "blank") { z.line(x + cw * 0.14, ry + rh - 18, cw * 0.72, 5); return; }
        if (!has) { z.line(x + cw * 0.3, ry + rh / 2, cw * 0.4, 5); return; }
        z.text(x, ry + 10, px(40), String(q), { w: cw, align: "C" });
        if (c.cell === "check" && rh >= 140) {
          const ck = px(36), cy = ry + 24 + px(40);
          z.box(x + Math.floor((cw - ck) / 2), cy, ck, ck, 5); z.text(x, cy + ck + 6, px(20), "ALL", { w: cw, align: "C" });
          z.line(x + cw * 0.14, ry + rh - 18, cw * 0.72, 5);
        }
      });
    });
  } else if (c.kind === "list") {
    const items = (c.lines || []).map((s) => s.trim()).filter(Boolean);
    const TL = px(40), lh = Math.max(TL + 24, Math.min(TL + 70, Math.floor((bottom - y) / Math.max(1, items.length))));
    items.forEach((s, i) => {
      const ly = y + i * lh; if (ly + lh > bottom + 4) return;
      const cb = px(44), tx = c.checks ? L + cb + 20 : L + 6;
      if (c.checks) z.box(L + 6, ly + Math.floor((lh - cb) / 2), cb, cb, 5);
      z.text(tx, ly + Math.floor((lh - TL) / 2), TL, s, { w: W - (tx - L) - 6, lines: 1 });
      z.line(L, ly + lh - 5, W, 5);
    });
  } else if (c.kind === "writein") {
    z.text(L, y, 30, "WHAT'S IN IT");
    const gap = px(84); for (let ly = y + 40 + gap; ly <= bottom; ly += gap) z.line(L, ly, W, 5);
  } else {
    // simple: the big words, as big as they fit, centered in the middle, the small line under them
    const big = (c.big || "").trim().toUpperCase(), small = (c.small || "").trim();
    const room = bottom - y - (small ? px(44) + 26 : 0);
    // as big as fits across the label (capital letters are wide: measured at 0.62 of their height, so SAMPLES no longer
    // runs off the right edge), then the Text size makes it smaller or bigger from there (never past the edge)
    // a word can't break, so the longest word has to fit across on its own (SAMPLES ran off the edge); capitals measured at
    // 0.66 of their height, with a little margin
    const wide = W * 0.94, longest = Math.max(1, ...plain(big.toUpperCase()).split(/\s+/).map((w) => w.length));
    // lines it takes, packing whole words the way the text wraps (counting characters left a gap under KAREN SMITH)
    const fitsIn = (h: number) => { let n = 1, run = 0; for (const w of plain(big.toUpperCase()).split(/\s+/).filter(Boolean)) { const ww = w.length * 0.66 * h, sp = run ? 0.3 * h : 0; if (run && run + sp + ww > wide) { n++; run = ww; } else run += sp + ww; } return n; };
    const ok = (h: number) => longest * 0.66 * h <= wide && fitsIn(h) <= 3 && fitsIn(h) * h * 1.05 <= room;
    let fit = 220; while (fit > 40 && !ok(fit)) fit -= 4;
    let h = Math.round(fit * Math.min(1, S)); if (S > 1) { h = Math.round(fit * S); while (h > fit && !ok(h)) h -= 4; }
    const bn = Math.min(3, fitsIn(h)), bh = bn * h * 1.05, top = y + Math.max(0, Math.floor((room - bh) / 2));
    if (big) z.text(L, top, h, big, { w: W, lines: bn, align: "C" });
    if (small) z.text(L, top + bh + 16, px(44), small, { w: W, lines: 1, align: "C" });
  }
  if ((c.note || "").trim()) { z.box(L, foot - 84, W, 74, 5); z.text(L + 12, foot - 68, Math.min(44, px(30)), c.note!.trim(), { w: W - 24, lines: 1 }); }
  // the footer, the same as every box label
  z.box(L, foot, W, 74, 5);
  z.text(L + 12, foot + 12, 28, "PACKED BY");
  z.line(L + 470, foot, 5, 74);
  z.text(L + 470, foot + 20, 38, "THANK YOU!", { w: W - 470, align: "C" });
  return z.svg();
}

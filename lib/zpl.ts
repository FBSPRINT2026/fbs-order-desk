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
  out: string[] = [];
  pic: string[] = [];
  /** filled boxes so far: text drawn reversed (^FR) over one comes out white */
  private fills: { x: number; y: number; w: number; h: number }[] = [];
  constructor(public k: number) {}
  n = (v: number) => Math.round(v * this.k);
  /** text at x,y (dots at 203 dpi), height h; w = width for wrapping (lines = max lines), align L/C/R */
  text(x: number, y: number, h: number, s: string, o: { w?: number; lines?: number; align?: "L" | "C" | "R"; reverse?: boolean; wide?: number } = {}) {
    const { n } = this;
    this.out.push(`^FO${n(x)},${n(y)}${o.reverse ? "^FR" : ""}^A0N,${n(h)},${n(o.wide ?? h)}${o.w ? `^FB${n(o.w)},${o.lines || 1},0,${o.align || "L"},0` : ""}${fd(s)}`);
    const white = o.reverse && this.fills.some((f) => x >= f.x - 1 && x < f.x + f.w && y >= f.y - 1 && y < f.y + f.h);
    const w = o.w || 812 - x, lines = o.lines || 1, al = o.align === "C" ? "center" : o.align === "R" ? "right" : "left";
    // the Zebra's font is narrow (about half its height per letter): draw Arial squeezed to match, wrapping at the same width
    const sq = 0.74;
    this.pic.push(`<foreignObject x="${x}" y="${y}" width="${w}" height="${h * lines * 1.05}"><div xmlns="http://www.w3.org/1999/xhtml" style="width:${w / sq}px;font:800 ${h}px/${h * 1.02}px Arial,'Helvetica Neue',sans-serif;color:${white ? "#fff" : "#000"};text-align:${al};white-space:${lines > 1 ? "normal" : "nowrap"};overflow:hidden;max-height:${h * lines * 1.05}px;transform:scaleX(${sq});transform-origin:${al === "center" ? "center" : al} top;margin-left:${al === "center" ? (w - w / sq) / 2 : al === "right" ? w - w / sq : 0}px">${esc(plain(s))}</div></foreignObject>`);
  }
  box(x: number, y: number, w: number, h: number, t = 2, fill = false) {
    const { n } = this; this.out.push(`^FO${n(x)},${n(y)}^GB${n(w)},${n(h)},${fill ? n(Math.min(w, h)) : Math.max(1, n(t))}^FS`);
    if (fill) { this.fills.push({ x, y, w, h }); this.pic.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000"/>`); }
    else { const tt = Math.max(1, t); this.pic.push(`<rect x="${x + tt / 2}" y="${y + tt / 2}" width="${Math.max(0, w - tt)}" height="${Math.max(0, h - tt)}" fill="none" stroke="#000" stroke-width="${tt}"/>`); }
  }
  line(x: number, y: number, w: number, h: number) { this.box(x, y, Math.max(w, 2), Math.max(h, 2), Math.min(Math.max(w, 2), Math.max(h, 2)), true); }
  qr(x: number, y: number, mag: number, data: string) {
    const { n } = this; this.out.push(`^FO${n(x)},${n(y)}^BQN,2,${Math.max(2, Math.round(mag * this.k))}^FDMA,${data}^FS`);
    const q = qrSvg(data, 0), m = Math.max(2, Math.round(mag)), size = q.modules * m;
    // the Zebra prints a QR lower than its field origin (about 40 dots on the ZT230: measured off a printed label, Nov 16
    // 2026, where it ran into the size grid); the preview draws it where it really lands, and anything under it starts
    // below that, with room to spare
    this.pic.push(q.svg.replace("<svg ", `<svg x="${x}" y="${y + 40}" width="${size}" height="${size}" `));
    return y + 40 + size + 12;
  }
  code128(x: number, y: number, h: number, data: string, module = 2) {
    const { n } = this; this.out.push(`^FO${n(x)},${n(y)}^BY${Math.max(1, Math.round(module * this.k))},3,${n(h)}^BCN,${n(h)},N,N,N^FD${data}^FS`);
    let bx = x; const bars: string[] = [];
    code128Modules(data).forEach((w, i) => { if (i % 2 === 0) bars.push(`<rect x="${bx}" y="${y}" width="${w * module}" height="${h}"/>`); bx += w * module; });
    this.pic.push(`<g fill="#000">${bars.join("")}</g>`);
  }
  zpl() { return `^XA^CI28^PW${this.n(812)}^LL${this.n(1218)}^LH0,0\n${this.out.join("\n")}\n^XZ`; }
  svg() { return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 812 1218" shape-rendering="crispEdges"><rect width="812" height="1218" fill="#fff"/>${this.pic.join("")}</svg>`; }
}

/** One 4×6 box label: box `box` of `of` (of = 0 → "BOX __ OF __" to write in). */
export function boxLabelZpl(j: JobCard, box: number, of: number, dpi = 203): string {
  return drawBoxLabel(new Z(dpi / 203), j, box, of).zpl();
}
/** The same box label as a picture (SVG), for the preview before it prints. */
export function boxLabelSvg(j: JobCard, box: number, of: number): string {
  return drawBoxLabel(new Z(1), j, box, of).svg();
}

function drawBoxLabel(z: Z, j: JobCard, box: number, of: number): Z {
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
  const maxRows = Math.max(1, Math.min(rows.length, Math.floor(room / 72)));
  const rh = Math.min(320, Math.floor(room / Math.max(1, maxRows)));
  const itemW = sizes.length > 8 ? 190 : 230, cols = sizes.length + 1, cw = Math.floor((W - itemW) / Math.max(1, cols));
  // the header row outlined with black words, not a black bar (thin lines and fills print badly on the Zebra)
  z.box(L, gy, W, 42, 5);
  z.text(L + 10, gy + 8, 28, "ITEM");
  sizes.forEach((s, i) => { z.line(L + itemW + i * cw, gy, 4, 42); z.text(L + itemW + i * cw, gy + 8, 28, s, { w: cw, align: "C" }); });
  z.line(L + itemW + sizes.length * cw, gy, 4, 42);
  z.text(L + itemW + sizes.length * cw, gy + 8, 28, "TOTAL", { w: cw, align: "C" });
  rows.slice(0, maxRows).forEach((r, ri) => {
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
  const after = gy + 42 + Math.min(rows.length, maxRows) * rh + 8;
  if (rows.length > maxRows) z.text(L, after, 22, `+ ${rows.length - maxRows} more item${rows.length - maxRows === 1 ? "" : "s"} (see the work order)`);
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

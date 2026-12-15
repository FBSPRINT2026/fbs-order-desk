/**
 * Labels print like any other program's (Nick, Dec 3 2026: "get rid of this printer relay thing… whenever you click print
 * on any computer… it opens up with a print to the printers that are installed on that computer"). Every label (box
 * labels, carrier labels, a customer's own labels) goes to the browser's own print window as 4×6 pages, where the
 * computer's Zebra (or any printer) is picked; the browser remembers the last one picked. No relay, nothing to set up.
 */

/** print 4×6 pages: each an SVG's markup, or a picture's address (a data: URL or our own /api address) */
export async function printLabelPages(pages: ({ svg: string } | { src: string })[], title = "Labels", size: { w: string; h: string } = { w: "4in", h: "6in" },
  /** the label test page (/shop/label-test): "vector" sends the label as drawn (sharp text, the printer driver makes the
   *  dots), "dots" as a 203-dpi black and white picture; both through the print window */
  mode?: "vector" | "dots"): Promise<void> {
  if (mode === "vector") return framePrint(pages, title, size);
  if (mode === "dots") return framePrint(await Promise.all(pages.map((p) => ("svg" in p ? toDots(p.svg, size).then((src) => (src ? { src } : p)) : Promise.resolve(p)))), title, size);
  // every label prints in pure black and white at the Zebra's own dots (Nick, Dec 8 2026: "you've got some grayscale…
  // it's just all black-and-white"): each drawn label is turned into a 203-dpi picture of black or white dots, so the
  // printer driver has no grays to dither into fuzzy edges
  // a computer with Zebra Browser Print (Nick, Dec 8 2026: "the labels look so much better"): every label goes straight to
  // its Zebra as the printer's own dots, no print window and no Windows driver in between; anything that fails there
  // falls back to the print window
  const { zbpPrinter, zbpWrite, nudged } = await import("@/lib/zebraBrowserPrint");
  const zb = await zbpPrinter().catch(() => null);
  if (zb) {
    try {
      const zpl: string[] = [];
      for (const p of pages) { const c = await toCanvas(p, size); if (!c) throw new Error("couldn't draw a label"); zpl.push(nudged(canvasZpl(c))); }
      await zbpWrite(zb, zpl.join("\n"));
      return;
    } catch { /* the print window below */ }
  }
  // a picture (a carrier's label) is drawn here at the Zebra's own 203 dpi, smoothed then made black and white, so the
  // print window prints one picture pixel to one printer dot (Nick, Dec 15 2026: FedEx's small print came out broken,
  // "you can't read it": the 300-dpi picture was shrunk by dropping pixels)
  const mono = await Promise.all(pages.map(async (p) => {
    if ("svg" in p) return toDots(p.svg, size).then((src) => (src ? { src } : p));
    const c = await toCanvas(p, size);
    return c ? { src: monoCanvas(c).toDataURL("image/png") } : p;
  }));
  return framePrint(mono, title, size);
}

/** a label (SVG or a picture) drawn black and white at 203 dpi on a canvas the label's size */
async function toCanvas(p: { svg: string } | { src: string }, size: { w: string; h: string }): Promise<HTMLCanvasElement | null> {
  try {
    const W = Math.round(inches(size.w) * DPI), H = Math.round(inches(size.h) * DPI);
    if (!W || !H) return null;
    const img = new Image();
    if ("svg" in p) img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(p.svg.replace(/<svg\b/, `<svg width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet"`));
    else { img.crossOrigin = "anonymous"; img.src = p.src; }
    await img.decode();
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d", { willReadFrequently: true })!;
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    // fit the picture inside the label, centred (a 4x6 PDF page onto a 4x6 label is the whole label)
    const r = Math.min(W / (img.naturalWidth || W), H / (img.naturalHeight || H)), dw = (img.naturalWidth || W) * r, dh = (img.naturalHeight || H) * r;
    x.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
    return c;
  } catch { return null; }
}
/** a drawn label made pure black and white in place (the same cut as the Zebra's dots, canvasZpl) */
function monoCanvas(c: HTMLCanvasElement): HTMLCanvasElement {
  const x = c.getContext("2d", { willReadFrequently: true })!, im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const v = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 < 150 ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  x.putImageData(im, 0, 0);
  return c;
}
/** a canvas as one Zebra graphic (^GFA): every dark dot printed, nothing else */
function canvasZpl(c: HTMLCanvasElement): string {
  const W = c.width, H = c.height, px = c.getContext("2d")!.getImageData(0, 0, W, H).data, bpr = Math.ceil(W / 8);
  const hex: string[] = [];
  for (let y = 0; y < H; y++) {
    let row = "";
    for (let b = 0; b < bpr; b++) {
      let v = 0;
      for (let k = 0; k < 8; k++) { const xx = b * 8 + k; if (xx < W) { const i = (y * W + xx) * 4; if ((px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000 < 150) v |= 0x80 >> k; } }
      row += v.toString(16).padStart(2, "0");
    }
    hex.push(row.toUpperCase());
  }
  const total = bpr * H;
  return `^XA^PW${W}^LL${H}^LH0,0^FO0,0^GFA,${total},${total},${bpr},${hex.join("")}^FS^XZ`;
}

const DPI = 203;
const inches = (v: string) => { const m = /^([\d.]+)\s*(in|mm|cm)?$/.exec(v.trim()); if (!m) return 0; const n = +m[1]; return m[2] === "mm" ? n / 25.4 : m[2] === "cm" ? n / 2.54 : n; };
/** an SVG label as a black-and-white picture, one pixel a printer dot; "" when the browser won't draw it (then the SVG prints as is) */
async function toDots(svg: string, size: { w: string; h: string }): Promise<string> {
  try {
    const W = Math.round(inches(size.w) * DPI), H = Math.round(inches(size.h) * DPI);
    if (!W || !H) return "";
    const img = new Image();
    const sized = svg.replace(/<svg\b/, `<svg width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet"`);
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sized);
    await img.decode();
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d", { willReadFrequently: true })!;
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H), px = d.data;
    for (let i = 0; i < px.length; i += 4) { const v = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000 < 150 ? 0 : 255; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    return c.toDataURL("image/png");
  } catch { return ""; }
}

function framePrint(pages: ({ svg: string } | { src: string })[], title: string, size: { w: string; h: string }): Promise<void> {
  return new Promise((done, fail) => {
    if (!pages.length) return fail(new Error("Nothing to print."));
    const f = document.createElement("iframe");
    f.setAttribute("aria-hidden", "true");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    document.body.appendChild(f);
    const d = f.contentDocument!;
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    d.open();
    d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
      @page{size:${size.w} ${size.h};margin:0}
      html,body{margin:0;padding:0;background:#fff}
      .pg{width:${size.w};height:${size.h};display:flex;align-items:center;justify-content:center;overflow:hidden;page-break-after:always;break-after:page}
      .pg:last-child{page-break-after:auto;break-after:auto}
      .pg svg,.pg img{width:${size.w};height:${size.h};object-fit:contain;display:block;image-rendering:pixelated}
    </style></head><body>${pages.map((p) => `<div class="pg">${"svg" in p ? p.svg : `<img src="${esc(p.src)}" alt="">`}</div>`).join("")}</body></html>`);
    d.close();
    const imgs = [...d.images];
    Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : new Promise<void>((r) => { i.onload = () => r(); i.onerror = () => r(); }))))
      .then(() => {
        const w = f.contentWindow!;
        // the print window closes before afterprint on some browsers: the frame is removed a while after either way
        const clean = () => setTimeout(() => f.remove(), 1000);
        w.addEventListener("afterprint", clean, { once: true });
        setTimeout(() => f.remove(), 5 * 60_000);
        w.focus(); w.print();
        done();
      })
      .catch((e) => { f.remove(); fail(e); });
  });
}

/** a 4×6 PDF of ours (/api/shipping/label) as pages to print */
export async function labelPdfPages(url: string): Promise<{ src: string }[]> {
  const { labelFilePics } = await import("@/lib/labelRaster");
  return (await labelFilePics(url, true)).map((src) => ({ src }));
}
/** a 4×6 PDF of ours (/api/shipping/label): its pages drawn as pictures, then printed like the rest */
export async function printLabelPdf(url: string, title = "Labels"): Promise<number> {
  const pages = await labelPdfPages(url);
  await printLabelPages(pages, title);
  return pages.length;
}

/** box labels for a job as pages to print (lib/zpl.ts boxLabelSvg, drawn on the server) */
export async function boxLabelPages(body: { job: unknown; boxes: number; known?: boolean; only?: number; font?: "narrow" }): Promise<{ svg: string }[]> {
  const r = await fetch("/api/print", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, action: "boxsvgs" }) });
  const j = await r.json().catch(() => ({})) as { svgs?: string[]; error?: string };
  if (!r.ok || !j.svgs?.length) throw new Error(j.error || "Couldn't make the labels.");
  return j.svgs.map((svg) => ({ svg }));
}

/** box labels for a job, printed */
export async function printBoxLabels(body: { job: unknown; boxes: number; known?: boolean; only?: number }, title = "Box labels"): Promise<number> {
  const pages = await boxLabelPages(body);
  await printLabelPages(pages, title);
  return pages.length;
}

/** one of our print pages (a work order: /print/<id>?work=1) straight to the print window, with no tab opened first
 *  (Nick, Dec 3 2026: "it has to open up 2 windows… just make it pop up the window"): loaded out of sight, its pictures
 *  given a moment to arrive, then printed */
export function printPage(url: string): Promise<void> {
  return new Promise((done, fail) => {
    const f = document.createElement("iframe");
    f.setAttribute("aria-hidden", "true");
    // laid out at a page's width so it prints the same as the page itself
    f.style.cssText = "position:fixed;left:-10000px;top:0;width:1100px;height:1400px;border:0";
    f.src = url;
    f.onload = () => {
      const w = f.contentWindow, d = f.contentDocument;
      if (!w || !d) { f.remove(); return fail(new Error("Couldn't open it to print.")); }
      const imgs = [...d.images].filter((i) => !i.complete);
      Promise.race([Promise.all(imgs.map((i) => new Promise<void>((r) => { i.onload = () => r(); i.onerror = () => r(); }))), new Promise((r) => setTimeout(r, 8000))])
        .then(() => new Promise((r) => setTimeout(r, 400)))
        .then(() => {
          w.addEventListener("afterprint", () => setTimeout(() => f.remove(), 1000), { once: true });
          setTimeout(() => f.remove(), 5 * 60_000);
          w.focus(); w.print(); done();
        });
    };
    f.onerror = () => { f.remove(); fail(new Error("Couldn't open it to print.")); };
    document.body.appendChild(f);
  });
}

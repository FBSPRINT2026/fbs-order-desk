/**
 * A label the customer sent, made into Zebra ZPL in the browser (Nick, Dec 1 2026: customer supplied labels "should print
 * on the zebra"). Each page of a PDF (or the picture) is drawn, cut to what's printed on it (a full letter page with the
 * label in its corner comes down to the label), turned to stand upright when it's wider than tall, fitted to the 4×6
 * label at the Zebra's dpi, and sent as a black-and-white picture (^GFA).
 */
import { PDFJS, PDFJS_WORKER } from "@/lib/artPrep";

type Page = { getViewport: (o: { scale: number }) => { width: number; height: number }; render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void> } };
type Doc = { numPages: number; getPage: (n: number) => Promise<Page> };

const W_IN = 4, H_IN = 6;

/** a drawn label cut to what's printed on it, stood upright and fitted to a 4×6 at `dpi` */
function fitLabel(src: HTMLCanvasElement, dpi: number): HTMLCanvasElement {
  const x = src.getContext("2d", { willReadFrequently: true })!;
  const { width: w, height: h } = src, d = x.getImageData(0, 0, w, h).data;
  // what's printed: the box around every dark pixel
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) { const o = (y * w + i) * 4; if (d[o + 3] > 40 && d[o] + d[o + 1] + d[o + 2] < 600) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
  const pad = Math.round(Math.min(w, h) * 0.01);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, rot = cw > ch * 1.15;
  const LW = Math.round(W_IN * dpi), LH = Math.round(H_IN * dpi);
  const out = document.createElement("canvas"); out.width = LW; out.height = LH;
  const o = out.getContext("2d", { willReadFrequently: true })!;
  o.fillStyle = "#fff"; o.fillRect(0, 0, LW, LH);
  const bw = rot ? ch : cw, bh = rot ? cw : ch, k = Math.min(LW / bw, LH / bh);
  o.save(); o.translate(LW / 2, LH / 2); if (rot) o.rotate(Math.PI / 2);
  o.imageSmoothingEnabled = true; o.imageSmoothingQuality = "high"; o.drawImage(src, x0, y0, cw, ch, (-cw * k) / 2, (-ch * k) / 2, cw * k, ch * k); o.restore();
  return out;
}

/** a drawn label → ZPL for the 4×6 at `dpi` */
function canvasZpl(src: HTMLCanvasElement, dpi: number): string {
  const out = fitLabel(src, dpi), LW = out.width, LH = out.height, o = out.getContext("2d", { willReadFrequently: true })!;
  const p = o.getImageData(0, 0, LW, LH).data, row = Math.ceil(LW / 8), hex: string[] = [];
  for (let y = 0; y < LH; y++) {
    let line = "";
    for (let b = 0; b < row; b++) {
      let v = 0;
      for (let bit = 0; bit < 8; bit++) { const xx = b * 8 + bit; if (xx < LW) { const q = (y * LW + xx) * 4; if (p[q] * 0.3 + p[q + 1] * 0.59 + p[q + 2] * 0.11 < 150) v |= 0x80 >> bit; } }
      line += v.toString(16).padStart(2, "0");
    }
    hex.push(line);
  }
  const total = row * LH;
  return `^XA^PW${LW}^LL${LH}^FO0,0^GFA,${total},${total},${row},${hex.join("").toUpperCase()}^FS^XZ`;
}

/** every page of a file (each page of a PDF, or the picture), or just `page` (from 1), drawn */
async function fileCanvases(url: string, isPdf: boolean, dpi: number, page?: number): Promise<HTMLCanvasElement[]> {
  const buf = await fetch(url).then((r) => { if (!r.ok) throw new Error("Couldn't open the label."); return r.arrayBuffer(); });
  if (!isPdf) {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Couldn't read the label picture.")); i.src = URL.createObjectURL(new Blob([buf])); });
    const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0);
    return [c];
  }
  const pdfjs = (await import(/* webpackIgnore: true */ PDFJS)) as { GlobalWorkerOptions: { workerSrc: string }; getDocument: (o: { data: ArrayBuffer }) => { promise: Promise<Doc> } };
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const pages = page ? [Math.min(page, doc.numPages)] : Array.from({ length: doc.numPages }, (_, i) => i + 1);
  const out: HTMLCanvasElement[] = [];
  for (const n of pages) {
    const pg = await doc.getPage(n);
    const v1 = pg.getViewport({ scale: 1 });
    // drawn sharp enough that the label itself, cut out of a letter page, is still at the printer's dpi
    const scale = Math.min(8, Math.max(2, (dpi * Math.max(v1.width, v1.height)) / 72 / Math.max(v1.width, v1.height) * 1.2));
    const vp = pg.getViewport({ scale });
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const x = c.getContext("2d", { willReadFrequently: true })!; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: x, viewport: vp }).promise;
    out.push(c);
  }
  return out;
}

/** every label in a file as ZPL */
export async function labelFileZpl(url: string, isPdf: boolean, dpi: number, page?: number): Promise<string[]> {
  return (await fileCanvases(url, isPdf, dpi, page)).map((c) => canvasZpl(c, dpi));
}

/** every label in a file as a 4×6 picture (a PNG data: URL) for the browser's print window (lib/labelPrint.ts): a letter
 *  page with the label in its corner comes down to the label, stood upright */
export async function labelFilePics(url: string, isPdf: boolean, page?: number): Promise<string[]> {
  return (await fileCanvases(url, isPdf, 300, page)).map((c) => fitLabel(c, 300).toDataURL("image/png"));
}

"use client";
import { PHOTO_H, PHOTO_W, bagSizeIn, basePlacement, headwearFit, isBagGarment, measureBag, measureCap, measureGarment, printWidth, spotFor, type View } from "@/lib/mockup";
import { headwearOf } from "@/lib/pricing";

/**
 * One product mockup, made in the browser: the blank's photo with the design placed where it prints (the same
 * measuring and placement the Mockup Creator uses), cut to the shirt's outline. Returns a PNG.
 */
function load(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = () => rej(new Error("Couldn't load a picture")); im.src = src; });
}

/**
 * The art made ready to print on the shirt (Oct 22, Nick's Workbench mockups came out with a gray box on the chest):
 * - a logo on a solid background (white, gray: all four corners the same) gets that background taken out, softly at
 *   the edges, like the Mockup Builder does for raster logos;
 * - `ink` (a hex color): printed as that one ink. Dark art prints where it's dark (light details like a white inside
 *   stay open), light art (a white logo) where it's light, so a one-color print never becomes a solid blob.
 */
function prepArt(art: HTMLImageElement, ink?: string): HTMLCanvasElement | HTMLImageElement {
  const w = art.naturalWidth, h = art.naturalHeight;
  if (!w || !h || w * h > 16e6) return art;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) return art;
  x.drawImage(art, 0, 0);
  let d: ImageData;
  try { d = x.getImageData(0, 0, w, h); } catch { return art; }
  const px = d.data, at = (cx: number, cy: number) => (cy * w + cx) * 4;
  const corners = [at(1, 1), at(w - 2, 1), at(1, h - 2), at(w - 2, h - 2)].map((i) => [px[i], px[i + 1], px[i + 2], px[i + 3]]);
  const solid = corners.every((k) => k[3] > 245) && corners.every((k) => Math.max(...[0, 1, 2].map((j) => Math.abs(k[j] - corners[0][j]))) < 24);
  if (solid) {
    const bg = [0, 1, 2].map((j) => corners.reduce((t, k) => t + k[j], 0) / 4);
    for (let i = 0; i < px.length; i += 4) {
      const dist = Math.hypot(px[i] - bg[0], px[i + 1] - bg[1], px[i + 2] - bg[2]);
      if (dist < 36) px[i + 3] = 0;
      else if (dist < 72) px[i + 3] = Math.round(px[i + 3] * ((dist - 36) / 36));
    }
  }
  const m = ink && /^#[0-9a-f]{6}$/i.test(ink) ? ink : "";
  if (m) {
    const r = parseInt(m.slice(1, 3), 16), g = parseInt(m.slice(3, 5), 16), b = parseInt(m.slice(5, 7), 16);
    let lum = 0, n = 0;
    for (let i = 0; i < px.length; i += 16) if (px[i + 3] > 128) { lum += (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255; n++; }
    const lightArt = n > 0 && lum / n > 0.62;
    for (let i = 0; i < px.length; i += 4) {
      if (!px[i + 3]) continue;
      const l = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
      const cover = lightArt ? l : 1 - l;
      px[i + 3] = Math.round(px[i + 3] * Math.min(1, Math.max(0, (cover - 0.08) / 0.6)));
      px[i] = r; px[i + 1] = g; px[i + 2] = b;
    }
  }
  if (!solid && !m) return art;
  x.putImageData(d, 0, 0);
  return c;
}

export async function renderMockup(o: { photo: string; art: string; location: string; widthIn?: number; artRatio?: number; youth?: boolean; size?: number; /** print the art as this one ink (hex) */ ink?: string;
  /** the blank (its name, style, brand, width): headwear is measured as headwear and a bag as a bag, never as a shirt */ garment?: { description?: string; style?: string; brand?: string; widthIn?: number | null; specs?: { sizes?: Record<string, { width?: number | null; length?: number | null }> } | null } }): Promise<Blob> {
  const spot = spotFor(o.location);
  const view: View = spot.view === "back" ? "back" : "front";
  const [bg, raw] = await Promise.all([load(o.photo), load(o.art)]);
  const art = prepArt(raw, o.ink);
  const ratio = o.artRatio || (raw.naturalWidth ? raw.naturalHeight / raw.naturalWidth : 1);
  // an upper arm or cuff print is on a long sleeve (Nov 16, #50051)
  const hw = o.garment ? headwearOf(o.garment) : null;
  const bag = !hw && o.garment && isBagGarment(o.garment) ? bagSizeIn({ ...o.garment, specs: o.garment.specs || (o.garment.widthIn ? { sizes: { OS: { width: o.garment.widthIn } } } : null) }) : null;
  const fit = (hw ? measureCap(bg, view, hw === "hat" ? undefined : headwearFit(hw, o.garment?.widthIn)) : bag ? measureBag(bg, bag.w) : null) || measureGarment(bg, view, { long: !!spot.arm, hood: /\bhood/i.test(o.garment?.description || "") });
  // the width asked for, never shrunk to the spot (Nov 30: a mockup never shows another size than the order)
  const wIn = o.widthIn ? o.widthIn : printWidth(spot.defW ? `${spot.defW}` : "11", o.location, ratio);
  const p = basePlacement(o.location, wIn, ratio, null, o.youth ? 22 / 18 : 1, view, fit);
  const out = o.size || 900, k = out / PHOTO_W;
  const c = document.createElement("canvas");
  c.width = out; c.height = Math.round(PHOTO_H * k);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(bg, 0, 0, c.width, c.height);
  // the art on its own layer, then cut to the shirt's outline
  const layer = document.createElement("canvas"); layer.width = c.width; layer.height = c.height;
  const lx = layer.getContext("2d")!;
  lx.save();
  lx.translate((p.x + p.w / 2) * k, (p.y + p.h / 2) * k);
  if (p.rot) lx.rotate((p.rot * Math.PI) / 180);
  lx.drawImage(art, (-p.w / 2) * k, (-p.h / 2) * k, p.w * k, p.h * k);
  lx.restore();
  if (fit?.mask) {
    const m = await load(fit.mask).catch(() => null);
    if (m) { lx.globalCompositeOperation = "destination-in"; lx.drawImage(m, 0, 0, c.width, c.height); }
  }
  x.drawImage(layer, 0, 0);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't make the picture"))), "image/png"));
}

/**
 * A store picture cut to the item (Nick, Dec 15 2026: the lunch cooler "seems really small": its supplier photo is mostly
 * white around a small bag, so it showed small in its tile beside bags and shirts that fill theirs). The white around the
 * item is cut off and the item set in a 4:5 frame (the store's tile) with an even margin, never cut, so every product fills its tile the same way.
 */
export async function trimToItem(blob: Blob, margin = 0.06): Promise<Blob> {
  const url = URL.createObjectURL(blob);
  try {
    const im = await load(url);
    const W = im.naturalWidth, H = im.naturalHeight;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d", { willReadFrequently: true });
    if (!x) return blob;
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, W, H).data;
    let t = H, b = -1, l = W, r = -1;
    for (let y = 0; y < H; y += 2) for (let X = 0; X < W; X += 2) {
      const i = (y * W + X) * 4;
      if (d[i + 3] > 20 && Math.min(d[i], d[i + 1], d[i + 2]) < 238) { if (y < t) t = y; if (y > b) b = y; if (X < l) l = X; if (X > r) r = X; }
    }
    if (b < 0 || r - l < 20 || b - t < 20) return blob;
    // the store's tiles are 4:5 (app/s/store.css .sf-tile-ph): the item set whole inside that shape, never cut
    const iw = (r - l) * (1 + margin * 2), ih = (b - t) * (1 + margin * 2);
    const fw = Math.max(iw, ih * 0.8), fh = fw / 0.8;
    const out = document.createElement("canvas"), k = Math.min(1, 1000 / fw);
    out.width = Math.round(fw * k); out.height = Math.round(fh * k);
    const o = out.getContext("2d")!; o.fillStyle = "#fff"; o.fillRect(0, 0, out.width, out.height);
    const cx = (l + r) / 2, cy = (t + b) / 2;
    o.drawImage(c, cx - fw / 2, cy - fh / 2, fw, fh, 0, 0, out.width, out.height);
    return await new Promise<Blob>((res) => out.toBlob((bl) => res(bl || blob), "image/jpeg", 0.92));
  } catch { return blob; } finally { URL.revokeObjectURL(url); }
}

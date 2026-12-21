import { PMS_COATED } from "./pms";
import { threadByName } from "./threadData";
import { collapseRamps, labOfRgb, onLine } from "./gradients";

/**
 * Screen colors for mockups. These are approximate on-screen colors for previews only;
 * the ink name / PMS number is what goes to production.
 */
export const WILFLEX_HEX: Record<string, string> = {
  White: "#FFFFFF", "Lemon Yellow": "#FFE94A", Yellow: "#FFD100", "Light Gold": "#FFB81C", Gold: "#F2A900",
  "Dolphin Orange": "#FF6A13", "Bright Orange": "#FF5F00", "National Red": "#C8102E",
  "Drake Red": "#BA0C2F", "Dallas Scarlet": "#D22630", Scarlet: "#CE1126", Maroon: "#6F263D",
  Brandywine: "#7A2638", "Russell Purple": "#4B2E83", "Russell Gray": "#8A8D8F",
  "Dark Gray": "#53565A", Tan: "#C4A77D", Aqua: "#00A3AD", "Contact Blue": "#00AEEF", Royal: "#003DA5",
  "Light Royal": "#1F5FBF", "Bears Navy": "#0B162A", Navy: "#1B2A4A", "Kelly Green": "#00843D",
  "Light Green": "#78BE20", "Dark Green": "#154734", "Black Diamond": "#101820", Black: "#111111",
};

/** Wilflex's Electric inks, off the standard list (Nick, Dec 2 2026: "remove electric yellow, orange, red, pink, purple,
 *  blue and green from the standard color list… replace it with stock PMS neon colors… 801 through 807"). Kept only so
 *  older jobs that name one still show its color; nothing offers them any more. */
export const RETIRED_HEX: Record<string, string> = { "Electric Orange": "#FF7A1A", "Electric Red": "#EF3340", "Electric Purple": "#8A3FFC", "Electric Blue": "#0096FF", "Electric Green": "#4CFF00", "Electric Yellow": "#EEFF1A", "Electric Pink": "#FF3EB5" };
/** the stock neons: Pantone 801–807, the shop's fluorescent inks (Nick, Dec 2 2026). Fluorescent, so never matched to a
 *  color by itself (isFluorescent); offered in the pickers as their own group right under the stock inks. */
export const NEON_PMS = ["PMS 801 C (Neon Blue)", "PMS 802 C (Neon Green)", "PMS 803 C (Neon Yellow)", "PMS 804 C (Neon Orange)", "PMS 805 C (Neon Red)", "PMS 806 C (Neon Pink)", "PMS 807 C (Neon Magenta)"];

/** the shop's everyday ink names that aren't Wilflex standard names (Nov 6, Nick: "I can see athletic gold as a color, but
 *  I can't find it in the drop down on the mockup creator"): offered by every ink picker and shown in their color */
export const SHOP_INK_HEX: Record<string, string> = {
  "Athletic Gold": "#FFB612", Silver: "#A2AAAD", Red: "#C8102E", Orange: "#FF6A13", Purple: "#4B2E83",
  // shown as UV violet wherever its swatch is drawn (clear or faint in daylight; it glows under a blacklight)
  "Blacklight UV": "#7C3AED",
  // glow ink: the pale green it glows
  "Glow in the Dark": "#B9F5A0",
};

/** Common PMS (coated) colors with approximate screen values. Other PMS numbers can be typed with a custom color. */
export const PMS_HEX: Record<string, string> = {
  "PMS Black C": "#2D2926", "PMS White": "#FFFFFF", "PMS Cool Gray 1 C": "#D9D9D6", "PMS Cool Gray 6 C": "#A7A8AA",
  "PMS Cool Gray 11 C": "#53565A", "PMS 877 C (Silver)": "#8A8D8F", "PMS 871 C (Gold)": "#84754E",
  "PMS 100 C": "#F6EB61", "PMS 109 C": "#FFD100", "PMS 116 C": "#FFCD00", "PMS 123 C": "#FFC72C", "PMS 1235 C": "#FFB81C",
  "PMS 130 C": "#F2A900", "PMS 137 C": "#FFA300", "PMS 151 C": "#FF8200", "PMS 165 C": "#FF671F", "PMS 021 C": "#FE5000",
  "PMS 172 C": "#FA4616", "PMS 179 C": "#E03C31", "PMS 185 C": "#E4002B", "PMS 186 C": "#C8102E", "PMS 187 C": "#A6192E",
  "PMS 193 C": "#BF0D3E", "PMS 200 C": "#BA0C2F", "PMS 201 C": "#9D2235", "PMS 202 C": "#862633", "PMS 208 C": "#861F41",
  "PMS 212 C": "#F04E98", "PMS 219 C": "#DA1884", "PMS 226 C": "#D0006F", "PMS 2685 C": "#330072", "PMS 268 C": "#582C83",
  "PMS 2587 C": "#8246AF", "PMS 2607 C": "#500778", "PMS 279 C": "#418FDE", "PMS 285 C": "#0072CE", "PMS 286 C": "#0033A0",
  "PMS 287 C": "#003087", "PMS 288 C": "#002D72", "PMS 289 C": "#0C2340", "PMS 2767 C": "#13294B", "PMS 282 C": "#041E42",
  "PMS 293 C": "#003DA5", "PMS 300 C": "#005EB8", "PMS 299 C": "#00A3E0", "PMS 2925 C": "#009CDE", "PMS 311 C": "#05C3DE",
  "PMS 320 C": "#009CA6", "PMS 327 C": "#008675", "PMS 347 C": "#009A44", "PMS 348 C": "#00843D", "PMS 355 C": "#009639",
  "PMS 356 C": "#007A33", "PMS 3425 C": "#006341", "PMS 3435 C": "#154734", "PMS 375 C": "#97D700", "PMS 368 C": "#78BE20",
  "PMS 364 C": "#4A7729", "PMS 5535 C": "#205C40", "PMS 7406 C": "#F1C400", "PMS 7548 C": "#FFC600", "PMS 7427 C": "#97233F",
  "PMS 7421 C": "#651D32", "PMS 469 C": "#693F23", "PMS 4625 C": "#4F2C1D", "PMS 7502 C": "#CEB888", "PMS 465 C": "#B9975B",
  "PMS 801 C (Neon Blue)": "#009ACE", "PMS 802 C (Neon Green)": "#44D62C", "PMS 803 C (Neon Yellow)": "#FFE900", "PMS 804 C (Neon Orange)": "#FFAA4D",
  "PMS 805 C (Neon Red)": "#FF7276", "PMS 806 C (Neon Pink)": "#FF3EB5", "PMS 807 C (Neon Magenta)": "#EA27C2",
};

/**
 * The shop's other stock inks from the Ink Room (Production → Ink Room, the ones switched on as stocked): Monarch Bora
 * Bora Sand, InkTek Khaki and Dark Brown, the shimmers… (Oct 22, Nick: "on the ink room, we have our standard inks
 * logged… those colors need to be added to that standard colors list"). Filled once the page has read them
 * (addStockInks); empty until then and for customers.
 */
export const STOCK_HEX: Record<string, string> = {};
/**
 * Fluorescent inks (Nick, Dec 2 2026: "the electric colors from Wilflex… are fluorescent colors… they do not print like
 * the visual representation… treat those as fluorescents, like specialty inks. They would have to be specifically
 * chosen"): Wilflex's Electric line, neons, fluorescents and day-glo, and the Pantone neons (801–814, 901–?? are their
 * 2X). A color is never matched to one of these on its own: a red in the art is a Scarlet, never Electric Red. They
 * come only from a person picking one or the paperwork naming one, and the pickers list them apart.
 */
export const isFluorescent = (name: string) => /\b(electric|neon|fluor|fluorescent|fluoro|day[- ]?glo)\b/i.test(name) || /^PMS\s*(80[1-9]|81[0-4])(\s*2X)?\b/i.test((name || "").trim());
/** a chart without its fluorescent inks: what a color may be matched to by itself */
const plainChart = (chart: Record<string, string>) => Object.fromEntries(Object.entries(chart).filter(([n]) => !isFluorescent(n)));
/** the stock inks a color can be matched to on its own (not whites, shimmers or bases: those are picked by hand) */
const STOCK_MATCH: Record<string, string> = {};
/** an everyday ink the Ink Room stocks by this exact name (not a white, shimmer, metallic, glitter or fluorescent): its
 *  name's words never make it a specialty or effect ink (Amanda, Dec 21 2026, #40481: Rio's "Black Light Green" is a
 *  standard green, but "black light" in its name charged the specialty ink and read it as the blacklight effect) */
export const isPlainStock = (name: string) => !!STOCK_MATCH[(name || "").trim()];
export function addStockInks(rows: { name: string; hex: string; line?: string }[]) {
  for (const r of rows) {
    const n = (r.name || "").trim();
    if (!n || WILFLEX_HEX[n] || !/^#[0-9a-f]{6}$/i.test(r.hex || "") || /additive|base|mix/i.test(r.line || "")) continue;
    STOCK_HEX[n] = r.hex.toUpperCase();
    if (!/white|shimmer|metallic|glitter/i.test(`${n} ${r.line || ""}`) && !isFluorescent(`${n} ${r.line || ""}`)) STOCK_MATCH[n] = r.hex.toUpperCase();
  }
}

/**
 * The Ink Room's PMS formulas (Production → Ink Room → PMS formulas, read from IMS: 2,756 and growing), by number
 * ("2178", "COOL GRAY 3"). Their colors come first; the chart (lib/pms.ts, 1,813 colors) only fills in numbers the
 * Ink Room doesn't have (Oct 23, Nick: "everything that's in the ink room for sure should be in the PMS formulas…
 * Pantone adds colors all the time"; HALFF's PMS 2178 C was in the Ink Room but not the chart). A PMS in neither is
 * still a real ink: it just has no screen color here. Filled once a page has read them (lib/inkFormulas.ts).
 */
export const FORMULA_HEX: Record<string, string> = {};
export function addFormulaInks(rows: { name: string; hex: string }[]) {
  for (const r of rows) {
    const m = /^PANTONE\s+(.+?)\s+C$/i.exec((r.name || "").trim());
    const hex = (r.hex || "").replace(/^#/, "");
    if (!m || !/^[0-9a-f]{6}$/i.test(hex)) continue;
    FORMULA_HEX[m[1].toUpperCase().replace(/\s+/g, " ")] = `#${hex.toUpperCase()}`;
  }
}

/** Screen color for an ink name: Wilflex RFU, another stock ink, a PMS coated number ("PMS 186 C", "186 C", "PMS 186"), or a #hex. */
/**
 * A custom ink, mixed by hand to a color (Nov 1, Nick: "a color that says custom… a picker… a note below it… custom pink
 * from before… treat that like a PMS color… a hand-matched ink"): its name carries its description and its color, so
 * every page that shows an ink (the mockup, the order, the work order, the proof) has both: "Custom: pink from before
 * (#E7A1B6)". Charged as a PMS match (lib/pricing isPmsInk).
 */
// (an ink list splits on , ; / + and "and": those are spaced out of the description so it stays one ink)
export const customInk = (desc: string, hex: string) => `Custom: ${(desc || "").replace(/[,;/+]/g, " ").replace(/\band\b/gi, "&").replace(/\s+/g, " ").trim() || "hand-matched"} (${(hex || "#888888").toUpperCase()})`;
export const parseCustom = (name: string): { desc: string; hex: string } | null => {
  const m = /^custom\b:?\s*(.*?)\s*\((#[0-9a-f]{6})\)\s*$/i.exec((name || "").trim());
  return m ? { desc: m[1] === "hand-matched" ? "" : m[1], hex: m[2].toUpperCase() } : null;
};
/**
 * The Pantone in an ink the way people write it on paperwork (Nick, Dec 2 2026, McKenna #50211: their form said
 * "Lt Pink 1767; Red 186; White; Maroon 188" and none of it was read as a PMS, so the logo's colors were guessed):
 * "Red 186", "186 Red", "Lt Pink 1767", "PMS186C", "Pantone 2955 U", "Cool Gray 11" → "PMS 186 C" … when that number is
 * a real Pantone (the chart or the Ink Room's formulas). Never a thread ("Madeira 1981 Carmine") or a stock ink's own name.
 */
export function pmsIn(text: string): string | null {
  const t = (text || "").trim().replace(/\s+/g, " ");
  if (!t || /\b(madeira|isacord|robison|polyneon|sulky|gunold|marathon|fufu|thread)\b/i.test(t)) return null;
  if (WILFLEX_HEX[t] || STOCK_HEX[t] || SHOP_INK_HEX[t] || RETIRED_HEX[t]) return null;
  const known = (k: string) => (PMS_COATED[k] || PMS_HEX[k] ? k : null);
  const gray = t.match(/\b(cool|warm)\s*gr[ae]y\s*(\d{1,2})\b/i);
  if (gray) { const k = `PMS ${gray[1][0].toUpperCase()}${gray[1].slice(1).toLowerCase()} Gray ${gray[2]} C`; if (known(k)) return k; }
  const nums = [...t.matchAll(/(?:^|[^\d#.])(?:pms|pantone)?\s*(\d{3,4})\s*-?\s*(?:c|u|cp|up)?(?![\d"'%x])/gi)].map((m) => m[1]);
  if (nums.length !== 1) return null;
  const n = nums[0], k = `PMS ${n} C`;
  return known(k) || (FORMULA_HEX[n] ? k : null);
}

/** a written ink list ("Lt Pink 1767; Red 186; White; Maroon 188") in our names: each PMS as "PMS 1767 C", the rest kept */
export const paperInks = (inks: string) => (inks || "").split(/\s*[,;+]\s*|\s+\/\s+|\s+and\s+/i).map((z) => z.trim()).filter(Boolean).map((z) => pmsIn(z) || z).join(", ");

export const colorHex = (name: string) => {
  const cu = parseCustom(name); if (cu) return cu.hex;
  if (WILFLEX_HEX[name] || STOCK_HEX[name] || PMS_HEX[name] || SHOP_INK_HEX[name] || RETIRED_HEX[name]) return WILFLEX_HEX[name] || STOCK_HEX[name] || PMS_HEX[name] || SHOP_INK_HEX[name] || RETIRED_HEX[name];
  if (/^#[0-9a-f]{6}$/i.test(name)) return name;
  if (/\bblack ?light\b|\buv\b/i.test(name)) return SHOP_INK_HEX["Blacklight UV"];
  if (/\bglow\b/i.test(name)) return SHOP_INK_HEX["Glow in the Dark"];
  const m = name.trim().replace(/^(pms|pantone)\s*/i, "").replace(/\s*c$/i, "");
  // a thread by its name ("Madeira 1981 Carmine", "Isacord 0670 Cream"): its color, wherever an embroidery print's
  // threads are shown with the inks' swatches (Oct 31: a work order showed them gray)
  const direct = (m ? FORMULA_HEX[m.toUpperCase().replace(/\s+/g, " ")] || PMS_COATED[`PMS ${m.replace(/\b[a-z]/g, (c) => c.toUpperCase())} C`] || "" : "") || threadByName(name)?.hex || "";
  if (direct) return direct;
  // a PMS written with a word beside it ("Red 186", "Lt Pink 1767"): its color
  const p = pmsIn(name);
  return p ? PMS_COATED[p] || PMS_HEX[p] || FORMULA_HEX[p.replace(/^PMS\s*/, "").replace(/\s*C$/, "")] || "" : "";
};

/** Main flat colors in a logo (transparent pixels ignored), largest first. */
export function detectColors(img: HTMLImageElement, max = 8): { hex: string; share: number; gradient?: boolean }[] {
  const w = Math.min(400, img.naturalWidth || 400), h = Math.round(w * ((img.naturalHeight || 1) / (img.naturalWidth || 1)));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
  let total = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    total++;
    const key = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
    const e = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0 };
    e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2]; e.n++;
    buckets.set(key, e);
  }
  const list = [...buckets.values()].map((e) => ({ r: e.r / e.n, g: e.g / e.n, b: e.b / e.n, n: e.n })).sort((a, b) => b.n - a.n);
  const out: { r: number; g: number; b: number; n: number }[] = [];
  for (const e of list) {
    const near = out.find((o) => Math.hypot(o.r - e.r, o.g - e.g, o.b - e.b) < 60);
    if (near) { near.n += e.n; continue; }
    if (e.n / total < 0.01 || out.length >= max) continue;
    out.push({ ...e });
  }
  const hex = (v: number) => Math.round(v).toString(16).padStart(2, "0");
  // fades (gradients): the colors along a fade are one fade between two inks; keep its ends, at their truest color
  const pts: number[][] = [], rgbs: number[][] = [];
  const step = Math.max(1, Math.floor(total / 30000)) * 4;
  for (let i = 0; i < d.length; i += step) { if (d[i + 3] < 200) continue; const c = [d[i], d[i + 1], d[i + 2]]; rgbs.push(c); pts.push(labOfRgb(c)); }
  const cols = collapseRamps(out.map((o) => { const c = [o.r, o.g, o.b]; return { lab: labOfRgb(c), rgb: c, share: o.n / (total || 1) }; }), pts, rgbs);
  return cols.sort((a, b) => b.share - a.share).map((o) => ({ hex: `#${hex(o.rgb[0])}${hex(o.rgb[1])}${hex(o.rgb[2])}`, share: o.share, ...(o.gradient ? { gradient: true } : {}) }));
}

const rgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Repaint a logo: each detected color becomes the chosen ink color, or is dropped ("none") so the shirt shows through. */
export function recolor(img: HTMLImageElement, sources: string[], targets: Record<string, string>): string {
  return recolorCanvas(img, sources, targets).toDataURL("image/png");
}

/**
 * Recolored, and cut down to what's left when a color was removed (Oct 21, Nick: "when I remove a color and it becomes
 * the shirt color, are you cropping down?… when I say 11.50 you still have the original box from the color I
 * removed"): a logo on a black box with the black removed is sized by the art that prints, not the box.
 * `box` = the part kept, as fractions of the full picture (null when nothing was cut).
 */
export function recolorTrim(img: HTMLImageElement, sources: string[], targets: Record<string, string>, solid?: { shirt?: string }): { url: string; w: number; h: number; box: { x: number; y: number; w: number; h: number } | null } {
  const c = solid ? solidCanvas(img, sources, targets, solid.shirt) : recolorCanvas(img, sources, targets);
  const W = c.width, H = c.height;
  if (!Object.values(targets).includes("none") || !W || !H) return { url: c.toDataURL("image/png"), w: W, h: H, box: null };
  const d = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { url: c.toDataURL("image/png"), w: W, h: H, box: null };
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  if (w >= W * 0.99 && h >= H * 0.99) return { url: c.toDataURL("image/png"), w: W, h: H, box: null };
  const o = document.createElement("canvas"); o.width = w; o.height = h;
  o.getContext("2d")!.drawImage(c, x0, y0, w, h, 0, 0, w, h);
  return { url: o.toDataURL("image/png"), w, h, box: { x: x0 / W, y: y0 / H, w: w / W, h: h / H } };
}

/**
 * Solid colors only (Oct 23, Nick on HUD 102026: "this shouldn't print with any shading… it's just all solid colors"): art
 * pulled off a photo carries the photo's light and shadow (a black ring gone gray, the shirt's red half showing through
 * at the edges). Every pixel becomes exactly one of its inks, or the shirt (left out); no in-between colors, no see-through.
 */
function solidCanvas(img: HTMLImageElement, sources: string[], targets: Record<string, string>, shirt?: string): HTMLCanvasElement {
  const w = img.naturalWidth, h = img.naturalHeight;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(img, 0, 0);
  const data = x.getImageData(0, 0, w, h), d = data.data;
  const cand = sources.map((s0) => ({ src: rgb(s0), out: targets[s0] === "none" ? null : rgb(targets[s0] || s0) }));
  if (shirt && /^#[0-9a-f]{6}$/i.test(shirt)) cand.push({ src: rgb(shirt), out: null });
  const cache = new Map<number, number[] | null>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) { d[i + 3] = 0; continue; }
    const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    let out = cache.get(key);
    if (out === undefined && !cache.has(key)) {
      let best = 0, bd = Infinity;
      for (let k = 0; k < cand.length; k++) { const q = cand[k].src, dd = (d[i] - q[0]) ** 2 + (d[i + 1] - q[1]) ** 2 + (d[i + 2] - q[2]) ** 2; if (dd < bd) { bd = dd; best = k; } }
      out = cand[best].out; cache.set(key, out);
    }
    if (!out) { d[i + 3] = 0; continue; }
    d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; d[i + 3] = 255;
  }
  x.putImageData(data, 0, 0);
  return c;
}

function recolorCanvas(img: HTMLImageElement, sources: string[], targets: Record<string, string>): HTMLCanvasElement {
  const w = img.naturalWidth, h = img.naturalHeight;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d", { willReadFrequently: true })!.drawImage(img, 0, 0);
  return recolorInPlace(c, sources, targets);
}

const isPaper = (hx: string) => { const v = rgb(hx); return v.every((n) => n > 236); };

/**
 * THE print picture: one painter for every place a print's art is shown on its own (the order's print tiles and their
 * blow-ups, the production mockup), the same one the Mockup Creator paints the mockup with (Oct 24, Nick: "the little
 * blow-ups… look not like the actual art… start from scratch there and remap them all"). The art is drawn (small art up
 * to 3x so the edges stay smooth when blown up), the white page around it comes off, and each art color is repainted in
 * its ink (`map`: art hex → ink hex, or "none" for the shirt showing through). A pixel between two colors (an
 * anti-aliased edge, a distressed speck) is painted between their inks, so edges stay soft and distressing stays.
 * `paper`: no white ink in this print, so white in the art is the shirt showing through (added as "none" when the map
 * doesn't name a white).
 */
export function paintPrint(img: HTMLImageElement, map: Record<string, string>, opts: { paper?: boolean; maxSide?: number } = {}): HTMLCanvasElement {
  const W0 = img.naturalWidth || img.width || 1, H0 = img.naturalHeight || img.height || 1;
  const k = Math.min(3, (opts.maxSide || 1800) / Math.max(W0, H0));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(W0 * k)); c.height = Math.max(1, Math.round(H0 * k));
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height);
  const cl = clearPage(c);
  const m: Record<string, string> = {};
  for (const [s0, t] of Object.entries(map)) if (/^#[0-9a-f]{6}$/i.test(s0)) m[s0.toUpperCase()] = t === "none" || !t ? "none" : t;
  if (opts.paper && !Object.keys(m).some(isPaper)) {
    // no picks yet: the art's own colors stay as they are, only its white becomes the shirt
    if (!Object.keys(m).length) for (const q of detectColors(img)) if (!isPaper(q.hex)) m[q.hex.toUpperCase()] = q.hex;
    if (Object.keys(m).length) m["#FFFFFF"] = "none";
  }
  const src = Object.keys(m);
  return trimClear(src.length ? recolorInPlace(cl, src, m) : cl);
}

/** cut to what prints: art saved on a big empty (see-through) canvas showed as a speck in the middle of its tile (Oct 24,
 *  Nick on #40166's Center Chest: "it's almost like it's a full front… you can barely see the image") */
function trimClear(c: HTMLCanvasElement): HTMLCanvasElement {
  const W = c.width, H = c.height;
  if (!W || !H) return c;
  const d = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return c;
  const pad = Math.max(2, Math.round(Math.max(x1 - x0, y1 - y0) * 0.02));
  const ax = Math.max(0, x0 - pad), ay = Math.max(0, y0 - pad), w = Math.min(W, x1 + pad + 1) - ax, h = Math.min(H, y1 + pad + 1) - ay;
  if (w >= W * 0.98 && h >= H * 0.98) return c;
  const o = document.createElement("canvas"); o.width = w; o.height = h;
  o.getContext("2d")!.drawImage(c, ax, ay, w, h, 0, 0, w, h);
  return o;
}

function recolorInPlace(c: HTMLCanvasElement, sources: string[], targets: Record<string, string>): HTMLCanvasElement {
  const w = c.width, h = c.height;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  const data = x.getImageData(0, 0, w, h);
  const d = data.data;
  const src = sources.map(rgb);
  const dst = sources.map((s) => (targets[s] === "none" ? null : targets[s] ? rgb(targets[s]) : undefined));
  // a pixel between two of the colors (a fade from one to the other, or the soft edge where they meet) is repainted
  // the same way between their new colors, so a gradient stays a gradient in the chosen inks
  const cache = new Map<number, number[] | null | undefined>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    let out = cache.get(key);
    if (!cache.has(key)) {
      const p = [d[i], d[i + 1], d[i + 2]];
      let best = 0, bd = Infinity;
      for (let k = 0; k < src.length; k++) {
        const dd = (p[0] - src[k][0]) ** 2 + (p[1] - src[k][1]) ** 2 + (p[2] - src[k][2]) ** 2;
        if (dd < bd) { bd = dd; best = k; }
      }
      out = dst[best];
      // the pair of colors this one sits between, measured against how far apart the pair is: a fade drawn in a color
      // profile bows off the straight line between its ends (yellow → orange by 20–40 units), and a cut-off there
      // would paint the bow flat and leave steps in the fade
      let pa = -1, pb = -1, pt = 0, pd = Infinity, pr = Infinity;
      for (let a = 0; a < src.length; a++) for (let b = a + 1; b < src.length; b++) {
        const r = onLine(p, src[a], src[b]); if (r.t <= 0.02 || r.t >= 0.98) continue;
        const len = Math.hypot(src[b][0] - src[a][0], src[b][1] - src[a][1], src[b][2] - src[a][2]) || 1, rel = r.d / len;
        if (rel < pr) { pr = rel; pd = r.d; pa = a; pb = b; pt = r.t; }
      }
      if (pa >= 0 && pd < Math.sqrt(bd) && (pd < 18 || pr < 0.3)) {
        const ta = dst[pa], tb = dst[pb];
        if (ta !== undefined || tb !== undefined) {
          const A = ta === undefined ? src[pa] : ta, B = tb === undefined ? src[pb] : tb;
          if (A === null && B === null) out = null;
          // between an ink and the shirt showing through: solid ink for the half nearer the ink, a soft fade only in the
          // half nearer the shirt (Nick, Nov 19 2026, #50013's back: distressing specks inside the letters, mapped to the one
          // ink, came out see-through and showed as little gaps in the T, the O's and GOD)
          else if (A === null || B === null) { const C = (A || B)!; const w = A === null ? pt : 1 - pt; out = [C[0], C[1], C[2], Math.min(1, w * 2)]; }
          else out = [A[0] + pt * (B[0] - A[0]), A[1] + pt * (B[1] - A[1]), A[2] + pt * (B[2] - A[2])];
        }
      }
      cache.set(key, out);
    }
    if (out === undefined) continue;
    if (out === null) { d[i + 3] = 0; continue; }
    d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2];
    if (out.length > 3) d[i + 3] = Math.round(d[i + 3] * out[3]);
  }
  x.putImageData(data, 0, 0);
  return c;
}

const lab = (h: string) => {
  const [r, g, b] = rgb(h).map((v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), Y = f(r * 0.2126 + g * 0.7152 + b * 0.0722), Z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
};

/** CIEDE2000 color difference (how different two colors look; under ~2 is hard to tell apart). */
export function deltaE(h1: string, h2: string) {
  const [L1, a1, b1] = lab(h1), [L2, a2, b2] = lab(h2);
  const rad = Math.PI / 180, deg = 180 / Math.PI;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const hp = (b: number, a: number) => { if (!b && !a) return 0; const h = Math.atan2(b, a) * deg; return h < 0 ? h + 360 : h; };
  const h1p = hp(b1, a1p), h2p = hp(b2, a2p);
  const dL = L2 - L1, dC = C2p - C1p;
  let dh = 0;
  if (C1p * C2p) { dh = h2p - h1p; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin((dh / 2) * rad);
  const Lb = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hb = h1p + h2p;
  if (C1p * C2p) { if (Math.abs(h1p - h2p) > 180) hb += h1p + h2p < 360 ? 360 : -360; hb /= 2; }
  const T = 1 - 0.17 * Math.cos((hb - 30) * rad) + 0.24 * Math.cos(2 * hb * rad) + 0.32 * Math.cos((3 * hb + 6) * rad) - 0.2 * Math.cos((4 * hb - 63) * rad);
  const dTh = 30 * Math.exp(-(((hb - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2), Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T;
  const Rt = -Math.sin(2 * dTh * rad) * Rc;
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}

const nearest = (hex: string, chart: Record<string, string>) => {
  let best = "", bd = Infinity;
  for (const [name, h] of Object.entries(chart)) { const d = deltaE(hex, h); if (d < bd) { bd = d; best = name; } }
  return { name: best, hex: chart[best], dE: Math.round(bd * 10) / 10 };
};
/** The standard stock ink (Wilflex RFU, or another one we stock) that looks closest to a color. */
export const closestInk = (hex: string) => nearest(hex, plainChart(Object.keys(STOCK_MATCH).length ? { ...WILFLEX_HEX, ...STOCK_MATCH } : WILFLEX_HEX));
/** The Pantone coated color that looks closest (same idea as pantoneconverter.com's HEX to Pantone). */
export const closestPms = (hex: string) => nearest(hex, PMS_PLAIN);
const PMS_PLAIN = plainChart(PMS_COATED);

/** how close a match is, in shop words (CIEDE2000) */
export const matchWord = (dE: number) => (dE < 1 ? "exact" : dE < 3 ? "very close" : dE < 6 ? "close" : "not very close");
export type InkMatch = { name: string; hex: string; dE: number };
/**
 * Standard ink or PMS for a color from the art:
 *   - a standard (stock Wilflex RFU) ink when it's very close: no mixing, always on the shelf
 *   - a PMS when no stock ink is very close and the PMS is clearly closer (mix it)
 *   - otherwise the standard ink (the PMS isn't worth mixing for)
 * White and black are always the standard inks.
 */
export function suggestInk(hex: string): { standard: InkMatch; pms: InkMatch; rec: "standard" | "pms"; why: string } {
  const standard = closestInk(hex), pms = closestPms(hex);
  const n = parseInt(hex.replace("#", ""), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const plain = (r > 238 && g > 238 && b > 238) || (r < 30 && g < 30 && b < 30);
  if (plain || standard.dE < 3) return { standard, pms, rec: "standard", why: plain ? "White and black: standard ink." : `${standard.name} is ${matchWord(standard.dE)}: stock ink, no mixing.` };
  if (pms.dE + 1 < standard.dE) return { standard, pms, rec: "pms", why: `No stock ink is very close (${standard.name} is ${matchWord(standard.dE)}). ${pms.name} is ${matchWord(pms.dE)}: mix it.` };
  return { standard, pms, rec: "standard", why: `${standard.name} is about as close as any PMS: use the stock ink.` };
}

/** the ink a color should go to on its own: a stock ink when one is close, else the PMS to mix (never a fluorescent:
 *  a pink with no plain stock pink is a PMS pink, not Electric Pink and not the nearest gray) */
export function bestInk(hex: string): InkMatch { const s = suggestInk(hex); return s.rec === "pms" ? s.pms : s.standard; }

/**
 * Repaint a logo picture in its picked inks without its background going with it: only pixels close to one of the
 * logo's colors move, shifted by that color's change (soft edges keep their blend). For thumbnails of the raw upload.
 * `map`: logo color hex → new hex, or "none" (removed: the pixel goes see-through).
 */
export function repaintLogo(img: HTMLImageElement, map: Record<string, string>, maxSide = 600, opts: { /** no white ink in this print: white in the art is the shirt showing through */ dropWhite?: boolean; /** a one-ink print: every pixel is that ink at some strength */ oneInk?: boolean } = {}): string {
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 1) * k)), h = Math.max(1, Math.round((img.naturalHeight || 1) * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, w, h);
  const data = x.getImageData(0, 0, w, h), d = data.data;
  const rgbOf = (hx: string) => { const v = hx.replace("#", ""); return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) || 0); };
  const pairs = Object.entries(map).map(([s, t]) => ({ s: rgbOf(s), t: t === "none" ? null : rgbOf(t) }));
  // a print with no white ink (a 1-color maroon): the white in the art is no ink at all, so the shirt shows through
  // (Oct 24, Nick on D-10213 He Makes a Way: "why this little mock-up has the white still")
  // Smooth edges (Oct 24, Nick on #40170: "these little blowups… don't look smooth"): the art is ink over white paper, so
  // each pixel is read as how much ink it has (an anti-aliased edge is part ink, part paper) and drawn as the ink at
  // that strength, rather than cut off at a hard line.
  // a one-ink print with no ink change: its ink is read off the art (the solid color of its strokes)
  if (opts.dropWhite && opts.oneInk && !pairs.length) {
    let n = 0; const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && (d[i] + d[i + 1] + d[i + 2]) / 3 < 170) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; n++; }
    if (n > 50) { const ink = sum.map((v) => Math.round(v / n)); pairs.push({ s: ink, t: ink }); }
  }
  if (opts.dropWhite && !(opts.oneInk && pairs.length === 1)) {
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] > 228 && d[i + 1] > 228 && d[i + 2] > 228) d[i + 3] = 0;
    if (!pairs.length) { x.putImageData(data, 0, 0); return clearPage(c).toDataURL("image/png"); }
  } else if (opts.dropWhite) {
    const lum = (r: number, g: number, b: number) => (r + g + b) / 3;
    const src = pairs.map((p) => ({ ...p, l: lum(p.s[0], p.s[1], p.s[2]) }));
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      const L = lum(d[i], d[i + 1], d[i + 2]);
      if (!src.length) { const a0 = Math.max(0, Math.min(1, (250 - Math.min(d[i], d[i + 1], d[i + 2])) / 60)); d[i + 3] = Math.round(d[i + 3] * a0); continue; }
      // the ink this pixel is a lighter mix of: the one whose mix with white comes closest
      let best = 0, be = Infinity, ba = 0;
      for (let j = 0; j < src.length; j++) {
        const q = src[j], a0 = q.l >= 250 ? 0 : Math.max(0, Math.min(1, (255 - L) / (255 - q.l)));
        const e = [0, 1, 2].reduce((t, k) => t + (d[i + k] - (q.s[k] * a0 + 255 * (1 - a0))) ** 2, 0);
        if (e < be) { be = e; best = j; ba = a0; }
      }
      const q = src[best], to = q.t;
      if (!to || ba < 0.02) { d[i + 3] = 0; continue; }
      d[i] = to[0]; d[i + 1] = to[1]; d[i + 2] = to[2]; d[i + 3] = Math.round(d[i + 3] * ba);
    }
    x.putImageData(data, 0, 0);
    return clearPage(c).toDataURL("image/png");
  }
  if (!pairs.length) return clearPage(c).toDataURL("image/png");
  const cache = new Map<number, number[] | null | undefined>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    let out = cache.get(key);
    if (!cache.has(key)) {
      let best = -1, bd = Infinity;
      for (let j = 0; j < pairs.length; j++) { const s = pairs[j].s, dd = (d[i] - s[0]) ** 2 + (d[i + 1] - s[1]) ** 2 + (d[i + 2] - s[2]) ** 2; if (dd < bd) { bd = dd; best = j; } }
      if (best < 0 || bd > 70 * 70) out = undefined;
      else { const { s, t } = pairs[best]; out = t ? [0, 1, 2].map((q) => Math.max(0, Math.min(255, d[i + q] + t[q] - s[q]))) : null; }
      cache.set(key, out);
    }
    if (out === undefined) continue;
    if (out === null) { d[i + 3] = 0; continue; }
    d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2];
  }
  x.putImageData(data, 0, 0);
  return clearPage(c).toDataURL("image/png");
}

/**
 * A logo picture made from a whole PDF page (a white page with the art on it) shown as art: the white page around the
 * art is taken off and the picture cropped to the art (Oct 24, Nick: "these little boxes are appearing again over the
 * mockups on the order"). Only white that touches the picture's edge goes, so white ink inside the art stays; a picture
 * that's already see-through around its art is left as it is.
 */
export function clearPage(c: HTMLCanvasElement): HTMLCanvasElement {
  const w = c.width, h = c.height, x = c.getContext("2d", { willReadFrequently: true })!;
  const data = x.getImageData(0, 0, w, h), d = data.data;
  const white = (p: number) => d[p * 4 + 3] > 200 && d[p * 4] > 236 && d[p * 4 + 1] > 236 && d[p * 4 + 2] > 236;
  // a page is all around the art: art on a see-through background has no page, and its own white touching the edge is
  // the art (Oct 31, Nick: "why is the M missing" — the All White logo's M runs to the picture's edge and was taken
  // off as if it were paper)
  { let n = 0, clear = 0;
    const look = (p: number) => { n++; if (d[p * 4 + 3] < 200) clear++; };
    for (let i = 0; i < w; i += Math.max(1, Math.floor(w / 200))) { look(i); look((h - 1) * w + i); }
    for (let j = 0; j < h; j += Math.max(1, Math.floor(h / 200))) { look(j * w); look(j * w + w - 1); }
    if (n && clear / n > 0.2) return c; }
  const seen = new Uint8Array(w * h), stack: number[] = [];
  for (let i = 0; i < w; i++) { stack.push(i, (h - 1) * w + i); }
  for (let j = 0; j < h; j++) { stack.push(j * w, j * w + w - 1); }
  let cleared = 0;
  while (stack.length) {
    const p = stack.pop()!;
    if (seen[p] || !white(p)) continue;
    seen[p] = 1; d[p * 4 + 3] = 0; cleared++;
    const px = p % w, py = (p - px) / w;
    if (px > 0) stack.push(p - 1); if (px < w - 1) stack.push(p + 1); if (py > 0) stack.push(p - w); if (py < h - 1) stack.push(p + w);
  }
  if (cleared < w * h * 0.05) return c; // no white page around it
  // crop to what's left
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] > 16) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  x.putImageData(data, 0, 0);
  if (x1 < 0) return c;
  const pad = 2, cw = Math.min(w, x1 - x0 + 1 + pad * 2), ch = Math.min(h, y1 - y0 + 1 + pad * 2);
  const o = document.createElement("canvas"); o.width = cw; o.height = ch;
  o.getContext("2d")!.drawImage(c, Math.max(0, x0 - pad), Math.max(0, y0 - pad), cw, ch, 0, 0, cw, ch);
  return o;
}

/** a picture file on a white page (a film PNG, a scan): the page taken off and cropped to the art, as a PNG; null when
 *  there's no white page around it (or it can't be read) */
export async function clearPageFile(f: File): Promise<File | null> {
  if (!/^image\/(png|jpe?g|webp)$/i.test(f.type) && !/\.(png|jpe?g|webp)$/i.test(f.name)) return null;
  try {
    const bm = await createImageBitmap(f);
    const k = Math.min(1, 8000 / Math.max(bm.width, bm.height)); // full resolution: this is the print art
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k));
    c.getContext("2d", { willReadFrequently: true })!.drawImage(bm, 0, 0, c.width, c.height);
    const o = clearPage(c);
    if (o === c) return null;
    const blob = await new Promise<Blob | null>((ok) => o.toBlob(ok, "image/png"));
    return blob ? new File([blob], f.name.replace(/\.(jpe?g|webp)$/i, ".png"), { type: "image/png" }) : null;
  } catch { return null; }
}

/**
 * A color change (Imprint.inkBy for one garment color, Oct 24/26): the paint picks for the art in the changed inks.
 * With the Mockup Creator's picks (inkMap) each art color keeps its pick unless that ink changes; without them each of
 * the art's colors goes to the nearest of the print's inks, then to what that ink changes to.
 */
export function colorChangeWant(img: HTMLImageElement | null, im: Record<string, { name: string; hex: string }> | null, inks: string[], swap: Record<string, string>): Record<string, string> {
  const w: Record<string, string> = {};
  // a swap's keys are matched by letters and numbers only: changeVersions keys them "madeira1801superwhite", other places
  // "madeira 1801 super white" (Amanda, Dec 21 2026, #50419: B's navy thread drew white on the proof, any ink of 2+ words)
  const nk = (s: string) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const byKey = new Map(Object.entries(swap).map(([a, b]) => [nk(a), b]));
  const to = (name: string) => { const t = swap[(name || "").trim().toLowerCase()] || byKey.get(nk(name)); return t ? colorHex(t) : ""; };
  if (im) { for (const [src, v] of Object.entries(im)) w[src] = v.name === "none" || !v.hex ? "none" : to(v.name) || v.hex; return w; }
  if (!img) return w;
  const pal = inks.map((n) => ({ n, hex: colorHex(n) })).filter((x) => x.hex) as { n: string; hex: string }[];
  const d2 = (a: string, b: string) => { const p = rgb(a), q = rgb(b); return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; };
  for (const q of detectColors(img)) {
    if (q.share < 0.004 || isPaper(q.hex)) continue;
    const near = pal.length === 1 ? pal[0] : pal.slice().sort((a, b) => d2(a.hex, q.hex) - d2(b.hex, q.hex))[0];
    const t = near ? to(near.n) : "";
    if (t) w[q.hex.toUpperCase()] = t;
  }
  return w;
}

/**
 * Every ink name a picker offers, one list for the whole app (the Mockup Creator, the Separation Studio, the logo
 * editor, press sheets, the production view): the Ink Room's stocked inks first, then the standard names, the shop's
 * everyday names, and (`pms`) every PMS coated number. Before this each picker had its own list, so a color in one
 * couldn't be found in another.
 */
export function inkChoices(opts: { pms?: boolean; extra?: string[] } = {}): string[] {
  // with `pms`, every PMS the Ink Room has a formula for too (Nov 18, Nick: 2170 C couldn't be picked in the Mockup
  // Creator: the Ink Room had it, the list only offered the old chart's numbers)
  const formulas = opts.pms ? Object.keys(FORMULA_HEX).map((n) => `PMS ${n.replace(/\b([A-Z])([A-Z]+)/g, (_, a: string, b: string) => a + b.toLowerCase())} C`) : [];
  const out = [...(opts.extra || []), ...Object.keys(STOCK_HEX).filter((k) => !/\belectric\b/i.test(k)), ...Object.keys(WILFLEX_HEX), ...NEON_PMS, ...Object.keys(SHOP_INK_HEX), ...(opts.pms ? Object.keys(PMS_COATED) : []), ...formulas];
  const seen = new Set<string>();
  return out.filter((n) => { const k = n.trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; });
}

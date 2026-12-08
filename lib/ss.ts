import "server-only";
import { SIZES, ONE_SIZE, waistOf } from "@/lib/pricing";
import { fabricLines } from "@/lib/fabric";
import { parseInches, type GarmentSpecs } from "@/lib/garmentBody";

/** S&S Activewear API v2 (https://api.ssactivewear.com/V2/Default.aspx). Basic auth: account number / API key. */
import { brandKey } from "@/lib/supplierBrands";
const BASE = "https://api.ssactivewear.com/v2";

export function ssConfigured() {
  return !!(process.env.SS_ACCOUNT_NUMBER?.trim() && process.env.SS_API_KEY?.trim());
}

async function ssGet<T>(path: string): Promise<T> {
  const auth = btoa(`${process.env.SS_ACCOUNT_NUMBER!.trim()}:${process.env.SS_API_KEY!.trim()}`);
  const r = await fetch(BASE + path, { headers: { Authorization: `Basic ${auth}`, Accept: "application/json" }, cache: "no-store" });
  if (r.status === 404) return [] as unknown as T;
  if (r.status === 401 || r.status === 403) throw new Error("S&S rejected the account number or API key.");
  if (!r.ok) throw new Error(`S&S returned ${r.status}`);
  return (await r.json()) as T;
}

type SSStyle = { styleID: number; partNumber: string; brandName: string; styleName: string; title: string; baseCategory: string; styleImage: string; description?: string };
type SSProduct = { colorName: string; sizeName: string; sizeOrder: string; customerPrice: number; piecePrice: number; qty: number; /** pounds per piece */ unitWeight?: number; colorFrontImage?: string; colorBackImage?: string; colorSideImage?: string; colorSwatchImage?: string; color1?: string };

// S&S size names -> our size codes
const SIZE_MAP: Record<string, string> = {
  XS: "XS", S: "S", M: "M", L: "L", XL: "XL", "2XL": "2XL", XXL: "2XL", "3XL": "3XL", XXXL: "3XL", "4XL": "4XL", "5XL": "5XL",
  YXS: "YXS", YS: "YS", YM: "YM", YL: "YL", YXL: "YXL", "OSFA": "OS", "OS": "OS", "ONE SIZE": "OS", "ADJ": "OS", "ADJUSTABLE": "OS", "OSFM": "OS", "ONE SIZE FITS MOST": "OS", "ONE SIZE FITS ALL": "OS",
  NB: "NB", "0-3M": "NB", "3-6M": "6M", "6M": "6M", "06M": "6M", "6-12M": "12M", "12M": "12M", "12-18M": "18M", "18M": "18M", "18-24M": "24M", "24M": "24M",
  "2T": "2T", "3T": "3T", "4T": "4T", "5T": "5T", "5/6": "5T", "5/6T": "5T",
};

/** headwear, bags and other accessories: not sized like clothes, so sizes we don't know ("Adjustable", "M/L") mean one size
 *  (clothes with sizes we don't know, an infant run, stay as they are and get flagged rather than lumped into one Qty) */
const notSized = (st: { title?: string; baseCategory?: string; styleName?: string }) => /head ?wear|\bcaps?\b|\bhats?\b|beanie|visor|snapback|trucker|\bbags?\b|tote|backpack|accessor|towel|blanket|apron|koozie/i.test(`${st.baseCategory || ""} ${st.title || ""}`);

/** S&S's size name as ours: letters by the map, a waist (30, 32x30) as its waist (lib/pricing.ts waistOf) */
const ssSize = (raw: string | null | undefined): string | undefined => { const k = (raw || "").toUpperCase().trim(); return SIZE_MAP[k] || waistOf(k) || undefined; };

function mode(nums: number[]) {
  const c = new Map<number, number>();
  nums.forEach((n) => c.set(n, (c.get(n) || 0) + 1));
  let best = nums[0], n0 = 0;
  c.forEach((n, v) => { if (n > n0 || (n === n0 && v < best)) { best = v; n0 = n; } });
  return best;
}

/** House brands first: Gildan, Next Level, Bella+Canvas, Hanes, then everything else. */
export const BRAND_ORDER = ["gildan", "next level", "bella", "hanes"];
export function brandRank(brand: string) {
  const b = (brand || "").toLowerCase();
  const i = BRAND_ORDER.findIndex((x) => b.startsWith(x));
  return i < 0 ? BRAND_ORDER.length : i;
}

export type SSHit = { styleID: number; brand: string; style: string; title: string; image: string };

/** Every S&S style matching what someone typed ("5000", "G5000", "Gildan 5000"), best matches first. */
export async function ssSearch(q: string): Promise<SSHit[]> {
  const t = q.trim();
  const stripped = t.replace(/^[A-Za-z]{1,2}(?=\d)/, "");
  const seen = new Map<number, SSStyle>();
  for (const term of [t, stripped].filter((v, i, a) => v && a.indexOf(v) === i)) {
    const list = await ssGet<SSStyle[]>(`/styles?search=${encodeURIComponent(term)}`);
    if (Array.isArray(list)) list.forEach((st) => seen.set(st.styleID, st));
  }
  const lc = (x: string) => (x || "").toLowerCase();
  const keys = [lc(t), lc(stripped)];
  const prefix = t.match(/^([A-Za-z]{1,2})(?=\d)/)?.[1]?.toLowerCase();
  const score = (st: SSStyle) => {
    const n = lc(st.styleName);
    let sc = keys.includes(n) || keys.includes(lc(`${st.brandName} ${st.styleName}`)) ? 0 : keys.some((k) => n.startsWith(k)) ? 1 : 2;
    if (prefix && lc(st.brandName).startsWith(prefix)) sc -= 0.5;
    return sc;
  };
  return [...seen.values()]
    .sort((a, b) => Math.floor(score(a)) - Math.floor(score(b)) || brandRank(a.brandName) - brandRank(b.brandName) || score(a) - score(b) || a.brandName.localeCompare(b.brandName) || a.styleName.localeCompare(b.styleName))
    .slice(0, 30)
    .map((st) => ({ styleID: st.styleID, brand: st.brandName, style: st.styleName, title: st.title, image: st.styleImage ? `https://www.ssactivewear.com/${st.styleImage}` : "" }));
}

/** Find the S&S style for what someone typed ("G5000", "5000", "Gildan 5000", "18500B"). */
/** Find the S&S style for what someone typed ("G5000", "5000", "Gildan 5000", "18500B"). */
/**
 * A style at S&S from what we have: "Gildan 5000", "G5000", or a style written SanMar's way (Oct 29, Nick: "Next Level
 * 6210… is NL6210… S&S has Next Level, Bella+Canvas… just call it by brand"). The style is searched with and without
 * the letters in front ("NL6210" → 6210); a hit counts when its style matches and its brand is the one we have, or the
 * letters stand for it (its first letters, "G" → Gildan, or its initials, "NL" → Next Level, "BC" → Bella + Canvas).
 * "BG424" (Port Authority, a SanMar tote) must not become Augusta's 424 (Oct 9): no brand those letters stand for.
 */
const initialsOf = (b: string) => String(b || "").replace(/[^A-Za-z ]+/g, " ").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").toLowerCase();
async function findStyle(q: string): Promise<SSStyle | null> {
  const parts = q.trim().split(/\s+/);
  const t = parts.pop() || "", brand = parts.join(" ");
  const bk = brandKey(brand);
  const stripped = t.replace(/^[A-Za-z]{1,3}(?=\d)/, "");
  const prefix = t.match(/^([A-Za-z]{1,3})(?=\d)/)?.[1]?.toLowerCase();
  const sameBrand = (s: SSStyle) => { const k = brandKey(s.brandName); return !!bk && (k === bk || (k.length >= 4 && (bk.startsWith(k) || k.startsWith(bk)))); };
  const lettersFor = (s: SSStyle) => !!prefix && (s.brandName.toLowerCase().startsWith(prefix) || initialsOf(s.brandName).startsWith(prefix));
  for (const term of [t, stripped].filter((v, i, a) => v && a.indexOf(v) === i)) {
    const list = await ssGet<SSStyle[]>(`/styles?search=${encodeURIComponent(term)}`);
    if (!Array.isArray(list) || !list.length) continue;
    const eq = (s: SSStyle) => [s.styleName, s.partNumber].some((x) => [t, stripped].some((y) => (x || "").toLowerCase() === y.toLowerCase()));
    const hits = list.filter(eq);
    const pick = hits.find(sameBrand) || hits.find(lettersFor) || (term === t && !bk ? hits[0] : undefined);
    if (pick) return pick;
  }
  // written some other way ("5000 Gildan", a full name): S&S's own search on the whole thing, its brand + style matching
  if (brand) {
    const list = await ssGet<SSStyle[]>(`/styles?search=${encodeURIComponent(q.trim())}`);
    const whole = q.trim().toLowerCase();
    const hit = Array.isArray(list) ? list.find((s) => `${s.brandName} ${s.styleName}`.toLowerCase() === whole || `${s.styleName} ${s.brandName}`.toLowerCase() === whole) : undefined;
    if (hit) return hit;
  }
  return null;
}

export type SSGarment = { style: string; brand: string; description: string; fabric: string; fabric_at: string; colors: string[]; cost: number; sizes: string[]; size_costs: Record<string, number>; color_size_costs: Record<string, Record<string, number>>; ss_style_id: number; image: string; color_images: Record<string, { front: string; back: string; side: string; hex: string }>; specs?: GarmentSpecs | null };

/**
 * A style's size chart from S&S (GET /v2/specs/?style=<styleID>): flat body width and body length per size, in
 * inches. The Mockup Creator sizes the shirt photo and the print areas by it. A chest measured all the way around
 * ("Chest", "Chest (to fit)") is halved to the flat width.
 */
export async function ssSpecs(styleID: number, youth?: boolean): Promise<GarmentSpecs> {
  const rows = await ssGet<{ sizeName: string; specName: string; value: string }[]>(`/specs/?style=${styleID}`).catch(() => []);
  const YOUTH: Record<string, string> = { XS: "YXS", S: "YS", M: "YM", L: "YL", XL: "YXL" };
  const sizes: GarmentSpecs["sizes"] = {};
  for (const r of Array.isArray(rows) ? rows : []) {
    const raw = ssSize(r.sizeName) || (r.sizeName || "").toUpperCase().trim();
    const z = youth && YOUTH[raw] ? YOUTH[raw] : raw;
    const v = parseInches(r.value), n = (r.specName || "").toLowerCase();
    if (!z || v == null || /sleeve|neck|shoulder|inseam|waist|hip|rise/.test(n)) continue;
    const e = (sizes[z] ||= {});
    if (/length/.test(n)) e.length = e.length || v;
    else if (/width|across|1\/2|half/.test(n)) e.width = v;
    else if (/chest|bust/.test(n) && !e.width) e.width = v > 30 || /to fit|circumference/.test(n) ? v / 2 : v;
  }
  return { sizes, source: "ss", at: new Date().toISOString() };
}

/** Look up a style on S&S and shape it like a catalog garment. Cost = your price (customerPrice). */
export async function ssLookup(q: string, styleID?: number): Promise<SSGarment | null> {
  const st = styleID ? (await ssGet<SSStyle[]>(`/styles/?styleid=${styleID}`))[0] : await findStyle(q);
  if (!st) return null;
  const prods = await ssGet<SSProduct[]>(`/products/?styleid=${st.styleID}&fields=colorName,sizeName,sizeOrder,customerPrice,piecePrice,qty,unitWeight,colorFrontImage,colorBackImage,colorSideImage,color1`);
  if (!Array.isArray(prods) || !prods.length) return null;
  const colors = [...new Set(prods.map((p) => p.colorName).filter(Boolean))];
  // one set of photos per color (large versions), for mockups
  const big = (p?: string) => (p ? p.replace(/_f[ms]\.jpg$/i, "_fl.jpg") : "");
  const color_images: Record<string, { front: string; back: string; side: string; hex: string }> = {};
  for (const p of prods) {
    if (!p.colorName || color_images[p.colorName]) continue;
    if (p.colorFrontImage || p.colorBackImage) color_images[p.colorName] = { front: big(p.colorFrontImage), back: big(p.colorBackImage), side: big(p.colorSideImage), hex: p.color1 || "" };
  }
  const bySize = new Map<string, { order: string; prices: number[]; lbs: number[] }>();
  // youth styles label sizes XS-XL; ours are YXS-YXL
  const youth = /youth|toddler|kids|infant/i.test(`${st.title} ${st.baseCategory}`);
  const YOUTH: Record<string, string> = { XS: "YXS", S: "YS", M: "YM", L: "YL", XL: "YXL" };
  // a style none of whose sizes are garment sizes we use (hats: "Adjustable", "M/L", "S/M"; bags) is one size: its
  // pieces are counted in one Qty box (Nov 10, Nick, #40466: a Richardson 112PL and a Flexfit 110M showed XS–5XL boxes)
  const oneSize = prods.length > 0 && notSized(st) && prods.every((p) => !ssSize(p.sizeName));
  const sizeOf = (p: SSProduct) => { if (oneSize) return ONE_SIZE; const raw = ssSize(p.sizeName); return youth && raw && YOUTH[raw] ? YOUTH[raw] : raw; };
  for (const p of prods) {
    const z = sizeOf(p);
    if (!z) continue;
    const price = +(p.customerPrice || p.piecePrice || 0);
    const e = bySize.get(z) || { order: p.sizeOrder, prices: [], lbs: [] };
    if (price) e.prices.push(price);
    if (+(p.unitWeight || 0) > 0) e.lbs.push(+p.unitWeight!);
    bySize.set(z, e);
  }
  // each color's own price by size (colors can cost more than the style's usual price)
  const color_size_costs: Record<string, Record<string, number>> = {};
  for (const p of prods) {
    const z = sizeOf(p);
    const v = +(p.customerPrice || p.piecePrice || 0);
    if (!z || !p.colorName || !(v > 0)) continue;
    (color_size_costs[p.colorName] ||= {})[z] = Math.round(v * 100) / 100;
  }
  const order = SIZES as readonly string[];
  const sizes = [...bySize.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const size_costs: Record<string, number> = {};
  bySize.forEach((e, z) => { if (e.prices.length) size_costs[z] = Math.round(mode(e.prices) * 100) / 100; });
  // what a piece weighs (lb) by size, for shipping quotes (Oct 16, Nick: S&S figures 25 Bella 3001s at 9 lb)
  const weights: Record<string, number> = {};
  bySize.forEach((e, z) => { if (e.lbs.length) weights[z] = Math.round(mode(e.lbs) * 1000) / 1000; });
  const baseSizes = sizes.filter((z) => !/^[2-5]XL$/.test(z));
  const cost = Math.min(...(baseSizes.length ? baseSizes : sizes).map((z) => size_costs[z]).filter((v) => v > 0)) || 0;
  return {
    style: st.styleName,
    brand: st.brandName,
    description: st.title || st.styleName,
    fabric: fabricLines(st.description || ""),
    fabric_at: new Date().toISOString(),
    colors,
    cost: Number.isFinite(cost) ? cost : 0,
    sizes,
    size_costs,
    color_size_costs,
    ss_style_id: st.styleID,
    color_images,
    specs: await ssSpecs(st.styleID, youth).catch(() => null).then((sp) => (Object.keys(weights).length ? { ...(sp || { sizes: {} }), weights } : sp)),
    image: st.styleImage ? `https://www.ssactivewear.com/${st.styleImage}` : "",
  };
}

/** just the fabric content lines of an S&S style (cheap: the style record only) */
export async function ssFabric(styleIdOrQuery: number | string): Promise<{ styleID: number; fabric: string } | null> {
  const st = typeof styleIdOrQuery === "number" ? (await ssGet<SSStyle[]>(`/styles/?styleid=${styleIdOrQuery}`))[0] : await findStyle(styleIdOrQuery);
  return st ? { styleID: st.styleID, fabric: fabricLines(st.description || "") } : null;
}

/* ---------- ordering blanks ---------- */

export type SSSku = { sku: string; skuID_Master: number; colorName: string; sizeName: string; size: string; price: number; qty: number; warehouses: { warehouseAbbr: string; qty: number }[] };

/** Every sku of a style (by S&S style id, or what someone typed), with our price and stock by warehouse. */
export async function ssSkus(styleIdOrQuery: number | string): Promise<{ styleID: number; brand: string; style: string; skus: SSSku[] } | null> {
  const st = typeof styleIdOrQuery === "number" ? (await ssGet<SSStyle[]>(`/styles/?styleid=${styleIdOrQuery}`))[0] : await findStyle(styleIdOrQuery);
  if (!st) return null;
  const prods = await ssGet<(SSProduct & { sku: string; skuID_Master: number; warehouses?: { warehouseAbbr: string; qty: number }[] })[]>(`/products/?styleid=${st.styleID}&fields=sku,skuID_Master,colorName,sizeName,customerPrice,piecePrice,qty,warehouses`);
  const youth = /youth|toddler|kids|infant/i.test(`${st.title} ${st.baseCategory}`);
  const YOUTH: Record<string, string> = { XS: "YXS", S: "YS", M: "YM", L: "YL", XL: "YXL" };
  // one size when none of its sizes are ours ("Adjustable", "M/L"), as in the style's sizes above
  const oneSize = Array.isArray(prods) && prods.length > 0 && notSized(st) && prods.every((p) => !ssSize(p.sizeName));
  return {
    styleID: st.styleID, brand: st.brandName, style: st.styleName,
    skus: (Array.isArray(prods) ? prods : []).map((p) => {
      const raw = oneSize ? ONE_SIZE : ssSize(p.sizeName) || p.sizeName;
      return { sku: p.sku, skuID_Master: p.skuID_Master, colorName: p.colorName, sizeName: p.sizeName, size: youth && YOUTH[raw] ? YOUTH[raw] : raw, price: +(p.customerPrice || p.piecePrice || 0), qty: p.qty || 0, warehouses: (p.warehouses || []).map((w) => ({ warehouseAbbr: w.warehouseAbbr, qty: w.qty || 0 })) };
    }),
  };
}

/**
 * How we pay S&S: the card saved on our ssactivewear.com account that ends in SS_CARD_LAST4 (Nick, Oct 9: the 5488 card).
 * S&S's API never takes a card number: an order names a saved payment profile (GET /v2/paymentprofiles/: its profile id
 * and the email of the website user who saved it).
 */
export const SS_CARD_LAST4 = "5488";
/** our S&S account rep: custom quotes for bigger orders (Order goods → Ask for a better price) */
export const SS_REP = { name: "Tiffany Clark", email: "tiffany.clark@ssactivewear.com" };
export type SSPayProfile = { profileID: number; email: string; label: string; last4: string };
/** a GET that keeps S&S's own error message (a 400 says what's missing) */
async function ssGetRaw(path: string): Promise<{ ok: boolean; status: number; body: unknown; text: string }> {
  const auth = btoa(`${process.env.SS_ACCOUNT_NUMBER!.trim()}:${process.env.SS_API_KEY!.trim()}`);
  const r = await fetch(BASE + path, { headers: { Authorization: `Basic ${auth}`, Accept: "application/json" }, cache: "no-store" });
  const text = await r.text();
  let body: unknown = null; try { body = JSON.parse(text); } catch { /* not JSON */ }
  return { ok: r.ok, status: r.status, body, text };
}
const ssErr = (x: { status: number; body: unknown; text: string }) => {
  const b = x.body as { message?: string; errors?: { message?: string }[] } | null;
  return b?.errors?.map((e) => e.message).filter(Boolean).join("; ") || b?.message || x.text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) || `HTTP ${x.status}`;
};
/**
 * The saved cards on our S&S account. S&S keeps them per website login, so the call may need that login's email:
 * tried as-is, then with each email given (whoever is ordering, then the shop's).
 */
export async function ssPaymentProfiles(emails: string[] = []): Promise<SSPayProfile[]> {
  const tries = ["/paymentprofiles/", ...[...new Set(emails.filter(Boolean).map((e) => e.trim().toLowerCase()))].flatMap((e) => [`/paymentprofiles/?email=${encodeURIComponent(e)}`, `/paymentprofiles/${encodeURIComponent(e)}`])];
  let raw: unknown = null, last = "";
  for (const t of tries) {
    const x = await ssGetRaw(t);
    if (x.status === 401 || x.status === 403) throw new Error("S&S rejected the account number or API key.");
    if (x.ok && x.body && (!Array.isArray(x.body) || x.body.length)) { raw = x.body; break; }
    last = x.ok ? "no saved cards" : `S&S said: ${ssErr(x)} (${x.status}, ${t.split("?")[0]})`;
  }
  if (raw == null) throw new Error(last || "no answer");
  const list = (Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw as object).find(Array.isArray) || [raw] : []) as Record<string, unknown>[];
  return list.filter((x) => x && typeof x === "object").map((x) => {
    const val = (re: RegExp) => { const k = Object.keys(x).find((z) => re.test(z)); return k ? x[k] : undefined; };
    const strs = Object.entries(x).filter(([, v]) => typeof v === "string" || typeof v === "number").map(([k, v]) => [k, String(v)] as const);
    // the last four digits: a masked number (****5488 / XXXX-5488) or a "last four" field
    const masked = strs.find(([k, v]) => /last ?4|lastfour|last_four/i.test(k) && /\d{4}/.test(v)) || strs.find(([k, v]) => /(card|account|number|mask)/i.test(k) && /[*xX•]+[- ]?\d{4}$/.test(v)) || strs.find(([, v]) => /[*xX•]{2,}[- ]?\d{4}$/.test(v));
    const last4 = masked ? (masked[1].match(/(\d{4})\D*$/) || [])[1] || "" : "";
    const type = String(val(/^(card)?type$|brand|cardtype|paymenttype|method/i) || "");
    const exp = String(val(/exp/i) || "");
    return { profileID: +(val(/profile.?id/i) as number) || 0, email: String(val(/email/i) || ""), last4, label: [type || "Card", last4 ? `ending ${last4}` : String(val(/desc|name|nick/i) || ""), exp ? `exp ${exp}` : ""].filter(Boolean).join(" ") };
  }).filter((p) => p.profileID);
}
/** our card on S&S (ending SS_CARD_LAST4), or why it can't be used */
export async function ssOurCard(emails: string[] = []): Promise<{ ok: true; profile: SSPayProfile } | { ok: false; error: string }> {
  let all: SSPayProfile[] = [];
  try { all = await ssPaymentProfiles(emails); } catch (e) { return { ok: false, error: `Couldn't read the saved cards from S&S (${e instanceof Error ? e.message : String(e)}).` }; }
  const p = all.find((x) => x.last4 === SS_CARD_LAST4);
  if (p) return { ok: true, profile: p };
  return { ok: false, error: `S&S has no saved card ending ${SS_CARD_LAST4} on our account${all.length ? ` (saved: ${all.map((x) => x.label).join("; ")})` : ""}. Save it at ssactivewear.com → My Account → Payment Methods, then try again.` };
}

/**
 * Where each line ships from: the closest S&S warehouse that has the stock (Nick, Oct 9: closest first, Fort Worth for us
 * in Richardson TX), splitting a line only when that warehouse is short. Stock comes from S&S per sku and warehouse.
 * `short` lists what no warehouse has enough of.
 */
const WH_ORDER = ["TX", "KS", "GA", "IL", "OH", "KY", "PA", "NV", "NJ", "FL", "CA", "MA", "FO", "CC", "CN", "DS"];
/** S&S stock by warehouse for each sku (40 at a time) */
export async function ssStock(skus: string[]): Promise<Map<string, { warehouseAbbr: string; qty: number }[]>> {
  const stock = new Map<string, { warehouseAbbr: string; qty: number }[]>();
  const all = [...new Set(skus.filter(Boolean))];
  for (let i = 0; i < all.length; i += 40) {
    const part = all.slice(i, i + 40);
    const rows = await ssGet<{ sku: string; warehouses?: { warehouseAbbr: string; qty: number }[] }[]>(`/products/${part.map(encodeURIComponent).join(",")}?fields=sku,warehouses`);
    for (const p of Array.isArray(rows) ? rows : []) stock.set(p.sku, (p.warehouses || []).filter((w) => w.qty > 0));
  }
  return stock;
}

export async function ssAllocate(lines: { identifier: string; qty: number }[], mode: "fewest" | "fastest" = "fewest") {
  const skus = [...new Set(lines.map((l) => l.identifier))];
  const stock = new Map<string, { warehouseAbbr: string; qty: number }[]>();
  for (let i = 0; i < skus.length; i += 40) {
    const part = skus.slice(i, i + 40);
    const rows = await ssGet<{ sku: string; warehouses?: { warehouseAbbr: string; qty: number }[] }[]>(`/products/${part.map(encodeURIComponent).join(",")}?fields=sku,warehouses`);
    for (const p of Array.isArray(rows) ? rows : []) stock.set(p.sku, (p.warehouses || []).filter((w) => w.qty > 0));
  }
  const rank = (w: string) => { const i = WH_ORDER.indexOf(w.toUpperCase()); return i < 0 ? 50 : i; };
  const out: { identifier: string; qty: number; warehouseAbbr: string }[] = [], short: string[] = [];
  // fewest shipments (default, Nick Oct 9: a small order is better whole from one warehouse than split): one warehouse
  // that has everything (the closest of those); else take the warehouse that covers the most, then the next…
  if (mode === "fewest") {
    const need = new Map(lines.map((l) => [l.identifier, (lines.filter((x) => x.identifier === l.identifier).reduce((a, x) => a + x.qty, 0))]));
    const whs = [...new Set([...stock.values()].flat().map((w) => w.warehouseAbbr))].sort((a, b) => rank(a) - rank(b));
    const has = (w: string, sku: string) => stock.get(sku)?.find((x) => x.warehouseAbbr === w)?.qty || 0;
    while ([...need.values()].some((q) => q > 0)) {
      const cover = (w: string) => [...need].reduce((a, [sku, q]) => a + Math.min(q, has(w, sku)), 0);
      const best = whs.filter((w) => cover(w) > 0).sort((a, b) => cover(b) - cover(a) || rank(a) - rank(b))[0];
      if (!best) break;
      for (const [sku, q] of need) { const t = Math.min(q, has(best, sku)); if (t > 0) { out.push({ identifier: sku, qty: t, warehouseAbbr: best }); need.set(sku, q - t); } }
      whs.splice(whs.indexOf(best), 1);
    }
    for (const [sku, q] of need) if (q > 0) short.push(`${sku}: ${q} more than S&S has`);
    return { lines: out, short };
  }
  for (const l of lines) {
    let need = l.qty;
    for (const w of [...(stock.get(l.identifier) || [])].sort((a, b) => rank(a.warehouseAbbr) - rank(b.warehouseAbbr))) {
      if (need <= 0) break;
      const take = Math.min(need, w.qty);
      out.push({ identifier: l.identifier, qty: take, warehouseAbbr: w.warehouseAbbr });
      need -= take;
    }
    if (need > 0) short.push(`${l.identifier}: ${need} more than S&S has`);
  }
  return { lines: out, short };
}

export type SSOrderResult = { orderNumber: string; warehouseAbbr: string; expectedDeliveryDate: string | null; total: number; orderStatus: string };

/**
 * Place an order with S&S (shipped to our shop). `test: true` creates the order and cancels it right away (a dry run
 * that checks stock, price and the address). S&S may split an order across warehouses: one result per warehouse.
 */
export async function ssPlaceOrder(o: {
  lines: { identifier: string; qty: number; warehouseAbbr?: string }[]; po: string; shipTo: { customer: string; attn: string; address: string; city: string; state: string; zip: string };
  shippingMethod: string; test: boolean; email?: string;
  /** the saved card to charge (ssOurCard); without one S&S bills the account's terms */
  payment?: { email: string; profileID: number };
  /** an S&S quote number (from our rep) to price the order against */
  quote?: string;
}): Promise<SSOrderResult[]> {
  // each line's warehouse is picked here (closest with stock, ssAllocate); S&S's own picker is only a fallback
  const picked = o.lines.every((l) => l.warehouseAbbr);
  const body: Record<string, unknown> = {
    shippingAddress: { customer: o.shipTo.customer, attn: o.shipTo.attn, address: o.shipTo.address, city: o.shipTo.city, state: o.shipTo.state, zip: o.shipTo.zip, residential: false },
    // UPS Ground always, never "S&S picks" (code 1: it can be the slower UPS Ground Advantage)
    shippingMethod: o.shippingMethod && o.shippingMethod !== "1" ? o.shippingMethod : "40",
    poNumber: o.po.slice(0, 50),
    testOrder: false,
    autoselectWarehouse: !picked,
    ...(picked ? {} : { AutoSelectWarehouse_Preference: "fastest" }),
    ...(o.payment ? { paymentProfile: { email: o.payment.email, profileID: o.payment.profileID } } : {}),
    ...(o.quote?.trim() ? { quoteNumber: o.quote.trim().slice(0, 40) } : {}),
    rejectLineErrors: true,
    ...(o.email ? { emailConfirmation: o.email } : {}),
    lines: o.lines.map((l) => ({ identifier: l.identifier, qty: l.qty, ...(picked ? { warehouseAbbr: l.warehouseAbbr } : {}) })),
  };
  // S&S's "test order" is created on our account and then cancelled (Oct 9: it showed up as an order). A dry run never
  // comes here: it's checked in the portal (ssCheckOnly). Only a real, confirmed order is ever sent to S&S.
  if (o.test || body.testOrder) throw new Error("Dry runs are checked in the portal and never sent to S&S.");
  const auth = btoa(`${process.env.SS_ACCOUNT_NUMBER!.trim()}:${process.env.SS_API_KEY!.trim()}`);
  const r = await fetch(BASE + "/orders/", {
    method: "POST", cache: "no-store",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  let j: unknown = null; try { j = JSON.parse(text); } catch { /* not JSON */ }
  if (!r.ok) {
    const msg = (j as { message?: string; errors?: { message?: string }[] } | null);
    throw new Error("S&S: " + (msg?.errors?.map((e) => e.message).filter(Boolean).join("; ") || msg?.message || text.slice(0, 300) || `HTTP ${r.status}`));
  }
  const list = (Array.isArray(j) ? j : [j]) as { orderNumber?: string; warehouseAbbr?: string; expectedDeliveryDate?: string; total?: number; orderStatus?: string }[];
  return list.filter(Boolean).map((x) => ({ orderNumber: String(x.orderNumber || ""), warehouseAbbr: x.warehouseAbbr || "", expectedDeliveryDate: x.expectedDeliveryDate || null, total: +(x.total || 0), orderStatus: x.orderStatus || "" }));
}

/**
 * A color's other photos at S&S, for a garment with no flat back photo (Oct 26, Nick on the Next Level 6221: "there is
 * images on people… would you like me to bring in the other mockups that are available"): the shirt on a model (front,
 * back, side) and its flat side shot. Paths, large versions; empty when S&S has none.
 */
export async function ssOtherPhotos(styleID: number, color: string): Promise<{ label: string; path: string }[]> {
  type P = { colorName: string; colorOnModelFrontImage?: string; colorOnModelBackImage?: string; colorOnModelSideImage?: string; colorSideImage?: string; colorDirectSideImage?: string };
  const prods = await ssGet<P[]>(`/products/?styleid=${styleID}&fields=colorName,colorOnModelFrontImage,colorOnModelBackImage,colorOnModelSideImage,colorSideImage,colorDirectSideImage`);
  const key = (s: string) => (s || "").toLowerCase().replace(/grey/g, "gray").replace(/[^a-z0-9]+/g, "");
  const p = (Array.isArray(prods) ? prods : []).find((x) => key(x.colorName) === key(color) && (x.colorOnModelBackImage || x.colorOnModelSideImage || x.colorOnModelFrontImage || x.colorSideImage || x.colorDirectSideImage));
  if (!p) return [];
  const big = (s?: string) => (s ? s.replace(/_f[ms]\.jpg$/i, "_fl.jpg") : "");
  return ([["On a model, back", p.colorOnModelBackImage], ["On a model, side", p.colorOnModelSideImage], ["On a model, front", p.colorOnModelFrontImage], ["Side", p.colorSideImage || p.colorDirectSideImage]] as [string, string | undefined][])
    .filter(([, s]) => !!s).map(([label, s]) => ({ label, path: big(s) }));
}

/**
 * An S&S order on our account, looked up live by its order number or our PO (Find a job, Dec 8 2026): where it is and its
 * tracking. S&S answers /v2/orders/{order # or PO}; anything it doesn't know comes back empty.
 */
export type SSOrderLook = { orderNumber: string; po: string; status: string; shipDate: string; warehouse: string; tracking: string[]; boxes: number };
export async function ssOrderLook(id: string): Promise<SSOrderLook[]> {
  if (!ssConfigured() || !id.trim()) return [];
  try {
    const rows = await ssGet<Record<string, unknown>[] | Record<string, unknown>>(`/orders/${encodeURIComponent(id.trim())}?lines=false&Boxes=true`);
    const list = Array.isArray(rows) ? rows : [rows];
    return list.filter(Boolean).slice(0, 6).map((r) => {
      const s = (k: string) => String(r[k] ?? "");
      const boxes = Array.isArray(r.boxes) ? (r.boxes as Record<string, unknown>[]) : [];
      const tr = [s("trackingNumber"), ...boxes.map((b) => String(b.trackingNumber ?? ""))].filter(Boolean);
      return { orderNumber: s("orderNumber"), po: s("poNumber"), status: s("orderStatus") || s("status"), shipDate: s("shipDate").slice(0, 10), warehouse: s("warehouseAbbr"), tracking: [...new Set(tr)], boxes: boxes.length };
    });
  } catch { return []; }
}

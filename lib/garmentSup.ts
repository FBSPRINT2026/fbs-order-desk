/**
 * THE garment suppliers as the garment search and the catalog know them (client-safe): S&S (looked up by its style ID),
 * and SanMar and One Stop (looked up by their own style code, `supplier_style`). Every place that labels a search
 * result, looks one up or says where a catalog garment came from uses these (Oct 29: One Stop added as the third, so
 * none of them assumes "S&S or else SanMar" again).
 */
export type GarmentSup = "ss" | "sanmar" | "onestop" | "a4" | "ascolour";
export const GARMENT_SUP_NAME: Record<GarmentSup, string> = { ss: "S&S", sanmar: "SanMar", onestop: "One Stop", a4: "A4", ascolour: "AS Colour" };
export const garmentSupName = (s?: string | null) => GARMENT_SUP_NAME[(s || "ss") as GarmentSup] || s || "S&S";
/** looked up by its own style code (SanMar, One Stop), not an S&S style ID */
export const bySupplierStyle = (s?: string | null) => s === "sanmar" || s === "onestop" || s === "a4" || s === "ascolour";
/**
 * Hosts whose garment photos are shown and drawn from our own site (/api/ss/img?u=…): SanMar, One Stop, and a maker's
 * own site for styles brought in by hand (A4, Nov 18 2026: N3425 / N3402 and their women's and youth). One list, so a
 * new supplier's photos work in the mockup, the picker and the back picker together.
 */
export const PHOTO_HOSTS = ["sanmar", "onestopinc", "a4"];
/** a maker's store on a shared host, by its own path (AS Colour's catalog photos, Dec 10 2026: ascolour.com runs on
 *  BigCommerce, store s-hsi95a83fz): only that store's images, never any other shop on the host */
export const PHOTO_STORES = [
  "cdn11\\.bigcommerce\\.com\\/s-hsi95a83fz\\/",
  // Cutter & Buck's own store (cutterbuck.com, store s-d18iepu0cs; Amanda, Dec 17 2026, #50234's LCK00033 quarter zip)
  "cdn11\\.bigcommerce\\.com\\/s-d18iepu0cs\\/",
  // lululemon's product photos (Amanda, Dec 21 2026, #50434's Everywhere Belt Bag and Daydrift Jacket)
  "images\\.lululemon\\.com\\/is\\/image\\/lululemon\\/",
];
export const photoHostRe = new RegExp(`^https:\\/\\/(([\\w-]+\\.)*(${PHOTO_HOSTS.join("|")})\\.com\\/|${PHOTO_STORES.join("|")})`, "i");
/** the /api/ss/lookup query for a search result */
export function lookupQuery(h: { supplier?: string | null; style?: string | null; styleID?: number | null; supplierStyle?: string | null; brand?: string | null }): string {
  const st = encodeURIComponent(h.supplierStyle || h.style || "");
  if (bySupplierStyle(h.supplier)) return `style=${st}&supplier=${h.supplier}`;
  return h.styleID ? `styleid=${h.styleID}` : `style=${encodeURIComponent(h.style || "")}`;
}
/** a catalog garment's style at its supplier (SanMar's and One Stop's own codes) */
export const supplierStyleOf = (g: { supplier?: string | null; style: string; supplier_style?: string | null }) => (bySupplierStyle(g.supplier) ? g.supplier_style || g.style : g.style);
/** a search result already in the catalog */
export function inCatalogHit(catalog: { supplier?: string | null; style: string; supplier_style?: string | null; ss_style_id?: number | null }[], h: { supplier?: string | null; style: string; styleID?: number | null; supplierStyle?: string | null }): boolean {
  if (bySupplierStyle(h.supplier)) { const want = (h.supplierStyle || h.style).toLowerCase(); return catalog.some((c) => c.supplier === h.supplier && (c.supplier_style || c.style).toLowerCase() === want); }
  return catalog.some((c) => !!h.styleID && c.ss_style_id === h.styleID);
}

/**
 * Two makers can share a style number (Gildan 5000 and Bayside 5000; Nick, Nov 30 2026: #50225's Order goods priced S&S
 * off Bayside's 5000 and sent the order to SanMar). A garment looked up by its style number is always picked by its
 * brand too: the same brand ("BELLA+CANVAS" = "Bella + Canvas", "Port & Co" = "Port & Company"), and never another
 * maker's style when the brand is known. With no brand given, only a style one maker has is a sure pick.
 */
const brandKey = (b?: string | null) => String(b || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
export function sameBrand(a?: string | null, b?: string | null): boolean {
  const x = brandKey(a), y = brandKey(b);
  if (!x || !y) return false;
  if (x === y || x.startsWith(y) || y.startsWith(x)) return true;
  const w = (s?: string | null) => String(s || "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)[0] || "";
  return w(a).length >= 3 && w(a) === w(b);
}
/** the row for this brand among a style number's rows (see sameBrand); with no brand, the one row only when it's the only maker */
export function pickByBrand<T extends { brand?: string | null }>(rows: T[] | null | undefined, brand?: string | null): T | null {
  const list = rows || [];
  if (!brandKey(brand)) { const makers = new Set(list.map((r) => brandKey(r.brand))); return makers.size <= 1 ? list[0] || null : null; }
  return list.find((r) => sameBrand(r.brand, brand)) || list.find((r) => !brandKey(r.brand)) || null;
}

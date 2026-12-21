import { MADEIRA_THREADS } from "@/lib/madeiraThreads";
import { PMS_COATED } from "@/lib/pms";

/**
 * The thread colors (moved out of lib/embroidery.ts on Oct 31 so the ink color lookup, lib/inkColors.ts colorHex, can
 * color a thread by its name too: "Madeira 1981 Carmine" on a work order was a gray swatch). Data only: imports nothing
 * but the thread and PMS tables.
 */
export type Thread = { line: "Polyneon 40" | "Classic Rayon 40" | "Isacord 40" | (string & {}); code: string; name: string; hex: string; pms: string[] };
/** the lines on the maker charts (lib/madeiraThreads.ts); any other line is one the shop added itself */
export const CHART_LINES = ["Polyneon 40", "Classic Rayon 40", "Isacord 40"];

/**
 * Threads the shop stocks that aren't on a maker chart (Dec 21 2026, Amanda: Project Search's Robison-Anton 5545 Copen
 * "is not in the directory"; the Thread Wall could only add chart threads, so a cone of any other brand could never be
 * picked). Added on the Thread Wall with its brand, number, name and color (stock_threads), then known everywhere a
 * thread is: the pickers, a thread's name on an order ("Robison-Anton 5545 Copen"), its color on the work order.
 * Loaded by the shop layout (components/StockInkSeed.tsx) and the printed pages, like the stock inks.
 */
export type ShopThread = { brand: string; line: string; code: string; name: string; hex: string; pms?: string };
let extra: (Thread & { alt: string[]; brand: string })[] = [];
let extraSig = "";
/** bumps whenever the shop's own threads change, for anything that caches the thread list */
export let threadsVersion = 0;
export function addShopThreads(rows: ShopThread[]) {
  const mine = (rows || []).filter((r) => r && r.code && !CHART_LINES.includes(r.line) && /^#[0-9a-f]{6}$/i.test(r.hex || ""));
  const sig = mine.map((r) => `${r.brand}|${r.line}|${r.code}|${r.name}|${r.hex}`).sort().join(";");
  if (sig === extraSig) return;
  extraSig = sig;
  extra = mine.map((r) => ({ line: r.line || r.brand, brand: (r.brand || r.line).trim(), code: String(r.code).trim(), name: (r.name || "").trim(), hex: r.hex, pms: r.pms ? [r.pms] : [], alt: [] }));
  all = null; threadsVersion++;
}
/** the brand of a thread line: Madeira, Isacord, or the brand the shop gave a thread it added */
export const brandOfLine = (line: string) => (/isacord/i.test(line) ? "Isacord" : CHART_LINES.includes(line) ? "Madeira" : extra.find((t) => t.line === line)?.brand || line.split(/\s+/)[0] || line);
/** the brands of the shop's own threads, for reading a thread's name ("Robison-Anton 5545") */
export const shopBrands = () => [...new Set(extra.map((t) => t.brand))];
/** the threads with a color to compare (a thread with only its PMS gets the PMS's color). `alt`: the color of the
 *  PMS the maker matches it to, a second point to compare against (Madeira's chart is how the shop matches a logo's
 *  PMS to a thread; Oct 23, Nick sent Madeira's Polyneon PANTONE chart) */
let all: (Thread & { alt: string[] })[] | null = null;
/**
 * Threads whose chart screen color is plainly wrong next to their name and the maker's own PMS match (Oct 24, Nick on
 * Madeira 1766 Sailor Blue: "your little choice for the color is like a brown almost"): shown in their PMS's color.
 * Found by comparing every thread's screen color with its PMS (a big gap, ΔE over 30) and reading the name: kept where
 * the screen color is the right one (Parchment, Linen and Garden Rose are light; three Madeira blues are just a shade
 * off their PMS).
 */
const USE_PMS = new Set([
  "Polyneon 40:1766",
  ...["0232", "0442", "0630", "0704", "0932", "1102", "1220", "1305", "1342", "1346", "1366", "1703", "1902", "1913", "1950", "2600", "3102", "3323", "3355", "3510", "3541", "3543", "3611", "3622", "4425", "4442", "5210", "5833", "6011"].map((c) => `Isacord 40:${c}`),
]);
export function threads(): (Thread & { alt: string[] })[] {
  if (all) return all;
  all = [...(MADEIRA_THREADS as Thread[]).map((t) => ({ ...t, hex: (USE_PMS.has(`${t.line}:${t.code}`) ? pmsHex(t.pms[0] || "") : "") || t.hex || pmsHex(t.pms[0] || "") || "", alt: t.pms.slice(0, 2).map(pmsHex).filter(Boolean) })).filter((t) => /^#[0-9a-f]{6}$/i.test(t.hex)), ...extra];
  return all;
}
export const pmsHex = (p: string) => {
  if (!p) return "";
  const norm = (s: string) => s.replace(/^(pms|pantone)\s*/i, "").replace(/^process\s+/i, "").replace(/\s+[cu]$/i, "").trim().toLowerCase();
  const want = norm(p);
  const k = Object.keys(PMS_COATED).find((n) => norm(n) === want);
  return k ? PMS_COATED[k] : "";
};


/** the thread an order names ("Madeira 1843 Purple", "Madeira Rayon 1147", "Isacord 0015 White") */
export function threadByName(s: string): Thread | null {
  const txt = (s || "").trim();
  const m = /^(madeira|isacord)\s+(rayon\s+)?(\d{3,4})/i.exec(txt);
  if (!m) {
    // a shop-added thread: its brand, then its number ("Robison-Anton 5545 Copen")
    const low = txt.toLowerCase();
    return extra.find((t) => low.startsWith(t.brand.toLowerCase() + " " + t.code.toLowerCase()) && !/[0-9a-z]/i.test(low.charAt(t.brand.length + 1 + t.code.length))) || null;
  }
  const line = /isacord/i.test(m[1]) ? "Isacord 40" : m[2] ? "Classic Rayon 40" : "Polyneon 40";
  return threads().find((t) => t.line === line && t.code === m[3]) || null;
}

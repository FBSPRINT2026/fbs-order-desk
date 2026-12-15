"use client";
/**
 * Zebra Browser Print (Nick, Dec 8 2026: "is there a free way to do this?"; installed on the receiving computer): Zebra's
 * free program on a computer that lets the portal send Zebra code straight to that computer's Zebra, no print window. It
 * answers on the computer itself (127.0.0.1); the first time, it asks there whether to allow portal.fbsprint.com. A
 * computer without it keeps the print window. Its default printer is the one labels go to.
 */
export type ZbpDevice = { name: string; uid: string; connection: string; deviceType: string; provider: string; manufacturer: string; version?: number };
// Browser Print answers as "localhost" (its certificate is made out to that name; the receiving computer, Dec 8 2026,
// never answered at 127.0.0.1). Each address is tried in turn and the one that answers is kept.
const BASES = ["https://localhost:9101", "http://localhost:9100", "https://127.0.0.1:9101", "http://127.0.0.1:9100"];
let good = "";
const base = () => good || BASES[0];
const timed = (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };

let cached: { at: number; dev: ZbpDevice } | null = null;
/** what the last look found: "none" = Browser Print didn't answer; "noprinter" = it answered with no default printer */
export let zbpState: "unknown" | "ok" | "none" | "noprinter" = "unknown";
/** this computer's Zebra through Browser Print, or null when the program isn't there. A printer found is kept a minute;
 *  a miss is never kept, so the next print looks again (Chrome may be waiting on "allow this site to reach apps on this
 *  device", the first time). */
export async function zbpPrinter(): Promise<ZbpDevice | null> {
  if (cached && Date.now() - cached.at < 60_000) return cached.dev;
  zbpState = "none";
  // every address is asked at once (Nick, Dec 15 2026: the shipping computer, which has no Browser Print, never printed a
  // box label: each label waited on four addresses in turn, up to 6 seconds each, while Chrome held them for its "apps on
  // this device" question). A computer that has had Browser Print waits for it as long as before (8s, the first-time
  // question); one that never has gets 2 seconds, then the print window.
  const ms = seenHere() ? 8000 : 2000;
  const ask = async (b: string): Promise<{ b: string; d: ZbpDevice | null }> => {
    const r = await fetch(b + "/default?type=printer", { signal: timed(ms) });
    if (!r.ok) throw new Error(String(r.status));
    const t = (await r.text()).trim();
    return { b, d: t ? (JSON.parse(t) as ZbpDevice) : null };
  };
  const order = good ? [good, ...BASES.filter((x) => x !== good)] : BASES;
  const hit = await Promise.any(order.map(ask)).catch(() => null);
  if (!hit) return null;
  good = hit.b;
  if (hit.d?.uid) { cached = { at: Date.now(), dev: hit.d }; zbpState = "ok"; markSeen(); return hit.d; }
  zbpState = "noprinter"; return null;
}
const SEEN = "fbs:zbpSeen";
function seenHere() { try { return localStorage.getItem(SEEN) === "1"; } catch { return false; } }
function markSeen() { try { localStorage.setItem(SEEN, "1"); } catch { /* private window */ } }

/** send Zebra code to the printer; throws with a reason when it doesn't take it */
export async function zbpWrite(dev: ZbpDevice, zpl: string): Promise<void> {
  // a plain-text body, so the browser sends it without asking first (Browser Print's own library does the same)
  const r = await fetch(base() + "/write", { method: "POST", body: JSON.stringify({ device: dev, data: zpl }), signal: timed(15000) });
  if (!r.ok) throw new Error((await r.text().catch(() => "")) || `The Zebra didn't take it (${r.status}).`);
  cached = { at: Date.now(), dev };
}

/**
 * Nudge: where this computer's Zebra puts the label, moved by hand (Nick, Dec 8 2026: "is there any way to adjust it…
 * it's way off-center"). In printer dots (203 a inch), right and down; kept in this computer's browser, since it's this
 * printer's. Sent with every label as ^LS / ^LT, so nothing on the printer itself changes.
 */
export type Nudge = { x: number; y: number };
const NK = "fbs:zbpNudge";
export function zbpNudge(): Nudge { try { const v = JSON.parse(localStorage.getItem(NK) || "{}"); return { x: +v.x || 0, y: +v.y || 0 }; } catch { return { x: 0, y: 0 }; } }
export function setZbpNudge(n: Nudge) { try { localStorage.setItem(NK, JSON.stringify(n)); } catch { /* private window */ } }
/** a label's Zebra code with this computer's nudge in it */
export function nudged(zpl: string, n = zbpNudge()): string {
  const x = Math.max(-120, Math.min(120, Math.round(n.x))), y = Math.max(-120, Math.min(120, Math.round(n.y)));
  return zpl.replace(/\^XA/g, `^XA^LS${-x}^LT${y}`);
}

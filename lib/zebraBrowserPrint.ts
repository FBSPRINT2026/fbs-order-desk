"use client";
/**
 * Zebra Browser Print (Nick, Dec 8 2026: "is there a free way to do this?"; installed on the receiving computer): Zebra's
 * free program on a computer that lets the portal send Zebra code straight to that computer's Zebra, no print window. It
 * answers on the computer itself (127.0.0.1); the first time, it asks there whether to allow portal.fbsprint.com. A
 * computer without it keeps the print window. Its default printer is the one labels go to.
 */
export type ZbpDevice = { name: string; uid: string; connection: string; deviceType: string; provider: string; manufacturer: string; version?: number };
const base = () => (location.protocol === "https:" ? "https://127.0.0.1:9101" : "http://127.0.0.1:9100");
const timed = (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };

let cached: { at: number; dev: ZbpDevice | null } | null = null;
/** this computer's Zebra through Browser Print, or null when the program isn't there (asked once a minute at most) */
export async function zbpPrinter(): Promise<ZbpDevice | null> {
  if (cached && Date.now() - cached.at < 60_000) return cached.dev;
  let dev: ZbpDevice | null = null;
  try {
    const r = await fetch(base() + "/default?type=printer", { signal: timed(1500) });
    const t = r.ok ? (await r.text()).trim() : "";
    if (t) { const d = JSON.parse(t) as ZbpDevice; if (d?.uid) dev = d; }
  } catch { dev = null; }
  cached = { at: Date.now(), dev };
  return dev;
}

/** send Zebra code to the printer; throws with a reason when it doesn't take it */
export async function zbpWrite(dev: ZbpDevice, zpl: string): Promise<void> {
  // a plain-text body, so the browser sends it without asking first (Browser Print's own library does the same)
  const r = await fetch(base() + "/write", { method: "POST", body: JSON.stringify({ device: dev, data: zpl }), signal: timed(15000) });
  if (!r.ok) throw new Error((await r.text().catch(() => "")) || `The Zebra didn't take it (${r.status}).`);
  cached = { at: Date.now(), dev };
}

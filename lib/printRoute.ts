"use client";
/** which PrintNode printer this computer sends each kind of print to (lib/printNode.ts); kept in this browser, since
 *  it's this computer's printers. Nothing picked = the print window, as before. */
export type PrintRoute = { labels?: number; work?: number };
const KEY = "fbs:printRoute";
export function printRoute(): PrintRoute { try { return JSON.parse(localStorage.getItem(KEY) || "{}") as PrintRoute; } catch { return {}; } }
export function setPrintRoute(r: PrintRoute) { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* private window */ } }
export type PnPrinter = { id: number; name: string; computer: string; online: boolean };
export async function pnList(): Promise<{ on: boolean; printers: PnPrinter[]; error?: string }> {
  const r = await fetch("/api/print", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "pnList" }) }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  return { on: !!j.on, printers: j.printers || [], error: j.error };
}

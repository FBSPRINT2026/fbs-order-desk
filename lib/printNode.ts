import "server-only";

/**
 * PrintNode (Nick, Dec 8 2026: "let's turn it on for the receiving machine"): a small program on a shop computer lists
 * that computer's printers with PrintNode, and the portal sends a print straight to one, with no print window. The key
 * is PRINTNODE_API_KEY in Vercel (Nick adds it). Each computer picks, in its own browser, which printer gets its labels
 * and which its work orders (lib/printRoute.ts); with nothing picked it prints through the print window as before.
 */
const key = () => process.env.PRINTNODE_API_KEY?.trim() || "";
export const printNodeOn = () => !!key();
const auth = () => ({ Authorization: `Basic ${Buffer.from(key() + ":").toString("base64")}` });

export type PnPrinter = { id: number; name: string; computer: string; online: boolean };
export async function pnPrinters(): Promise<PnPrinter[]> {
  if (!key()) return [];
  const r = await fetch("https://api.printnode.com/printers", { headers: auth(), cache: "no-store" });
  if (!r.ok) throw new Error(`PrintNode said ${r.status}: check the key.`);
  type P = { id: number; name: string; description?: string; state?: string; computer?: { name?: string; state?: string } };
  return ((await r.json()) as P[]).map((p) => ({ id: p.id, name: p.description || p.name, computer: p.computer?.name || "", online: p.computer?.state === "connected" && p.state !== "offline" }));
}

/** one print job: Zebra code (raw) or a PDF, as many copies as asked */
export async function pnPrint(printerId: number, job: { title: string; zpl?: string; pdf?: Uint8Array; copies?: number }): Promise<{ ok: boolean; error?: string }> {
  if (!key()) return { ok: false, error: "PrintNode isn't set up (no key in Vercel)." };
  const body = job.zpl != null
    ? { contentType: "raw_base64", content: Buffer.from(job.zpl, "utf8").toString("base64") }
    : { contentType: "pdf_base64", content: Buffer.from(job.pdf || new Uint8Array()).toString("base64") };
  const r = await fetch("https://api.printnode.com/printjobs", { method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
    body: JSON.stringify({ printerId, title: job.title.slice(0, 120), source: "FBS Portal", qty: Math.max(1, Math.min(99, job.copies || 1)), ...body }) }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
  return r.ok ? { ok: true } : { ok: false, error: `PrintNode didn't take it (${r.status}): ${(await r.text()).slice(0, 160)}` };
}

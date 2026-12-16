import "server-only";
import { createHmac, timingSafeEqual } from "crypto";

/**
 * An old (Printavo) invoice's own link, opened with no sign-in (Nick, Dec 16 2026: Dawn Dooley at Aubrey ISD has no
 * portal login; "you can't just make it a PDF?"): /b/<token> shows the invoice to view, print or save as a PDF, and pays
 * it by card or bank like a new invoice's emailed link. The token is the invoice's id signed with a server secret, so it
 * can't be guessed or changed to open another one.
 */
const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.CRON_SECRET || "";
const sign = (id: string) => createHmac("sha256", secret()).update(`old-bill:${id}`).digest("base64url").slice(0, 24);
export const oldBillToken = (archivedId: string) => `${archivedId}.${sign(archivedId)}`;
/** the archived invoice's id, when the token is ours */
export function oldBillOpen(token: string): string | null {
  const m = /^([0-9a-f-]{36})\.([\w-]{24})$/.exec(token || "");
  if (!m || !secret()) return null;
  const a = Buffer.from(sign(m[1])), b = Buffer.from(m[2]);
  return a.length === b.length && timingSafeEqual(a, b) ? m[1] : null;
}
/** the pay window's key for it (app/portal/pay-actions.ts guestOrder) */
export const OLD_PROOF = "old:";

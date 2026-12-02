/**
 * Our stamped copy of a customer's mockup ("CUSTOMER SUPPLIED MOCKUP" across it, lib/mockupStamp.ts) is for looking at,
 * never for printing (Nick, Dec 2 2026, #50168: the Elf shirt logo was made from the stamped copy and the DTFs came
 * back with CUSTOMER SUPPLIED printed across them). Every stamped copy carries a mark inside the file, and its name says
 * so; anything that turns a file into print art (a logo, a logo's new art, a gang sheet) checks here first.
 */
export const STAMP_MARK = "FBS:customer-mockup-stamp";
export const STAMPED_REFUSAL = "That's our stamped copy of the customer's mockup (it says CUSTOMER SUPPLIED MOCKUP across it), so it can't be print art. Use their original file: it's on the order's files as \"Original: …\", or in the email or portal message they sent.";

/** a JPEG with the stamp's mark written into it (a comment segment right after the start), so it's known wherever it goes */
export function markJpeg(b: Uint8Array): Uint8Array {
  if (b[0] !== 0xff || b[1] !== 0xd8) return b;
  const txt = new TextEncoder().encode(STAMP_MARK), len = txt.length + 2;
  const out = new Uint8Array(b.length + 4 + txt.length);
  out.set([0xff, 0xd8, 0xff, 0xfe, len >> 8, len & 0xff], 0); out.set(txt, 6); out.set(b.subarray(2), 6 + txt.length);
  return out;
}
/** its name says it's a stamped copy (the stamped file's own name, or a logo named after it) */
export const looksStamped = (name: string | null | undefined) => /customer supplied mockup/i.test(name || "") || /(^|\/)custmockup-[\w-]+\.jpe?g$/i.test(name || "");
/** a file that's a stamped copy: by its name, or the mark inside it (a renamed copy) */
export async function isStampedFile(f: Blob, name = (f as File).name || ""): Promise<boolean> {
  if (looksStamped(name)) return true;
  try { const head = new Uint8Array(await f.slice(0, 256).arrayBuffer()); return new TextDecoder("latin1").decode(head).includes(STAMP_MARK); } catch { return false; }
}

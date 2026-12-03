"use client";
/**
 * Was "Prints on: … ▾" (the print relay's computers). Labels now go to each computer's own print window, where its
 * printers are picked (lib/labelPrint.ts; Nick, Dec 3 2026: "get rid of this printer relay thing"), so there's nothing
 * to pick here. Kept so nothing that still names it breaks.
 */
export default function LabelPrinterPick(_: { className?: string }) { return null; }

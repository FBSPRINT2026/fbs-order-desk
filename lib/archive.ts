import { ourStatusFor } from "@/lib/printavoOld";
/**
 * An archived Printavo order, stored exactly as Printavo had it (archived_orders.data).
 * Shared by the importer (server) and the read-only archived order page.
 */
export type PvFile = { id: string; full: string; thumb: string; mime: string; name?: string };
export type PvAddress = { companyName?: string | null; customerName?: string | null; address1?: string | null; address2?: string | null; city?: string | null; state?: string | null; zipCode?: string | null; country?: string | null } | null;
export type PvLine = {
  id: string; position: number; category: string; itemNumber: string; color: string; description: string;
  brand: string; sizes: Record<string, number>; items: number; price: number; markup: number | null; taxed: boolean; status: string;
  personalizations: { name: string; value: string }[]; mockups: PvFile[];
};
export type PvImprint = { id: string; typeOfWork: string; details: string; column: string; mockups: PvFile[] };
export type PvGroup = { id: string; position: number; columns: { category: boolean; color: boolean; itemNumber: boolean; markup: boolean; sizes: string[] } | null; lines: PvLine[]; imprints: PvImprint[] };
export type PvFee = { id: string; description: string; quantity: number | null; unitPrice: number | null; pct: boolean; amount: number; taxable: boolean };
export type PvTransaction = { id: string; kind: "Payment" | "Refund" | "Void" | "Return" | "PaymentDispute" | string; amount: number; category: string; description: string; date: string; source: string; processing: boolean; status?: string };
export type PvTask = { id: string; name: string; completed: boolean; completedAt: string | null; dueAt: string | null; assignee: string };
export type PvApproval = { id: string; name: string; status: string; requester: string; response: { name: string; email: string; reason: string; at: string } | null; at: string; retractor?: string; updatedAt?: string };
export type PvExpense = { id: string; name: string; amount: number; at: string };
export type PvAttachment = { name: string; url: string };
export type PvMessage = {
  id: string; kind: "email" | "text"; incoming: boolean; from: string; to: string; cc: string; subject: string; text: string; at: string;
  /** who sent it (a staff member or the customer's contact), delivery status (e.g. OPENED), bcc, attached files */
  sender?: string; status?: string; bcc?: string; attachments?: PvAttachment[];
};
export type PvOrder = {
  v: 1; kind: "invoice" | "quote"; id: string; visualId: string; nickname: string;
  status: { name: string; color: string };
  createdAt: string; startAt: string | null; dueAt: string | null; customerDueAt: string | null; paymentDueAt: string | null; invoiceAt: string | null;
  customer: { id: string; companyName: string }; contact: { fullName: string; email: string; phone: string };
  owner: string; deliveryMethod: string; paymentTerm: string; poNumber: string; tags: string[]; merch: boolean;
  billingAddress: PvAddress; shippingAddress: PvAddress;
  customerNote: string; productionNote: string;
  subtotal: number; discount: number; discountAmount: number; discountAsPercentage: boolean; salesTax: number; salesTaxAmount: number;
  total: number; totalUntaxed: number; amountPaid: number; amountOutstanding: number; paidInFull: boolean; totalQuantity: number;
  groups: PvGroup[]; fees: PvFee[]; transactions: PvTransaction[]; files: PvFile[]; tasks: PvTask[]; approvals: PvApproval[]; expenses: PvExpense[]; messages: PvMessage[];
  urls: { url: string; publicUrl: string; publicPdf: string; workorderUrl: string; packingSlipUrl: string };
  /** anything that couldn't be read (the rest still imported) */
  warnings?: string[];
};

export type ArchivedRow = {
  id: string; printavo_id: string; kind: "invoice" | "quote"; visual_id: string; customer_id: string; nickname: string;
  status_name: string; status_color: string; order_date: string | null; due_date: string | null;
  total: number; paid: number; balance: number; qty: number; po_number: string;
  data: PvOrder; files: Record<string, string>; files_total: number; files_copied: number; imported_at: string;
};

/** Printavo's size codes, in Printavo's order. */
export const PV_SIZES = ["size_6m", "size_12m", "size_18m", "size_24m", "size_2t", "size_3t", "size_4t", "size_5t", "size_yxs", "size_ys", "size_ym", "size_yl", "size_yxl", "size_xs", "size_s", "size_m", "size_l", "size_xl", "size_2xl", "size_3xl", "size_4xl", "size_5xl", "size_6xl", "size_other"];
export const sizeLabel = (code: string) => { const s = code.replace(/^size_/, ""); return s === "other" ? "Other" : s.toUpperCase(); };
export const sizeOrder = (a: string, b: string) => { const i = PV_SIZES.indexOf(a), j = PV_SIZES.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); };

/** Every file on an order (mockups, imprint mockups, production files), full size and thumbnail. */
export function orderFiles(o: PvOrder): PvFile[] {
  return [
    ...o.groups.flatMap((g) => [...g.imprints.flatMap((i) => i.mockups), ...g.lines.flatMap((l) => l.mockups)]),
    ...o.files,
  ];
}
/** The URLs worth copying into our storage (full files and their thumbnails, and files attached to messages). */
/**
 * A Printavo file's state in archived_orders.files: our copy's path ("printavo/<order>/…"), or why there isn't one:
 *   "failed" the download didn't work, "too-big" over the size we take, "from-original" a preview Filestack drew from a
 *   file we did copy (Oct 30, Nick's "20 files that didn't download" were all 100px previews of saved files: nothing is
 *   missing, and the preview is drawn from the original).
 * Every reader goes through these two, so a new state can't be mistaken for a path.
 */
export const storedPath = (p?: string | null): string => (p && p.startsWith("printavo/") ? p : "");
/** nothing left to copy for this file: we have it, or we have the original it was made from */
export const fileDone = (p?: string | null) => !!storedPath(p) || p === "from-original";

export function fileUrls(o: PvOrder): string[] {
  return [...new Set([...orderFiles(o).flatMap((f) => [f.full, f.thumb]), ...o.messages.flatMap((m) => (m.attachments || []).map((a) => a.url))]
    .filter((u): u is string => !!u && /^https?:\/\//.test(u)))];
}

export const addressLines = (a: PvAddress) => !a ? [] : [a.companyName, a.customerName, a.address1, a.address2, [[a.city, a.state].filter(Boolean).join(", "), a.zipCode].filter(Boolean).join(" "), a.country && !/^(us|usa|united states)$/i.test(a.country) ? a.country : ""].map((x) => (x || "").trim()).filter(Boolean);

/** Printavo stores notes as HTML ("<div>1/0 Screen Print<br>Customer shipping in shirts</div>"); show them as the plain lines Printavo showed. */
export function plain(s?: string | null): string {
  if (!s) return "";
  if (!/[<&]/.test(s)) return s;
  return s
    .replace(/\r/g, "")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "\n• ")
    .replace(/<\s*\/\s*(div|p|li|h[1-6]|tr|ul|ol|blockquote)\s*>/gi, "\n")
    .replace(/<\s*(div|p|h[1-6]|tr|ul|ol|blockquote)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** What a customer may see of an archived order: no production notes, internal tasks, expenses, shop emails or owner. */
export function forCustomer(o: PvOrder): PvOrder {
  return { ...o, groups: o.groups.map((g) => ({ ...g, lines: g.lines.map((l) => ({ ...l, status: "" })) })), productionNote: "", tasks: [], expenses: [], files: [],
    // the emails and texts sent to or from them stay (without the internal relay address, bcc or delivery tracking)
    messages: o.messages.map((m) => ({ ...m, from: m.incoming ? m.from : "", bcc: "", status: "" })), owner: "", tags: [], warnings: undefined,
    urls: { url: "", publicUrl: "", publicPdf: "", workorderUrl: "", packingSlipUrl: "" },
    transactions: o.transactions };
}

/**
 * An old Printavo invoice as it stands now: Printavo's copy plus every payment made here since (Dec 18 2026, Amanda:
 * Nine18 paid #32370 and 17 more in the portal on Dec 16, and the invoice still showed $425.00 outstanding, because the
 * page drew Printavo's snapshot). Paid and balance are the row's (kept by the database from our payments); our payments
 * join Printavo's in the Payments list. Every page that shows an old invoice goes through this.
 */
export type OurOldPayment = { id: string; amount: number | string; method?: string | null; paid_on?: string | null; created_at?: string | null; note?: string | null; processor_id?: string | null };
export function withOurPayments(o: PvOrder, row: { paid?: number | string | null; balance?: number | string | null }, pays: OurOldPayment[] = []): PvOrder {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const bal = row.balance == null ? o.amountOutstanding : r2(+row.balance || 0);
  const paid = row.paid == null ? o.amountPaid : r2(+row.paid || 0);
  const ours: PvTransaction[] = pays.filter((p) => r2(+p.amount || 0) !== 0 && !/^printavo:/.test(p.processor_id || "")).map((p) => {
    const a = r2(+p.amount || 0), pid = p.processor_id || "";
    return { id: `fbs-${p.id}`, kind: a > 0 ? "Payment" : /^achoff:/.test(pid) ? "Card fee taken off" : /^credit:/.test(pid) ? "Credit moved" : "Refund", amount: a,
      category: String(p.method || ""), description: String(p.note || "").split(" · ")[0], date: String(p.paid_on || p.created_at || ""), source: "FBS", processing: false };
  });
  return { ...o, amountPaid: paid, amountOutstanding: bal, paidInFull: bal <= 0.004, transactions: [...o.transactions, ...ours] };
}

/** The summary columns lists need (not the whole record). */
export const ARCHIVE_LIST_COLS = "id, kind, visual_id, customer_id, nickname, status_name, status_color, order_date, due_date, total, paid, balance, qty";
export type ArchiveSummary = Pick<ArchivedRow, "id" | "kind" | "visual_id" | "customer_id" | "nickname" | "status_name" | "status_color" | "order_date" | "due_date" | "total" | "paid" | "balance" | "qty"> & {
  /** searchable text (select `search:search_text` for customers, `search:search_staff` for the shop) */ search?: string | null };

export const METHOD_NAMES: Record<string, string> = { BANK_TRANSFER: "Bank transfer", CASH: "Cash", CHECK: "Check", CREDIT_CARD: "Credit card", ECHECK: "eCheck", OTHER: "Other" };
/** An archived order as a row in the customer's order lists (same shape as new orders, marked archived). */
export function archiveAsOrder(r: ArchiveSummary, href: string) {
  // finished in the old system: a job completed, picked up or delivered, or a closed quote (Nov 16, Nick: the portal's
  // Completed tab only had jobs finished here, never the ones finished in Printavo)
  const done = r.kind === "invoice" ? ourStatusFor(r.status_name || "", "invoice") === "completed" : /closed/i.test(r.status_name || "");
  return { done, id: r.id, number: +r.visual_id || 0, nickname: r.nickname || "", status: "archived", type: r.kind, total: +r.total || 0, paid: +r.paid || 0, balance: +r.balance || 0,
    due_date: r.due_date, created_at: r.order_date || "", qty: r.qty || 0, pay_due: null, archived: true, href, statusLabel: r.status_name, statusColor: r.status_color, search: r.search || "" };
}
/**
 * An archived order's payments as rows in the payment history. Every one counts, "processing" ones included (Nov 18,
 * Nick: Tiger Blue's eight eChecks of Nov 10, $3,649.53, were missing from his portal): Printavo marked an eCheck
 * processing until it cleared, and Printavo's last word was Nov 13, so a payment caught mid-clearing stays "processing"
 * here forever. Printavo had already counted it in the job's paid amount, and QuickBooks has it; one that bounced comes
 * as its own Return or Void.
 */
export function archivePayments(r: ArchiveSummary & { transactions?: PvTransaction[] | null }, href: string) {
  return (r.transactions || []).filter((t) => t.kind === "Payment").map((t) => ({
    id: `pv-${t.id}`, order_id: r.id, number: +r.visual_id || 0, amount: +t.amount || 0, method: METHOD_NAMES[t.category] || t.category || "", paid_on: t.date || null, created_at: t.date || "", href, nickname: r.nickname || "", archived: true }));
}

/** the Printavo (filepicker) file handle in a file's address, to look up its original name (printavo_file_names) */
export const pvHandle = (u?: string | null) => (String(u || "").match(/filepicker\.io\/([A-Za-z0-9]{15,})(?:[?+]|$)/g) || []).map((m) => m.replace(/^filepicker\.io\/|[?+]$/g, "")).pop() || "";
/** a file that's a label or barcode sheet, not art, by its original name (Nov 3: "T11A_0521_1up.pdf" was a barcode sheet) */
export const notArtName = (n: string) => /barcode|label|upc|sku|1[\s_-]?up\b|packing|slip|invoice|hang ?tag|sticker sheet/i.test(n);
/** every Printavo file handle on an old order's mockups, to look their names up in one go */
export function archiveMockHandles(r: { data: { groups?: { imprints?: { mockups?: { full?: string | null; thumb?: string | null }[] | null }[] | null; lines?: { mockups?: { full?: string | null; thumb?: string | null }[] | null }[] | null }[] | null } | null }): string[] {
  return (r.data?.groups || []).flatMap((g) => [...(g.imprints || []).flatMap((im) => im.mockups || []), ...(g.lines || []).flatMap((l) => l.mockups || [])]).map((x) => pvHandle(x.full) || pvHandle(x.thumb)).filter(Boolean);
}

/**
 * An old (Printavo) order's picture: the stored path of its best mockup (Nov 3, Nick: "a lot of the orders aren't
 * painting"). Picture mockups first; then a PDF or Illustrator mockup's rendered picture (Printavo's "output=format:png"
 * render of it, kept with the order's files), which is how most of our mockups were uploaded. Never a barcode or label,
 * and never Printavo's generic document icon. One rule for every place that shows an old order's picture.
 */
type MockFile = { thumb?: string | null; full?: string | null; mime?: string | null; name?: string | null };
export function archivePicPath(r: { files: Record<string, string> | null; data: { groups?: { imprints?: { mockups?: MockFile[] | null }[] | null; lines?: { mockups?: MockFile[] | null }[] | null }[] | null } | null },
  /** original file names by handle (printavo_file_names), so a barcode sheet uploaded as a "mockup" is passed over */ names: Record<string, string> = {}): string {
  const nameOf = (x: MockFile) => x.name || names[pvHandle(x.full)] || names[pvHandle(x.thumb)] || "";
  const all = (r.data?.groups || []).flatMap((g) => [...(g.imprints || []).flatMap((im) => im.mockups || []), ...(g.lines || []).flatMap((l) => l.mockups || [])])
    .filter((x) => !notArtName(nameOf(x)))
    // a file named as a mockup, proof or setup goes first
    .sort((a, b) => Number(!/mock|proof|setup|art/i.test(nameOf(a))) - Number(!/mock|proof|setup|art/i.test(nameOf(b))));
  const stored = (u?: string | null) => (u ? storedPath(r.files?.[u]) : "");
  const icon = (u?: string | null) => /ico-document|\/assets\/app\//i.test(u || "");
  for (const x of all) if (/^image\//.test(x.mime || "")) { const p = stored(x.thumb) || stored(x.full); if (p) return p; }
  for (const x of all) if (x.thumb && !icon(x.thumb) && /output=format:(png|jpe?g)/i.test(x.thumb)) { const p = stored(x.thumb); if (p) return p; }
  // nothing on its lines: any picture from the job (Nov 3, Nick: "just grab something from the job if you can't find it
  // on the line… just don't use barcodes"): a stored picture or a rendered PDF, not an icon, barcode, label or packing slip
  const pics = Object.entries(r.files || {}).filter(([src, path]) => storedPath(path) && !icon(src) && !/barcode|label|packing|slip|invoice|shipping/i.test(`${src} ${path}`) && !notArtName(names[pvHandle(src)] || "")
    && (/\.(png|jpe?g|webp|gif)$/i.test(path) || /output=format:(png|jpe?g)/i.test(src)));
  // full pictures before the small renders
  pics.sort((a, b) => Number(/resize=width:100/.test(a[0])) - Number(/resize=width:100/.test(b[0])));
  return pics[0]?.[1] || "";
}

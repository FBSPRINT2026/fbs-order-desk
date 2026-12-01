import type { ShipAddress, ShipSettings } from "@/lib/pricing";

/** Shipping center: boxes, addresses and what we charge. Shared by the shop screens and the server. */

export type Box = { /** a label the customer sent (BillTo supplied): its file in storage (proofs bucket) */ file?: { path: string; name: string; /** its page in a PDF of several labels (from 1) */ page?: number }; n: number; length: number | ""; width: number | ""; height: number | ""; weight: number | ""; tracking?: string; label_url?: string; /** the label for the Zebra, and its EasyPost shipment (Reprint labels) */ zpl_url?: string; ep_id?: string };
/** who pays: FBS, the third party's UPS / FedEx account, or labels the customer sends (a reseller's own, uploaded; Nick,
 *  Dec 1 2026: "customer supplied labels… upload… 3 labels for Illusive") */
export type BillTo = "fbs" | "ups" | "fedex" | "supplied";
export type Rate = { id?: string; carrier: string; service: string; cost: number; price: number; days: number | null; deliveryDate?: string | null };
export type Shipment = {
  id: string; order_id: string | null; archived_order_id: string | null; customer_id: string | null;
  status: "draft" | "labeled" | "shipped" | "void";
  ship_to: ShipAddress; bill_to: BillTo; bill_account: string; bill_zip: string; /** the customer's own carrier account it shipped on (EasyPost id); empty = FBS's */ ship_on?: string; carrier: string; service: string;
  boxes: Box[]; rates: Rate[] | null; cost: number | null; price: number | null; note: string;
  /** blind ship: the name the label ships from (our address, the customer's name); empty = ours */ from_name?: string;
  created_by: string; created_at: string; updated_at: string; shipped_at: string | null;
};

export const BILL_LABEL: Record<BillTo, string> = { fbs: "Our account (FBS)", ups: "Bill third party · UPS", fedex: "Bill third party · FedEx", supplied: "Customer supplied labels" };
/** the tracking number printed on a label (its words: "TRACKING #: 1Z 4E5 ...", "TRK# 7712 3456 7890") and its carrier, else "" */
export function trackingInText(t: string): { tracking: string; carrier: string } {
  const s = (t || "").replace(/\s+/g, " ");
  const ups = s.match(/1Z ?(?:[0-9A-Z] ?){16}/i)?.[0];
  if (ups) return { tracking: ups.replace(/ /g, "").toUpperCase(), carrier: "UPS" };
  // a number after a tracking word, spaces inside allowed (FedEx 12 / 15 / 20 / 22 digits, USPS 20 / 22)
  const near = s.match(/(?:TRACKING|TRK|TRACK)\s*(?:#|NO\.?|NUMBER)?\s*:?\s*((?:\d ?){12,22})/i)?.[1]?.replace(/ /g, "");
  const n = near && [12, 15, 20, 22].includes(near.length) ? near : s.match(/(?<!\d)(?:9\d{19,21}|\d{4} \d{4} \d{4}(?: \d{4} \d{4}(?: \d{2})?)?)(?!\d)/)?.[0]?.replace(/ /g, "") || "";
  if (!n) return { tracking: "", carrier: "" };
  return { tracking: n, carrier: /usps|postal/i.test(s) || /^9[2-5]/.test(n) ? "USPS" : /fedex/i.test(s) ? "FedEx" : /ups/i.test(s) ? "UPS" : "" };
}
/** a tracking number in a label file's name (UPS 1Z…, FedEx / USPS digits), else "" */
export const trackingInName = (name: string) => (name.match(/1Z[0-9A-Z]{16}/i)?.[0] || name.match(/(?<!\d)(\d{20,22}|\d{15}|\d{12})(?!\d)/)?.[0] || "").toUpperCase();

export const emptyAddress = (): ShipAddress => ({ name: "", company: "", street1: "", street2: "", city: "", state: "", zip: "", country: "US", phone: "", email: "" });

/** How many boxes an order needs at `perBox` pieces a box (at least one). */
export const estimateBoxes = (pieces: number, perBox: number) => Math.max(1, Math.ceil((+pieces || 0) / Math.max(1, +perBox || 72)));

export const newBoxes = (count: number, size?: { length: number; width: number; height: number }): Box[] =>
  Array.from({ length: count }, (_, i) => ({ n: i + 1, length: size?.length ?? "", width: size?.width ?? "", height: size?.height ?? "", weight: "" }));

/** A box is ready to rate when it has all three sides and a weight. */
export const boxReady = (b: Box) => [b.length, b.width, b.height, b.weight].every((x) => typeof x === "number" && x > 0);

/**
 * Best-effort split of a typed address ("Shag Carpet\n3184 Quebec Street\nDallas, TX 75204") into fields.
 * Staff check and correct it in the ship window; the carrier validates it before labels are made.
 */
/**
 * A typed ship-to ("Armstrong Relocation Chattanooga / ATTN Stacy / 6059 Relocation Way / Ooltewah, TN 37363") as an
 * address. The name and company come from the text's own lines (an "ATTN" / "Attn:" / "Attention" / "c/o" line is the
 * person); the customer's own name and company are only the fallback when the text names nobody, so a reseller's order
 * shipped to their end client never goes out addressed to the reseller (Nick, Nov 13, #50036: Nine18 · Mike Howard on
 * Armstrong's address).
 */
export function addressFromText(text: string, name = "", company = ""): ShipAddress {
  const a = emptyAddress();
  const tidy = (l: string) => l.trim().replace(/[,;\s]+$/, "").trim();
  let lines = (text || "").split(/\n|;/).map(tidy).filter(Boolean);
  // one line with commas: "ALL MY SONS TUCSON, 5131 E CANADA STREET, TUCSON, AZ 85706, ATTN OPERATIONS MGR"
  if (lines.length === 1 && lines[0].includes(",")) lines = lines[0].split(",").map(tidy).filter(Boolean);
  const attnRe = /^(attn|attention|c\/o|care of)\b[:.\s-]*/i;
  lines = lines
    // "MEI ATTN: Kristopher Gibson": the company, then the person
    .flatMap((l) => { const m = l.match(/^(.+?)\s+((?:attn|attention|c\/o)\b.*)$/i); return m && !attnRe.test(l) ? [tidy(m[1]), m[2].trim()] : [l]; })
    // "5900 Blackwelder Street, Culver City, CA 90232": the street, then the city line
    .flatMap((l) => { const m = l.match(/^(.*\d.*?),\s*([^,]+,?\s*[A-Za-z]{2}[\s,]+\d{5}(?:-\d{4})?)$/); return m ? [tidy(m[1]), m[2].trim()] : [l]; });
  // "TUCSON" then "AZ 85706" (split on commas): one city line
  lines = lines.reduce<string[]>((acc, l) => { if (/^[A-Za-z]{2}\s+\d{5}(-\d{4})?$/.test(l) && acc.length) acc[acc.length - 1] += `, ${l}`; else acc.push(l); return acc; }, []);
  const cszAt = lines.findIndex((l) => /\b[A-Z]{2}\b[\s,]*\d{5}(-\d{4})?\s*$/i.test(l));
  const same = (x: string, y: string) => !!x && !!y && x.toLowerCase().replace(/[^a-z0-9]/g, "") === y.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (cszAt >= 0) {
    const m = lines[cszAt].match(/^(.*?)[\s,]+([A-Za-z]{2})[\s,]+(\d{5}(?:-\d{4})?)\s*$/);
    if (m) { a.city = m[1].replace(/,$/, "").trim(); a.state = m[2].toUpperCase(); a.zip = m[3]; }
    const attn = lines.find((l, i) => i !== cszAt && attnRe.test(l));
    const head = lines.slice(0, cszAt).filter((l) => l !== attn);
    const street = head.filter((l) => /\d/.test(l) || /\b(suite|ste|unit|po box|#)\b/i.test(l));
    const other = head.filter((l) => !street.includes(l));
    a.street1 = street[0] || ""; a.street2 = street.slice(1).join(", ");
    // the person: an ATTN line, else a line that's the customer's own contact or a role ("OPS MANAGER")
    const role = (l: string) => /\b(mgr|manager|operations|ops|receiving|dept|department|front desk)\b/i.test(l) && !/\b(inc|llc|co|corp|company)\b/i.test(l);
    const person = attn ? attn.replace(attnRe, "").trim() : other.find((l) => same(l, name)) || (other.length > 1 ? other.find(role) : "") || "";
    const firm = other.find((l) => l !== person && !same(l, name) && !(attn ? false : l === person)) || "";
    if (person || firm) {
      a.name = person || (same(firm, company) ? name : "");
      a.company = firm || (same(person, name) ? company : "");
    } else { a.name = name; a.company = company; }
  } else {
    a.name = name; a.company = company;
    a.street1 = lines[0] || ""; a.street2 = lines.slice(1).join(", ");
  }
  return splitSuite(a);
}

/**
 * A suite written on the street line goes in Suite / unit (Nick, Nov 19 2026, #50026: "600 Railhead Rd Suite 220"… "the
 * suite has to go into the suite section"): "Suite 220", "Ste. 3", "Unit B", "#4", "Bldg 2", "Floor 3", "Apt 5" at the end
 * of the street (only with a number or a single letter after it, so "Floral Ave" and "Apt Way" stay streets). Used by every
 * address read from text and by the ship window for a shipment saved before this.
 */
export function splitSuite(a: ShipAddress): ShipAddress {
  const KW = "(?:suite|ste|unit|apt|bldg|building|floor|fl|room|rm)";
  const s1 = (a.street1 || "").trim(), s2 = (a.street2 || "").trim();
  // already split in the wrong place: "2120 Servomation Road, Bldg" + "#2" (Nick, Nov 19 2026) → the word goes with its number
  const tail = s1.match(new RegExp(`^(.*[a-z].*?)[,\\s]+(${KW}\\b\\.?)$`, "i"));
  if (tail && s2) return { ...a, street1: tail[1].trim().replace(/,$/, ""), street2: `${tail[2]} ${s2}` };
  if (s2) return a;
  // "…, Bldg #2", "… Suite 220", "… Ste. 3", "… Unit B", "… #4", "… Bldg 2 Suite 100": one or more, at the end
  const one = `(?:${KW}\\b\\.?\\s*#?|#)\\s*(?:[\\w-]*\\d[\\w-]*|[a-z])`;
  const m = s1.match(new RegExp(`^(.*?[a-z].*?)[,\\s]+((?:${one}[,\\s]*)+)$`, "i"));
  return m ? { ...a, street1: m[1].trim().replace(/,$/, ""), street2: m[2].trim().replace(/,$/, "") } : a;
}

export const addressReady = (a: ShipAddress) => !!(a.street1 && a.city && a.state && a.zip && (a.name || a.company));

export const oneLine = (a: ShipAddress) => [a.company || a.name, a.street1, [a.city, a.state].filter(Boolean).join(", ") + (a.zip ? ` ${a.zip}` : "")].filter((x) => x && x.trim()).join(" · ");

/** What the customer pays for a shipment. Our account: cost + markup % + per-box fee (at least the minimum). Their account: the per-box fee for third-party shipments, if any. */
export function shippingPrice(cost: number, boxes: number, bill: BillTo, s: ShipSettings): number {
  if (bill !== "fbs") return Math.round((s.thirdPartyFee || 0) * boxes * 100) / 100;
  const p = cost * (1 + (s.markupPct || 0) / 100) + (s.perBoxFee || 0) * boxes;
  return Math.round(Math.max(p, s.minCharge || 0) * 100) / 100;
}

/** "1Z…" is UPS; 12/15/20-digit is usually FedEx; 20–22 digit starting 9 is USPS. */
export function carrierOf(tracking: string): "UPS" | "FedEx" | "USPS" | "" {
  const t = tracking.replace(/\s+/g, "").toUpperCase();
  if (/^1Z[0-9A-Z]{16}$/.test(t)) return "UPS";
  if (/^(94|93|92|95)\d{18,20}$/.test(t)) return "USPS";
  if (/^\d{12}$|^\d{15}$|^\d{20}$/.test(t)) return "FedEx";
  return "";
}
export function trackingLink(tracking: string): string {
  const t = tracking.replace(/\s+/g, "");
  const c = carrierOf(t);
  if (c === "UPS") return `https://www.ups.com/track?tracknum=${encodeURIComponent(t)}`;
  if (c === "FedEx") return `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(t)}`;
  if (c === "USPS") return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(t)}`;
  return `https://www.google.com/search?q=${encodeURIComponent(t)}`;
}

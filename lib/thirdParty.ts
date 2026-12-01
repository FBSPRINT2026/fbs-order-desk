/**
 * Bill third party (Oct 30, Nick: "in the delivery area on shipping… a check mark for bill third party… the FedEx third
 * party or the UPS account number"). The shipment is billed to someone else's carrier account: no shipping charge on our
 * invoice, and the account is named everywhere the ship method is (invoice, work order, labels, shipping).
 */
export type ThirdParty = { carrier: "FedEx" | "UPS" | ""; account: string; zip?: string; name?: string;
  /** customer supplied labels (Nick, Dec 1 2026: "sometimes our resellers will supply us labels… for Andrew, I'm going to
   *  have 3 labels to upload for Illusive"): they send the labels, nothing is billed or bought; `labels` are the files
   *  (proofs bucket), one a box, uploaded on the order's Delivery or in Ship */
  supplied?: boolean; labels?: SuppliedLabel[];
  /** asked the customer for them (Request labels): when, who, and the boxes sent (Dec 1 2026, Tiger Blue) */ requested?: { at: string; by: string; to: string[]; boxes: { length: number; width: number; height: number; weight: number }[] };
  /** printed on the Zebra (Outbound's Print labels), when; Mark completed follows */ printed_at?: string;
  /** their reply came with labels (the portal inbox), when */ labels_at?: string };
/** one label: its file, the page of it that's this box's label (a PDF of several), and its tracking */
export type SuppliedLabel = { path: string; name: string; page?: number; tracking?: string; carrier?: string };
/** the order ships on labels the customer sent */
export const isSupplied = (o: { delivery_method?: string | null; third_party?: ThirdParty | null }) => o.delivery_method === "ship" && !!o.third_party?.supplied;

/** the carrier a ship method is with ("FedEx Ground" → FedEx) */
export const carrierOf = (method: string | null | undefined): ThirdParty["carrier"] => (/fedex/i.test(method || "") ? "FedEx" : /ups/i.test(method || "") ? "UPS" : "");

/** is the order billed to a third party (ticked and an account typed)? */
export const isThirdParty = (o: { delivery_method?: string | null; third_party?: ThirdParty | null }) => o.delivery_method === "ship" && !!o.third_party && !!(o.third_party.account || "").trim();

/** "bill third party (FedEx acct ••••6789)": the account's last four only, for anything printed or shown to the customer */
export function thirdPartyLabel(tp: ThirdParty | null | undefined, full = false): string {
  if (tp?.supplied) return `customer supplied labels${tp.labels?.length ? ` (${tp.labels.length})` : ""}`;
  if (!tp || !(tp.account || "").trim()) return "";
  const a = tp.account.replace(/\s+/g, "");
  return `bill third party (${tp.carrier ? `${tp.carrier} ` : ""}acct ${full ? a : `••••${a.slice(-4)}`}${tp.name ? `, ${tp.name}` : ""})`;
}

/**
 * Shipped on the customer's own carrier account (customers.ship_on, Oct 30: Nine18 on "Nine18 FEDEX"): the ship method is
 * the service plus the account's name, "FedEx Ground · Nine18 FEDEX". They pay the carrier: no rates, $0 shipping.
 */
export const ON_ACCOUNT = " · ";
export const onAccountMethod = (service: string, account: string) => `${service}${ON_ACCOUNT}${account}`;
/** the account named in a ship method ("FedEx Ground · Nine18 FEDEX" → "Nine18 FEDEX"), else "" */
export const accountOfMethod = (method: string | null | undefined) => { const i = (method || "").indexOf(ON_ACCOUNT); return i > 0 ? (method || "").slice(i + ON_ACCOUNT.length).trim() : ""; };
/** shipping paid by someone else: their own account picked in the ship method, or Bill third party */
export const notOurShipping = (o: { delivery_method?: string | null; ship_method?: string | null; third_party?: ThirdParty | null }) => o.delivery_method === "ship" && (!!accountOfMethod(o.ship_method) || isThirdParty(o) || !!o.third_party?.supplied);

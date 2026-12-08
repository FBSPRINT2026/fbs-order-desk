/**
 * Shop computers (Nick, Nov 13 2026: "a simplified login that just shows what they need to see… FBS-REC, FBS-SHIP, FBS-PO
 * and FBS-PRESS… a simple PIN"). Each is a real staff login of its own (station emails below, the role's permissions,
 * no money), signed in with its name and the shop computer PIN on the shop's network only, and opening on its own page.
 * Being a real login, each one also gets the portal's search and the Orders list (look up a customer, a job that isn't
 * scheduled), limited by its role. Change what one sees on Settings → User Access, like any person.
 */
export type Station = { key: "rec" | "press" | "ship" | "po" | "emb"; name: string; label: string; role: "receiving" | "production" | "shipping"; home: string; note: string; /** other pages it works on (StationShell keeps it on these) */ pages?: string[]; /** a person's own login that opens as this computer too */ login?: string; /** minutes left alone before it goes back to its home page, as it first opens */ idleHome?: number };
export const STATIONS: Station[] = [
  // back to its home page, as it first opens, after 5 minutes left alone (Nick, Dec 8 2026: "a lot of people using that…
  // if they don't see the regular page how it pulls up every time… they get really confused")
  { key: "rec", name: "FBS-REC", label: "Receiving", role: "receiving", home: "/shop/receiving", note: "Goods & Receiving: count-in list and trucks", idleHome: 5 },
  { key: "press", name: "FBS-PRESS", label: "Press", role: "production", home: "/crew", note: "Each press's schedule; a job opens its mockup, inks, setup and work order" },
  { key: "ship", name: "FBS-SHIP", label: "Shipping", role: "shipping", home: "/shop/outbound", pages: ["/shop/shipping"], note: "The door: who's picking up, box labels, shipping" },
  // the embroidery room's iPad (Nick, Dec 2 2026: "an extra iPad… it can stay in the embroidery room… everyone can see")
  // signed in as embroidery@fbsprint.com it opens the same way (Nick, Dec 2 2026: "the login will be embroidery@fbsprint.com…
  // when you log in to the iPad it shows this embroidery hub"): the search bar, print work order and box label on top
  { key: "emb", name: "FBS-EMB", label: "Embroidery Hub", role: "production", home: "/shop/embroidery", pages: ["/j/", "/shop/digitizing", "/shop/dst-finder"], login: "embroidery@fbsprint.com", note: "Embroidery Hub: what's sewing, cleaning up and next; start a job on a machine" },
  { key: "po", name: "FBS-PO", label: "Work orders", role: "production", home: "/shop/work-orders", note: "The color printer: print today's work orders" },
];
export const STATION_DOMAIN = "station.fbsprint.com";
export const stationEmail = (s: Pick<Station, "key">) => `${s.key}@${STATION_DOMAIN}`;
export const isStationEmail = (email: string | null | undefined) => String(email || "").toLowerCase().endsWith("@" + STATION_DOMAIN);
export const stationOf = (email: string | null | undefined) => STATIONS.find((s) => stationEmail(s) === String(email || "").toLowerCase()) || null;
/** the shop computer screen a login opens as: a station's own login, or a person's login set to open as one (`login`) */
export const shellOf = (email: string | null | undefined) => stationOf(email) || STATIONS.find((s) => s.login && s.login === String(email || "").toLowerCase()) || null;
/** "FBS-REC", "fbs rec", "rec", "receiving" → the station */
export function stationByName(t: string): Station | null {
  const k = String(t || "").toLowerCase().replace(/[^a-z]/g, "").replace(/^fbs/, "");
  return STATIONS.find((s) => s.key === k || s.name.toLowerCase().replace(/[^a-z]/g, "").replace(/^fbs/, "") === k || s.label.toLowerCase().replace(/[^a-z]/g, "") === k) || null;
}

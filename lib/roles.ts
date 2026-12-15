import { stationEmail } from "@/lib/stations";

/**
 * Who sees what. Each staff member has a role (owner, admin, production, receiving, shipping) that sets their
 * starting permissions; Settings → User Access turns single permissions on or off per person (like Printavo's user
 * settings). Owners always have everything (so nobody can lock the shop out).
 * Crew (no "money" permission) see the work (orders, quantities, what's ordered, art, separations, the schedule) but
 * no prices, totals, payments, balances or sales — like Printavo's employee view of an invoice.
 */
export type Role = "owner" | "admin" | "production" | "embroidery" | "receiving" | "shipping";
export const ROLES: { v: Role; label: string; note: string }[] = [
  { v: "owner", label: "Owner", note: "everything" },
  { v: "admin", label: "Admin", note: "everything" },
  { v: "production", label: "Production", note: "production, separations, shop tools; no money" },
  // embroidery's own manager (Oct 23, Nick: Maria Guzman, embroidery@fbsprint.com: "she won't see inks, she'll see the
  // thread room… her own team… her schedule, not the screen printing schedule… her machines")
  { v: "embroidery", label: "Embroidery", note: "the Thread Wall, digitizing, the embroidery schedule and team; no inks, separations or money" },
  { v: "receiving", label: "Receiving", note: "goods, receiving, shop tools; no money" },
  { v: "shipping", label: "Shipping", note: "shipping, shop tools; no money" },
];

/** every permission, in the order Settings → User Access lists them */
export const PERMS = [
  { k: "money", group: "Money", label: "Can see prices, totals, payments, balances and sales numbers" },
  { k: "payments", group: "Money", label: "Can record and remove payments" },
  /* running a customer's card (Nov 3, Nick: "only available to Amanda and I. No one else should see it") */
  { k: "takePayments", group: "Money", label: "Can run a customer's card and record checks (Receive a Payment)" },
  { k: "quotes", group: "Sales", label: "Can create new quotes" },
  { k: "customers", group: "Sales", label: "Can open Customers" },
  /* seeing a customer isn't changing one (Nov 3, Nick: "Jose… sees add customer. He shouldn't see add customer or add
     quote. You shouldn't be able to edit anything like that") */
  { k: "editCustomers", group: "Sales", label: "Can add customers and change their details (contacts, pricing, terms, addresses)" },
  { k: "incoming", group: "Sales", label: "Can open Incoming Orders" },
  { k: "projects", group: "Sales", label: "Can open Projects" },
  { k: "stores", group: "Sales", label: "Can open Merch Stores (packing included)" },
  /* the bottom-right pop-up when a customer messages (Nov 11, Nick: "except for Amanda, Claudia's, and myself, we shouldn't
     see the message pop up… Jose's getting a lot of message pop-ups from customers that don't apply to him") */
  { k: "chatPings", group: "Sales", label: "Gets the pop-up when a customer sends a message" },
  { k: "assistant", group: "Sales", label: "Can open the Assistant (follow-ups)" },
  { k: "artwork", group: "Production", label: "Can open Artwork" },
  { k: "separations", group: "Production", label: "Can open Separations" },
  { k: "coach", group: "Production", label: "Can use the separation coach (Make Separations Better)" },
  { k: "schedule", group: "Production", label: "Can open the Production calendar" },
  { k: "pressDefaults", group: "Production", label: "Can change press defaults and equipment status" },
  { k: "inkStock", group: "Production", label: "Can choose which stock inks we carry, and add or edit them (Ink Room)" },
  { k: "inkRoom", group: "Production", label: "Can open the Ink Room (screen printing inks and mixing)" },
  { k: "threadRoom", group: "Embroidery", label: "Can open the Thread Wall (embroidery threads)" },
  { k: "digitizing", group: "Embroidery", label: "Can open Digitizing (embroidery files: requests, DST files, stitch counts)" },
  { k: "masterLogos", group: "Production", label: "Can unlock a master logo (a logo set in stone can't be deleted, archived or have its art replaced; Oct 31, Nick: \"me or Amanda\")" },
  { k: "employees", group: "Production", label: "Can open Employees" },
  { k: "pay", group: "Production", label: "Runs the time clock: sees and changes employee pay, fixes timecards, adds employees, payroll report (Oct 20, Nick)" },
  { k: "shipping", group: "Shop tools", label: "Can open the Shipping Center" },
  { k: "receiving", group: "Shop tools", label: "Can open Goods & Receiving" },
  { k: "timeclock", group: "Shop tools", label: "Can open the Time Clock" },
  { k: "workbench", group: "Shop tools", label: "Can use the AI Workbench (chat with the AI, mockups, orders from files)" },
  { k: "settings", group: "Admin", label: "Can open Settings (pricing, garments, staff, user access)" },
] as const;
export type PermKey = (typeof PERMS)[number]["k"];
export type Perms = Record<PermKey, boolean>;
/** per person (by email): only the permissions changed from their role's defaults */
export type AccessOverrides = Record<string, Partial<Perms>>;

const ALL = Object.fromEntries(PERMS.map((p) => [p.k, true])) as Perms;
const CREW: Perms = { ...ALL, masterLogos: false, takePayments: false, money: false, payments: false, quotes: false, customers: false, editCustomers: false, incoming: false, projects: false, chatPings: false, assistant: false, settings: false, inkStock: false, pay: false, workbench: false };
/** what each role starts with */
export const roleDefaults = (role?: string | null): Perms => {
  if (!role || role === "owner") return { ...ALL };
  // admins get everything but unlocking master logos, which is given person by person in User Access
  // and running cards, given person by person (Amanda)
  if (role === "admin") return { ...ALL, masterLogos: false, takePayments: false };
  if (role === "production") return { ...CREW };
  // embroidery: her side of the shop only (screen printing's inks, separations and presses aren't hers)
  if (role === "embroidery") return { ...CREW, inkRoom: false, inkStock: false, separations: false, coach: false };
  // receiving / shipping: the shop tools, no separation coach or press changes
  return { ...CREW, coach: false, pressDefaults: false };
};
/** a person's permissions: their role's defaults with their own changes (owners: everything, always) */
export const permsFor = (role?: string | null, own?: Partial<Perms> | null): Perms => (role === "owner" ? { ...ALL } : { ...roleDefaults(role), ...(own || {}) });
/**
 * Shop computers (lib/stations.ts) start with nothing but their own pages (Nick, Nov 13 2026: FBS-SHIP showed the whole
 * menu, Employees, the Time Clock and pay included): every permission off except what that computer is for. Orders and
 * search open to every login, so they can still look up any customer or job. Settings → User Access can add more later.
 */
const NONE = Object.fromEntries(PERMS.map((p) => [p.k, false])) as Perms;
const STATION_PERMS: Record<string, Perms> = {
  [stationEmail({ key: "rec" })]: { ...NONE, receiving: true },
  [stationEmail({ key: "ship" })]: { ...NONE, shipping: true },
  [stationEmail({ key: "press" })]: { ...NONE, schedule: true, inkRoom: true },
  [stationEmail({ key: "po" })]: { ...NONE, schedule: true },
  [stationEmail({ key: "emb" })]: { ...NONE, schedule: true, receiving: true },
};
/** the per-person changes kept in settings.data.access, by email (a shop computer's start from its own pages only) */
export const accessOf = (settingsData: unknown): AccessOverrides => {
  const a = (settingsData as { access?: unknown } | null)?.access;
  const own = a && typeof a === "object" ? (a as AccessOverrides) : {};
  const out: AccessOverrides = { ...own };
  for (const [email, perms] of Object.entries(STATION_PERMS)) out[email] = { ...perms, ...(own[email] || {}) };
  return out;
};
export const seesMoney = (role?: string | null, own?: Partial<Perms> | null) => permsFor(role, own).money;

/** pages and the permission that opens them (anything else, like Orders and the dashboard, everyone opens) */
export const PAGE_PERMS: [string, PermKey][] = [
  ["/shop/customers", "customers"], ["/shop/inbox", "customers"], ["/shop/conversations", "customers"], ["/shop/incoming", "incoming"], ["/shop/projects", "projects"], ["/shop/proofs", "projects"], ["/shop/jobs", "projects"], ["/shop/stores", "stores"], ["/shop/assistant", "assistant"],
  ["/shop/settings", "settings"], ["/shop/catalog", "settings"], ["/shop/artwork", "artwork"], ["/shop/details", "artwork"], ["/shop/separations", "separations"], ["/shop/films", "separations"], ["/shop/inks", "inkRoom"], ["/shop/threads", "threadRoom"], ["/shop/digitizing", "digitizing"],
  ["/shop/board", "schedule"], ["/shop/work-orders", "schedule"], ["/shop/first-shirts", "schedule"], ["/shop/calendar", "schedule"], ["/shop/employees", "employees"], ["/shop/shipping", "shipping"], ["/shop/outbound", "shipping"], ["/shop/fulfillment", "receiving"],
  ["/shop/receiving", "receiving"], ["/shop/receive-payment", "takePayments"], ["/shop/receivables", "money"], ["/shop/take-payment", "takePayments"], ["/shop/order-goods", "receiving"], ["/shop/time", "timeclock"], ["/shop/payroll", "timeclock"], ["/shop/ai", "workbench"],
];
export const permForPath = (path: string): PermKey | null => PAGE_PERMS.find(([p]) => path === p || path.startsWith(p + "/"))?.[1] ?? null;
export const canOpen = (path: string, perms: Perms) => { const k = permForPath(path); return !k || perms[k]; };

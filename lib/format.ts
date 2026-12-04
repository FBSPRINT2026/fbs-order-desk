const fmt$ = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
/**
 * Crew (production, receiving, shipping) see no money: every amount shows as "—". Set by the shop layout from the
 * staff role (only ever in the browser, so one person's view can't leak into another's server render).
 */
let hideMoney = false;
export const setHideMoney = (b: boolean) => { hideMoney = b; };
export const moneyHidden = () => hideMoney && typeof window !== "undefined";
export const money = (n: number | string | null | undefined) => (moneyHidden() ? "—" : fmt$.format(+(n ?? 0) || 0));
/** a price each: two decimals, more when the price has them (Dec 4 2026: 10,000 flyers at $0.034 showed $0.03 each and
 *  billed $300, not $340): up to four, so a typed $0.0615 reads as typed */
const fmtUnit = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });
export const unitMoney = (n: number | string | null | undefined) => (moneyHidden() ? "—" : fmtUnit.format(+(n ?? 0) || 0));
/**
 * pay rates, paychecks and labor cost: shown to whoever may see pay (the "pay" permission), whether or not they see
 * prices, and only once they've typed their PIN in this tab ("$•••" until then; lib/payLock.ts). A component that uses
 * it calls usePayShown() so it redraws when pay is shown or hidden.
 */
let payUntil = 0;
/** set only by lib/payLock.ts, in the browser; a server render always hides */
export const setPayUntil = (t: number) => { payUntil = t; };
export const payUnlocked = () => typeof window !== "undefined" && payUntil > Date.now();
export const PAY_MASK = "$•••";
export const payMoney = (n: number | string | null | undefined) => (payUnlocked() ? fmt$.format(+(n ?? 0) || 0) : PAY_MASK);

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function parseDate(s?: string | null) {
  if (!s) return null;
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function daysUntil(s?: string | null) {
  const d = parseDate(s);
  if (!d) return null;
  const t = parseDate(todayISO())!;
  return Math.round((d.getTime() - t.getTime()) / 86400000);
}
export const fmtDate = (s?: string | null) => {
  const d = parseDate(s);
  return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
};
export const fmtDateLong = (s?: string | null) => {
  const d = parseDate(s);
  return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
};
export const fmtStamp = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ", " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
};
export function custLabel(c?: { company?: string; name?: string } | null) {
  if (!c) return "No customer";
  return c.company || c.name || "Unnamed";
}

/**
 * Test accounts (XYZ / ABC / JKL Test Company: where the shop tries things) stay out of the customer lists, counts and
 * mailings, but are found whenever someone searches or types for one (Oct 29, Nick: searched "xyz test" on Customers and
 * got nothing). THE rule for every list and picker of customers: `testFound(c, typed)`.
 */
export function testFound(c: { is_test?: boolean | null; company?: string | null; name?: string | null; email?: string | null }, typed: string): boolean {
  if (!c.is_test) return true;
  const t = typed.trim().toLowerCase();
  return t.length >= 2 && [c.company, c.name, c.email, "test"].filter(Boolean).join(" ").toLowerCase().includes(t);
}

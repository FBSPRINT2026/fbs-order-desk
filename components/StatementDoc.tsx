import type { ReactNode } from "react";
import Link from "next/link";
import PrintavoMark from "@/components/PrintavoMark";
import { fmtDateLong, money } from "@/lib/format";
import { fmtPhone } from "@/lib/phone";

/**
 * The statement page itself (Nick, Nov 26 2026's look; Dec 16 2026: "is there any reason why we're not using the statement
 * we already built? It looks so good"). One piece for every place a statement shows: the customer's portal
 * (/portal/statement) and the no-sign-in statement a bill or statement email opens (/pay/<id>). Each place passes its
 * rows and its own Pay button; nothing here reads the database.
 */
export type StatementRow = { id: string; num: string; old: boolean; date: string; job: string; po: string; due: string | null; total: number; paid: number; balance: number; href: string };
export type StatementAcct = { company?: string | null; name?: string | null; address?: string | null; terms: string; lastPay?: { amount: number; on: string } | null };
export type StatementShop = { name: string; address?: string; phone?: string; logoUrl?: string };
export type StatementPay = { zelle?: string; venmo?: string };

export default function StatementDoc({ rows, acct, shop, pay, payLink, title = "Statement" }: {
  rows: StatementRow[]; acct: StatementAcct; shop: StatementShop; pay: StatementPay;
  /** "Pay this statement" in the Pay online box: a link (portal) or a button (no sign-in) */ payLink?: ReactNode; title?: string;
}) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  const age = (d: string | null) => (d ? Math.floor((Date.parse(today) - Date.parse(d)) / 86400000) : null);
  const ready = rows.filter((r) => r.due).sort((a, b) => (a.due || "").localeCompare(b.due || "") || a.num.localeCompare(b.num));
  const making = rows.filter((r) => !r.due).sort((a, b) => a.num.localeCompare(b.num));
  const sum = (l: StatementRow[]) => l.reduce((a, r) => a + r.balance, 0);
  const total = sum(rows);
  const buckets = [
    { k: "Not due yet", f: (n: number | null) => n === null || n < 0 },
    { k: "1–30 days", f: (n: number | null) => n !== null && n >= 0 && n <= 30 },
    { k: "31–60 days", f: (n: number | null) => n !== null && n > 30 && n <= 60 },
    { k: "61–90 days", f: (n: number | null) => n !== null && n > 60 && n <= 90 },
    { k: "Over 90 days", f: (n: number | null) => n !== null && n > 90 },
  ].map((b) => ({ ...b, amt: sum(rows.filter((r) => b.f(age(r.due)))) }));
  const short = (d: string) => fmtDateLong(d).replace(/, \d{4}$/, "");
  const line = (r: StatementRow) => { const a = age(r.due); return (
    <tr key={(r.old ? "o" : "n") + r.id}>
      <td className="num st-n">{r.href ? <Link href={r.href}>{r.num}</Link> : r.num}{r.old && <PrintavoMark />}</td>
      <td className="st-d">{r.date ? short(r.date) : ""}</td>
      <td className="st-j">{r.job}</td>
      <td className="st-po">{r.po ? <span className="stx-po" title={r.po}><span className="st-ph">PO </span>{r.po}</span> : ""}</td>
      <td className={"r st-pd" + (a !== null && a > 7 ? " st-late" : "")}><span className="st-ph">Due </span>{r.due ? short(r.due) : "—"}</td>
      <td className="r num st-t"><span className="st-ph">of </span>{money(r.total)}</td><td className="r num st-p">{money(r.paid)}</td><td className="r num b st-b">{money(r.balance)}</td>
    </tr>); };
  return (
    <section className="st-page stx">
      <header className="stx-h">
        <img src={shop.logoUrl || "/brand/fbs-logo.svg"} alt={shop.name} className="stx-logo" />
        <div className="stx-title"><h1>{title}</h1><div>{fmtDateLong(today)} · {rows.length} open invoice{rows.length === 1 ? "" : "s"}</div></div>
      </header>
      <div className="stx-info">
        <div><span className="stx-lb">Bill to</span><b className="stx-co">{acct.company || acct.name}</b>{acct.company && acct.name && <div>{acct.name}</div>}{acct.address && <div style={{ whiteSpace: "pre-line" }}>{acct.address}</div>}
          <div className="stx-terms">Terms {acct.terms}{acct.lastPay ? ` · last payment ${fmtDateLong(acct.lastPay.on.slice(0, 10))}, ${money(acct.lastPay.amount)}` : ""}</div></div>
        <div className="stx-due"><span className="stx-lb">Amount due</span><b>{money(total)}</b>{sum(making) > 0.004 && <small>{money(sum(making))} of it is still being made</small>}</div>
      </div>
      <div className="stx-age">{buckets.map((b, i) => <div key={b.k}><span>{b.k}</span><b className={i >= 3 && b.amt > 0.004 ? "late" : ""}>{money(b.amt)}</b></div>)}</div>
      <table className="st-tbl stx-tbl" data-nofit>
        <thead><tr><th>Invoice</th><th>Date</th><th>Job</th><th>PO</th><th className="r stx-dueh">Due date</th><th className="r">Total</th><th className="r">Paid</th><th className="r">Balance</th></tr></thead>
        <tbody>
          {/* "Ready to pay" and "Being made" as their own groups only when there are both */}
          {making.length > 0 && ready.length > 0 && <tr className="stx-grp"><td colSpan={8}>Ready to pay</td></tr>}
          {ready.map(line)}
          {making.length > 0 && ready.length > 0 && <tr className="stx-sub"><td colSpan={7}>Ready to pay · {ready.length} invoice{ready.length === 1 ? "" : "s"}</td><td className="r num">{money(sum(ready))}</td></tr>}
          {making.length > 0 && <tr className="stx-grp"><td colSpan={8}>Being made (due when it&apos;s done)</td></tr>}
          {making.map(line)}
          {making.length > 0 && ready.length > 0 && <tr className="stx-sub"><td colSpan={7}>Being made · {making.length} order{making.length === 1 ? "" : "s"}</td><td className="r num">{money(sum(making))}</td></tr>}
          {!rows.length && <tr><td colSpan={8} className="st-none">Nothing is owed right now. Thank you!</td></tr>}
        </tbody>
      </table>
      {rows.length > 0 && <div className="stx-total"><div><span>Total due</span><span>{money(total)}</span></div></div>}
      {rows.some((r) => r.old) && <p className="stx-note"><PrintavoMark /> an invoice from our old system. A due date in red is more than a week past.</p>}
      <div className="stx-pay">
        <div><span className="stx-lb">Pay online</span>By card or bank (ACH, no card fee).{rows.length > 0 && payLink && <> <span className="no-print">{payLink}</span></>}</div>
        {(pay.zelle || pay.venmo) && <div><span className="stx-lb">{pay.zelle && pay.venmo ? "Zelle / Venmo" : pay.zelle ? "Zelle" : "Venmo"}</span>{pay.zelle && <div>Zelle {pay.zelle}</div>}{pay.venmo && <div>Venmo {pay.venmo}</div>}<div>Put the invoice numbers in the note.</div></div>}
        <div><span className="stx-lb">By check</span>Payable to {shop.name}{shop.address && <div>{shop.address}</div>}</div>
      </div>
      <div className="stx-foot"><div className="stx-strip" /><div><span>{[shop.name, shop.address, fmtPhone(shop.phone || "")].filter(Boolean).join(" · ").replace(/\n+/g, ", ")}</span><b>Thank you for your business</b></div></div>
    </section>
  );
}

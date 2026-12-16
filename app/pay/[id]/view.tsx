"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import PayPanel, { type PayItem } from "@/components/PayPanel";
import { money } from "@/lib/format";

type Row = { id: string; number: number; nickname: string; date: string; due: string; balance: number; view: string };
const day = (d: string) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
const late = (due: string) => { if (!due) return 0; const t = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); return Math.max(0, Math.floor((Date.parse(t) - Date.parse(due.slice(0, 10))) / 86400000)); };

/** the invoices on a pay link, like a statement, with one Pay All; Print saves it as a PDF */
export default function PayAll({ gone, shop, name, token, rows = [], items = [], pay, staxToken = "", receiptEmail = "", openPay = false }: { gone?: boolean; shop: { name: string; phone?: string; logoUrl?: string }; name?: string; token?: string;
  rows?: Row[]; items?: PayItem[]; pay?: Parameters<typeof PayPanel>[0]["pay"]; staxToken?: string; receiptEmail?: string; openPay?: boolean }) {
  const [open, setOpen] = useState(openPay);
  const router = useRouter();
  const total = rows.reduce((a, r) => a + r.balance, 0);
  const bk = [0, 0, 0, 0, 0];
  for (const r of rows) { const d = late(r.due); bk[d <= 0 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : d <= 90 ? 3 : 4] += r.balance; }
  const pastDue = rows.reduce((a, r) => a + (late(r.due) > 0 ? r.balance : 0), 0);
  return (
    <main className="eplk">
      <header className="eplk-top"><img src={shop.logoUrl || "/brand/fbs-logo.svg"} alt={shop.name} /><span className="eplk-sp" />{shop.phone && <a href={`tel:${shop.phone.replace(/[^\d+]/g, "")}`}>Questions? {shop.phone}</a>}</header>
      {gone ? <section className="eplk-card"><h1>This link has run out</h1><p>Payment links work for 30 days. Open your portal to pay, or call us and we&apos;ll send a new one.</p><a className="btn primary" href="/portal?area=payments">Open your portal</a></section> : (
        <section className="eplk-card">
          <div className="eplk-h"><div><div className="eplk-k">{name} · as of {day(new Date().toISOString())}</div><h1>{rows.length ? money(total) : "All paid"}</h1>{pastDue > 0.004 && <div className="eplk-late">{money(pastDue)} past due</div>}</div>
            <button type="button" className="btn eplk-print" onClick={() => window.print()}>Print or save as PDF</button></div>
          {rows.length > 0 && <>
            <div className="eplk-age">{["Not due", "1–30", "31–60", "61–90", "91+"].map((k, i) => <div key={k} className={i >= 3 && bk[i] > 0.004 ? "bad" : ""}><span>{k}</span><b>{bk[i] > 0.004 ? money(bk[i]) : "—"}</b></div>)}</div>
            <table className="eplk-tbl"><thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th className="r">Open</th></tr></thead>
              <tbody>{rows.map((r) => { const d = late(r.due); return <tr key={r.id}><td><b>#{r.number}</b> {r.nickname}{r.view && <> · <a href={r.view} target="_blank" rel="noopener">View</a></>}</td><td className="nowrap">{day(r.date)}</td><td className={"nowrap " + (d > 30 ? "eplk-bad" : d > 0 ? "eplk-warn" : "faint")}>{d > 0 ? `${d} day${d === 1 ? "" : "s"} late` : "Not due yet"}</td><td className="r nowrap"><b>{money(r.balance)}</b></td></tr>; })}</tbody></table>
            <button type="button" className="btn primary eplk-pay" onClick={() => setOpen(true)}>Pay All · {money(total)}</button>
            <p className="faint eplk-fine">One payment for everything above, by card or bank. No sign-in needed.</p>
          </>}
          {!rows.length && <p>Nothing on this link is open any more. Thank you!</p>}
        </section>
      )}
      {open && token && pay && <PayPanel modal guest={{ proof: `pay:${token}`, signIn: "/portal?area=payments" }} receiptEmail={receiptEmail} items={items} pay={pay} staxToken={staxToken} onClose={() => { setOpen(false); router.refresh(); }} />}
    </main>
  );
}

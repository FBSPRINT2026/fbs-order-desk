"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import PayPanel, { type PayItem } from "@/components/PayPanel";
import StatementDoc, { type StatementAcct, type StatementRow } from "@/components/StatementDoc";
import { money } from "@/lib/format";

/**
 * An easy pay link or a statement's Pay All, with no sign-in: the statement we already built (the portal's, Nick, Dec 16
 * 2026: "it looks so good") for just these invoices, Print / Save PDF, and one Pay button for all of them.
 */
export default function PayAll({ gone, shop, acct, token, rows = [], items = [], pay, staxToken = "", receiptEmail = "", openPay = false }: { gone?: boolean; shop: { name: string; phone?: string; logoUrl?: string; address?: string }; acct?: StatementAcct; token?: string;
  rows?: StatementRow[]; items?: PayItem[]; pay?: Parameters<typeof PayPanel>[0]["pay"]; staxToken?: string; receiptEmail?: string; openPay?: boolean }) {
  const [open, setOpen] = useState(openPay);
  const router = useRouter();
  const total = rows.reduce((a, r) => a + r.balance, 0);
  if (gone) return (
    <div className="eplk-wrap"><main className="p-main st"><section className="st-page"><h1>This link has run out</h1><p>Payment links work for 30 days. Open your portal to pay, or call us{shop.phone ? ` at ${shop.phone}` : ""} and we&apos;ll send a new one.</p><a className="btn primary" href="/portal?area=payments" style={{ alignSelf: "flex-start" }}>Open your portal</a></section></main></div>
  );
  return (
    <div className="eplk-wrap"><main className="p-main st">
      <div className="st-bar no-print">
        <span className="spacer" />
        <button type="button" className="btn" onClick={() => window.print()}>Print / Save PDF</button>
        {rows.length > 0 && <button type="button" className="btn primary" onClick={() => setOpen(true)}>Pay this statement ({money(total)})</button>}
      </div>
      <StatementDoc rows={rows} shop={shop} pay={pay || {}} acct={acct || { terms: "" }}
        payLink={<button type="button" className="eplk-link" onClick={() => setOpen(true)}>Pay this statement</button>} />
      {open && token && pay && <PayPanel modal guest={{ proof: `pay:${token}`, signIn: "/portal?area=payments" }} receiptEmail={receiptEmail} items={items} pay={pay} staxToken={staxToken} onClose={() => { setOpen(false); router.refresh(); }} />}
    </main></div>
  );
}

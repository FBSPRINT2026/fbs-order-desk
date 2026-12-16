"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SendBillTool from "@/components/tools/SendBillTool";
import { arAccount, previewBillNow } from "@/app/shop/bill-actions";
import { money } from "@/lib/format";
import type { BillInvoice } from "@/lib/bills";

/**
 * A customer's account, opened under their row on Receivables (Nick, Dec 16 2026: "Select… What would you like to do?… the
 * first tab is invoices… a button that says see statement… our way to check it… then it should say actions on the right.
 * Send a bill, send a statement, easy pay link"). Their invoices (ticked ones are what an action uses), the bills sent and
 * the payments; See statement shows the statement as it would go; each action opens Send a bill right here.
 */
type Tab = "invoices" | "bills" | "payments";
type Action = "invoice" | "followup" | "statement" | "easy";
type Data = Extract<Awaited<ReturnType<typeof arAccount>>, { ok: true }>;
const day = (d: string) => (d ? new Date(d.length > 10 ? d : `${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" }) : "");
const lateOf = (o: BillInvoice) => { if (!o.pay_due) return -1; const t = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); return Math.floor((Date.parse(t) - Date.parse(o.pay_due.slice(0, 10))) / 86400000); };

export default function ArAccount({ customerId, name, onClose, onChanged, onCheck }: { customerId: string; name: string; onClose: () => void; onChanged?: () => void; /** the invoices check (Receivables' CheckOne) */ onCheck?: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<Tab>("invoices");
  const [picked, setPicked] = useState<string[]>([]);
  const [act, setAct] = useState<Action | null>(null);
  const [stmt, setStmt] = useState<null | { html: string } | "loading">(null);
  const load = () => { void arAccount(customerId).then((r) => { if (!r.ok) { setErr(r.error); return; } setD(r); setPicked((p) => (p.length ? p.filter((id) => r.invoices.some((o) => o.id === id)) : r.invoices.filter((o) => o.ready).map((o) => o.id))); }); };
  useEffect(load, [customerId]); // eslint-disable-line react-hooks/exhaustive-deps
  const inv = d?.invoices || [];
  const total = inv.reduce((a, o) => a + o.balance, 0), pickedSum = inv.filter((o) => picked.includes(o.id)).reduce((a, o) => a + o.balance, 0);
  const pastDue = inv.reduce((a, o) => a + (lateOf(o) > 0 ? o.balance : 0), 0);
  const billedAll = useMemo(() => picked.length > 0 && picked.every((id) => d?.lastBill[id]), [picked, d]);
  const seeStatement = () => {
    if (stmt) { setStmt(null); return; }
    setStmt("loading");
    void previewBillNow(customerId, { orderIds: inv.map((o) => o.id), to: [], note: "", remind: false, statement: true }).then((r) => setStmt(r.ok ? { html: r.html } : null));
  };
  const ACTIONS: [Action | "check" | "pay", string, string][] = [
    ["invoice", "Send a bill", "The picked invoices, ready to pay"],
    ["followup", "Follow up", billedAll ? "Checking in on the bill already sent" : "Checking in on payment"],
    ["statement", "Send a statement", "Everything open, aged, one Pay All"],
    ["easy", "Easy pay link", "One link pays the picked ones together"],
    ["pay", "Record a payment", "A check, ACH or Zelle that came in"],
    ["check", "Check before sending", "Anything to fix on these invoices"],
  ];
  return (
    <div className="arac" role="region" aria-label={`${name}: what would you like to do?`}>
      <div className="arac-h"><h2>What would you like to do?</h2><button type="button" className="btn ghost arac-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg></button></div>
      {err && <p className="err">{err}</p>}
      <div className="arac-cols">
        <div className="arac-main">
          <div className="arac-tabs">
            <div className="chips" role="tablist">
              {([["invoices", "Invoices", inv.length], ["bills", "Bills sent", d?.bills.length || 0], ["payments", "Payments", d?.payments.length || 0]] as [Tab, string, number][]).map(([k, l, n]) =>
                <button key={k} type="button" role="tab" aria-selected={tab === k} className={"chip" + (tab === k ? " on" : "")} onClick={() => setTab(k)}>{l} <span className="arx-n">{n}</span></button>)}
            </div>
            <button type="button" className="btn" disabled={!inv.length} onClick={seeStatement}>{stmt ? "Hide statement" : "See statement"}</button>
          </div>
          {stmt && <div className="arac-stmt">{stmt === "loading" ? <p className="faint">Making the statement…</p> : <>
            {/* a preview only: say so, and send it from here (Nick, Dec 16 2026: thought Three Leaf's statement went out) */}
            <div className="arac-stmt-bar"><span className="faint">Preview only. Nothing has been sent.</span><button type="button" className="btn primary sm" onClick={() => { setStmt(null); setAct("statement"); }}>Send this statement</button></div>
            <iframe title={`${name}'s statement`} srcDoc={stmt.html} sandbox="" /></>}</div>}
          {!d ? <p className="faint">Loading their account…</p> : tab === "invoices" ? (
            !inv.length ? <p className="faint">{name} doesn&apos;t owe anything right now.</p> : <>
            <div className="tbl-wrap"><table className="tbl arac-tbl">
              <thead><tr><th aria-label="Pick" /><th>Invoice</th><th>Date</th><th>Status</th><th className="r">Open</th><th aria-label="Links" /></tr></thead>
              <tbody>{inv.map((o) => { const l = lateOf(o), lb = d.lastBill[o.id]; return (
                <tr key={o.id}>
                  <td><input type="checkbox" checked={picked.includes(o.id)} aria-label={`Pick #${o.number}`} onChange={() => setPicked((p) => (p.includes(o.id) ? p.filter((x) => x !== o.id) : [...p, o.id]))} /></td>
                  <td><b>#{o.number}</b>{o.old && <span className="faint" title="From the old system (Printavo)"> P</span>} {o.nickname}<div className="sub">{lb ? `Billed ${day(lb.at)} to ${lb.to.join(", ")}` : o.ready ? "Not billed yet" : "Not billed yet · still being made"}</div></td>
                  <td className="nowrap">{day(o.created_at)}</td>
                  <td className={"nowrap " + (l > 30 ? "arx-late" : l > 0 ? "arac-warn" : "faint")}>{l > 0 ? `${l} day${l === 1 ? "" : "s"} late` : o.ready ? "Not due yet" : "Being made"}</td>
                  <td className="r nowrap"><b>{money(o.balance)}</b></td>
                  <td className="r nowrap">{o.old ? <Link href={`/shop/archive/${o.id.slice(3)}`}>Open</Link> : <><Link href={`/print/${o.id}`} target="_blank">View</Link> · <Link href={`/shop/orders/${o.id}`}>Open</Link></>}</td>
                </tr>); })}</tbody>
            </table></div>
            <div className="arac-sum"><span>{picked.length} picked · {money(pickedSum)}</span><span>Total open {money(total)}{pastDue > 0.004 ? ` · ${money(pastDue)} past due` : ""}</span></div>
          </>) : tab === "bills" ? (
            !d.bills.length ? <p className="faint">No bills sent from the portal yet.</p> :
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Sent</th><th>To</th><th>Invoices</th><th className="r">Total</th></tr></thead>
              <tbody>{d.bills.map((b) => <tr key={b.id}><td className="nowrap">{day(b.sent_at)}<div className="sub">{b.sent_by}{b.from_account ? " · from their email" : ""}{b.reminded_at ? ` · reminded ${day(b.reminded_at)}` : ""}</div></td><td>{b.sent_to.join(", ")}</td><td>{[...b.order_ids, ...(b.old_ids || []).map((x) => `pv:${x}`)].map((id) => { const o = inv.find((x) => x.id === id); return o ? `#${o.number}` : null; }).filter(Boolean).join(", ") || <span className="faint">paid since</span>}</td><td className="r nowrap">{money(+b.total)}</td></tr>)}</tbody></table></div>
          ) : (
            !d.payments.length ? <p className="faint">No payments yet.</p> :
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Paid</th><th>Invoice</th><th>How</th><th className="r">Amount</th></tr></thead>
              <tbody>{d.payments.map((p) => <tr key={p.id}><td className="nowrap">{day(p.paid_on)}</td><td>#{p.number || "—"}</td><td>{p.method}{p.note ? <div className="sub">{p.note}</div> : null}</td><td className="r nowrap">{money(+p.amount)}</td></tr>)}</tbody></table></div>
          )}
        </div>
        <div className="arac-acts" role="group" aria-label="Actions">
          <div className="arac-k">Actions</div>
          {ACTIONS.map(([k, l, sub]) => k === "pay"
            ? <Link key={k} className="arac-act" href={`/shop/receive-payment?customer=${customerId}`}><b>{l}</b><span>{sub}</span></Link>
            : <button key={k} type="button" className={"arac-act" + (act === k ? " on" : "")} disabled={k !== "check" && k !== "statement" && !picked.length}
              onClick={() => (k === "check" ? onCheck?.() : setAct(act === k ? null : (k as Action)))}><b>{l}</b><span>{sub}</span></button>)}
          <small className="faint">Each opens right here, with the email beside it before anything goes.</small>
        </div>
      </div>
      {act && <div className="arac-tool">
        <SendBillTool inline key={act + picked.join(",")} customerId={customerId} orderIds={act === "statement" ? undefined : picked} start={act === "statement" ? "all" : undefined} how={act === "statement" ? "statement" : undefined}
          kind={act === "statement" ? undefined : act} onClose={() => setAct(null)} onSent={() => { load(); onChanged?.(); }} />
      </div>}
    </div>
  );
}

import Link from "next/link";
import BackLink from "@/components/BackLink";
import { getPortalCtx } from "@/lib/portal";
import { createAdminClient } from "@/lib/supabase/admin";
import { openInvoices } from "@/lib/statementServer";
import { money } from "@/lib/format";
import { PAY_TERMS } from "@/lib/pricing";
import PrintButton from "./print";
import { allRows } from "@/lib/readAll";
import StatementDoc, { type StatementRow } from "@/components/StatementDoc";

/** A statement: every open invoice (new and old-system) with what's still owed, aging, how to pay, and a stub. Printable. */
export default async function Statement({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const { as } = await searchParams;
  const ctx = await getPortalCtx(as, "/portal/statement");
  const qs = ctx.preview ? `?as=${ctx.preview.id}` : "";
  const admin = createAdminClient();
  const open = await openInvoices(admin, ctx.customerIds);
  // invoices from our old system still owed (Nov 2 portal check: the dashboard's balance counted them, the statement
  // didn't, so the two disagreed): listed under their own heading, each paid through its own link
  type Old = { id: string; visual_id: string; nickname: string | null; order_date: string | null; due_date: string | null; total: number; paid: number; balance: number; pay: string | null };
  const { data: oldRows } = ctx.customerIds.length ? await allRows<Old>((ra, rb) => admin.from("archived_orders").select("id, visual_id, nickname, order_date, due_date, total, paid, balance, pay:data->urls->>publicUrl").is("removed_at", null).in("customer_id", ctx.customerIds).eq("kind", "invoice").gt("balance", 0.004).order("order_date").order("id").range(ra, rb)) : { data: [] as Old[] };
  const old = (oldRows || []) as Old[];
  const acct = ctx.customers[0];
  const shop = ctx.settings.shop;
  // one table of every open invoice (Nov 2, Nick: "rethink the statement"): new ones and old-system ones (the P) together,
  // "Ready to pay" then "Being made", subtotals, the total; a due date is red only once it's more than a week past
  type Row = StatementRow;
  const rows: Row[] = [
    ...open.map((o) => ({ id: o.id, num: String(o.number), old: false, date: o.created_at.slice(0, 10), job: o.nickname || "Order", po: o.po_number || "", due: o.pay_due, total: o.total, paid: o.paid, balance: o.balance, href: `/portal/orders/${o.id}${qs}` })),
    ...old.map((o) => ({ id: o.id, num: String(o.visual_id), old: true, date: (o.order_date || "").slice(0, 10), job: o.nickname || "Order", po: "", due: o.due_date ? o.due_date.slice(0, 10) : (o.order_date || "").slice(0, 10) || null, total: +o.total || 0, paid: +o.paid || 0, balance: +o.balance || 0, href: `/portal/archive/${o.id}${qs}` })),
  ];
  const total = rows.reduce((a, r) => a + r.balance, 0);
  const { data: lastPay } = ctx.customerIds.length && open.length ? await admin.from("payments").select("amount, paid_on").in("order_id", open.map((o) => o.id).slice(0, 300)).order("paid_on", { ascending: false }).limit(1) : { data: [] };
  const payHref = `/portal${qs ? qs + "&" : "?"}area=payments&pay=all`;
  const pay = ctx.settings.pay;
  return (
    <>
      {ctx.preview && <div className="preview-bar">Preview of {ctx.preview.company || ctx.preview.name}&apos;s statement.</div>}
      <main className="p-main st">
        <div className="st-bar no-print">
          <BackLink href={`/portal${qs}${qs ? "&" : "?"}area=payments`} label="Payments" trail={false} here />
          <span className="spacer" />
          <PrintButton />
          {rows.length > 0 && <Link className="btn primary" href={payHref}>Pay this statement ({money(total)})</Link>}
        </div>
        <StatementDoc rows={rows} shop={shop} pay={pay}
          acct={{ company: acct?.company, name: acct?.name, address: acct?.address, terms: PAY_TERMS[acct?.payment_terms || "receipt"], lastPay: lastPay?.[0] ? { amount: +lastPay[0].amount, on: String(lastPay[0].paid_on || "") } : null }}
          payLink={<Link href={payHref}>Pay this statement</Link>} />
      </main>
    </>
  );
}

import { createAdminClient } from "@/lib/supabase/admin";
import { billInvoices, billLinks } from "@/lib/bills";
import { mergeSettings } from "@/lib/pricing";
import { payItemFor } from "@/lib/payItemFor";
import { cardFeeInOld } from "@/lib/cardFeeIn";
import type { PayItem } from "@/components/PayPanel";
import PayAll from "./view";
import { PAY_TERMS } from "@/lib/pricing";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your invoices · FBS Print", robots: { index: false } };

/**
 * An easy pay link or a statement's Pay All (lib/payLinks.ts; Nick, Dec 16 2026): the invoices on it, still open, with
 * how late each is, each one's own View, and one payment for all of them. No sign-in. ?pay=1 opens the card form.
 */
export default async function PayLinkPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pay?: string }> }) {
  const { id } = await params;
  const { pay } = await searchParams;
  const admin = createAdminClient();
  const { data: pl } = /^[\w-]{10,40}$/.test(id) ? await admin.from("pay_links").select("*").eq("id", id).maybeSingle() : { data: null };
  const x = pl as { id: string; customer_id: string; order_ids: string[]; old_ids: string[]; expires_at: string; created_at: string } | null;
  const { data: s } = await admin.from("settings").select("data").eq("id", 1).maybeSingle();
  const settings = mergeSettings(s?.data);
  if (!x || new Date(x.expires_at).getTime() < Date.now()) return <PayAll gone shop={settings.shop} />;
  const want = new Set([...x.order_ids, ...x.old_ids.map((o) => `pv:${o}`)]);
  const [inv, { data: cu }] = await Promise.all([
    billInvoices(admin, x.customer_id).then((l) => l.filter((o) => want.has(o.id))),
    admin.from("customers").select("name, company, email, address, payment_terms").eq("id", x.customer_id).maybeSingle(),
  ]);
  const links = await billLinks(admin, inv, [], "Pay link");
  const items: PayItem[] = [];
  for (const o of inv) {
    if (o.id.startsWith("pv:")) {
      const { data: a } = await admin.from("archived_orders").select("data").eq("id", o.id.slice(3)).maybeSingle();
      items.push({ id: o.id, number: o.number, nickname: o.nickname || "", balance: o.balance, cardFeeIn: cardFeeInOld((a as { data?: unknown } | null)?.data as never, o.balance) });
    } else {
      const pi = await payItemFor(admin, o.id).catch(() => null);
      items.push(pi ? { ...pi.item, balance: o.balance, deposit: undefined, part: false } : { id: o.id, number: o.number, nickname: o.nickname || "", balance: o.balance });
    }
  }
  const c = (cu || {}) as { name?: string; company?: string; email?: string; address?: string; payment_terms?: string };
  return <PayAll shop={settings.shop} token={x.id} openPay={pay === "1" && items.length > 0}
    // the statement we already built, the same one the portal shows (components/StatementDoc.tsx; Nick, Dec 16 2026)
    rows={inv.map((o) => ({ id: o.id, num: String(o.number), old: !!o.old, date: o.created_at.slice(0, 10), job: o.nickname || "Order", po: o.po_number || "", due: o.pay_due, total: o.total, paid: o.paid, balance: o.balance, href: links[o.id]?.pdf || "" }))}
    acct={{ company: c.company, name: c.name, address: c.address, terms: PAY_TERMS[(c.payment_terms || "receipt") as keyof typeof PAY_TERMS] || "" }}
    items={items} pay={settings.pay} staxToken={(process.env.STAX_WEB_PAYMENTS_TOKEN || "").trim()} receiptEmail={c.email || ""} />;
}

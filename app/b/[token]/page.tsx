import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { fileUrls, forCustomer, storedPath, type PvOrder, withOurPayments, type OurOldPayment } from "@/lib/archive";
import { oldBillOpen } from "@/lib/oldBillLink";
import { mergeSettings } from "@/lib/pricing";
import { cardFeeInOld } from "@/lib/cardFeeIn";
import OldBill from "./view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your invoice · FBS Print", robots: { index: false } };

/**
 * An old (Printavo) invoice opened from a bill email with no sign-in (lib/oldBillLink.ts; Nick, Dec 16 2026: "View Bill…
 * Pay Bill should just be a credit card payment link"): the invoice to view, print or save as a PDF, and Pay Bill opening
 * the card form right away (?pay=1).
 */
export default async function OldBillPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ pay?: string }> }) {
  const { token } = await params;
  const { pay } = await searchParams;
  const id = oldBillOpen(token);
  if (!id) notFound();
  const admin = createAdminClient();
  const [{ data }, { data: pays }, { data: s }] = await Promise.all([
    admin.from("archived_orders").select("id, customer_id, data, files, imported_at, balance, paid").is("removed_at", null).eq("id", id).maybeSingle(),
    admin.from("payments").select("id, amount, method, paid_on, created_at, note, processor_id").eq("archived_order_id", id).order("created_at"),
    admin.from("settings").select("data").eq("id", 1).maybeSingle(),
  ]);
  if (!data) notFound();
  const o = withOurPayments(forCustomer(data.data as PvOrder), data, (pays || []) as OurOldPayment[]);
  const bal = Math.round((+((data as { balance?: number | string | null }).balance ?? 0) || 0) * 100) / 100;
  const files = (data.files || {}) as Record<string, string>;
  const wanted = fileUrls(o).filter((u) => storedPath(files[u]));
  const urls: Record<string, string> = {};
  if (wanted.length) {
    const { data: su } = await admin.storage.from("proofs").createSignedUrls(wanted.map((u) => files[u]), 3600);
    wanted.forEach((u, i) => { if (su?.[i]?.signedUrl) urls[u] = su[i].signedUrl!; });
  }
  const { data: cu } = data.customer_id ? await admin.from("customers").select("email").eq("id", data.customer_id).maybeSingle() : { data: null };
  const settings = mergeSettings(s?.data);
  return <OldBill o={o} urls={urls} importedAt={data.imported_at} token={token} archivedId={data.id} openPay={pay === "1" && bal > 0.004}
    item={bal > 0.004 ? { id: `pv:${data.id}`, number: +(o.visualId || 0), nickname: o.nickname || "", balance: bal, cardFeeIn: cardFeeInOld(data.data as never, bal) } : null}
    pay={settings.pay} staxToken={(process.env.STAX_WEB_PAYMENTS_TOKEN || "").trim()} receiptEmail={(cu as { email?: string } | null)?.email || ""} />;
}

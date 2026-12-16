"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import ArchivedOrderView from "@/components/ArchivedOrderView";
import PayPanel, { type PayItem } from "@/components/PayPanel";
import type { PvOrder } from "@/lib/archive";
import { money } from "@/lib/format";

/** the old invoice and its Pay Bill (the card form, no sign-in); a link to their portal for saved cards */
export default function OldBill({ o, urls, importedAt, token, archivedId, item, pay, staxToken, receiptEmail, openPay }: { o: PvOrder; urls: Record<string, string>; importedAt: string; token: string; archivedId: string;
  item: PayItem | null; pay: Parameters<typeof PayPanel>[0]["pay"]; staxToken: string; receiptEmail: string; openPay: boolean }) {
  const [open, setOpen] = useState(openPay);
  const router = useRouter();
  return (
    <main className="p-main obl">
      <ArchivedOrderView o={o} audience="customer" importedAt={importedAt} fileUrl={(u) => urls[u] || ""}
        actions={item ? <button type="button" className="btn primary" onClick={() => setOpen(true)}>Pay Bill · {money(item.balance)}</button> : <span className="faint">Paid in full. Thank you!</span>} />
      {open && item && <PayPanel modal guest={{ proof: `old:${token}`, signIn: `/portal/archive/${archivedId}` }} receiptEmail={receiptEmail} items={[item]} pay={pay} staxToken={staxToken} onClose={() => { setOpen(false); router.refresh(); }} />}
    </main>
  );
}

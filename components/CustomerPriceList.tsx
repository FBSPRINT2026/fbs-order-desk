"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { mergeSettings, ownList, type CustomerList, type PriceList } from "@/lib/pricing";
import { saveCustomerList } from "@/app/shop/customer-price-list-actions";
import WholesalePricing from "@/components/WholesalePricing";
import { useCan } from "@/components/RoleContext";
import { fmtDateLong } from "@/lib/format";

/**
 * A customer's Pricing area on their page (Nick, Dec 9 2026: "Phenomenal gets their own pricing"): the price list their
 * orders are priced on. Either the shop's wholesale list, or their own sheet (settings.data.customerLists, read by
 * priceList() for every order of theirs: the order page, Create order, the portal, QuickBooks, the printed invoice).
 */
export default function CustomerPriceList({ customerId, name }: { customerId: string; name: string }) {
  const canEdit = useCan("editCustomers");
  const [own, setOwn] = useState<CustomerList | null | undefined>(undefined);
  const [shop, setShop] = useState<PriceList | null>(null);
  const [draft, setDraft] = useState<PriceList | null>(null);
  const [source, setSource] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let live = true;
    void createClient().from("settings").select("data").eq("id", 1).maybeSingle().then(({ data }) => {
      if (!live) return;
      const s = mergeSettings(data?.data);
      const o = ownList(s, customerId, "wholesale");
      setShop(s.wholesale); setOwn(o); setSource(o?.source || "");
      setDraft(o ? JSON.parse(JSON.stringify({ ...s.wholesale, ...o.list })) : null);
    });
    return () => { live = false; };
  }, [customerId]);
  if (own === undefined || !shop) return <div className="panel"><div className="panel-b faint">Loading…</div></div>;
  const save = async (list: PriceList | null) => {
    setMsg("Saving…");
    const r = await saveCustomerList(customerId, list, { name, source });
    if (!r.ok) return setMsg(r.error || "Couldn't save.");
    setOwn(r.saved || null); setMsg(list ? "Saved. Their open orders price on it when next opened." : "They're back on the shop's price list.");
    if (!list) setDraft(null);
  };
  const upd = (fn: (d: PriceList) => void) => setDraft((d) => { if (!d) return d; const x = JSON.parse(JSON.stringify(d)) as PriceList; fn(x); return x; });
  return (
    <div className="panel cpl">
      <div className="panel-h"><h2>Price list</h2>
        <span className="faint">{own ? `Their own${own.source ? `: ${own.source}` : ""}${own.at ? ` · saved ${fmtDateLong(own.at.slice(0, 10))}` : ""}` : "The shop's wholesale (contract) price list"}</span>
      </div>
      <div className="panel-b stack">
        {!draft ? (
          <div className="row cpl-none">
            <span>Their wholesale orders are priced on the shop&apos;s contract price list.</span>
            {canEdit && <button type="button" className="btn" onClick={() => setDraft(JSON.parse(JSON.stringify(shop)))}>Give them their own price list</button>}
          </div>
        ) : (
          <>
            <div className="row cpl-top">
              <div className="field"><label htmlFor="cpl-src">Their price sheet</label><input id="cpl-src" type="text" placeholder="Pricing sheet v1.3" value={source} disabled={!canEdit} onChange={(e) => setSource(e.target.value)} /></div>
              {canEdit && <>
                <button type="button" className="btn primary" onClick={() => void save(draft)}>Save their price list</button>
                {own && <button type="button" className="btn ghost" onClick={() => { if (confirm(`Put ${name} back on the shop's price list?`)) void save(null); }}>Use the shop&apos;s list again</button>}
                {!own && <button type="button" className="btn ghost" onClick={() => setDraft(null)}>Cancel</button>}
              </>}
              {msg && <span className="faint">{msg}</span>}
            </div>
            <fieldset disabled={!canEdit} className="cpl-ed"><WholesalePricing noLoad pl={draft} upd={upd} /></fieldset>
          </>
        )}
      </div>
    </div>
  );
}

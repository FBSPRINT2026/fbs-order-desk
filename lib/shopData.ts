"use client";
import { useCallback, useEffect, useState } from "react";
import { NEEDS_REPLY_FILTER } from "@/lib/messages";
import { allRows } from "@/lib/readAll";
import { createClient } from "@/lib/supabase/client";
import { mergeSettings, owedOf, orderGroups, type Customer, type Order, type Settings } from "@/lib/pricing";
import { withPrivate } from "@/lib/crm/private";

export type OrderRow = Pick<Order, "id" | "number" | "nickname" | "status" | "type" | "due_date" | "total" | "qty" | "customer_id" | "lines" | "groups" | "created_at" | "rush" | "priority" | "priority_note" | "firm" | "due_time" | "po_number" | "price_type" | "submitted_at" | "approved_at" | "sent_at" | "completed_at"> & { project_id?: string | null } & {
  paid: number;
  balance: number;
  unread: number;
};

/** Loads the list-level data the shop pages share. A page that needs one customer's orders (`customerId`) or none
 *  (`orders: false`) says so, instead of reading every order the shop has ever had with its groups (Nov 1: that list
 *  grows by the day; the Projects page read all of it for the customer names). */
export function useShopData(opts?: { orders?: boolean; customerId?: string }) {
  const want = opts?.orders !== false, only = opts?.customerId || "";
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [customers, setCustomers] = useState<Record<string, Customer>>({});
  const [settings, setSettings] = useState<Settings>(mergeSettings({}));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const sb = createClient();
    const [o, c, p, m, s] = await Promise.all([
      !want ? Promise.resolve({ data: [] as never[], error: null }) : allRows((a, b) => { const q = sb.from("orders").select("id,number,nickname,status,type,due_date,total,qty,customer_id,lines,groups,created_at,rush,priority,priority_note,firm,due_time,po_number,price_type,submitted_at,order_lane,approved_at,sent_at,completed_at,invoice_date,declined_at,project_id,printavo_id,flags,pv_status:printavo_state->>status").eq("draft", false).is("discarded_at", null); return (only ? q.eq("customer_id", only) : q).order("number", { ascending: false }).order("id").range(a, b); }),
      allRows((a, b) => sb.from("customers").select("*").order("id").range(a, b)),
      want ? allRows((a, b) => sb.from("payments").select("order_id,amount").order("id").range(a, b)) : Promise.resolve({ data: [] as never[], error: null }),
      sb.from("messages").select("order_id").is("hidden_at", null).eq("author_type", "customer").is("read_at", null).or(NEEDS_REPLY_FILTER),
      sb.from("settings").select("data").eq("id", 1).maybeSingle(),
    ]);
    const err = o.error || c.error || p.error;
    if (err) setError(err.message);
    const paid: Record<string, number> = {};
    (p.data || []).forEach((x) => { paid[x.order_id] = (paid[x.order_id] || 0) + (+x.amount || 0); });
    const unread: Record<string, number> = {};
    (m.data || []).forEach((x) => { unread[x.order_id] = (unread[x.order_id] || 0) + 1; });
    // customers' order requests they're still building stay out of the shop's lists until sent in
    setOrders((o.data || []).filter((x) => !(x.status === "request" && !x.submitted_at)).map((x) => ({ ...(x as Order), total: +x.total || 0, paid: paid[x.id] || 0, balance: owedOf(x as Order, +x.total || 0, paid[x.id] || 0), unread: unread[x.id] || 0 })));
    const cs = await withPrivate(sb, (c.data || []) as Customer[]);
    setCustomers(Object.fromEntries(cs.map((x) => [x.id, x])));
    setSettings(mergeSettings(s.data?.data));
    setLoading(false);
  }, [want, only]);

  useEffect(() => { load(); }, [load]);
  return { orders, setOrders, customers, settings, loading, error, reload: load };
}

export function summaryLine(o: Pick<Order, "lines" | "groups">) {
  const ls = orderGroups(o).flatMap((g) => g.lines).filter((l) => l.garment || l.style);
  return ls.slice(0, 2).map((l) => [l.style || l.garment, l.color].filter(Boolean).join(" ")).join(", ") + (ls.length > 2 ? " +more" : "");
}

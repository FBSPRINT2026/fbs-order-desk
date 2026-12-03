import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mergeSettings, type Order } from "@/lib/pricing";
import { leftToShip, shippedBefore, slipGroups, type PackingSlip } from "@/lib/packingSlips";
import SlipSheet, { type SheetOrder } from "./SlipSheet";

export const dynamic = "force-dynamic";

/**
 * A packing slip, as printed (Amanda, Dec 3 2026, option A; lib/packingSlips.ts): the shop's logo, ship date and method,
 * boxes and this shipment's pieces; ship to and from; one table per group with a row per line (ECOMM, FOUNDER…), the
 * sizes shipped, Ordered and Shipped; a changed size in amber with what it was under it, "XL 2 to follow" on a row, the
 * differences from the order in plain words with the Why note, and Packed by / Received by. No prices.
 */
export default async function PackingSlipPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ slip?: string }> }) {
  const { id } = await params;
  const { slip } = await searchParams;
  const v = await getViewer();
  if (!v.user) redirect(`/login?next=/print/${id}/packing${slip ? `?slip=${slip}` : ""}`);
  if (!v.isStaff) notFound();
  const admin = createAdminClient();
  const [{ data: o }, { data: sl }, { data: st }] = await Promise.all([
    admin.from("orders").select("*").eq("id", id).maybeSingle(),
    admin.from("packing_slips").select("*").eq("order_id", id).order("n").order("created_at"),
    admin.from("settings").select("data").eq("id", 1).maybeSingle(),
  ]);
  if (!o) notFound();
  const slips = (sl || []) as PackingSlip[];
  const s = slips.find((x) => x.id === slip) || slips.filter((x) => x.status === "printed").pop() || slips.pop();
  if (!s) notFound();
  const { data: cu } = await admin.from("customers").select("company, name, address, phone").eq("id", o.customer_id).maybeSingle();
  const sh = mergeSettings(st?.data).shop;
  const groups = slipGroups(o as Order);
  // what was left to ship when this slip was made: the order less the printed slips before it
  const left = leftToShip(groups, shippedBefore(slips.filter((x) => x.status === "printed" && x.id !== s.id && (x.n < s.n || (x.n === s.n && x.created_at < s.created_at)))));
  return <SlipSheet o={o as SheetOrder} cu={cu} sh={sh} groups={groups} left={left} s={s} many0={slips.some((x) => x.status === "printed" && x.id !== s.id)} />;
}

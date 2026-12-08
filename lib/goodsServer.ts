import "server-only";
import { goodsGroups } from "@/lib/samples";
import type { SupabaseClient } from "@supabase/supabase-js";
import { orderGroups, ST, SIZES, type Order } from "@/lib/pricing";
import { NO_GOODS, type GoodsItem, type GoodsState, type Shipment } from "@/lib/goods";
import type { Attachment } from "@/lib/messages";
import { allRows } from "@/lib/readAll";

type O = { id: string; number: number; nickname: string | null; status: string; due_date: string | null; qty: number; groups?: unknown; lines?: unknown };

/** Style + color with quantities by size, in size order (for counting goods in). */
function expectedLines(o: O) {
  if (!o.groups && !o.lines) return undefined;
  return goodsGroups(orderGroups(o as unknown as Order)).flatMap((g) => g.lines).map((l) => ({
    label: [l.brand, l.style, l.garment, l.color].filter(Boolean).join(" ") || "Garment",
    sizes: Object.fromEntries(SIZES.filter((z) => +(l.sizes?.[z] || 0) > 0).map((z) => [z, +(l.sizes?.[z] || 0)])),
  })).filter((l) => Object.keys(l.sizes).length);
}

/**
 * Everything the goods area shows for these orders: goods status, shipments (with signed links to
 * packing slips and photos) and the latest message in each order's goods conversation.
 * `admin` must be the server client; callers check the viewer may see these orders first.
 */
export async function loadGoodsItems(admin: SupabaseClient, orders: O[], viewer: "customer" | "staff", href: (id: string) => string, portal = viewer === "customer"): Promise<GoodsItem[]> {
  // an order request (sent to FBS, not priced yet) has no goods to track: it shows on Orders, the dashboard and Messages
  // only (Nov 2, Nick), wherever goods are listed
  // staff see a request's goods once they're shipping (Nick, Dec 8 2026: #50329's S&S boxes came with nothing on Receiving)
  if (viewer === "customer") orders = orders.filter((o) => (o as { status?: string }).status !== "request");
  if (!orders.length) return [];
  const ids = orders.map((o) => o.id);
  const [g, s, m, ml] = await Promise.all([
    admin.from("order_goods").select("*").in("order_id", ids),
    admin.from("goods_shipments").select("*").in("order_id", ids).order("created_at"),
    admin.from("messages").select("order_id, author_type, author_name, body, created_at, read_at").is("hidden_at", null).in("order_id", ids).eq("topic", "goods").order("created_at"),
    allRows((r0, r1) => admin.from("supplier_manifest_lines").select("order_id, qty_shipped").in("order_id", ids).eq("kind", "goods").order("id").range(r0, r1), 20000),
  ]);
  const pcsOn = new Map<string, number>();
  for (const x of (ml.data || []) as { order_id: string; qty_shipped: number }[]) pcsOn.set(x.order_id, (pcsOn.get(x.order_id) || 0) + (+x.qty_shipped || 0));
  const goods = new Map(((g.data || []) as (GoodsState & { order_id: string })[]).map((x) => [x.order_id, x]));
  const ships = (s.data || []) as (Omit<Shipment, "files"> & { order_id: string; files: Attachment[] })[];
  const paths = ships.flatMap((x) => (x.files || []).map((f) => f.path));
  const signed = paths.length ? (await admin.storage.from("proofs").createSignedUrls(paths, 3600)).data || [] : [];
  const url = new Map(paths.map((p, i) => [p, signed[i]?.signedUrl || ""]));
  const msgs = (m.data || []) as { order_id: string; author_type: string; author_name: string; body: string; created_at: string; read_at: string | null }[];
  const mineType = viewer === "customer" ? "customer" : "staff";
  return orders.map((o) => {
    const gm = msgs.filter((x) => x.order_id === o.id);
    const last = gm[gm.length - 1];
    const st = goods.get(o.id);
    return {
      order: { id: o.id, number: o.number, nickname: o.nickname || "", status: o.status, statusLabel: (portal ? ST[o.status as keyof typeof ST]?.portal : ST[o.status as keyof typeof ST]?.label) || o.status, due_date: o.due_date, qty: o.qty, href: href(o.id) },
      goods: st ? { status: st.status, issue_type: st.issue_type, issue_note: st.issue_note, expected: st.expected, updated_at: st.updated_at, supplier: st.supplier || "", supplier_po: st.supplier_po || "", ship_date: st.ship_date || null, by: (st as { updated_by?: string }).updated_by || "" } : NO_GOODS,
      shipments: ships.filter((x) => x.order_id === o.id).map((x) => ({ id: x.id, carrier: x.carrier, tracking: x.tracking, boxes: x.boxes, eta: x.eta, note: x.note, added_by: x.added_by, author_name: x.author_name, created_at: x.created_at,
        track_status: x.track_status || "", track_detail: x.track_detail || "", est_delivery: x.est_delivery || null, delivered_at: x.delivered_at || null, source: x.source || "",
        files: (x.files || []).map((f) => ({ name: f.name, mime: f.mime, size: f.size, url: url.get(f.path) || "" })) })),
      ...(pcsOn.has(o.id) ? { pcs: pcsOn.get(o.id) } : {}),
      ...(viewer === "staff" ? { lines: expectedLines(o) } : {}),
      last: last ? { body: last.body, at: last.created_at, mine: last.author_type === mineType, who: last.author_name } : null,
      unread: gm.filter((x) => x.author_type !== mineType && !x.read_at).length,
    };
  });
}

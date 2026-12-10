import { NextResponse } from "next/server";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { withChosenPhotos } from "@/lib/garmentPhotos";
import { GARMENT_SUP_NAME, photoHostRe, type GarmentSup } from "@/lib/garmentSup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * POST { supplier, rows: [{ style, brand, description, colors, cost, sizes, size_costs, image, color_images }] } (staff):
 * a maker's catalog read off its own site, for suppliers with no API (Dec 10 2026, Nick: AS Colour, "pull the product
 * images… ignore the models and add that catalog in"). Each style is saved like any supplier lookup: matched by brand and
 * style, its chosen photos kept (withChosenPhotos), photos only from that maker's own photo host (photoHostRe).
 */
type Row = { style: string; brand: string; description?: string; colors?: string[]; cost?: number; sizes?: string[]; size_costs?: Record<string, number>; image?: string; color_images?: Record<string, { front?: string; back?: string; side?: string; hex?: string; from?: string }> };
const okUrl = (u?: string) => !u || photoHostRe.test(u);
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v.user || !v.isStaff) return NextResponse.json({ error: "Staff only." }, { status: 403 });
  const b = await req.json().catch(() => ({})) as { supplier?: string; rows?: Row[] };
  const sup = String(b.supplier || "") as GarmentSup;
  if (!(sup in GARMENT_SUP_NAME) || sup === "ss" || sup === "sanmar" || sup === "onestop") return NextResponse.json({ error: "Which supplier?" }, { status: 400 });
  const rows = Array.isArray(b.rows) ? b.rows.slice(0, 1000) : [];
  const admin = createAdminClient(), now = new Date().toISOString();
  const out = { added: 0, updated: 0, skipped: [] as string[] };
  for (const r of rows) {
    const style = String(r.style || "").trim().toUpperCase(), brand = String(r.brand || "").trim();
    const ci = r.color_images || {};
    if (!style || !brand || !Object.keys(ci).length) { out.skipped.push(style || "?"); continue; }
    if (!okUrl(r.image) || Object.values(ci).some((c) => !okUrl(c?.front) || !okUrl(c?.back) || !okUrl(c?.side))) { out.skipped.push(`${style} (photo host)`); continue; }
    const row = {
      style, brand, description: String(r.description || "").slice(0, 200), colors: (r.colors || Object.keys(ci)).map(String),
      cost: Number(r.cost) || 0, sizes: (r.sizes || []).map(String), size_costs: r.size_costs || {}, image: r.image || "",
      color_images: Object.fromEntries(Object.entries(ci).map(([k, c]) => [k, { hex: c.hex || "", front: c.front || "", back: c.back || "", side: c.side || "", from: sup }])),
      supplier: sup, supplier_style: style, synced_at: now,
    };
    const { data: ex } = await admin.from("garments").select("id").ilike("brand", brand).ilike("style", style).maybeSingle();
    const res = ex
      ? await admin.from("garments").update(await withChosenPhotos(admin, (ex as { id: string }).id, row)).eq("id", (ex as { id: string }).id)
      : await admin.from("garments").insert(row);
    if (res.error) { out.skipped.push(`${style} (${res.error.message})`); continue; }
    if (ex) out.updated++; else out.added++;
  }
  return NextResponse.json({ ok: true, ...out });
}

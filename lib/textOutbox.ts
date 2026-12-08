import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Texts sent by the shop's Mac mini through Messages (Nick, Dec 8 2026: "it can just use their own text message service"):
 * the portal queues them here; FBS Texts on the Mac mini (public/texts/sync.sh, every 2 minutes) picks them up
 * (/api/texts/outbox), sends each from Messages and says how it went. Who gets texted, and their numbers, are on the First
 * Shirts page (settings.data.firstShirt.textTo).
 */
export type TextTo = { name: string; email: string; phone: string; on: boolean };
export const WAIT_MIN = 2;
const clean = (s: string) => s.replace(/[\t\r\n]+/g, " ").trim().slice(0, 600);
export const phoneOk = (p: string) => { const d = p.replace(/\D/g, ""); return d.length === 10 ? `+1${d}` : d.length === 11 && d.startsWith("1") ? `+${d}` : ""; };

export async function textTo(admin: SupabaseClient): Promise<TextTo[]> {
  const { data } = await admin.from("settings").select("data").eq("id", 1).maybeSingle();
  const fs = ((data?.data as { firstShirt?: { textTo?: TextTo[] } } | null)?.firstShirt?.textTo) || [];
  return fs;
}

/** queue one text (the same ref is only ever sent once) */
export async function queueText(admin: SupabaseClient, to: string, body: string, ref: string) {
  const h = phoneOk(to); if (!h) return;
  await admin.from("text_outbox").insert({ to_handle: h, body: clean(body), ref }).then(() => null, () => null);
}

/** first shirts waiting on a person more than WAIT_MIN minutes: a text to each approver with a number, once */
export async function escalateFirstShirts(admin: SupabaseClient, base = "https://portal.fbsprint.com") {
  const people = (await textTo(admin)).filter((p) => p.on && phoneOk(p.phone));
  if (!people.length) return;
  const { data } = await admin.from("first_shirt_checks").select("id, order_id, location, by_name, press, ai, updated_at").eq("status", "ask")
    .lt("updated_at", new Date(Date.now() - WAIT_MIN * 60000).toISOString()).gt("updated_at", new Date(Date.now() - 6 * 3600000).toISOString()).limit(20);
  const rows = (data || []) as { id: string; order_id: string; location: string; by_name: string | null; press: string | null; ai: { summary?: string } | null }[];
  if (!rows.length) return;
  const { data: os } = await admin.from("orders").select("id, number, nickname").in("id", [...new Set(rows.map((r) => r.order_id))]);
  const om = new Map(((os || []) as { id: string; number: number; nickname: string | null }[]).map((o) => [o.id, o]));
  for (const r of rows) for (const p of people) {
    const o = om.get(r.order_id);
    await queueText(admin, p.phone, `FBS: first shirt waiting on you. #${o?.number || ""} ${o?.nickname || ""} · ${r.location} (${r.by_name || "press"}${r.press ? `, ${r.press}` : ""}): ${r.ai?.summary || "needs an OK"} ${base}/shop/first-shirts?id=${r.id}`, `firstshirt:${r.id}:${phoneOk(p.phone)}`);
  }
}

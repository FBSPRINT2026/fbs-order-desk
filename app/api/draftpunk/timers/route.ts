import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushTo } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * DraftPunk brew-day timer alerts (migration 368's dp_timer_tick, once a minute, only when one is due, with the sync
 * token): each due timer or addition is pushed to the brewer's phones and marked sent.
 */
export async function GET(req: Request) {
  const admin = createAdminClient();
  const { data: ps } = await admin.from("printavo_sync").select("token").eq("id", 1).single();
  if (!ps || req.headers.get("x-sync-token") !== (ps as { token: string }).token) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const { data } = await admin.from("dp_timer_alerts").select("id, email, title, body, url, key").is("sent_at", null).lte("fire_at", new Date(Date.now() + 20000).toISOString()).order("fire_at").limit(50);
  let sent = 0;
  for (const a of data || []) {
    // claim it first so two ticks never send it twice
    const { data: got } = await admin.from("dp_timer_alerts").update({ sent_at: new Date().toISOString() }).eq("id", a.id).is("sent_at", null).select("id");
    if (!got?.length) continue;
    const r = await pushTo(admin, a.email, { title: a.title, body: a.body, url: a.url || "/draftpunk", tag: `dp-${a.key}` }, "draftpunk");
    sent += r.sent;
    await admin.from("dp_timer_alerts").update({ result: r.devices ? `${r.sent} of ${r.devices}${r.errors.length ? ` · ${r.errors[0]}` : ""}` : "no phone has alerts on" }).eq("id", a.id);
  }
  return NextResponse.json({ ok: true, due: data?.length || 0, sent });
}

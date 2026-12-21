import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { deviceFor } from "@/lib/texts";
import { escalateFirstShirts, phoneOk, textTo } from "@/lib/textOutbox";

export const dynamic = "force-dynamic";

/**
 * The Mac mini's outbox (public/texts/sync.sh step 0; lib/textOutbox.ts).
 * GET → lines "id<TAB>to<TAB>text" to send now (first shirts waiting past 2 minutes are queued first)
 * POST form { id, ok=1 | error } → how it went
 */
export async function GET(req: Request) {
  const admin = createAdminClient();
  const dev = await deviceFor(admin, req);
  if (!dev) return new NextResponse("no", { status: 401 });
  await escalateFirstShirts(admin, new URL(req.url).origin).catch(() => null);
  // stuck "sending" over 10 minutes (the Mac went to sleep mid-send): tried again, up to 3 times
  await admin.from("text_outbox").update({ status: "queued" }).eq("status", "sending").lt("tries", 3).lt("created_at", new Date(Date.now() - 10 * 60000).toISOString());
  const { data } = await admin.from("text_outbox").select("id, to_handle, body, tries").eq("status", "queued").gt("created_at", new Date(Date.now() - 6 * 3600000).toISOString()).order("created_at").limit(10);
  let rows = (data || []) as { id: string; to_handle: string; body: string; tries: number }[];
  // a text to this Mac's own owner goes from the other person's Mac (Dec 21: Nick and Amanda share the Mac mini; a text
  // you send yourself never rings your phone), unless no other Mac has checked in for 10 minutes
  const own = phoneOk((await textTo(admin)).find((p) => p.email.toLowerCase() === String(dev.owner || "").toLowerCase())?.phone || "");
  if (own && rows.some((r) => r.to_handle === own)) {
    const { data: others } = await admin.from("text_devices").select("id").is("revoked_at", null).neq("id", dev.id).gt("last_seen_at", new Date(Date.now() - 10 * 60000).toISOString()).limit(1);
    if ((others || []).length) rows = rows.filter((r) => r.to_handle !== own);
  }
  // claimed one at a time and only while still queued, so two Macs (Nick's and Amanda's, Dec 21) never send the same text
  const mine: typeof rows = [];
  for (const r of rows) {
    const { data: got } = await admin.from("text_outbox").update({ status: "sending", tries: r.tries + 1, device_id: dev.id }).eq("id", r.id).eq("status", "queued").select("id");
    if ((got || []).length) mine.push(r);
  }
  return new NextResponse(mine.map((r) => `${r.id}\t${r.to_handle}\t${r.body.replace(/[\t\r\n]+/g, " ")}`).join("\n") + (mine.length ? "\n" : ""), { headers: { "content-type": "text/plain; charset=utf-8" } });
}

export async function POST(req: Request) {
  const admin = createAdminClient();
  const dev = await deviceFor(admin, req);
  if (!dev) return new NextResponse("no", { status: 401 });
  const f = await req.formData().catch(() => null);
  const id = String(f?.get("id") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Which text?" }, { status: 400 });
  const ok = f?.get("ok") === "1";
  await admin.from("text_outbox").update(ok ? { status: "sent", sent_at: new Date().toISOString(), error: null } : { status: "failed", error: String(f?.get("error") || "").slice(0, 300) }).eq("id", id);
  return NextResponse.json({ ok: true });
}

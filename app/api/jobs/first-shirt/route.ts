import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { jobActor } from "@/lib/jobAccess";
import { getViewer } from "@/lib/supabase/server";
import { checksFor, decide, runCheck, say, type ShirtCheck } from "@/lib/firstShirt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

/**
 * The first-shirt check (lib/firstShirt.ts).
 * GET ?order=<id> → { checks: { [side]: check + photo url } }  (crew phones and staff)
 * POST multipart { order, side, press, lang, photo } → a new check, read by the AI before it answers
 * POST json { id, say } → a message in the check's thread (from the crew: the AI answers)
 * POST json { id, decide: "approved" | "held", note } → staff decide one (Jose, Nick, Amanda)
 */
const sign = async (admin: ReturnType<typeof createAdminClient>, cs: ShirtCheck[]) => {
  const paths = cs.map((c) => c.photo_path);
  const { data } = paths.length ? await admin.storage.from("proofs").createSignedUrls(paths, 3600) : { data: [] };
  const cps = cs.flatMap((c) => (c.closeups || []).map((x) => x.path));
  const { data: cd } = cps.length ? await admin.storage.from("proofs").createSignedUrls(cps, 3600) : { data: [] };
  const cu = new Map(cps.map((p, i) => [p, (cd as { signedUrl: string | null }[] | null)?.[i]?.signedUrl || ""]));
  return cs.map((c, i) => ({ ...c, url: (data as { signedUrl: string | null }[] | null)?.[i]?.signedUrl || "", closeups: (c.closeups || []).map((x) => ({ ...x, url: cu.get(x.path) || "" })) }));
};

export async function GET(req: Request) {
  const who = await jobActor();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  // the office's list (Jose, Nick, Amanda): waiting on a person first, then today's
  if (sp.get("list")) {
    const v = await getViewer();
    if (!v.user || !v.isStaff) return NextResponse.json({ error: "Staff only." }, { status: 403 });
    const admin = createAdminClient();
    const one = sp.get("id") || "";
    const q = admin.from("first_shirt_checks").select("*").order("created_at", { ascending: false });
    const { data } = /^[0-9a-f-]{36}$/i.test(one) ? await q.eq("id", one) : await q.gte("created_at", new Date(Date.now() - 3 * 86400000).toISOString()).limit(80);
    const rows = (data || []) as ShirtCheck[];
    const ids = [...new Set(rows.map((r) => r.order_id))];
    const { data: os } = ids.length ? await admin.from("orders").select("id, number, nickname, groups").in("id", ids) : { data: [] };
    const { groupPictures } = await import("@/lib/mockupFresh");
    const { splitSide } = await import("@/lib/firstShirt");
    const om = new Map(((os || []) as { id: string; number: number; nickname: string | null; groups: unknown[] | null }[]).map((o) => [o.id, o]));
    const refPath = (r: ShirtCheck) => { const o = om.get(r.order_id); const gs = ((o?.groups || []) as Parameters<typeof groupPictures>[0][]); const { group, loc } = splitSide(r.location, gs as { name?: string }[]);
      const g = (group != null ? [gs[group]] : gs).find((x) => ((x as { imprints?: { location: string }[] }).imprints || []).some((im) => im.location === loc)) || gs[0];
      const pics = g ? groupPictures(g, true) : []; return /back|yoke|nape/i.test(loc) && pics.length > 1 ? pics[1] : pics[0] || ""; };
    const refs = rows.map(refPath);
    const { data: rs } = refs.filter(Boolean).length ? await admin.storage.from("proofs").createSignedUrls(refs.map((x) => x || "none"), 3600) : { data: [] };
    const signed = await sign(admin, rows);
    return NextResponse.json({ checks: signed.map((c, i) => ({ ...c, number: om.get(c.order_id)?.number || null, job: om.get(c.order_id)?.nickname || "", ref: refs[i] ? (rs as { signedUrl: string | null }[] | null)?.[i]?.signedUrl || "" : "" })) });
  }
  const order = sp.get("order") || "";
  if (!/^[0-9a-f-]{36}$/i.test(order)) return NextResponse.json({ error: "Which job?" }, { status: 400 });
  const admin = createAdminClient();
  const by = await checksFor(admin, order);
  const signed = await sign(admin, Object.values(by));
  return NextResponse.json({ checks: Object.fromEntries(signed.map((c) => [c.location, c])) });
}

export async function POST(req: Request) {
  const admin = createAdminClient();
  if ((req.headers.get("content-type") || "").includes("multipart/form-data")) {
    const who = await jobActor();
    if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (who.viewAs) return NextResponse.json({ error: "Look only while viewing as someone." }, { status: 403 });
    const f = await req.formData();
    const order = String(f.get("order") || ""), side = String(f.get("side") || "").slice(0, 80), photo = f.get("photo");
    if (!/^[0-9a-f-]{36}$/i.test(order) || !side) return NextResponse.json({ error: "Which job?" }, { status: 400 });
    if (!(photo instanceof Blob) || !photo.size) return NextResponse.json({ error: "Take a photo first." }, { status: 400 });
    if (photo.size > 8_000_000) return NextResponse.json({ error: "That photo is too big. Try again." }, { status: 400 });
    // a close-up the check asked for: added to that check, which looks again with it
    const onto = String(f.get("check") || "");
    if (/^[0-9a-f-]{36}$/i.test(onto)) {
      const { data: ex } = await admin.from("first_shirt_checks").select("id, order_id, closeups").eq("id", onto).maybeSingle();
      if (!ex || ex.order_id !== order) return NextResponse.json({ error: "Which check?" }, { status: 400 });
      const cp = `first-shirt/${order}/${onto}-${Date.now().toString(36)}.jpg`;
      const u = await admin.storage.from("proofs").upload(cp, photo, { contentType: photo.type || "image/jpeg", upsert: false });
      if (u.error) return NextResponse.json({ error: "Couldn't save the photo. Try again." }, { status: 500 });
      const closeups = [...((ex.closeups || []) as unknown[]), { what: String(f.get("what") || "close-up").slice(0, 120), path: cp, at: new Date().toISOString() }];
      await admin.from("first_shirt_checks").update({ closeups, status: "checking", updated_at: new Date().toISOString() }).eq("id", onto);
      const c = await runCheck(admin, onto);
      return NextResponse.json({ check: c ? (await sign(admin, [c]))[0] : null });
    }
    const id = crypto.randomUUID(), path = `first-shirt/${order}/${id}.jpg`;
    const up = await admin.storage.from("proofs").upload(path, photo, { contentType: photo.type || "image/jpeg", upsert: false });
    if (up.error) return NextResponse.json({ error: "Couldn't save the photo. Try again." }, { status: 500 });
    const { error } = await admin.from("first_shirt_checks").insert({ id, order_id: order, location: side, photo_path: path, status: "checking", employee_id: who.employeeId, by_name: who.name, press: String(f.get("press") || "").slice(0, 40) || null, lang: f.get("lang") === "es" ? "es" : "en" });
    if (error) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
    const c = await runCheck(admin, id);
    return NextResponse.json({ check: c ? (await sign(admin, [c]))[0] : null });
  }
  const b = (await req.json().catch(() => ({}))) as { id?: string; say?: string; decide?: "approved" | "held"; note?: string };
  if (!b.id || !/^[0-9a-f-]{36}$/i.test(b.id)) return NextResponse.json({ error: "Which check?" }, { status: 400 });
  if (b.decide) {
    const v = await getViewer("name");
    if (!v.user || !v.isStaff) return NextResponse.json({ error: "Only the office can approve." }, { status: 403 });
    const name = String((v.staff?.name as string) || (v.staff?.full_name as string) || v.email || "Staff").replace(/@.*/, "");
    const c = await decide(admin, b.id, { email: v.email || v.user.email || "", name }, b.decide === "held" ? "held" : "approved", String(b.note || "").trim());
    return NextResponse.json({ check: c ? (await sign(admin, [c as ShirtCheck]))[0] : null });
  }
  const text = String(b.say || "").trim();
  if (!text) return NextResponse.json({ error: "Write something." }, { status: 400 });
  const who = await jobActor();
  if (!who) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const v = who.kind === "staff" ? await getViewer() : null;
  const from = v?.isStaff && !who.employeeId ? "staff" : "crew";
  const c = await say(admin, b.id, { from, who: who.name, text });
  return NextResponse.json({ check: c ? (await sign(admin, [c]))[0] : null });
}

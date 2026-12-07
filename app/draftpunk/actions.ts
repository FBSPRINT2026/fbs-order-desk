"use server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBrewer } from "@/lib/draftpunk/server";
import { libKey } from "@/lib/draftpunk/beersmith";

/**
 * A club admin adds a member: their sign-in is made (confirmed, no email sent from here) and they're put in the club.
 * They then sign in at /draftpunk with their email and the code it sends. Someone who already has a sign-in (a portal
 * customer, staff) is just added to the club.
 */
export async function addMember(rawEmail: string, rawName: string, role: "member" | "admin" = "member"): Promise<{ ok: boolean; msg: string }> {
  const me = await getBrewer();
  if (me.brewer?.club_role !== "admin") return { ok: false, msg: "Only a club admin can add members" };
  const email = rawEmail.trim().toLowerCase(), name = rawName.trim() || email.split("@")[0];
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, msg: "That email doesn't look right" };
  const admin = createAdminClient();
  let userId = "";
  const made = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (made.data.user) userId = made.data.user.id;
  else {
    // already has a sign-in: find it
    for (let page = 1; page <= 20 && !userId; page++) {
      const { data } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      const hit = data?.users.find((u) => (u.email || "").toLowerCase() === email);
      if (hit) userId = hit.id;
      if (!data || data.users.length < 1000) break;
    }
  }
  if (!userId) return { ok: false, msg: made.error?.message || "Couldn't add them" };
  const { error } = await admin.from("dp_brewers").upsert({ user_id: userId, name, club_role: role });
  return error ? { ok: false, msg: error.message } : { ok: true, msg: `${name} is in. They sign in at portal.fbsprint.com/draftpunk with ${email}.` };
}

/** a club admin takes someone out of the club (their recipes stay with their sign-in) */
export async function removeMember(userId: string): Promise<{ ok: boolean; msg: string }> {
  const me = await getBrewer();
  if (me.brewer?.club_role !== "admin") return { ok: false, msg: "Only a club admin can do that" };
  if (userId === me.userId) return { ok: false, msg: "You can't remove yourself" };
  const { error } = await createAdminClient().from("dp_brewers").delete().eq("user_id", userId);
  return error ? { ok: false, msg: error.message } : { ok: true, msg: "Removed from the club" };
}

/** the signed-in brewer's private Tilt logging address (made the first time it's asked for) */
export async function tiltUrl(): Promise<string> {
  const me = await getBrewer();
  if (!me.brewer) return "";
  const admin = createAdminClient();
  const { data } = await admin.from("dp_brewers").select("tilt_key").eq("user_id", me.userId).maybeSingle();
  let key = (data?.tilt_key as string) || "";
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");
    await admin.from("dp_brewers").update({ tilt_key: key }).eq("user_id", me.userId);
  }
  const { SITE_URL } = await import("@/lib/config");
  return `${SITE_URL}/api/draftpunk/tilt/${key}`;
}

/**
 * The club's ingredient library: lists brought in from BeerSmith (its Hops / Fermentables / Yeast / MISC exports, or a
 * backup) are kept once for every member (dp_ingredients with no owner). A name already in the library for that kind
 * is updated with the newer numbers, never added twice. Club admins only; sent in batches by the importer.
 */
export async function addToLibrary(kind: "fermentable" | "hop" | "yeast" | "misc" | "water", items: { name: string; [k: string]: unknown }[]): Promise<{ ok: boolean; added: number; updated: number; msg?: string }> {
  const me = await getBrewer();
  if (me.brewer?.club_role !== "admin") return { ok: false, added: 0, updated: 0, msg: "Only a club admin can add to the club's library" };
  if (!["fermentable", "hop", "yeast", "misc", "water"].includes(kind) || !Array.isArray(items) || items.length > 500) return { ok: false, added: 0, updated: 0, msg: "Send at most 500 at a time" };
  const admin = createAdminClient();
  const names = [...new Set(items.map((i) => String(i.name || "").trim()).filter(Boolean))];
  // what's there already: by its full key (name, maker, country, code); a row saved before makers were kept (no
  // supplier) is filled in by the first item of its name, so a re-import upgrades the library instead of doubling it
  const have = new Map<string, string>(), older = new Map<string, string[]>();
  for (let i = 0; i < names.length; i += 100) {
    const { data } = await admin.from("dp_ingredients").select("id, name, data").is("owner_id", null).eq("kind", kind).in("name", names.slice(i, i + 100));
    for (const r of data || []) {
      const d: Record<string, string> & { name: string } = { ...(r.data as Record<string, string>), name: r.name as string };
      have.set(libKey(d), r.id as string);
      if (kind === "fermentable" && !d.supplier) older.set(d.name.toLowerCase(), [...(older.get(d.name.toLowerCase()) || []), r.id as string]);
    }
  }
  const clean = (i: { name: string; [k: string]: unknown }) => { const d: { name: string; [k: string]: unknown } = { ...i, name: String(i.name).trim() }; if (typeof d.notes === "string" && d.notes.length > 2000) d.notes = d.notes.slice(0, 2000) + "…"; return d; };
  const fresh: { owner_id: null; kind: string; name: string; data: object }[] = [];
  let updated = 0;
  for (const it of items.filter((i) => String(i.name || "").trim())) {
    const d = clean(it), k = libKey(d as { name: string });
    let id = have.get(k);
    if (!id) { const old = older.get(d.name.toLowerCase()); if (old?.length) id = old.shift(); }
    if (id) { if (id !== "new") { await admin.from("dp_ingredients").update({ data: d }).eq("id", id); updated++; } have.set(k, "new"); }
    else { have.set(k, "new"); fresh.push({ owner_id: null, kind, name: d.name, data: d }); }
  }
  if (fresh.length) { const { error } = await admin.from("dp_ingredients").insert(fresh); if (error) return { ok: false, added: 0, updated, msg: error.message }; }
  return { ok: true, added: fresh.length, updated };
}

/**
 * The trophy case: an award the club won, with the picture it was given to use (the AHA's Ninkasi Award artwork; Nick,
 * Nov 24 2026). Club admins only. The picture is kept in the database as the file it was (PNG, JPEG or WebP, up to
 * 2 MB), never in the site's code.
 */
export async function addAward(form: FormData): Promise<{ ok: boolean; msg?: string }> {
  const me = await getBrewer();
  if (me.brewer?.club_role !== "admin") return { ok: false, msg: "Only a club admin can add to the trophy case" };
  const title = String(form.get("title") || "").trim().slice(0, 120);
  const year = Number(form.get("year")) || null;
  const place = String(form.get("place") || "");
  const f = form.get("image");
  if (!title) return { ok: false, msg: "Give the award a name" };
  let image = "";
  if (f && typeof f !== "string" && f.size) {
    if (f.size > 2_000_000) return { ok: false, msg: "The picture must be under 2 MB" };
    const bytes = new Uint8Array(await f.arrayBuffer());
    const type = bytes[0] === 0x89 && bytes[1] === 0x50 ? "image/png" : bytes[0] === 0xff && bytes[1] === 0xd8 ? "image/jpeg" : bytes[8] === 0x57 && bytes[9] === 0x45 ? "image/webp" : "";
    if (!type) return { ok: false, msg: "Use a PNG, JPEG or WebP picture" };
    image = `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  }
  const { error } = await createAdminClient().from("dp_awards").insert({ title, year, place: ["", "gold", "silver", "bronze", "hm", "bos", "ninkasi"].includes(place) ? place : "", image, notes: String(form.get("notes") || "").slice(0, 500), created_by: me.userId });
  return error ? { ok: false, msg: error.message } : { ok: true };
}

export async function removeAward(id: string): Promise<{ ok: boolean; msg?: string }> {
  const me = await getBrewer();
  if (me.brewer?.club_role !== "admin") return { ok: false, msg: "Only a club admin can change the trophy case" };
  const { error } = await createAdminClient().from("dp_awards").delete().eq("id", id);
  return error ? { ok: false, msg: error.message } : { ok: true };
}

/** the trophy case's Edit: mark an award major or not (club admins only) */
export async function setAwardMajor(id: string, major: boolean): Promise<{ ok: boolean; msg?: string }> {
  const me = await getBrewer();
  if (me.brewer?.club_role !== "admin") return { ok: false, msg: "Only a club admin can change the trophy case" };
  const { error } = await createAdminClient().from("dp_awards").update({ major }).eq("id", id);
  return error ? { ok: false, msg: error.message } : { ok: true };
}

/**
 * Set a chamber's Inkbird from the site (Nick, Dec 3 2026: "how can we adjust temp through the site"): tap SET on the
 * chamber's card. Only the chamber's owner; sent to the controller through Tuya, then read back and logged so the card
 * shows what the controller really holds.
 */
export async function setChamberTemp(chamberId: string, f: number): Promise<{ ok: boolean; msg?: string; set?: number; temp?: number }> {
  const me = await getBrewer();
  if (!me.brewer) return { ok: false, msg: "Sign in first" };
  if (!Number.isFinite(f) || f < 28 || f > 100) return { ok: false, msg: "Pick a temperature between 28° and 100°" };
  const { inkbirdSet, inkbirdStatus, tuyaReady } = await import("@/lib/draftpunk/tuya");
  if (!tuyaReady()) return { ok: false, msg: "The Inkbird link isn't set up on the server yet" };
  const admin = createAdminClient();
  const { data: ch } = await admin.from("dp_chambers").select("id, owner_id, name, device_id").eq("id", chamberId).maybeSingle();
  if (!ch || ch.owner_id !== me.userId) return { ok: false, msg: "That chamber isn't yours" };
  if (!ch.device_id) return { ok: false, msg: `${ch.name} has no Inkbird linked` };
  try {
    await inkbirdSet(ch.device_id as string, f);
    const s = await inkbirdStatus(ch.device_id as string);
    const set = s.setF != null ? Math.round(s.setF * 10) / 10 : undefined, temp = s.tempF != null ? Math.round(s.tempF * 10) / 10 : undefined;
    if (temp != null) await admin.from("dp_readings").insert({ owner_id: ch.owner_id, chamber_id: ch.id, source: "inkbird", color: ch.name, temp_f: temp, set_f: set ?? null });
    return { ok: true, set, temp };
  } catch (e) { return { ok: false, msg: (e as Error).message }; }
}

/* ---- the club's blog (Nick, Dec 4 2026: "just to keep track of what we did and what's going on") ---- */
export async function addPost(title: string, body: string, brewId?: string | null): Promise<{ ok: boolean; msg?: string; id?: string }> {
  const me = await getBrewer();
  if (!me.brewer) return { ok: false, msg: "Sign in first" };
  const t = title.trim().slice(0, 160), b = body.trim().slice(0, 20000);
  if (!t && !b) return { ok: false, msg: "Write something first" };
  const { data, error } = await createAdminClient().from("dp_posts").insert({ author_id: me.userId, title: t, body: b, brew_id: brewId || null }).select("id").single();
  return error ? { ok: false, msg: error.message } : { ok: true, id: data.id };
}

export async function editPost(id: string, title: string, body: string): Promise<{ ok: boolean; msg?: string }> {
  const me = await getBrewer();
  if (!me.brewer) return { ok: false, msg: "Sign in first" };
  const db = createAdminClient();
  const { data: p } = await db.from("dp_posts").select("author_id").eq("id", id).maybeSingle();
  if (!p || (p.author_id !== me.userId && me.brewer.club_role !== "admin")) return { ok: false, msg: "Only the writer can change this post" };
  const { error } = await db.from("dp_posts").update({ title: title.trim().slice(0, 160), body: body.trim().slice(0, 20000), updated_at: new Date().toISOString() }).eq("id", id);
  return error ? { ok: false, msg: error.message } : { ok: true };
}

/** takes a post down (hidden, kept) */
export async function removePost(id: string): Promise<{ ok: boolean; msg?: string }> {
  const me = await getBrewer();
  if (!me.brewer) return { ok: false, msg: "Sign in first" };
  const db = createAdminClient();
  const { data: p } = await db.from("dp_posts").select("author_id").eq("id", id).maybeSingle();
  if (!p || (p.author_id !== me.userId && me.brewer.club_role !== "admin")) return { ok: false, msg: "Only the writer can take this post down" };
  const { error } = await db.from("dp_posts").update({ removed_at: new Date().toISOString() }).eq("id", id);
  return error ? { ok: false, msg: error.message } : { ok: true };
}

// ---------- brew-day timer alerts on the phone (Nick, Dec 6 2026: "show the brew day timer if you navigate outside") ----------
/** the push key, to turn alerts on in this phone's home-screen app */
export async function dpPushKey() {
  const { vapidKeys } = await import("@/lib/push");
  const me = await getBrewer();
  if (!me.userId) return { ok: false as const, error: "Sign in first" };
  return { ok: true as const, key: (await vapidKeys(createAdminClient())).publicKey };
}
/** this phone gets the brewer's alerts */
export async function dpSavePushSub(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, device: string) {
  const me = await getBrewer();
  if (!me.userId || !me.email) return { ok: false as const, error: "Sign in first" };
  if (!/^https:\/\//.test(sub?.endpoint || "") || !sub.keys?.p256dh || !sub.keys?.auth) return { ok: false as const, error: "That browser didn't give a usable subscription." };
  const admin = createAdminClient();
  const { error } = await admin.from("push_subs").upsert({ email: me.email.toLowerCase(), endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, device: device.slice(0, 80), app: "draftpunk", last_error: null }, { onConflict: "endpoint" });
  if (error) return { ok: false as const, error: error.message };
  const { pushTo } = await import("@/lib/push");
  await pushTo(admin, me.email, { title: "Draft Punk", body: "Timer alerts are on for this phone.", url: "/draftpunk", tag: "dp-test" }, "draftpunk");
  return { ok: true as const };
}
/** the brew's timers as they stand now: what's due and when; anything not listed (paused, done, ended) is dropped */
export async function dpSyncTimerAlerts(brewId: string, alerts: { key: string; fireAt: number; title: string; body: string }[]) {
  const me = await getBrewer();
  if (!me.userId || !me.email) return { ok: false as const };
  const admin = createAdminClient();
  const { data: b } = await admin.from("dp_brews").select("id").eq("id", brewId).eq("owner_id", me.userId).maybeSingle();
  if (!b) return { ok: false as const };
  // the key carries the time it fires: a timer moved (+5 min, paused and resumed) is a new alert and the old one goes;
  // one already sent is never sent again
  const keep = alerts.filter((a) => a.fireAt > Date.now() - 30000).slice(0, 40).map((a) => ({ ...a, key: `${a.key}@${Math.round(a.fireAt / 1000)}` }));
  const { data: open } = await admin.from("dp_timer_alerts").select("key").eq("brew_id", brewId).is("sent_at", null);
  const drop = (open || []).map((x) => x.key as string).filter((k) => !keep.some((a) => a.key === k));
  if (drop.length) await admin.from("dp_timer_alerts").delete().eq("brew_id", brewId).is("sent_at", null).in("key", drop);
  if (keep.length) await admin.from("dp_timer_alerts").upsert(keep.map((a) => ({ owner_id: me.userId, email: me.email.toLowerCase(), brew_id: brewId, key: a.key, fire_at: new Date(a.fireAt).toISOString(), title: a.title.slice(0, 120), body: a.body.slice(0, 300), url: `/draftpunk/brews/${brewId}`, })), { onConflict: "brew_id,key", ignoreDuplicates: true });
  return { ok: true as const };
}

// ---------- Tilt calibration kept in DraftPunk (Nick, Dec 6 2026) ----------
/** a Tilt color's calibration points */
export async function dpTiltCal(color: string) {
  const me = await getBrewer();
  if (!me.userId) return [];
  const { data } = await createAdminClient().from("dp_tilt_cal").select("points").eq("owner_id", me.userId).eq("color", color).maybeSingle();
  return ((data?.points || []) as import("@/lib/draftpunk/tiltCal").CalPoint[]);
}
/**
 * Calibrate a Tilt: what the liquid really is, against its raw reading (given, or this brew's latest from that Tilt).
 * Every reading of that color on this brew is worked out again; readings on other brews stay as they were. real 0 clears.
 */
export async function dpTiltCalibrate(brewId: string, color: string, real: number, raw?: number) {
  const { addPoint, applyCal } = await import("@/lib/draftpunk/tiltCal");
  type CalPoint = import("@/lib/draftpunk/tiltCal").CalPoint;
  const me = await getBrewer();
  if (!me.userId) return { ok: false as const, error: "Sign in first" };
  const admin = createAdminClient();
  const { data: row } = await admin.from("dp_tilt_cal").select("points").eq("owner_id", me.userId).eq("color", color).maybeSingle();
  let points = ((row?.points || []) as CalPoint[]);
  if (real <= 0) points = [];
  else {
    let r = raw;
    if (!r) {
      const { data: last } = await admin.from("dp_readings").select("sg, raw_sg").eq("brew_id", brewId).eq("source", "tilt").eq("color", color).order("read_at", { ascending: false }).limit(1).maybeSingle();
      r = last ? Number(last.raw_sg ?? last.sg) : undefined;
    }
    if (!r || r < 0.98 || r > 1.2) return { ok: false as const, error: "No reading from this Tilt yet to calibrate against" };
    if (real < 0.98 || real > 1.2) return { ok: false as const, error: "That gravity doesn't look right" };
    points = addPoint(points, { raw: r, real, at: new Date().toISOString() });
  }
  const { error } = await admin.from("dp_tilt_cal").upsert({ owner_id: me.userId, color, points, updated_at: new Date().toISOString() });
  if (error) return { ok: false as const, error: error.message };
  // this brew's readings from that Tilt, worked out again from their raw values
  const { data: rs } = await admin.from("dp_readings").select("id, sg, raw_sg").eq("brew_id", brewId).eq("source", "tilt").eq("color", color).limit(1000);
  for (const x of rs || []) {
    const rawv = Number(x.raw_sg ?? x.sg);
    await admin.from("dp_readings").update({ raw_sg: rawv, sg: Math.round(applyCal(points, rawv) * 10000) / 10000 }).eq("id", x.id);
  }
  return { ok: true as const, points };
}

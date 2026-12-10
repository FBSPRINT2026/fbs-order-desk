"use server";
import { IN_WORK_STATUSES } from "@/lib/pricing";
import { getViewer } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readAll } from "@/lib/readAll";
import { groupPictures } from "@/lib/mockupFresh";
import { colorHex } from "@/lib/inkColors";
import { inkNames, printSizeKey, type Group } from "@/lib/pricing";
import { kindOf, type FilmKind } from "@/lib/filmsUsed";
import { lineColor, mainLine, shirtBg } from "@/lib/mockup";

/**
 * Films (Nick, Dec 2 2026): every screen print and what went on press, marked by Jose in one tap (the Films tool,
 * /shop/films), shown on each order's print and offered again when the same logo comes back ("last time we used this
 * film and where it is"). Rows live in sep_films (lib/filmsUsed.ts).
 */
async function staff() {
  const v = await getViewer();
  if (!v.user || !v.isStaff) throw new Error("Staff only.");
  return { email: String(v.email || "").toLowerCase(), admin: createAdminClient() };
}
const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) });

export type FilmPrint = {
  orderId: string; number: number; job: string; customer: string; customerId: string | null; printed: string; imprintId: string; designId: string | null;
  /** the same film: the same logo at the same spot and size ("" when the print has no logo on file); prints sharing it
   *  are marked together on the Films tool (Nick, Dec 2 2026) */ same: string;
  location: string; inks: { name: string; hex: string }[]; colors: number; pic: string; /** the full-size picture, opened on a tap */ big: string;
  /** the print's own art (signed), drawn on its garment's color (`shirt`, a CSS background) */ art: string; shirt: string; size: string;
  /** the customer sent their own separations for it (Imprint.custSeps) */ theirs: boolean;
  kind: FilmKind | null; where: string; from: number | null; auto: boolean; by: string;
  /** the same logo printed on an earlier job (a hint it may be a reprint; never marked for him) */ before: { number: number; date: string } | null;
};
type FilmRow = { id: string; order_id: string | null; imprint_id: string | null; design_id: string | null; made_by: string; used: boolean; films_at: string | null; dropbox: string; from_order: number | null; result: string; by: string; checked_by: string | null; created_at: string; location: string };

/** every screen print since `since` that went to the press, with what it was marked */
export async function filmPrints(since = "2026-10-01"): Promise<{ ok: true; rows: FilmPrint[] } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const orders = await readAll<{ id: string; number: number; nickname: string | null; groups: Group[] | null; completed_at: string | null; updated_at: string; customer_id: string | null; status: string }>((a, z) =>
      admin.from("orders").select("id, number, nickname, groups, completed_at, updated_at, customer_id, status").in("status", ["production", "fulfillment", "ready", "completed"]).is("declined_at", null).gt("number", 0).gte("created_at", since).order("id").range(a, z));
    const cust = new Map<string, string>(), tests = new Set<string>(), tried = new Set<string>(), films = new Map<string, FilmRow>(), done = new Map<string, string>();
    const cids = [...new Set(orders.map((o) => o.customer_id).filter(Boolean))] as string[];
    for (let i = 0; i < cids.length; i += 300) {
      const { data } = await admin.from("customers").select("id, company, name, is_test").in("id", cids.slice(i, i + 300));
      for (const c of (data || []) as { id: string; company: string | null; name: string | null; is_test: boolean | null }[]) { cust.set(c.id, c.company || c.name || "—"); if (c.is_test) tests.add(c.id); }
    }
    // a test customer's jobs never printed (ABC / XYZ Test Company: Nick, Dec 2 2026)
    const ids = orders.filter((o) => !o.customer_id || !tests.has(o.customer_id)).map((o) => o.id);
    for (let i = 0; i < ids.length; i += 200) {
      const part = ids.slice(i, i + 200);
      const [{ data: fs }, { data: ss }] = await Promise.all([
        admin.from("sep_films").select("id, order_id, imprint_id, design_id, made_by, used, films_at, dropbox, from_order, result, by, checked_by, created_at, location").in("order_id", part).order("created_at"),
        admin.from("production_slots").select("order_id, day, status").in("order_id", part).eq("status", "done"),
      ]);
      // a print's answer is only what was marked on the Films tool (films_at; Nick, Dec 2 2026: "clear all the memory and
      // restart"); a Print Films try from the Separations tab is only the "Print Films was pressed" hint
      for (const f of (fs || []) as FilmRow[]) {
        const k = `${f.order_id}|${f.imprint_id}`, was = films.get(k);
        if (f.films_at && f.used) films.set(k, f);
        else if (f.made_by === "studio" && f.result !== "reset" && (!was || !was.films_at)) { if (!tried.has(k)) tried.add(k); }
      }
      for (const s of (ss || []) as { order_id: string; day: string }[]) if (!done.has(s.order_id) || s.day > done.get(s.order_id)!) done.set(s.order_id, s.day);
    }
    // the picture: the group's mockup (one picture with the front and the back: Nick, Dec 2 2026, "he needs to quickly see
    // the front and the back at the same time"), else the logo's preview, else the print's art as shown (a cream logo
    // alone on a light box can't be seen: #50022)
    const dIds = [...new Set(orders.flatMap((o) => (o.groups || []).flatMap((g) => (g.imprints || []).map((d) => d.design_id).filter(Boolean))))] as string[];
    const prev = new Map<string, string>();
    for (let i = 0; i < dIds.length; i += 300) {
      const { data } = await admin.from("designs").select("id, preview_path").in("id", dIds.slice(i, i + 300));
      for (const d of (data || []) as { id: string; preview_path: string | null }[]) if (d.preview_path) prev.set(d.id, d.preview_path);
    }
    const rows: (FilmPrint & { path: string; artPath: string })[] = [];
    // only jobs that printed: past the press (Fulfillment, Ready, Completed), or still In Production with a run marked done
    const shown = new Set(ids), printed = orders.filter((o) => shown.has(o.id) && (o.status !== "production" || done.has(o.id)));
    for (const o of printed) for (const g of o.groups || []) for (const d of g.imprints || []) {
      if (d.method !== "screen" || g.sample) continue;
      const f = films.get(`${o.id}|${d.id}`);
      const names = inkNames(d.inks || "");
      rows.push({
        orderId: o.id, number: o.number, job: o.nickname || g.name || "", customer: (o.customer_id && cust.get(o.customer_id)) || "—", customerId: o.customer_id,
        printed: done.get(o.id) || (o.completed_at || o.updated_at).slice(0, 10), imprintId: d.id, designId: d.design_id || null,
        same: d.design_id ? `${d.design_id}|${(d.location || "").trim().toLowerCase()}|${printSizeKey(d)}` : "",
        location: d.location || "Print", inks: names.map((n) => ({ name: n, hex: colorHex(n) || "#999999" })), colors: d.colors || names.length || 1,
        path: groupPictures(g)[0] || (d.design_id && prev.get(d.design_id)) || (d as { shownArt?: string }).shownArt || "", pic: "", big: "",
        artPath: (d as { shownArt?: string }).shownArt || (d.design_id && prev.get(d.design_id)) || "", art: "",
        shirt: (() => { const c = lineColor(mainLine(g.lines || [])); return c ? shirtBg(c) : ""; })(), size: d.size || "", theirs: !!d.custSeps?.films?.length,
        kind: f ? kindOf(f.made_by) : d.custSeps?.films?.length ? "customer" : null, where: f?.dropbox || "", from: f?.from_order ?? null,
        auto: !f && tried.has(`${o.id}|${d.id}`), by: f?.checked_by || f?.by || "", before: null,
      });
    }
    // the same logo on an earlier job (in this list): shown as a hint, never marked
    const seen = new Map<string, { number: number; date: string }[]>();
    for (const r of [...rows].sort((a, b) => a.printed.localeCompare(b.printed) || a.number - b.number)) {
      if (!r.same) continue;
      const k = r.same, xs = seen.get(k) || [];
      const prior = xs.filter((x) => x.number !== r.number).pop();
      if (prior) r.before = prior;
      if (!xs.some((x) => x.number === r.number)) xs.push({ number: r.number, date: r.printed });
      seen.set(k, xs);
    }
    const full = (x: string) => x.replace(/-thumb\.png$/, ".png");
    const paths = [...new Set(rows.flatMap((r) => [r.path, full(r.path), r.artPath]).filter(Boolean))];
    const url = new Map<string, string>();
    for (let i = 0; i < paths.length; i += 200) {
      const { data } = await admin.storage.from("proofs").createSignedUrls(paths.slice(i, i + 200), 3600);
      for (const s of data || []) if (s.signedUrl && s.path) url.set(s.path, s.signedUrl);
    }
    return { ok: true, rows: rows.map(({ path, artPath, ...r }) => ({ ...r, pic: url.get(path) || "", big: url.get(full(path)) || url.get(path) || "", art: url.get(artPath) || "" })) };
  } catch (e) { return fail(e); }
}

/** mark what went on press for one print (one tap on the Films tool, or the order's print) */
export async function markFilms(p: { orderId: string; imprintId: string; kind: FilmKind; where?: string; from?: number | null }): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { email, admin } = await staff();
    const { data: o } = await admin.from("orders").select("groups").eq("id", p.orderId).maybeSingle();
    const im = ((o?.groups || []) as Group[]).flatMap((g) => g.imprints || []).find((d) => d.id === p.imprintId);
    if (!im) throw new Error("That print isn't on the order any more.");
    const now = new Date().toISOString(), madeBy = p.kind === "own" ? "illustrator" : p.kind;
    // the answer is a record of its own (films_at), so the Separations tab's Print Films tries stay as they were
    await admin.from("sep_films").update({ used: false }).eq("order_id", p.orderId).eq("imprint_id", p.imprintId).not("films_at", "is", null);
    const { error } = await admin.from("sep_films").insert({
      // not tied to a separation: the Separations tab's own film checks never touch a Films-tool answer
      separation_id: null, order_id: p.orderId, imprint_id: p.imprintId, design_id: im.design_id || null, location: im.location || "",
      made_by: madeBy, result: "ok", used: true, dropbox: (p.where || "").trim().slice(0, 500), from_order: p.from || null,
      colors: im.colors || null, method: "screen", by: email, checked_at: now, checked_by: email, films_at: now,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** a print's where-it-is or old job, typed after the kind was picked */
export async function filmsWhere(p: { orderId: string; imprintId: string; where?: string; from?: number | null }): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const patch: Record<string, unknown> = {};
    if (p.where !== undefined) patch.dropbox = p.where.trim().slice(0, 500);
    if (p.from !== undefined) patch.from_order = p.from || null;
    await admin.from("sep_films").update(patch).eq("order_id", p.orderId).eq("imprint_id", p.imprintId).eq("used", true).not("films_at", "is", null);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export type PrintFilms = { kind: FilmKind | null; where: string; from: number | null; by: string; at: string;
  last: { number: number; orderId: string; kind: FilmKind; where: string; from: number | null; at: string } | null };
/** an order's prints: what went on press, and the last time the same logo printed (a reorder knows where its films are) */
export async function orderFilms(orderId: string): Promise<{ ok: true; prints: Record<string, PrintFilms>; pressing: boolean } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const { data: o } = await admin.from("orders").select("groups, number, status").eq("id", orderId).maybeSingle();
    const ims = ((o?.groups || []) as Group[]).flatMap((g) => g.imprints || []).filter((d) => d.method === "screen");
    const { data: mine } = await admin.from("sep_films").select("imprint_id, made_by, used, dropbox, from_order, checked_by, by, created_at").eq("order_id", orderId).eq("used", true).not("films_at", "is", null);
    const dIds = [...new Set(ims.map((d) => d.design_id).filter(Boolean))] as string[];
    const { data: past } = dIds.length ? await admin.from("sep_films").select("order_id, design_id, location, made_by, dropbox, from_order, created_at").in("design_id", dIds).eq("used", true).not("films_at", "is", null).neq("order_id", orderId).order("created_at", { ascending: false }).limit(200) : { data: [] };
    const pOrders = [...new Set(((past || []) as { order_id: string }[]).map((x) => x.order_id))];
    const { data: nums } = pOrders.length ? await admin.from("orders").select("id, number").in("id", pOrders) : { data: [] };
    const num = new Map(((nums || []) as { id: string; number: number }[]).map((x) => [x.id, x.number]));
    const out: Record<string, PrintFilms> = {};
    for (const d of ims) {
      const m = ((mine || []) as { imprint_id: string; made_by: string; dropbox: string; from_order: number | null; checked_by: string | null; by: string; created_at: string }[]).find((x) => x.imprint_id === d.id);
      // last time: the same logo, the same spot first
      const same = ((past || []) as { order_id: string; design_id: string; location: string; made_by: string; dropbox: string; from_order: number | null; created_at: string }[]).filter((x) => x.design_id === d.design_id);
      const l = same.find((x) => x.location === d.location) || same[0];
      out[d.id] = { kind: m ? kindOf(m.made_by) : d.custSeps?.films?.length ? "customer" : null, where: m?.dropbox || "", from: m?.from_order ?? null, by: m?.checked_by || m?.by || "", at: m?.created_at || "",
        last: l ? { number: num.get(l.order_id) || 0, orderId: l.order_id, kind: kindOf(l.made_by)!, where: l.dropbox || "", from: l.from_order, at: l.created_at } : null };
    }
    // films are only asked about once the job is headed for the press (Nick, Dec 10 2026, #50354: a quote said "Films: not
    // marked yet · Mark what went on press"); a quote still shows what went on press last time, for a reorder
    const pressing = [...IN_WORK_STATUSES, "completed"].includes(String((o as { status?: string } | null)?.status || ""));
    return { ok: true, prints: out, pressing };
  } catch (e) { return fail(e); }
}

export type SepFilmsInfo = { orderId: string; imprintId: string; customerId: string | null; job: string; printed: string; kind: FilmKind | null; where: string; from: number | null };
/** a separation's print as the Films tool sees it: the Separations tab asks the same question at the end (Nick, Dec 2
 *  2026: "when you go into separations… at the end when you fill it out, it's the same logic where you have to select it") */
export async function sepFilmsInfo(sepId: string): Promise<{ ok: true; info: SepFilmsInfo | null } | { ok: false; error: string }> {
  try {
    const { admin } = await staff();
    const { data: s } = await admin.from("separations").select("order_id, imprint_id").eq("id", sepId).maybeSingle();
    if (!s?.order_id || !s.imprint_id) return { ok: true, info: null };
    const [{ data: o }, { data: f }] = await Promise.all([
      admin.from("orders").select("number, nickname, customer_id, completed_at, updated_at, groups").eq("id", s.order_id).maybeSingle(),
      admin.from("sep_films").select("made_by, dropbox, from_order").eq("order_id", s.order_id).eq("imprint_id", s.imprint_id).eq("used", true).not("films_at", "is", null).order("films_at", { ascending: false }).limit(1),
    ]);
    if (!o) return { ok: true, info: null };
    const g = ((o.groups || []) as Group[]).find((x) => (x.imprints || []).some((d) => d.id === s.imprint_id));
    const d = g?.imprints?.find((x) => x.id === s.imprint_id);
    const m = ((f || [])[0] as { made_by: string; dropbox: string; from_order: number | null } | undefined);
    return { ok: true, info: { orderId: s.order_id as string, imprintId: s.imprint_id as string, customerId: (o.customer_id as string) || null, job: (o.nickname as string) || g?.name || "",
      printed: String(o.completed_at || o.updated_at || "").slice(0, 10), kind: m ? kindOf(m.made_by) : d?.custSeps?.films?.length ? "customer" : null, where: m?.dropbox || "", from: m?.from_order ?? null } };
  } catch (e) { return fail(e); }
}

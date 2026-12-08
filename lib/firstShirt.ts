import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { aiState, askClaude, imageTypeOf } from "@/lib/ai/claude";
import { SHOP_CONTEXT } from "@/lib/ai/tasks";
import { approvedFor as approvedArt } from "@/lib/approvedArt";
import { customerMaterial } from "@/lib/customerMaterial";
import { pushTo } from "@/lib/push";
import type { Group } from "@/lib/pricing";

/**
 * The first-shirt check (Nick, Dec 8 2026, after #50280 printed 102 shirts with the bottom of the art cut off: "they
 * should have taken a photo, and AI should generally examine the shirt and say, is this approved… if not, send to someone
 * for approval… it's like a dialogue"). The press operator photographs the first shirt of each print spot; the AI compares
 * it with what the customer approved (the logo, the mockup, the inks, the size, the shirt) and either passes it or sends it
 * to Jose, Nick and Amanda. Every screen print spot needs one before it runs (lib: `spotApproved`, the press timer and
 * /api/jobs/timer). What people decide against the AI is kept and shown to the next check (`lessons`).
 */
export const APPROVERS = ["jose@fbsprint.com", "nicholas@fbsprint.com", "amanda@fbsprint.com"];
export type ShirtLine = { from: "ai" | "crew" | "staff"; who: string; text: string; at: string };
export type ShirtAi = { verdict: "ok" | "ask" | "more"; summary: string; checks: { ok: boolean; warn?: boolean; text: string }[]; fix: string[]; /** close-ups it wants before it decides ("the small logo at the bottom right") */ closeups?: string[]; /** what it was compared against */ basis?: string };
export type ShirtCloseup = { what: string; path: string; at: string };
export type ShirtCheck = { id: string; order_id: string; location: string; photo_path: string; status: "checking" | "more" | "ok" | "ask" | "customer" | "approved" | "held"; sewout_id?: string | null; ai: ShirtAi | null; closeups: ShirtCloseup[]; thread: ShirtLine[]; by_name: string | null; press: string | null; lang: string | null; decided_by: string | null; decided_at: string | null; note: string | null; created_at: string };
export const passed = (s: string) => s === "ok" || s === "approved";

/** a timer side ("Group 2 · Full Back" or "Full Back") → the group (when named) and the print location */
export function splitSide(side: string, groups: Pick<Group, "name">[]): { group: number | null; loc: string } {
  const g = groups.findIndex((x, i) => side.startsWith(`${x.name || `Group ${i + 1}`} · `));
  return g >= 0 ? { group: g, loc: side.slice(((groups[g].name || `Group ${g + 1}`) + " · ").length) } : { group: null, loc: side };
}
const NOT_SCREEN = /embroid|dtf|heat|transfer|dtg|sublim|patch|vinyl/i;
/** does this side of the job print on a screen press (the only ones checked) */
export function isScreenSide(groups: Group[], side: string): boolean {
  const { group, loc } = splitSide(side, groups);
  return (group == null ? groups : [groups[group]]).some((g) => (g.imprints || []).some((im) => im.location === loc && !NOT_SCREEN.test(im.method || "")));
}

/** what the customer approved for this side: each print's spot, size, inks, the shirts, the mockups and logo pictures */
async function approvedFor(admin: SupabaseClient, orderId: string, side: string) {
  const { data: o } = await admin.from("orders").select("id, number, nickname, customer_id, groups, press_check").eq("id", orderId).maybeSingle();
  if (!o) return null;
  const groups = (o.groups || []) as Group[];
  const { group, loc } = splitSide(side, groups);
  const gs = (group == null ? groups : [groups[group]]).filter((g) => (g.imprints || []).some((im) => im.location === loc));
  const prints = gs.flatMap((g) => (g.imprints || []).filter((im) => im.location === loc).map((im) => ({ g, im })));
  const designIds = [...new Set(prints.map((p) => p.im.design_id).filter(Boolean) as string[])];
  const { data: ds } = designIds.length ? await admin.from("designs").select("id, name, preview_path").in("id", designIds) : { data: [] };
  const logos = Object.fromEntries(((ds || []) as { id: string; preview_path: string | null }[]).filter((d) => d.preview_path).map((d) => [d.id, d.preview_path!]));
  const designName = new Map(((ds || []) as { id: string; name: string }[]).map((d) => [d.id, d.name]));
  const shirts = [...new Set(gs.flatMap((g) => (g.lines || []).map((l) => [l.style, l.color].filter(Boolean).join(" "))))].slice(0, 8);
  const lines = prints.map(({ g, im }) => `- ${g.name || "Group"}: ${loc}, ${im.size || "size not set"}, ${im.colors || "?"} color${im.colors === 1 ? "" : "s"}: ${im.inks || "inks not named"}${im.underbase === false ? ", no underbase" : ""}${im.design_id ? `, logo "${designName.get(im.design_id) || ""}"` : ""}${im.notes ? `. Notes: ${im.notes}` : ""}`);
  // what it's compared against, in the order the shop trusts (lib/approvedArt.ts): the approved proof, else the last
  // passed shirt of the same logo, else the order's mockup; with nothing approved, the customer's own files too
  const ref = await approvedArt(admin, orderId, groups, loc, group);
  const pics = { logos: [...new Set(designIds.map((d) => logos[d]).filter(Boolean))].slice(0, 2), mockups: ref.paths };
  return { order: o as { id: string; number: number; nickname: string | null; customer_id: string | null; press_check?: boolean }, loc, shirts, lines, pics, ref, designIds };
}

async function asBase64(admin: SupabaseClient, path: string): Promise<{ media_type: "image/jpeg" | "image/png" | "image/gif" | "image/webp"; data: string } | null> {
  const { data } = await admin.storage.from("proofs").download(path);
  if (!data) return null;
  const b = new Uint8Array(await data.arrayBuffer());
  const t = imageTypeOf(b);
  if (!t || b.length > 4_500_000) return null;
  return { media_type: t, data: Buffer.from(b).toString("base64") };
}

/** the last decisions people made against the AI, for the next check (learning from what staff correct) */
async function lessons(admin: SupabaseClient): Promise<string> {
  const { data } = await admin.from("first_shirt_checks").select("status, ai, note, location").in("status", ["approved", "held"]).not("decided_by", "is", null).order("decided_at", { ascending: false }).limit(40);
  const rows = ((data || []) as { status: string; ai: ShirtAi | null; note: string | null; location: string }[])
    .filter((r) => r.ai && ((r.ai.verdict === "ask" && r.status === "approved") || (r.ai.verdict === "ok" && r.status === "held")) || r.note)
    .slice(0, 12);
  return rows.map((r) => `- The check said "${r.ai?.summary || ""}" (${r.ai?.verdict === "ok" ? "pass" : "ask"}); a person ${r.status === "approved" ? "approved it" : "held it"}${r.note ? `: "${r.note}"` : ""}.`).join("\n");
}

const TOOL = {
  name: "first_shirt",
  description: "The first-shirt check's answer.",
  input_schema: {
    type: "object",
    properties: {
      verdict: { type: "string", enum: ["ok", "ask", "more"], description: "ok: run it. ask: a person needs to look before the run. more: you need close-up photos before you can tell (list them in closeups)." },
      closeups: { type: "array", items: { type: "string" }, description: "With verdict more: each close-up to take, short and plain, where on the shirt and what (\"the small ILSU logo at the bottom right\"). At most 3." },
      summary: { type: "string", description: "One short line for the press operator, in their language." },
      checks: { type: "array", items: { type: "object", properties: { ok: { type: "boolean" }, warn: { type: "boolean", description: "fine to run, but something to do or know" }, text: { type: "string" } }, required: ["ok", "text"] }, description: "3 to 6 short lines: what's there, colors, size and placement, anything to fix." },
      fix: { type: "array", items: { type: "string" }, description: "Simple things the operator should do before running (tape off registration marks), if any." },
    },
    required: ["verdict", "summary", "checks", "fix"],
  },
};
const REPLY_TOOL = {
  name: "first_shirt_reply",
  description: "An answer to the press operator about their first shirt.",
  input_schema: { type: "object", properties: { text: { type: "string" }, verdict: { type: "string", enum: ["same", "ok", "ask"], description: "same: no change. ok: now fine to run. ask: send it to a person." } }, required: ["text", "verdict"] },
};

const SYSTEM = (shop: string, lang: string) => `${shop}

You check the first shirt off a screen printing press before the run, from a phone photo the press operator took, against
what the customer approved. You are a careful, practical press-floor lead, not a perfectionist.

Pass it (verdict ok) when:
- every part of the approved art is printed: nothing missing, nothing cut off at any edge (top, bottom, sides), no
  element left out (a background pattern, small text, a badge or mark, a line of words)
- each ink is about the right color: phone photos, shop lights and flash change colors a lot; only call out a color that
  is clearly the wrong ink (red instead of blue, gold missing, white printed where black should be)
- the size and placement look about right for the size on the order (judge by eye against the shirt; a phone can't measure)

Things that are normal on a first shirt and never a reason to hold it, only something to tell them:
- registration targets / crop marks / crosshairs printed outside the art: tell them to tape them off on the screen
- a test shirt or pallet shirt: a shirt of another color than the order's, or with another job's print or a stamp on it,
  is almost always a test shirt. Judge the print only, say it's a test shirt, never hold it for the shirt's color (the
  wrong blanks are caught when goods are counted in); note the real shirts will look a little different
- glare, wrinkles, the shirt at an angle, the photo cut a little short at the edge of the shirt itself
- slight registration (colors a hair off) that a press operator fixes with micro adjustments: tell them to tighten it

Send it to a person (verdict ask) when something is missing or cut off, a color is the wrong ink, it's clearly the wrong
size or way off placement, it's the wrong art or wrong shirt, it's printed backwards or upside down, or the photo doesn't
show the print well enough to tell (ask for a better photo in that case, still verdict ask).

When the photo is too far away, blurry or dark to tell whether a small part printed right (small text, a small logo or
mark, fine lines, a halftone area), don't guess and don't send it to a person: ask for a close-up of exactly that
(verdict more, closeups: where it is and what it is), up to 3 at a time. Once the close-ups are in, decide ok or ask.
Never ask for a close-up of something you can already see well enough.

Keep every line short and plain, for someone standing at a press with gloves on. Write in ${lang === "es" ? "Spanish (Mexican, simple words)" : "English"}.`;

/** run the AI on a check's photo (and everything said in its thread so far) */
export async function runCheck(admin: SupabaseClient, id: string): Promise<ShirtCheck | null> {
  const { data: row } = await admin.from("first_shirt_checks").select("*").eq("id", id).maybeSingle();
  if (!row) return null;
  const c = row as ShirtCheck;
  const ap = await approvedFor(admin, c.order_id, c.location);
  const { settings, ready, reason } = await aiState(admin);
  const fail = async (why: string) => {
    const ai: ShirtAi = { verdict: "ask", summary: why, checks: [], fix: [] };
    await admin.from("first_shirt_checks").update({ ai, status: "ask", updated_at: new Date().toISOString() }).eq("id", id);
    await notify(admin, { ...c, ai, status: "ask" }, ap?.order.number);
    return { ...c, ai, status: "ask" as const };
  };
  if (!ap) return fail("Couldn't find the order.");
  if (!ready) return fail(reason || "The AI check is off: a person needs to look.");
  const photo = await asBase64(admin, c.photo_path);
  if (!photo) return fail("Couldn't read the photo. A person needs to look.");
  const refs = (await Promise.all([...ap.pics.logos.map((p) => asBase64(admin, p).then((x) => x && { ...x, label: "The approved art (the logo as it prints):" })),
    ...ap.pics.mockups.map((p) => asBase64(admin, p).then((x) => x && { ...x, label: ap.ref.kind === "proof" ? `THE APPROVED PROOF (${ap.ref.basis}): this is what it must match:` : ap.ref.kind === "reorder" ? `The same print as it ran before (${ap.ref.basis}): match this:` : "The order's mockup (not approved by the customer):" }))])).filter(Boolean) as { media_type: "image/jpeg"; data: string; label: string }[];
  // nothing approved: the customer's own files and words count too
  const cm = ap.ref.kind === "mockup" || ap.ref.kind === "none" ? await customerMaterial(admin, c.order_id, ap.order.number, { maxPics: 2, maxDocs: 1 }).catch(() => null) : null;
  if (cm) refs.push(...cm.pics.map((p) => ({ ...p, media_type: p.media_type as "image/jpeg" })));
  if (!refs.length) return fail("This print has no approved art or mockup on file to compare with. A person needs to look.");
  // the logos on it, so a reorder of the same logo compares to this shirt
  if (ap.designIds.length) await admin.from("first_shirt_checks").update({ design_ids: ap.designIds }).eq("id", id);
  const learned = await lessons(admin);
  const r = await askClaude<ShirtAi>({
    task: "first_shirt", model: settings.assistant.ai.model, admin, maxTokens: 1200, timeoutMs: 60_000, ctx: { order_id: c.order_id, by: c.by_name || "crew" },
    system: SYSTEM(SHOP_CONTEXT(settings), c.lang || "en"),
    images: [...refs, { ...photo, label: "The FIRST SHIRT off the press (the photo to check):" }, ...(await Promise.all((c.closeups || []).slice(-6).map((x) => asBase64(admin, x.path).then((p) => p && { ...p, label: `A close-up you asked for (${x.what}):` })))).filter(Boolean) as { media_type: "image/jpeg"; data: string; label: string }[]],
    documents: cm?.docs,
    prompt: [`Job #${ap.order.number} ${ap.order.nickname || ""}, print spot: ${ap.loc}.`, `Compare against: ${ap.ref.basis || "the art on file"}. Start your summary's reasoning from that; say in one check line what you compared against.`,
      ap.ref.comment ? `What the customer wrote when approving: "${ap.ref.comment}"` : "", cm?.text ? `What the customer sent (no proof was approved):\n${cm.text.slice(0, 3000)}` : "", `Shirts on this job: ${ap.shirts.join(", ") || "?"}.`, `What the order says for this spot:`, ...ap.lines,
      learned ? `\nWhat people decided on past checks (follow these):\n${learned}` : "",
      c.thread.length ? `\nThe conversation so far:\n${c.thread.map((t) => `${t.who}: ${t.text}`).join("\n")}` : "",
      `\nCheck the first shirt.`].filter(Boolean).join("\n"),
    tool: TOOL,
  });
  if (!r.ok) return fail(r.off ? "The AI check is off: a person needs to look." : "The AI check didn't answer. A person needs to look.");
  const ai = { ...r.data, basis: ap.ref.basis };
  // close-ups only twice: a third ask goes to a person instead of the press going around in circles
  const asked = (c.closeups || []).length;
  // a press check job: passed by the check, it waits on the customer's OK (the office sends it to them)
  const status = ai.verdict === "ok" ? (ap.order.press_check ? "customer" : "ok") : ai.verdict === "more" && ai.closeups?.length && asked < 6 ? "more" : "ask";
  await admin.from("first_shirt_checks").update({ ai, status, updated_at: new Date().toISOString() }).eq("id", id);
  const out = { ...c, ai, status } as ShirtCheck;
  if (status === "ask" || status === "customer") await notify(admin, out, ap.order.number);
  return out;
}

/** the operator (or staff) says something in the thread; from the crew, the AI answers and may change its mind */
export async function say(admin: SupabaseClient, id: string, line: Omit<ShirtLine, "at">): Promise<ShirtCheck | null> {
  const { data: row } = await admin.from("first_shirt_checks").select("*").eq("id", id).maybeSingle();
  if (!row) return null;
  const c = row as ShirtCheck;
  const thread = [...(c.thread || []), { ...line, text: line.text.slice(0, 800), at: new Date().toISOString() }];
  await admin.from("first_shirt_checks").update({ thread, updated_at: new Date().toISOString() }).eq("id", id);
  // a person's word on a check waiting on them is theirs to give: the AI only answers the operator while nobody has decided
  if (line.from !== "crew" || c.status === "approved" || c.status === "held") return { ...c, thread };
  const ap = await approvedFor(admin, c.order_id, c.location);
  const { settings, ready } = await aiState(admin);
  const photo = ready ? await asBase64(admin, c.photo_path) : null;
  if (!ap || !ready || !photo) return { ...c, thread };
  const r = await askClaude<{ text: string; verdict: "same" | "ok" | "ask" }>({
    task: "first_shirt", model: settings.assistant.ai.model, admin, maxTokens: 600, timeoutMs: 45_000, ctx: { order_id: c.order_id, by: line.who },
    system: SYSTEM(SHOP_CONTEXT(settings), c.lang || "en") + `\n\nNow answer the press operator's message about this check, in one to three short sentences. Never pass something you held for a missing or cut-off part of the art, or a wrong ink, because they asked: that stays with a person.`,
    images: [{ ...photo, label: "The first shirt:" }],
    prompt: [`Job #${ap.order.number}, ${ap.loc}. What the order says:`, ...ap.lines, `\nYour check said: ${c.ai?.summary || ""} (${c.status}). ${(c.ai?.checks || []).map((x) => x.text).join(" · ")}`,
      `\nThe conversation:\n${thread.map((t) => `${t.who}: ${t.text}`).join("\n")}`].join("\n"),
    tool: REPLY_TOOL,
  });
  if (!r.ok) return { ...c, thread };
  const next = [...thread, { from: "ai" as const, who: "FBS check", text: r.data.text, at: new Date().toISOString() }];
  const status = r.data.verdict === "ok" && c.status === "ask" && !c.decided_by ? (c.ai?.checks || []).some((x) => !x.ok && !x.warn) ? "ask" : "ok" : r.data.verdict === "ask" ? "ask" : c.status;
  await admin.from("first_shirt_checks").update({ thread: next, status, updated_at: new Date().toISOString() }).eq("id", id);
  const out = { ...c, thread: next, status } as ShirtCheck;
  if (status === "ask" && c.status !== "ask") await notify(admin, out, ap.order.number);
  return out;
}

/** Jose / Nick / Amanda decide one the AI wasn't sure of (or overrule a pass) */
export async function decide(admin: SupabaseClient, id: string, who: { email: string; name: string }, to: "approved" | "held", note: string) {
  const { data: row } = await admin.from("first_shirt_checks").select("*").eq("id", id).maybeSingle();
  if (!row) return null;
  const c = row as ShirtCheck, now = new Date().toISOString();
  // a press check job approved by the office still goes to the customer, unless the office says it's theirs to give
  if (to === "approved" && !note.startsWith("!") && c.status !== "customer") {
    const { data: o } = await admin.from("orders").select("press_check").eq("id", c.order_id).maybeSingle();
    if (o?.press_check) {
      const thread = [...(c.thread || []), { from: "staff" as const, who: who.name, text: `Looks right. Going to the customer for their press check.${note ? ` ${note}` : ""}`, at: now }];
      await admin.from("first_shirt_checks").update({ status: "customer", thread, updated_at: now }).eq("id", c.id);
      return { ...c, status: "customer" as const, thread };
    }
  }
  note = note.replace(/^!\s*/, "");
  const text = (to === "approved" ? "Approved. Run it." : "Hold it. Don't run yet.") + (note ? ` ${note}` : "");
  const thread = [...(c.thread || []), { from: "staff" as const, who: who.name, text, at: now }];
  await admin.from("first_shirt_checks").update({ status: to, decided_by: who.email, decided_at: now, note: note.slice(0, 400) || null, thread, updated_at: now }).eq("id", id);
  await admin.from("tasks").update({ status: "done", done_at: now, done_by: who.email }).like("ref", `firstshirt:${id}:%`).eq("status", "open");
  return { ...c, status: to, thread };
}

async function notify(admin: SupabaseClient, c: ShirtCheck, number?: number) {
  const title = c.status === "customer" ? `#${number || ""} press check ready to send to the customer · ${c.location}` : `#${number || ""} first shirt waiting on you · ${c.location}`;
  const body = `${c.by_name || "Press"}${c.press ? ` on ${c.press}` : ""}: ${c.ai?.summary || "needs an OK"}`;
  const url = `/shop/first-shirts?id=${c.id}`;
  // who approves: the people switched on under "Texts when one waits" (First Shirts page; Jose off while he's away), else all
  const { textTo } = await import("@/lib/textOutbox");
  const on = (await textTo(admin).catch(() => [])).filter((p) => p.on && p.email).map((p) => p.email);
  await Promise.all((on.length ? on : APPROVERS).map(async (email) => {
    const ref = `firstshirt:${c.id}:${email}`;
    const { data: ex } = await admin.from("tasks").select("id").eq("ref", ref).limit(1);
    if (!ex?.length) await admin.from("tasks").insert({ owner: email, title, notes: body, area: "shop", source: "press", status: "open", order_id: c.order_id, created_by: c.by_name || "press", ref, url });
    await pushTo(admin, email, { title, body, url, tag: `firstshirt-${c.id}` }).catch(() => null);
  }));
}

/** the latest check for each side of a job */
export async function checksFor(admin: SupabaseClient, orderId: string): Promise<Record<string, ShirtCheck>> {
  const { data } = await admin.from("first_shirt_checks").select("*").eq("order_id", orderId).order("created_at", { ascending: false }).limit(60);
  const out: Record<string, ShirtCheck> = {};
  for (const r of (data || []) as ShirtCheck[]) if (!out[r.location]) out[r.location] = r;
  return out;
}

/** the office sends the press check to the customer: the first shirt's photo becomes a sew-out of kind "press" (sent and
 *  answered like any sew-out: lib/sewouts.ts, the Send tool), linked to the check; their answer decides it (pressAnswered) */
export async function pressCheckSewout(admin: SupabaseClient, id: string, by: string): Promise<{ ok: true; sewoutId: string } | { ok: false; error: string }> {
  const { data: row } = await admin.from("first_shirt_checks").select("*").eq("id", id).maybeSingle();
  if (!row) return { ok: false, error: "That check isn't there." };
  const c = row as ShirtCheck;
  if (c.sewout_id) return { ok: true, sewoutId: c.sewout_id };
  const { data: o } = await admin.from("orders").select("groups, press_check_note").eq("id", c.order_id).maybeSingle();
  const groups = ((o?.groups || []) as Group[]);
  const { group, loc } = splitSide(c.location, groups);
  const im = (group == null ? groups : [groups[group]]).flatMap((g) => g.imprints || []).find((x) => x.location === loc);
  if (!im) return { ok: false, error: "That print isn't on the order anymore." };
  const { data: prev } = await admin.from("sewouts").select("id, version, archived_at").eq("order_id", c.order_id).eq("imprint_id", im.id);
  const rows = (prev || []) as { id: string; version: number; archived_at: string | null }[];
  const live = rows.filter((r) => !r.archived_at);
  if (live.length) await admin.from("sewouts").update({ archived_at: new Date().toISOString() }).in("id", live.map((r) => r.id));
  const { data: made, error } = await admin.from("sewouts").insert({ order_id: c.order_id, imprint_id: im.id, design_id: im.design_id || null, kind: "press",
    version: (rows.length ? Math.max(...rows.map((r) => r.version)) : 0) + 1, photo_path: c.photo_path, note: String(o?.press_check_note || "").slice(0, 1000), created_by: by }).select("id").single();
  if (error || !made) return { ok: false, error: error?.message || "Couldn't make the press check." };
  await admin.from("first_shirt_checks").update({ sewout_id: made.id, updated_at: new Date().toISOString() }).eq("id", id);
  await admin.from("order_events").insert({ order_id: c.order_id, kind: "sewout_saved", detail: `Press check (${c.location}) from the first shirt off the press`, actor: by });
  return { ok: true, sewoutId: made.id as string };
}

/** the customer answered a press check (lib/sewouts.ts decideSewout): the press runs, or holds for their changes */
export async function pressAnswered(admin: SupabaseClient, sewoutId: string, decision: "approved" | "changes", who: string, comment: string) {
  const { data: row } = await admin.from("first_shirt_checks").select("*").eq("sewout_id", sewoutId).maybeSingle();
  if (!row) return;
  const c = row as ShirtCheck, now = new Date().toISOString();
  const text = decision === "approved" ? `${who} approved the press check. Run it.${comment ? ` "${comment}"` : ""}` : `${who} asked for changes: "${comment}". Don't run yet.`;
  await admin.from("first_shirt_checks").update({ status: decision === "approved" ? "approved" : "held", decided_by: `customer: ${who}`.slice(0, 120), decided_at: now, thread: [...(c.thread || []), { from: "staff", who: "Customer", text, at: now }], updated_at: now }).eq("id", c.id);
  await admin.from("tasks").update({ status: "done", done_at: now, done_by: "customer" }).like("ref", `firstshirt:${c.id}:%`).eq("status", "open");
}

/** may this side start running: not a screen side, or its latest check passed */
export async function spotApproved(admin: SupabaseClient, orderId: string, side: string): Promise<boolean> {
  const { data: o } = await admin.from("orders").select("groups").eq("id", orderId).maybeSingle();
  if (!o || !isScreenSide((o.groups || []) as Group[], side)) return true;
  const ch = (await checksFor(admin, orderId))[side];
  return !!ch && passed(ch.status);
}

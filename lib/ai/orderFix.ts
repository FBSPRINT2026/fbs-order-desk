import "server-only";
import { printSizeText } from "@/lib/ai/normalize";
import { addressBlock } from "@/lib/addressBlock";
import { cutClean } from "@/lib/sentenceCut";
import type { SupabaseClient } from "@supabase/supabase-js";
import { askClaude } from "@/lib/ai/claude";
import { tidyNewGroups } from "@/lib/tidyGroups";
import { SHOP_CONTEXT } from "@/lib/ai/tasks";
import { fileB64, imgType, orderBrief } from "@/lib/ai/reorderCheck";
import { loadMemories, loadShopRules, shopRulesText } from "@/lib/ai/orderMemory";
import { colorHex } from "@/lib/inkColors";
import { pdfTextServer, pdfSizeGridServer } from "@/lib/pdfTextServer";
import { checkOrderSource } from "@/lib/ai/sourceCheckRun";
import type { SrcFinding } from "@/lib/sourceCheck";
import { persFromNames, splitNames } from "@/lib/persNames";
import { strangeKeys } from "@/lib/orderShape";
import { calcOrder, LOCATIONS, mergeSettings, orderGroups, shapeGroups, SIZES, uid, type GLine, type Group, type Order, type Settings } from "@/lib/pricing";

/**
 * "Did I get everything right?" (Oct 23, Nick: "the right panel… never closes until I say, yes, we've got everything
 * right… or no, we got to make these changes… my team should be able to just talk to you… you should learn from it,
 * just like we did with the separation learning with Jose… I don't want my account manager to have to open up
 * Illustrator"). After Create order makes an order (or any time on an order): staff say what's wrong, in plain words,
 * and it's changed. Order changes are made here; art fixes (one black, solid colors, a hairline) are drawn in the
 * browser (lib/artFix.ts) and noted on the print for the proof. Every correction is kept (ai_suggestions, kind
 * order_correction) for the overnight review, and a lesson for the customer can be remembered.
 */
export type OrderChange = {
  /** print / line / art / order */ what: "print" | "line" | "art" | "order";
  /** the print's or line's id ("order" for the order) */ id: string;
  field: string; value: string;
  /** one plain sentence for staff (and, for art, the customer): "Moved the front up to 3" below the collar" */ say: string;
};
export type FixResult = { reply: string; changes: OrderChange[]; applied: string[]; art: OrderChange[]; lesson?: string; rule?: string };

const PRINT_FIELDS = ["size", "location", "inks", "colors", "drop", "underbase", "confirm", "supplied"];
const ART_ACTIONS = ["one_black", "flatten", "remove_hairline", "distress"];
/** the order's own fields (the order page's Job details and Totals, Oct 23, Nick: "change it to pickup"), each checked here */
const yes = (v: string) => /^(y|true|on|1)/i.test(v);
const ORDER_FIELDS: Record<string, { say: string; set: (v: string) => unknown | undefined }> = {
  due_date: { say: "YYYY-MM-DD", set: (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined) },
  firm: { say: "yes/no", set: (v) => yes(v) },
  delivery_method: { say: "pickup, deliver, ship or tbd (not told yet)", set: (v) => { const k = v.toLowerCase(); return /tbd|not sure|unknown|don.?t know|not told/.test(k) ? "tbd" : /pick/.test(k) ? "pickup" : /deliver/.test(k) ? "deliver" : /ship/.test(k) ? "ship" : undefined; } },
  ship_to: { say: "the address", set: (v) => addressBlock(v).slice(0, 500) },
  nickname: { say: "the job name", set: (v) => (v ? v.slice(0, 120) : undefined) },
  po_number: { say: "the customer's PO number", set: (v) => v.slice(0, 80) },
  production_date: { say: "YYYY-MM-DD or \"\"", set: (v) => (!v ? null : /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined) },
  rush: { say: "yes/no", set: (v) => yes(v) },
  priority: { say: "yes/no (High priority: needs a little more attention, an extra set of eyes; \"high profile\")", set: (v) => yes(v) },
  tax_exempt: { say: "yes/no", set: (v) => yes(v) },
  price_type: { say: "retail or wholesale", set: (v) => (/whole/i.test(v) ? "wholesale" : /retail/i.test(v) ? "retail" : undefined) },
  discount_pct: { say: "percent off, a number", set: (v) => { const n = parseFloat(v); return n >= 0 && n <= 100 ? n : undefined; } },
  waive_setup: { say: "yes/no (no screen and setup charges)", set: (v) => yes(v) },
};
const EXTRAS = ["printed_free", "not_printed_free", "printed_charged", "not_printed_charged", "not_extras"];
/**
 * A line's extras, set the one way the order page sets them (GroupEditor's Extras stamp): extras / extrasPrint /
 * extrasFree, and a free line priced $0. The helper's change "extras" and its free edits both come here (Dec 1 2026,
 * #50211: a free edit wrote extras: "printed_free" on McKenna's extras lines, so nothing priced them at $0 and the
 * order page didn't show the stamp). A value already true/false is left as it is.
 */
function setExtras(l: GLine, v: unknown) {
  if (v == null || typeof v === "boolean") return;
  const s = String(v).trim().toLowerCase();
  if (!EXTRAS.includes(s)) { delete l.extras; return; }
  if (s === "not_extras") { delete l.extras; delete l.extrasPrint; delete l.extrasFree; if (l.priceOverride === 0) l.priceOverride = null; return; }
  const free = /_free$/.test(s);
  l.extras = true; l.extrasPrint = !/^not_printed/.test(s); l.extrasFree = free;
  l.priceOverride = free ? 0 : l.priceOverride === 0 ? null : l.priceOverride;
}

/**
 * Anything else on the order (Oct 27, Nick: "there should be no restrictions on what that create order tool can do. If
 * it's within the context of an order, it should be able to do anything… make all the prices $5… put these two groups
 * together… there's nothing that I shouldn't be able to tell it that I couldn't tell you"): the order as a document the
 * AI edits with JSON Patch operations (RFC 6902), checked and saved like the order page saves it.
 */
const DOC_KEYS = ["groups", "fees", "nickname", "po_number", "due_date", "due_time", "firm", "production_date", "rush", "priority", "priority_note", "delivery_method", "ship_to", "ship_method", "tracking", "notes", "price_type", "tax_exempt", "tax_rate", "discount_pct", "discount_amt", "discount_type", "waive_setup", "order_type"] as const;
const docOf = (o: Record<string, unknown>) => Object.fromEntries(DOC_KEYS.map((k) => [k, o[k] ?? null]));
type PatchOp = { op: "add" | "remove" | "replace" | "move" | "copy"; path: string; from?: string; value?: unknown };
const ptr = (p: string) => p.split("/").slice(1).map((x) => x.replace(/~1/g, "/").replace(/~0/g, "~"));
function getAt(doc: unknown, parts: string[]): unknown { let cur = doc as Record<string, unknown>; for (const k of parts) { if (cur == null || typeof cur !== "object") return undefined; cur = (cur as Record<string, unknown>)[k] as Record<string, unknown>; } return cur; }
/** JSON Patch on a copy of the document: the new document, or why it couldn't */
function patchDoc(doc0: Record<string, unknown>, ops: PatchOp[]): { ok: true; doc: Record<string, unknown> } | { ok: false; error: string } {
  const doc = JSON.parse(JSON.stringify(doc0)) as Record<string, unknown>;
  for (const o of ops) {
    const parts = ptr(String(o.path || ""));
    if (!parts.length || !(DOC_KEYS as readonly string[]).includes(parts[0])) return { ok: false, error: `can't change ${o.path}` };
    const parent = getAt(doc, parts.slice(0, -1)) as Record<string, unknown> | unknown[] | undefined, key = parts[parts.length - 1];
    if (!parent || typeof parent !== "object") return { ok: false, error: `${o.path} isn't there` };
    let value = o.value;
    if (o.op === "move" || o.op === "copy") {
      const fp = ptr(String(o.from || "")), fpar = getAt(doc, fp.slice(0, -1)) as Record<string, unknown> | unknown[] | undefined, fk = fp[fp.length - 1];
      if (!fpar || typeof fpar !== "object") return { ok: false, error: `${o.from} isn't there` };
      value = JSON.parse(JSON.stringify(Array.isArray(fpar) ? fpar[+fk] : fpar[fk]));
      if (value === undefined) return { ok: false, error: `${o.from} isn't there` };
      if (o.op === "move") { if (Array.isArray(fpar)) fpar.splice(+fk, 1); else delete fpar[fk]; }
    }
    if (o.op === "remove") { if (Array.isArray(parent)) { if (!(+key >= 0 && +key < parent.length)) return { ok: false, error: `${o.path} isn't there` }; parent.splice(+key, 1); } else delete parent[key]; continue; }
    if (Array.isArray(parent)) {
      const i = key === "-" ? parent.length : +key;
      if (!(i >= 0 && i <= parent.length)) return { ok: false, error: `${o.path} is out of range` };
      if (o.op === "replace") { if (i >= parent.length) return { ok: false, error: `${o.path} isn't there` }; parent[i] = value; } else parent.splice(i, 0, value);
    } else parent[key] = value;
  }
  // still an order: groups with lines and prints, each with an id
  const gs = doc.groups;
  if (!Array.isArray(gs)) return { ok: false, error: "the groups went missing" };
  for (const g of gs as Group[]) {
    if (!g || typeof g !== "object" || !Array.isArray(g.lines) || !Array.isArray(g.imprints)) return { ok: false, error: "a group lost its lines or prints" };
    if (!g.id) g.id = uid();
    for (const l of g.lines) { if (!l.id) l.id = uid(); if (!l.sizes || typeof l.sizes !== "object") l.sizes = {}; setExtras(l, l.extras as unknown); }
    for (const d of g.imprints) if (!d.id) d.id = uid();
  }
  if (doc.fees != null && !Array.isArray(doc.fees)) return { ok: false, error: "fees must be a list" };
  return { ok: true, doc };
}

/** the order's garment lines with their ids, so a change can point at one */
const sizeRun = (l: Group["lines"][number]) => SIZES.filter((z) => +(l.sizes?.[z] || 0) > 0).map((z) => `${z} ${l.sizes?.[z]}`).join(", ");
const linesText = (groups: Group[]) => groups.map((g, gi) => `Group ${gi + 1}${g.name ? ` "${g.name}"` : ""}: prints ${g.imprints.length ? g.imprints.map((d) => `${d.location} (${d.method})`).join(", ") : "none"}\n` + g.lines.map((l) => `  Line id ${l.id} (group ${gi + 1}): ${[l.brand, l.style].filter(Boolean).join(" ")} ${l.color || ""}, ${Object.values(l.sizes || {}).reduce((a, v) => a + (+(v || 0)), 0)} pcs (${sizeRun(l) || "no sizes"})${l.priceOverride != null && (l.priceOverride as unknown) !== "" ? `, priced $${l.priceOverride} each` : ""}${l.extras ? `, their extras (${l.extrasPrint === false ? "not printed" : "printed"}, ${l.extrasFree === false ? "charged" : "no charge"})` : ""}`).join("\n")).join("\n");

/** what the helper is told first in "Just do what I say" (it outranks everything after it) */
const PLAIN_MODE = `JUST DO WHAT I SAY MODE (this outranks every rule below). Staff are entering this order by hand with you as a fast data-entry helper. Do exactly what they say, right away, and nothing else:
- No checking against the paperwork, no shop rules or habits, no "what the shop taught you", no second-guessing, no extra changes they didn't ask for.
- A file or page dropped in WITH an instruction ("enter page 2 in 3 groups"): do it now, all of it, every line and every group. Dropped with no instruction: say in one line what it is and ask what to do with it.
- Copy what they point at as it's written (styles, colors, sizes, names, thread colors); don't correct or improve it.
- Ask only when you truly can't do it, in one short line.

`;

export async function orderFix(admin: SupabaseClient, s: Settings, orderId: string, by: string, message: string, /** propose: the changes the message asks for, made only when staff say so (a customer's message in the Job Center, lib/ai/messageRead.ts) */ mode: "review" | "change" | "propose", earlier = "",
  /** what staff dropped or pasted in just now (a PDF's pages, a snip, an Outlook email's attachments) */ dropped?: { images: { media_type: "image/jpeg" | "image/png"; data: string; label?: string }[] }): Promise<{ ok: true; r: FixResult } | { ok: false; error: string }> {
  const msg = message.trim().slice(0, dropped?.images.length || /^Dropped an email/.test(message) ? 7000 : 2000);
  if (mode !== "review" && !msg) return { ok: false, error: "Say what to change first." };
  const b = await orderBrief(admin, orderId, false);
  if (!b.ok) return b;
  const { o, images, documents } = b;
  // what staff just dropped in comes first, so it's never crowded out by the order's own files
  const dropPics = (dropped?.images || []).slice(0, 10);
  for (const [i, p] of [...dropPics.entries()].reverse()) images.unshift({ media_type: p.media_type, data: p.data, label: `Staff just dropped this in: ${p.label || `picture ${i + 1}`}` });
  const groups = orderGroups(o as Order);
  // what the customer sent: their mockup and art files on the order, to compare with
  // every file on the order (Oct 27, Nick: "should definitely be able to view the attachment… view the customer's PDF
  // mockup and group…"), not production's own (films, separations, barcodes): pictures and PDFs to look at, and a PDF
  // too big to send is read as text
  const { data: theirs } = await admin.from("art_files").select("name, file_path, category").eq("order_id", orderId).order("created_at").limit(20);
  const PROD = /film|separation|barcode|mailing|label|dst|emb/i;
  let budget = 18 * 1024 * 1024;
  const pdfText: string[] = [];
  for (const f of (theirs || []).filter((x) => !PROD.test(String(x.category || ""))).slice(0, 10)) {
    const t = imgType(f.file_path), who = f.category === "customer_mockup" || f.category === "order_sheet" || !f.category ? "What the customer sent" : "On the order";
    if (t && images.length < 10) { const x = await fileB64(admin, f.file_path); if (x) images.push({ media_type: t, data: x, label: `${who}: ${f.name}` }); continue; }
    if (!/\.(pdf|ai)$/i.test(f.file_path)) continue;
    const { data: blob } = await admin.storage.from("proofs").download(f.file_path);
    if (!blob) continue;
    const buf = Buffer.from(await blob.arrayBuffer());
    if (!buf.subarray(0, 5).toString().startsWith("%PDF")) continue;
    // its size grid read by position (lib/sizeGrid.ts): an empty size box doesn't make the sizes slide a column (Nov 13)
    const gr = await pdfSizeGridServer(buf).catch(() => "");
    if (gr) pdfText.push(`${who}: ${f.name}: its size grid, read by code from where each number stands under the size headers (exact; an empty box is 0, never shift a number to the next size):\n${gr}`);
    if (documents.length < 4 && buf.length <= 15 * 1024 * 1024 && buf.length <= budget) { budget -= buf.length; documents.push({ data: buf.toString("base64"), label: `${who}: ${f.name}` }); continue; }
    const tx = await pdfTextServer(buf).catch(() => "");
    if (tx) pdfText.push(`${who}: ${f.name} (too big to show; its text):\n${tx.slice(0, 12000)}`);
  }
  const { data: cuBp } = o.customer_id ? await admin.from("customers").select("brand_print").eq("id", o.customer_id as string).maybeSingle() : { data: null };
  const hasMask = !!((cuBp?.brand_print || {}) as { distress?: { path?: string } }).distress?.path;
  // "Just do what I say" (orders.helper_plain, migration 280): no customer memory, shop rules or paperwork check, nothing
  // learned from it; the helper does exactly what staff say (Nov 3, Nick: "switch everything off and you're just helping me")
  const { data: hp } = await admin.from("orders").select("helper_plain").eq("id", orderId).maybeSingle();
  const plain = !!hp?.helper_plain;
  const mem = plain ? [] : await loadMemories(admin, (o.customer_id as string) || null).catch(() => []);
  // what the order was made from, and the code's own item-by-item check against it (lib/sourceCheck.ts): a spot, a
  // color, a size run, a style or a logo that isn't what the paperwork says (Oct 31, the MEI carts)
  const sc = mode === "review" && !plain ? await checkOrderSource(admin, o as Order).catch(() => ({ findings: [] as SrcFinding[], source: "" })) : { findings: [] as SrcFinding[], source: "" };
  const prompt = [
    b.text,
    "Garment lines:", linesText(groups),
    ...pdfText.map((x) => `\n${x}`),
    `\nORDER JSON (what an "edit" changes; paths like /groups/0/lines/1/priceOverride, /fees/-, /due_date):\n${JSON.stringify(docOf(o as Record<string, unknown>)).slice(0, 60000)}`,
    sc.source ? `\nWHAT THIS ORDER WAS MADE FROM (the email or ClickUp task, and its files' words):\n${sc.source.slice(0, 8000)}` : "",
    sc.findings.length ? `\nCHECKED BY CODE, ITEM BY ITEM AGAINST THAT PAPERWORK. These don't match: name each one in your reply and give the change that fixes it (a garment the paperwork puts on another spot of an embroidered print is a location change on that print: its spotBy, keyed by the garment's style in lower case with no spaces; any other print: move the line to a group printing at that spot):\n${sc.findings.map((f) => `- ${f.say} (line ids ${f.lineIds.join(", ")})`).join("\n")}` : "",
    mem.length ? `\nWhat the shop has taught you about this customer:\n${mem.slice(0, 15).map((m) => `- ${m.text}`).join("\n")}` : "",
    plain ? "" : shopRulesText(await loadShopRules(admin).catch(() => [])),
    earlier.trim() ? `\nEarlier in this check (already done; the order above already has these changes):\n${earlier.trim().slice(0, 3000)}` : "",
    mode === "review" ? "\nStaff ask: did I get everything right? Compare the order with what the customer sent (their mockup, their PO, their art) and say plainly what doesn't match." : `\nStaff say: ${msg}`,
  ].filter(Boolean).join("\n");
  const r = await askClaude<{ reply: string; changes?: OrderChange[]; lesson?: string; rule?: string }>({
    task: "order_fix", model: s.assistant.ai.model, maxTokens: 16000, timeoutMs: 150_000, admin, images, documents,
    ctx: { order_id: orderId, customer_id: o.customer_id, by },
    tool: { name: "order_fix", description: "What you'll change on the order and its art.", input_schema: { type: "object", properties: {
      reply: { type: "string", description: "Plain words, short: what you found or what you changed. No headings. Name prints by their spot (the Full Front print), never by an id." },
      changes: { type: "array", description: "Each change, one field each.", items: { type: "object", properties: {
        what: { type: "string", enum: ["print", "line", "art", "order"] },
        id: { type: "string", description: "The print id (print and art), the line id (line), or \"order\"" },
        field: { type: "string", description: `print: ${PRINT_FIELDS.join(", ")}. art: ${ART_ACTIONS.join(", ")}. line: extras, sizes, color, price, personalization, group, group_name. order: ${Object.keys(ORDER_FIELDS).join(", ")}` },
        value: { type: "string", description: `size like 11" wide, or 14.5" tall when they give the height (never turn a height into a width); location one of: ${LOCATIONS.join(", ")}; inks comma separated; colors a number; drop inches below the collar ("" = our standard spot); underbase yes/no; confirm (production confirms the print's details on the run, the Reorder Details screen): "both", "size", "ink" or "none" (take it off); art: "yes"; line extras: ${EXTRAS.join(", ")}; line sizes: the line's WHOLE size run after the change, like "S:10, M:12, L:8" (sizes from ${SIZES.join(" ")}; one left out = 0); line color: the garment color name; line personalization: EVERY name on that line's pieces after the change, each with its size, separated by ";", written as the paperwork or staff write them ("Charles / Warehouse Manager (4XL); Jordan / Office Manager (M)"; a name over a title is "Name / Title"), "@ <location>" at the end when it isn't sewn on the Right Chest ("… (L) @ Left Sleeve"), or "none" to take them all off; print supplied (customer supplied transfers: they send their own heat transfers, we press them): "yes", "no", or "yes: <who made them>, <their order #>" like "yes: DTF Dallas, 182715"; line price: the price per piece in dollars like 1.50 ("" = back to the shop's price); line group: the id of another line whose group this line joins, or "new" for a group of its own; line group_name: the name of the group that line is in after the moves ("Left chest", "Sleeve"); order fields: ${Object.entries(ORDER_FIELDS).map(([k, f]) => `${k} ${f.say}`).join("; ")}` },
        say: { type: "string", description: "One plain sentence saying the change, past tense. An art change goes on the customer's proof, so say what we changed and why, in their words: \"Flattened the art to two colors, black and white (there was shading in the black)\", \"Removed the thin white outline around the hawk (too thin to print)\"" },
      }, required: ["what", "id", "field", "value", "say"] } },
      edits: { type: "array", description: "Anything the changes above can't do: add or remove a garment line, a print, a group or a fee; set every price; change a print's method; move things between groups; anything else on the order. JSON Patch operations on the ORDER JSON, with one plain sentence each.", items: { type: "object", properties: {
        say: { type: "string", description: "One plain sentence, past tense: \"Set every garment to $5.00 each\"" },
        ops: { type: "array", items: { type: "object", properties: { op: { type: "string", enum: ["add", "remove", "replace", "move", "copy"] }, path: { type: "string" }, from: { type: "string" }, value: {} }, required: ["op", "path"] } },
      }, required: ["say", "ops"] } },
      lesson: { type: "string", description: "Only when staff corrected something that will come up again with THIS customer (how their art usually comes in, where they like a print): what to remember for their next orders, one or two short sentences (under 400 characters). Empty otherwise." },
      rule: { type: "string", description: "Only when the mistake was the shop's own way of doing things, not this customer's (a print placed far too low, a wrong default): one sentence of the rule that would have prevented it. Empty otherwise." },
    }, required: ["reply", "changes"] } },
    system: `${plain ? PLAIN_MODE : ""}${SHOP_CONTEXT(s)}

You're the AI order helper on this order, working with the shop's account manager like a careful order-entry person: checking it right after it's made, building it up, and changing whatever they ask. Keep every reply short and simple: a few short lines, plain words, no explaining unless asked. Write it to read at a glance: one thing per line, never a paragraph; a garment's name on one line and its sizes on the next ("S 10 · M 30 · L 40"); a question last, on its own line.

FILES OR AN EMAIL STAFF DROP IN (the message starts "Dropped": a PDF, a snip, a picture, or an email from Outlook with its words and attachments; the pictures labeled "Staff just dropped this in"): DON'T change anything yet. Answer in this shape and nothing more (Nov 1, Nick: "replies are too much… need simple"):
  line 1: what it is, a few words ("S&S confirmation #77197764 · 35 pcs", "Email from Kassidy · 1 PDF")
  each garment: its brand, style and color on one line, its sizes on the next ("Next Level 3600 Sand" / "S 25 · M 50 · L 80"); a date or note only if it's in there ("Due 11/30")
  last line: one short question ("Add these?")
SEVERAL FILES DROPPED TOGETHER ("Dropped 3 files together"): ONE answer for all of them, the same shape: line 1 how many and what ("3 S&S confirmations · 750 pcs"); then every garment from all of them, each with its sizes (the same style and color in two files: one garment, sizes added up); last line "Add them all? Put any together, or a group for each?" Then do what staff say: "all in one group" → one group; "a group for each" → a group per file (or per garment), each NAMED by its garment ("Comfort Colors 1717 Pepper"), so they stay apart; "these two together" → just that.
No customer, ship-to, PO or file details, no explaining the order, no second question unless you can't do it without it. A brand-new order's empty starter line (no style, no sizes) is where they go: don't ask about groups then. Garments already on the order go on their lines; new ones go in ONE group. When staff say yes (or name a group), do just that. A supplier's confirmation lists the blanks ordered: its quantities ARE the sizes to print. Don't build the whole order or guess prices unless asked.

Order changes you can make: a garment line's sizes (move quantities to other sizes: give the whole run after the change), its color, its price per piece; its personalization (names on its pieces: field personalization, below); which group a line is in (field group: the id of a line in the group it joins, or "new"): this is how groups are combined or split ("put all the left chest ones together, the sleeve ones together" → move every left-chest line into one left-chest line's group and every sleeve line into one sleeve line's group). A line that joins a group takes that group's prints; a group left with no lines goes away. Name each group you combine (group_name on one of its lines) by what it gets: "Left chest", "Left chest + sleeve"; a print's size, location, inks, number of colors, drop and white underbase; a print's details sent to production to confirm on the run (Reorder Details: "production needs to confirm the details" on a reorder → confirm "both", or just "size" / "ink"; "they confirmed it" / "take it off Reorder Details" → "none"; when staff ask for it without naming one print ("have production confirm these", "the mockups", "this order", "it's a reorder, please confirm"), send a confirm change for EVERY print on the order, not just one. It keeps the details already entered as our best guess and never changes the mockup); a heat transfer print's customer supplied transfers (field supplied: "mark the transfers customer supplied" → "yes" on each heat transfer print, with who made them and their order # when said; never a note for it); extras; the order's job name, PO, due date and firm date, production date, rush, pickup / delivery / ship and the address, retail or wholesale, tax exempt, a discount, no setup charge. When staff ask for one of these, make it; don't say you can't.
ANYTHING ELSE on the order (add or remove lines, prints, groups or fees; every price at once; a print's method; a group's name or its notes; whatever staff ask that's part of the order): make it with "edits", JSON Patch operations on the ORDER JSON (paths into it, array indexes from 0, "-" to add at the end; a new line or print copies the shape of the ones there, with a new short id). Use a field change when one fits, an edit for the rest. Never answer that you can't change something on the order: there's nothing on it you can't change. Only things outside the order (sending the customer an email, ordering goods, Printavo) are for staff to do.

PERSONALIZATION (Nov 10, Nick: "it's not using the add personalization tool"): a name, a title or a number on certain pieces is the line's own personalization, the same as "Add personalization" on the order, charged per name by itself. ALWAYS set it with the line field "personalization" (all of the line's names each time, each with its size), never in a print's notes, a line's note, a print of its own or a field you make up. Personalized pieces of one style and color can share ONE line (its sizes cover every piece, one name per piece), in the group with the logo they get. A personalized line you add by an edit gets its names with a personalization change on it right after.
BUILDING FROM A SHEET (several groups and many lines): make each new group ONE edit (add /groups/- with its name, every one of its lines and its prints in the value), not one edit per line, and build EVERY group the sheet has, never just the first. A line with its own spot (one shirt on the left chest, another on the left sleeve) gets its own print in that group.
COLOR CHANGES (Oct 27, Nick on #40195: "separate the group into two color changes, one with white left chest and one with the blue left chest"): a color change is ONE print that sews (or prints) in a different thread or ink on some of the group's garment colors. It is NOT a new group and NOT a second print: never split the group or copy the print for it. It lives on the print as "inkBy": an object keyed by garment color in lower case ("navy", "black"), each { "<the print's thread or ink as written in its inks>": "<what it changes to>" }. The colors not in inkBy keep the print's own inks. Example for a left chest in "Madeira 1743 Oxford Blue" that goes white on the navy and black polos: {"op":"add","path":"/groups/0/imprints/0/inkBy","value":{"navy":{"Madeira 1743 Oxford Blue":"Madeira 1801 Super White"},"black":{"Madeira 1743 Oxford Blue":"Madeira 1801 Super White"}}}. Use full thread names ("Madeira 1801 Super White"; white is 1801, black 1800 in Polyneon) or ink names as the order writes them. For a screen print also set "inkChanges" on the print to how many garment colors change. To undo a color change, remove "inkBy". The order page then shows the group's lines in sections: A (as printed) and B (the change).

Art fixes you can make (what "art", the print id, value "yes"), drawn on the art itself, no Illustrator:
- one_black: two or more blacks in the art (a gray-black next to pure black) become one solid black.
- flatten: shading, soft edges and in-between colors become the print's solid inks; no gradients (when the print is solid colors).
- remove_hairline: a very thin line that can't print (a hairline stroke or gap between shapes) is taken out.
- distress: the customer's own saved distress texture (their "distress mask") is laid over the art, the shirt showing through. ${hasMask ? "This customer HAS a saved mask." : "This customer has NO saved mask: say so, and that one can be saved from a distressed logo in the Mockup Creator."}
Anything bigger (redrawing art, a new logo, vectorizing a picture) goes to the art department: say so in the reply.
Print drop: "" puts it at our standard spot for the location (a full front sits about 3" below the collar). Keep each "say" short and plain.`,
    prompt,
  });
  if (!r.ok) return { ok: false, error: r.error };
  const printIds = new Set(groups.flatMap((g) => g.imprints.map((i) => i.id))), lineIds = new Set(groups.flatMap((g) => g.lines.map((l) => l.id)));
  const changes = (Array.isArray(r.data.changes) ? r.data.changes : []).filter((c) =>
    (c.what === "print" && printIds.has(c.id) && PRINT_FIELDS.includes(c.field)) ||
    (c.what === "art" && printIds.has(c.id) && ART_ACTIONS.includes(c.field)) ||
    // a personalization can be on a line one of the edits below adds (checked once they're made)
    (c.what === "line" && c.field === "personalization" && !!String(c.value || "").trim()) ||
    (c.what === "line" && lineIds.has(c.id) && ((c.field === "group" && (c.value === "new" || (lineIds.has(c.value) && c.value !== c.id))) || (c.field === "group_name" && !!String(c.value || "").trim()) || (c.field === "extras" && EXTRAS.includes(c.value)) || (c.field === "sizes" && !!parseRun(c.value)) || (c.field === "color" && !!String(c.value || "").trim()) || c.field === "price" || (c.field === "personalization" && !!String(c.value || "").trim()))) ||
    (c.what === "order" && c.field in ORDER_FIELDS)).filter((c) => !sameAsNow(c, groups, o as Order, mode)).slice(0, 150);
  // the edits: each one checked on a copy of the order now (one that wouldn't apply is left out and said so)
  // Each edit is checked on the order as the edits before it left it, the same way they're saved (an edit adding lines to
  // a group an earlier edit made used to be checked against the order without that group). Up to 150 of them: a whole
  // order built from a sheet is one edit per line and print (Nov 3, #40461: 21 lines in 3 logo groups, and only the first
  // 20 edits were kept, without a word, so it stopped partway into the second group every time). Any left out is said.
  let docNow = docOf(o as Record<string, unknown>);
  let skipped = "";
  const allEdits = Array.isArray((r.data as { edits?: unknown }).edits) ? (r.data as { edits: { say?: string; ops?: PatchOp[] }[] }).edits : [];
  const MAX_EDITS = 150;
  for (const e of allEdits.slice(0, MAX_EDITS)) {
    const ops = Array.isArray(e.ops) ? e.ops.slice(0, 200) : [];
    if (!ops.length) continue;
    const t = patchDoc(docNow, ops);
    if (!t.ok) { skipped += ` (Couldn't: ${String(e.say || "a change")}: ${t.error}.)`; continue; }
    // a field the order doesn't have is refused, never kept where nothing reads it (Nov 10: names put in a
    // "personalization" of its own on each line showed nowhere and weren't charged)
    const was = new Set(strangeKeys((docNow as { groups?: unknown }).groups)), made = strangeKeys((t.doc as { groups?: unknown }).groups).filter((k) => !was.has(k));
    if (made.length) { skipped += ` (Couldn't: ${String(e.say || "a change")}: the order has no ${made.join(", ")}${made.some((k) => /pers|name/i.test(k)) ? "; names go on the line's personalization" : ""}.)`; continue; }
    docNow = t.doc;
    changes.push({ what: "order", id: "order", field: "edit", value: JSON.stringify(ops), say: String(e.say || "Changed the order").slice(0, 300) });
  }
  { const nowLines = new Set(((docNow as { groups?: Group[] }).groups || []).flatMap((g) => (g.lines || []).map((l) => l.id)));
    for (let i = changes.length - 1; i >= 0; i--) { const c = changes[i]; if (c.what === "line" && c.field === "personalization" && !nowLines.has(c.id)) changes.splice(i, 1); } }
  if (allEdits.length > MAX_EDITS) skipped += ` (${allEdits.length - MAX_EDITS} more changes weren't made: ask me to finish.)`;
  // what the code found is said whatever the AI wrote
  const found = sc.findings.length ? `Against the paperwork: ${sc.findings.map((f) => f.say).join(" ")}\n\n` : "";
  const res: FixResult = { reply: (found + String(r.data.reply || "") + skipped).slice(0, 2600), changes, applied: [], art: changes.filter((c) => c.what === "art"), lesson: clean(r.data.lesson), rule: clean(r.data.rule) };
  if (mode === "change") {
    const a = await applyChanges(admin, orderId, by, changes.filter((c) => c.what !== "art"));
    if (!a.ok) return a;
    res.applied = a.applied;
    if (!plain) await keepCorrection(admin, o as Order, by, msg, changes, res);
  }
  return { ok: true, r: res };
}

/** the AI's "nothing" ('""', "none", "N/A") is nothing (Oct 23: Remember for theMcKennagroup: "") */
const clean = (x: unknown) => { const t = cutClean(String(x ?? "").trim().replace(/^["'“”\s]+|["'“”\s]+$/g, ""), 600); return t && !/^(none|n\/a|null|nothing|empty)\.?$/i.test(t) ? t : undefined; };

/** "S:10, M:12, L:8" → the size run (null when it isn't one) */
function parseRun(v: string): Partial<Record<(typeof SIZES)[number], number>> | null {
  const out: Partial<Record<(typeof SIZES)[number], number>> = {};
  let n = 0;
  for (const part of String(v || "").split(/[,;]/)) {
    const m = part.trim().match(/^([A-Za-z0-9-]+)\s*[:=x ]\s*(\d+)$/);
    if (!m) { if (part.trim()) return null; continue; }
    const z = SIZES.find((k) => k.toLowerCase() === m[1].toLowerCase());
    if (!z) return null;
    out[z] = +m[2]; n++;
  }
  return n ? out : null;
}

/** a "change" that leaves the order as it is (Oct 23: the check offered "print stays at 3 x 0.7" with a Make this change
 *  button) is dropped, matched on the numbers, not the wording. A check never takes the white underbase off a colored
 *  shirt on its own; only staff saying so does. */
function sameAsNow(c: OrderChange, groups: Group[], o: Order, mode: "review" | "change" | "propose"): boolean {
  const v = String(c.value || "").trim();
  const num = (x: unknown) => { const n = parseFloat(String(x ?? "")); return Number.isFinite(n) ? n : null; };
  if (c.what === "print") {
    const im = groups.flatMap((g) => g.imprints).find((x) => x.id === c.id);
    if (!im) return true;
    if (c.field === "size") return num(v) !== null && num(v) === num(im.size);
    if (c.field === "location") return v.toLowerCase() === String(im.location || "").toLowerCase();
    if (c.field === "colors") return num(v) === num(im.colors);
    if (c.field === "drop") return (num(v) || 0) === (num(im.drop) || 0);
    if (c.field === "inks") { const k = (x: string) => x.toUpperCase().replace(/PANTONE|PMS|\s+/g, "").split(",").filter(Boolean).sort().join(","); return k(v) === k(String(im.inks || "")); }
    if (c.field === "confirm") { const k = v.toLowerCase(), off = /^(none|no|off|done)/.test(k); return off ? !im.confirm : !!im.confirm && !!im.confirm.size === /both|size|place|all/.test(k) && !!im.confirm.ink === /both|ink|color|all/.test(k); }
    if (c.field === "underbase") { const on = /^y|true|on/i.test(v); return on === !!im.underbase || (mode === "review" && !on); }
    if (c.field === "supplied") { const off = /^(n|no|off|false|none)\b/i.test(v); return off ? !im.supplied : !!im.supplied && !/[,;:]/.test(v); }
  }
  if (c.what === "line") {
    const l = groups.flatMap((g) => g.lines).find((x) => x.id === c.id);
    if (!l) return true;
    if (c.field === "sizes") { const run = parseRun(v); return !!run && SIZES.every((z) => +(run[z] || 0) === +(l.sizes?.[z] || 0)); }
    if (c.field === "color") return v.toLowerCase() === String(l.color || "").toLowerCase();
    if (c.field === "personalization") { const now = (l.persList || []).map((e) => `${e.text} (${e.size})`).join("; "); return /^(none|no|off|remove|clear)\.?$/i.test(v) ? !now : now === v; }
    if (c.field === "group_name") return v === String(groups.find((g) => g.lines.some((x) => x.id === c.id))?.name || "");
    if (c.field === "group") { const gOf = (id: string) => groups.findIndex((g) => g.lines.some((x) => x.id === id)); return v === "new" ? groups[gOf(c.id)]?.lines.length === 1 : gOf(v) === gOf(c.id); }
    if (c.field === "price") { const n = parseFloat(v.replace(/[$,]/g, "")); return l.priceOverride != null && (l.priceOverride as unknown) !== "" && Math.abs(+l.priceOverride - n) < 0.005; }
  }
  if (c.what === "order" && c.field === "firm") return /^y|true|on/i.test(v) === !!(o as { firm?: boolean }).firm;
  if (c.what === "order" && (c.field === "rush" || c.field === "priority")) return /^y|true|on/i.test(v) === !!(o as unknown as Record<string, unknown>)[c.field];
  if (c.what === "order" && c.field === "due_date") return v === String((o as { due_date?: string }).due_date || "").slice(0, 10);
  return false;
}

/** the order changes (not art): print fields, their extras, the date */
export async function applyChanges(admin: SupabaseClient, orderId: string, by: string, changes: OrderChange[], /** said in the order's history: "From Peter's message, Nov 12" */ why = "Changed when it was checked"): Promise<{ ok: true; applied: string[] } | { ok: false; error: string }> {
  if (!changes.length) return { ok: true, applied: [] };
  const { data: o } = await admin.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (!o) return { ok: false, error: "Order not found." };
  let groups = (o.groups || []) as Group[];
  const patch: Record<string, unknown> = {}, applied: string[] = [];
  // the edits first, on the order as a document (then the field changes on what they left)
  const edits = changes.filter((c) => c.what === "order" && c.field === "edit");
  if (edits.length) {
    let doc = docOf(o as Record<string, unknown>);
    for (const c of edits) {
      let ops: PatchOp[] = []; try { ops = JSON.parse(c.value) as PatchOp[]; } catch { continue; }
      const t = patchDoc(doc, ops); if (!t.ok) continue;
      doc = t.doc; applied.push(c.say);
    }
    groups = shapeGroups(doc.groups as Group[]);
    for (const k of DOC_KEYS) if (k !== "groups" && JSON.stringify(doc[k] ?? null) !== JSON.stringify((o as Record<string, unknown>)[k] ?? null)) patch[k] = doc[k];
    changes = changes.filter((c) => !(c.what === "order" && c.field === "edit"));
  }
  // group names after the moves (the line's group is where it ends up)
  for (const c of [...changes.filter((x) => x.field !== "group_name"), ...changes.filter((x) => x.field === "group_name")]) {
    const v = String(c.value || "").trim().slice(0, 120);
    if (c.what === "print") {
      const im = groups.flatMap((g) => g.imprints).find((x) => x.id === c.id);
      if (!im) continue;
      if (c.field === "size") { const n = parseFloat(v.replace(/^[a-z:\s]+/i, "")); if (!(n > 0 && n < 30)) continue; im.size = printSizeText(v); im.sizeFrom = "staff"; } // a height stays a height (#50046)
      else if (c.field === "location") { if (!(LOCATIONS as readonly string[]).includes(v)) continue; im.location = v; }
      else if (c.field === "inks") {
        im.inks = v;
        // the logo is painted in its picked inks (inkMap, from the Mockup Creator): the new inks, in the same order, so
        // the order page and the mockup show them (Oct 23, Nick: "it did it, but it doesn't update… on the left")
        const names = v.split(",").map((t) => t.trim()).filter(Boolean);
        if (im.inkMap?.map) { const keys = Object.keys(im.inkMap.map); keys.forEach((k, i) => { const n = names[i]; if (!n) return; const hx = colorHex(n); im.inkMap!.map[k] = { ...im.inkMap!.map[k], name: n, ...(hx ? { hex: hx } : {}) }; }); }
      }
      else if (c.field === "colors") { const n = parseInt(v, 10); if (!(n > 0 && n < 13)) continue; im.colors = n; }
      else if (c.field === "drop") { const n = parseFloat(v); im.drop = n > 0 && n < 20 ? String(n) : ""; }
      else if (c.field === "underbase") { im.underbase = /^y|true|on/i.test(v); }
      // customer supplied transfers (Oct 31, #40328: "mark the transfers as customer supplied for MEI" changed the order's
      // notes instead): "yes", "no", or "yes: DTF Dallas, 182715" (who made them, their order #)
      else if (c.field === "supplied") {
        if (/^(n|no|off|false|none)\b/i.test(v)) delete im.supplied;
        else { const m = v.replace(/^(y|yes|on|true)\b[:\s,-]*/i, "").split(/\s*[,;]\s*/); const by = (m[0] || "").trim(), ref = (m[1] || "").replace(/^#|^order\s*#?\s*/i, "").trim(); im.method = "dtf"; im.supplied = { ...(im.supplied || {}), ...(by ? { by: by.slice(0, 60) } : {}), ...(ref ? { ref: ref.slice(0, 60) } : {}) }; }
      }
      // Reorder Details (Oct 23, Nick: "this is a reorder, but I need production to confirm the details… like the furry
      // feline, 40093"): the print waits for production to confirm its size and placement and/or inks on the run
      else if (c.field === "confirm") {
        const k = v.toLowerCase();
        if (/^(none|no|off|done)/.test(k)) { delete im.confirm; im.visualOnly = false; }
        else { const size = /both|size|place|all/.test(k), ink = /both|ink|color|all/.test(k); if (!size && !ink) continue; im.confirm = { size, ink, why: "Asked in the Order chat: production confirms on the run", filled: { by: `${by}, in the Order chat (what's on the order now)`, at: new Date().toISOString() } }; im.visualOnly = true; delete (im as { confirmed?: unknown }).confirmed; }
      }
      else continue;
      // not added to the print's notes (Oct 23: they showed on the customer's proof); the order's history keeps it
    } else if (c.what === "line") {
      const l = groups.flatMap((g) => g.lines).find((x) => x.id === c.id);
      if (!l) continue;
      if (c.field === "group") {
        // combine / split groups (Oct 27, Nick on #40191: "there just should be two groups, the ones that get the left chest
        // and the ones that get the sleeve"): the line leaves its group for the other line's (or a new one with its prints)
        const from = groups.find((g) => g.lines.some((x) => x.id === l.id));
        const to = v === "new" ? null : groups.find((g) => g.lines.some((x) => x.id === v));
        if (!from || from === to || (v !== "new" && !to)) continue;
        from.lines = from.lines.filter((x) => x.id !== l.id);
        if (to) to.lines.push(l);
        else { const ng = JSON.parse(JSON.stringify(from)) as Group; ng.id = uid(); ng.name = ""; ng.lines = [l]; ng.imprints = ng.imprints.map((d) => ({ ...d, id: uid() })); delete (ng as { mockupAt?: unknown }).mockupAt; delete (ng as { mockupThumbs?: unknown }).mockupThumbs; groups.splice(groups.indexOf(from) + 1, 0, ng); }
        if (!from.lines.length) groups.splice(groups.indexOf(from), 1);
      }
      else if (c.field === "group_name") { const g = groups.find((x) => x.lines.some((y) => y.id === l.id)); if (!g || !v) continue; g.name = v.slice(0, 80); }
      else if (c.field === "sizes") { const run = parseRun(v); if (!run) continue; l.sizes = run; if (Object.keys(run).some((z) => z !== "OS")) delete l.oneSize; else if (run.OS) l.oneSize = true; }
      else if (c.field === "color") { if (!v) continue; l.color = v; }
      else if (c.field === "personalization") {
        const raw = String(c.value || "").trim().slice(0, 4000);
        if (/^(none|no|off|remove|clear)\.?$/i.test(raw)) { delete l.persList; delete l.pers; continue; }
        const at = raw.match(/\s*@\s*([^;()]+)$/);
        const { list } = persFromNames(l, splitNames(at ? raw.slice(0, at.index) : raw).map((n) => n.replace(/\s*@\s*[^;()]+$/, "")), at?.[1].trim());
        if (!list.length) continue;
        l.persList = list; delete l.pers;
      }
      else if (c.field === "price") { const n = parseFloat(v.replace(/[$,]/g, "")); if (v && !(n >= 0 && n < 10000)) continue; l.priceOverride = v ? Math.round(n * 100) / 100 : null; }
      else setExtras(l, v);
    } else if (c.what === "order") {
      const f = ORDER_FIELDS[c.field];
      const x = f ? f.set(v) : undefined;
      if (x === undefined) continue;
      patch[c.field] = x;
    }
    applied.push(c.say);
  }
  if (!applied.length) return { ok: true, applied };
  groups = tidyNewGroups((o.groups || []) as Group[], groups);
  // the totals follow (sizes or extras change the price), like the order page's save
  const { data: full } = await admin.from("orders").select("*").eq("id", orderId).maybeSingle();
  const { data: st } = await admin.from("settings").select("data").eq("id", 1).maybeSingle();
  let money: Record<string, number> = {};
  try { if (full) { const c = calcOrder({ ...(full as Order), groups, ...patch } as Order, mergeSettings(st?.data)); money = { total: c.total, qty: c.qty }; } } catch { /* the page's next save fixes it */ }
  const { error } = await admin.from("orders").update({ groups, ...patch, ...money }).eq("id", orderId);
  if (error) return { ok: false, error: error.message };
  await admin.from("order_events").insert({ order_id: orderId, kind: "edited", detail: `${why}: ${applied.join("; ")}`.slice(0, 2000), actor: by });
  return { ok: true, applied };
}

/** one correction, kept for the overnight review (and the order's history) */
export async function keepCorrection(admin: SupabaseClient, o: Pick<Order, "id" | "number" | "customer_id" | "nickname">, by: string, said: string, changes: OrderChange[], res?: Pick<FixResult, "lesson" | "rule">) {
  if (!changes.length && !said) return;
  await admin.from("ai_suggestions").insert({
    kind: "order_correction", source: "staff", status: "open", priority: 3, order_id: o.id, customer_id: o.customer_id || null,
    title: `Corrected #${o.number}${o.nickname ? ` ${o.nickname}` : ""}`.slice(0, 200), body: (said || changes.map((c) => c.say).join("; ")).slice(0, 300),
    payload: { by, said, changes, lesson: res?.lesson || null, rule: res?.rule || null, at: new Date().toISOString() },
  });
}


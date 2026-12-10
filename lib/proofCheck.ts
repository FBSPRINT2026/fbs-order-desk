import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { aiState, askClaude, imageTypeOf } from "@/lib/ai/claude";
import { SHOP_CONTEXT } from "@/lib/ai/tasks";
import { customerMaterial, orderSpec } from "@/lib/customerMaterial";
import { groupPictures } from "@/lib/mockupFresh";
import type { Group } from "@/lib/pricing";

/**
 * The check on Send (Nick, Dec 8 2026: "one last check independent AI check… runs quickly when we click send to customer…
 * from there out the proof is the bible"; "look for things like misspellings, the wrong year… names misspelling"). Before a
 * proof goes, a separate read of the proof pictures against what the customer actually sent (their email or portal order,
 * PO, art and mockups: lib/customerMaterial.ts) and the order as entered: every part of their art there, nothing cut off,
 * the inks they named, sizes and spots, shirt colors, quantities, and every word spelled right with the right year. Only
 * real mistakes, never taste. Kept in proof_checks, with the reason when it's sent anyway.
 */
export type ProofIssue = { level: "stop" | "check"; where: string; text: string };
export type ProofResult = { ok: boolean; summary: string; issues: ProofIssue[]; compared: string };

const TOOL = {
  name: "proof_check",
  description: "What's wrong with this proof before it goes to the customer, if anything.",
  input_schema: {
    type: "object",
    properties: {
      summary: { type: "string", description: "One short line." },
      compared: { type: "string", description: "What you compared the proof with, in a few words (\"Andrew's email of Dec 2 and their PO 11885\")." },
      issues: { type: "array", items: { type: "object", properties: {
        level: { type: "string", enum: ["stop", "check"], description: "stop: a clear mistake (misspelled word, wrong year, wrong PMS, missing art, wrong shirt color, cut-off art). check: worth a look, not sure." },
        where: { type: "string", description: "Which group / print / mockup, short." },
        text: { type: "string", description: "The mistake and the fix, in under 15 words (\"Says TERRI McNABB; her photo says TERRIE McNABB\")." } }, required: ["level", "where", "text"] } },
    },
    required: ["summary", "compared", "issues"],
  },
};

const SYSTEM = (shop: string, today: string) => `${shop}

You are the last check on a proof (mockups) before it is emailed to the customer for approval. Once they approve it, the
proof is what everything is printed from, so a mistake here becomes a mistake on every shirt. You did not make this proof;
read it fresh, the way a careful customer would, and compare it with what the customer sent and the order as entered.

Look for real mistakes only:
- Spelling: every word printed on the mockups (team names, people's names, places, slogans). A name or word spelled
  differently from how the customer wrote it is a stop.
- The year and dates: today is ${today}. A design for this season that says last year (2026 in early 2027 is a common
  habit typo), an event date that doesn't match what they wrote, a "Class of" year that doesn't fit, is a stop. Don't
  flag a year that is clearly on purpose (an "Est. 1998", an anniversary, a reunion).
- Names lists: names on the order (personalization) spelled the same as the customer's list.
- Art: every element of their art there, nothing cut off or covered, nothing added they didn't ask for.
- Inks and colors: PMS numbers or ink colors they named, matched on the mockup and in the order's inks.
- Spots and sizes: the print locations and sizes they asked for; the shirt styles and colors they asked for.
- Quantities: the sizes and totals on the order match their PO or message, when they gave them.

Never flag a style or taste choice, a layout nobody specified, or something you can't see well enough to be sure (that's a
"check", not a stop). If the customer sent nothing to compare with, check spelling, the year and the art only, and say so.

Be brief (Nick, Dec 10 2026: "it did a good job… fixed a problem that I missed… I just don't need it to be so much"):
- List only what is wrong. Never list something that matches, something you then decide "is fine", or a confusing note in
  their message you worked out yourself. If you'd end a line with "so this is fine", leave the line out.
- No recommendations, no "confirm this is intended", no sizes or wording you'd prefer. A size is only an issue when it
  differs from a size the customer asked for.
- Each line: the mistake and the fix, under 15 words. Usually 0 to 2 lines. No issues: an empty list.`;

export async function proofCheck(admin: SupabaseClient, orderId: string, by: string): Promise<ProofResult & { id: string | null }> {
  const { data: o } = await admin.from("orders").select("id, number, nickname, groups").eq("id", orderId).maybeSingle();
  const save = async (r: ProofResult) => {
    const { data } = await admin.from("proof_checks").insert({ order_id: orderId, result: r, ok: r.ok, by_email: by }).select("id").maybeSingle();
    return { ...r, id: (data?.id as string) || null };
  };
  if (!o) return save({ ok: true, summary: "Couldn't find the order to check.", issues: [], compared: "" });
  const groups = (o.groups || []) as Group[];
  const { settings, ready } = await aiState(admin);
  if (!ready) return { ok: true, summary: "The AI check is off.", issues: [], compared: "", id: null };
  // the proof as it goes: each group's mockup pictures
  const proofPaths = [...new Set(groups.flatMap((g) => groupPictures(g, true).slice(0, 2)))].slice(0, 8);
  const proofPics = (await Promise.all(proofPaths.map(async (p, i) => {
    const { data } = await admin.storage.from("proofs").download(p);
    if (!data) return null;
    const b = new Uint8Array(await data.arrayBuffer()), t = imageTypeOf(b);
    return t && b.length < 4_500_000 ? { media_type: t, data: Buffer.from(b).toString("base64"), label: `PROOF mockup ${i + 1} (what the customer will approve):` } : null;
  }))).filter(Boolean) as { media_type: "image/png"; data: string; label: string }[];
  if (!proofPics.length) return save({ ok: true, summary: "No mockup pictures to check.", issues: [], compared: "" });
  const cm = await customerMaterial(admin, orderId, Number(o.number) || 0, { maxPics: 3, maxDocs: 2 });
  const today = new Date().toLocaleDateString("en-US", { timeZone: "America/Chicago", year: "numeric", month: "long", day: "numeric" });
  const r = await askClaude<{ summary: string; compared: string; issues: ProofIssue[] }>({
    task: "proof_check", model: settings.assistant.ai.model, admin, maxTokens: 1500, timeoutMs: 60_000, ctx: { order_id: orderId, by },
    system: SYSTEM(SHOP_CONTEXT(settings), today),
    images: [...cm.pics, ...proofPics], documents: cm.docs,
    prompt: [`Order #${o.number} ${o.nickname || ""}.`, `\nThe order as entered:\n${orderSpec(groups)}`,
      cm.text ? `\nWhat the customer sent (their words):\n${cm.text}` : "\nThe customer sent nothing in writing on this order.",
      cm.otherFiles.length ? `Other files they sent (not shown): ${cm.otherFiles.join(", ")}` : "",
      `\nCheck the proof mockups.`].filter(Boolean).join("\n"),
    tool: TOOL,
  });
  if (!r.ok) return { ok: true, summary: "The check didn't answer in time.", issues: [], compared: "", id: null };
  const issues = (r.data.issues || []).slice(0, 12);
  return save({ ok: !issues.some((x) => x.level === "stop"), summary: r.data.summary, issues, compared: r.data.compared });
}

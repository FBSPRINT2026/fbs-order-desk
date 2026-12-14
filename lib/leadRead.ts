import type { SupabaseClient } from "@supabase/supabase-js";
import { askClaude } from "@/lib/ai/claude";
import { mergeSettings } from "@/lib/pricing";

/**
 * A website quote request, read the way a person would (Dec 14 2026, Nick: "the way the quote requests are coming in is
 * almost impossible to read… it's putting it in the notes of an order… the quote request comes in as information filled
 * out"). Two parts, kept on the request's site_requests row:
 *  - `form`: what they typed in each box of the form (saved as sent since Dec 14; older requests are read back from the
 *    text the form made, `parseLeadNotes`).
 *  - `read`: the AI's reading of the whole thing: one line of what they want, the facts a quote needs (pieces, garment,
 *    whose blanks, prints, art, dates, pickup or ship, anything unusual about timing), the questions they asked, extra
 *    addresses to copy, what needs a careful look, and whether it only adds to a request they sent before (folded into
 *    that one in Leads, never a second lead). Worked out once (`LEAD_READ_REV` re-reads them when the rules change).
 */
export const LEAD_READ_REV = 1;

export type LeadForm = {
  name: string; company: string; email: string; phone: string; kind: string; site: string; monthly: string;
  needs: string[]; qty: string; garment: string; by: string; message: string; account: boolean; isNew: boolean;
};
export type LeadRead = {
  rev: number; summary: string; flags: string[];
  service: string; qty: string; garment: string; blanks: "theirs" | "ours" | ""; prints: string; colors: string; art: string;
  needBy: string; delivery: "pickup" | "ship" | "deliver" | ""; deliveryNote: string; timing: string; sample: string;
  questions: string[]; cc: string[]; followUpOf: number | null;
};

const HEAD: [RegExp, (f: LeadForm, m: RegExpMatchArray) => void][] = [
  [/^They are a: (.+)$/, (f, m) => { f.kind = m[1]; }],
  [/^Website: (.+)$/, (f, m) => { f.site = m[1]; }],
  [/^About (.+) pieces a month$/, (f, m) => { f.monthly = m[1]; }],
  [/^Needs: (.+)$/, (f, m) => { f.needs = m[1].split(/,\s*/).filter(Boolean); }],
  [/^(.{1,40}) pieces$/, (f, m) => { f.qty = m[1]; }],
  [/^Garment: (.+)$/, (f, m) => { f.garment = m[1]; }],
  [/^Needed by (\d{4}-\d{2}-\d{2})$/, (f, m) => { f.by = m[1]; }],
];

/** the boxes of the form, read back from the text the website form wrote (app/site/actions.ts) */
export function parseLeadNotes(notes: string): LeadForm {
  const f: LeadForm = { name: "", company: "", email: "", phone: "", kind: "", site: "", monthly: "", needs: [], qty: "", garment: "", by: "", message: "", account: false, isNew: false };
  const ls = String(notes || "").split("\n");
  let i = 0;
  if (/^(Quote request from the website|Wants to set up an account)/.test(ls[0] || "")) {
    f.account = /^Wants to set up an account/.test(ls[0]); f.isNew = /a new customer/.test(ls[0]); i = 1;
    const who = (ls[1] || "").split(" · ");
    const nc = who[0] || "", cut = nc.indexOf(", ");
    f.name = cut > 0 ? nc.slice(0, cut) : nc; f.company = cut > 0 ? nc.slice(cut + 2) : "";
    f.email = (who.find((x) => /@/.test(x)) || "").trim(); f.phone = (who.slice(1).find((x) => !/@/.test(x)) || "").trim();
    i = 2;
  }
  for (; i < ls.length; i++) {
    const h = HEAD.find(([re]) => re.test(ls[i]));
    if (!h) break;
    h[1](f, ls[i].match(h[0])!);
  }
  f.message = ls.slice(i).join("\n").trim();
  return f;
}

/** the form as one text for reading */
export const leadText = (f: LeadForm) => [
  `From: ${f.name}${f.company ? `, ${f.company}` : ""} <${f.email}>${f.phone ? ` · ${f.phone}` : ""}`,
  f.account ? "Asked for: a new account" : "Asked for: a quote",
  f.kind && `They are a: ${f.kind}`, f.site && `Website: ${f.site}`, f.monthly && `About ${f.monthly} pieces a month`,
  f.needs.length ? `Services ticked: ${f.needs.join(", ")}` : "", f.qty && `Pieces box: ${f.qty}`, f.garment && `Garment box: ${f.garment}`,
  f.by && `Needed-by box: ${f.by}`, f.message && `Their message:\n${f.message}`,
].filter(Boolean).join("\n");

/** request #s they name in what they wrote ("for FBS quote request #50388") */
export const namedRequests = (text: string) => [...String(text || "").matchAll(/#\s?(\d{5})\b/g)].map((m) => +m[1]);

export async function readLead(admin: SupabaseClient, f: LeadForm, earlier: { number: number; sent: string; text: string }[], today: string): Promise<LeadRead | null> {
  const { data: st } = await admin.from("settings").select("data").eq("id", 1).maybeSingle();
  const s = mergeSettings(st?.data);
  const r = await askClaude<Omit<LeadRead, "rev">>({
    task: "lead_read", model: s.assistant.ai.model, maxTokens: 1200, timeoutMs: 40_000, admin,
    system: `You read a request sent from the quote form on the website of ${s.shop.name}, a screen printing, embroidery and heat transfer shop, so the shop sees it as filled-in facts instead of a block of text. Today is ${today}. Use only what they wrote; leave a field empty when they didn't say. Keep every value short (a few words), plain, in the shop's words. Never make up prices.`,
    prompt: `${leadText(f)}${earlier.length ? `\n\nEarlier requests this sender still has open:\n${earlier.map((e) => `#${e.number} (${e.sent}): ${e.text.slice(0, 500)}`).join("\n\n")}` : ""}`,
    tool: {
      name: "lead", description: "The request as filled-in facts",
      input_schema: {
        type: "object",
        properties: {
          summary: { type: "string", description: "One sentence, under 22 words: what they want (\"500 navy tees, front and back, printed only if their team wins Saturday; pickup Sunday 10am\")" },
          flags: { type: "array", items: { type: "string" }, description: "What needs a careful look before quoting, each under 10 words: an all-or-nothing condition, a deadline tighter than usual, customer-supplied blanks, a rush, art not ready, a sample needed. Empty when nothing stands out" },
          service: { type: "string", description: "Screen printing, Embroidery, Heat transfer, DTF…" },
          qty: { type: "string", description: "How many pieces (\"500\", \"about 200\")" },
          garment: { type: "string", description: "The garment and color (\"Navy Gildan cotton tee\")" },
          blanks: { type: "string", enum: ["theirs", "ours", ""], description: "Who supplies the blank garments" },
          prints: { type: "string", description: "Where it prints (\"Front + back\", \"Left chest\")" },
          colors: { type: "string", description: "Ink colors or count, if said" },
          art: { type: "string", description: "Art status (\"Ready Mon Dec 14\", \"Attached\", \"Needs design\")" },
          needBy: { type: "string", description: "The date they need it by, YYYY-MM-DD, or empty" },
          delivery: { type: "string", enum: ["pickup", "ship", "deliver", ""] },
          deliveryNote: { type: "string", description: "Pickup or ship details (\"Sun Dec 20, 10am · hard stop 11am\")" },
          timing: { type: "string", description: "Anything unusual about when it may print (\"Hold until go-ahead Sat ~10pm\")" },
          sample: { type: "string", description: "A sample or proof they asked for (\"Approval sample during the week\")" },
          questions: { type: "array", items: { type: "string" }, description: "Each question they asked the shop, rewritten short and plain, in order" },
          cc: { type: "array", items: { type: "string" }, description: "Other email addresses they asked to be copied" },
          followUpOf: { type: ["integer", "null"], description: "If this only adds to or changes one of their earlier open requests (a contact change, a correction, more detail) and doesn't ask for a new job, that request's number; else null" },
        },
        required: ["summary", "flags", "service", "qty", "garment", "blanks", "prints", "colors", "art", "needBy", "delivery", "deliveryNote", "timing", "sample", "questions", "cc", "followUpOf"],
      },
    },
  }).catch(() => null);
  if (!r || !r.ok) return null;
  const d = r.data;
  return { ...d, rev: LEAD_READ_REV, needBy: /^\d{4}-\d{2}-\d{2}$/.test(d.needBy || "") ? d.needBy : "", flags: (d.flags || []).slice(0, 6), questions: (d.questions || []).slice(0, 12), cc: (d.cc || []).filter((x) => /@/.test(x)).slice(0, 5), followUpOf: earlier.some((e) => e.number === d.followUpOf) ? d.followUpOf : null };
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Qbo, qboConnected } from "@/lib/qbo/client";
import { cfgOf, type MailAccount } from "@/lib/mail/config";
import { sendFromMailbox } from "@/lib/mail/send";

/**
 * The daily A/R report (Nick, Dec 7 2026: "send Amanda and Claudia the AR report every day after we sync"): QuickBooks'
 * A/R Aging Summary as of today, emailed from Nick's mailbox on workday mornings, after the morning bank recap. Who
 * gets it and from which mailbox live in settings.data.arReport ({to, from, on}); the default is Amanda and Claudia.
 */
type Cell = { value?: string };
type Row = { type?: string; ColData?: Cell[]; Summary?: { ColData?: Cell[] }; Rows?: { Row?: Row[] } };
type Report = { Header?: { ReportBasis?: string }; Columns?: { Column?: { ColTitle?: string }[] }; Rows?: { Row?: Row[] } };
export type ArLine = { name: string; cells: number[] };
export type ArReport = { asOf: string; cols: string[]; lines: ArLine[]; total: number[] };

const num = (s?: string) => parseFloat(String(s || "").replace(/,/g, "")) || 0;
const money = (n: number) => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** read QuickBooks' AgedReceivables layout: one row per customer, the bucket columns, a Total row */
export function parseAging(r: Report, asOf: string): ArReport {
  const cols = (r.Columns?.Column || []).map((c) => c.ColTitle || "").slice(1);
  const lines: ArLine[] = [];
  let total: number[] = cols.map(() => 0);
  const walk = (rows: Row[] = []) => {
    for (const x of rows) {
      if (x.ColData && x.type !== "Section") { const name = x.ColData[0]?.value || ""; if (name) lines.push({ name, cells: x.ColData.slice(1).map((c) => num(c.value)) }); }
      if (x.Rows?.Row) walk(x.Rows.Row);
      if (x.Summary?.ColData && /total/i.test(x.Summary.ColData[0]?.value || "")) total = x.Summary.ColData.slice(1).map((c) => num(c.value));
    }
  };
  walk(r.Rows?.Row);
  lines.sort((a, b) => (b.cells[b.cells.length - 1] || 0) - (a.cells[a.cells.length - 1] || 0));
  return { asOf, cols, lines: lines.filter((l) => Math.abs(l.cells[l.cells.length - 1] || 0) > 0.004), total };
}

export async function arAging(admin: SupabaseClient): Promise<ArReport | null> {
  if (!(await qboConnected(admin))) return null;
  const asOf = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  const q = new Qbo(admin, { entity: "Report" });
  const r = await q.request<Report>("GET", "reports/AgedReceivables", { params: { report_date: asOf, aging_method: "Report_Date" }, label: `report AgedReceivables ${asOf}` });
  return parseAging(r, asOf);
}

export function arEmail(a: ArReport, note?: string) {
  const day = new Date(a.asOf + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const last = a.cols.length - 1, over = a.cols.findIndex((c) => /91|over/i.test(c));
  const late = a.lines.filter((l) => a.cols.some((c, i) => i < last && !/current/i.test(c) && l.cells[i] > 0.004)).length;
  const th = (s: string, r = false) => `<th style="text-align:${r ? "right" : "left"};padding:6px 10px;border-bottom:2px solid #1b1f27;font:600 12px Arial,sans-serif;color:#555">${esc(s)}</th>`;
  const td = (s: string, r = false, b = false) => `<td style="text-align:${r ? "right" : "left"};padding:5px 10px;border-bottom:1px solid #e3e6eb;font:${b ? "700 " : ""}13px Arial,sans-serif;white-space:nowrap">${s}</td>`;
  const html = `<div style="font:14px Arial,sans-serif;color:#1b1f27">
${note ? note.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("") : "<p>Good morning,</p>"}
<p>Here's today's A/R aging from QuickBooks (as of ${esc(day)}): <b>${money(a.total[last] || 0)}</b> open across ${a.lines.length} customers${late ? `, ${late} with money past due` : ""}${over >= 0 && (a.total[over] || 0) > 0.004 ? `, ${money(a.total[over])} over 90 days` : ""}.</p>
<table style="border-collapse:collapse"><tr>${th("Customer")}${a.cols.map((c) => th(c, true)).join("")}</tr>
${a.lines.map((l) => `<tr>${td(esc(l.name))}${l.cells.map((v, i) => td(Math.abs(v) > 0.004 ? money(v) : "", true, i === last)).join("")}</tr>`).join("")}
<tr>${td("Total", false, true)}${a.total.map((v, i) => td(money(v), true, true || i === last)).join("")}</tr></table>
${note ? "" : `<p style="color:#69707d;font-size:12px">Sent automatically each workday morning by the FBS portal.</p>`}</div>`;
  const text = (note ? note + "\n\n" : "") + `A/R aging from QuickBooks as of ${day}: ${money(a.total[last] || 0)} open across ${a.lines.length} customers.\n\n` +
    a.lines.map((l) => `${l.name}: ${a.cols.map((c, i) => Math.abs(l.cells[i]) > 0.004 ? `${c} ${money(l.cells[i])}` : "").filter(Boolean).join(", ")}`).join("\n");
  return { subject: `A/R report ${a.asOf.slice(5).replace("-", "/")}: ${money(a.total[last] || 0)} open`, html, text };
}

/** build and send today's report; once a day (a second call the same day does nothing). A note (a message from Nick
 * to go with it, sent by hand) replaces the plain greeting. */
export async function sendArReport(admin: SupabaseClient, force = false, note?: string) {
  const { data: st } = await admin.from("settings").select("data").eq("id", 1).maybeSingle();
  const cfg = ((st?.data as { arReport?: { to?: string[]; from?: string; on?: boolean; lastSent?: string } } | null)?.arReport) || {};
  if (cfg.on === false) return { skipped: "turned off" };
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  if (!force && cfg.lastSent === today) return { skipped: "already sent today" };
  const to = (cfg.to?.length ? cfg.to : ["amanda@fbsprint.com", "claudia@fbsprint.com"]).join(", ");
  const from = (cfg.from || "nicholas@fbsprint.com").toLowerCase();
  const { data: box } = await admin.from("mail_accounts").select("*").ilike("email", from).eq("enabled", true).maybeSingle();
  if (!box) throw new Error(`The ${from} mailbox isn't connected, so the A/R report can't be sent.`);
  const a = await arAging(admin);
  if (!a) throw new Error("QuickBooks isn't connected, so there's no A/R report to send.");
  const m = arEmail(a, note);
  await sendFromMailbox(cfgOf(box as MailAccount), { to, subject: m.subject, text: m.text, html: m.html });
  const data = { ...((st?.data as Record<string, unknown>) || {}), arReport: { ...cfg, lastSent: today } };
  await admin.from("settings").update({ data }).eq("id", 1);
  return { sent: to, total: a.total[a.total.length - 1] || 0, customers: a.lines.length };
}

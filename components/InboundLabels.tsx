"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { custLabel } from "@/lib/format";
import { printLabelPages } from "@/lib/labelPrint";

/**
 * Inbound labels (Nick, Dec 7 2026: "when the truck comes in we take each box and put a little label on each box that
 * puts it towards a job… an easy selection on that right side of the receiving page"). Opens in the Shipments pane in
 * place of the list: from a truck's group (S&S, SanMar, customer shipments) with that truck's jobs, or for any job
 * (search a customer, job name or #). Each job: how many labels, Print. Every label of a job is the same (2" × 1": QR,
 * job #, name, customer, the day it came in); no box numbers and nothing counted (Nick: "I don't like how it adds a box
 * each time"), so printing again only prints more. Prints through the browser's own print window on the computer's Zebra.
 */
export type InboundRow = { number: number; who: string; sub?: string; boxes?: number };
type Job = { number: string; name: string; customer: string };

const post = (job: string) => fetch("/api/print", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "inbound", job }) })
  .then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) })).catch(() => ({ ok: false, j: { error: "Offline. Try again." } as Record<string, unknown> }));
const SIZE = { w: "3in", h: "1.5in" };
const plural = (n: number) => `${n} label${n === 1 ? "" : "s"}`;

export default function InboundLabels({ title, rows, onClose }: { title: string; rows: InboundRow[]; onClose: () => void }) {
  const [svg, setSvg] = useState<Record<string, string>>({});
  const [count, setCount] = useState<Record<string, number>>(() => Object.fromEntries(rows.filter((r) => r.number).map((r) => [String(r.number), Math.max(1, r.boxes || 1)])));
  const [extra, setExtra] = useState<Job[]>([]);
  const [sel, setSel] = useState<string>(rows[0] ? String(rows[0].number) : "");
  const [busy, setBusy] = useState(""), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [q, setQ] = useState(""), [jobs, setJobs] = useState<Job[]>([]);

  const list: Job[] = useMemo(() => [
    ...rows.filter((r) => r.number).map((r) => ({ number: String(r.number), name: r.sub || "", customer: r.who })),
    ...extra.filter((e) => !rows.some((r) => String(r.number) === e.number)),
  ], [rows, extra]);

  // each job's label, drawn once (the same for every box)
  async function label(n: string): Promise<string> {
    if (svg[n]) return svg[n];
    const r = await post(n);
    const s = r.ok ? String(r.j.svg || "") : "";
    if (s) setSvg((m) => ({ ...m, [n]: s }));
    return s;
  }
  useEffect(() => { if (sel) void label(sel); }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps

  // the open jobs to search (any job, not on this truck)
  useEffect(() => {
    void (async () => {
      const sb = createClient();
      const { data } = await sb.from("orders").select("number, nickname, customer_id").is("discarded_at", null).in("status", ["quote", "quote_sent", "approved", "production", "fulfillment"]).gt("number", 0).order("number", { ascending: false }).limit(600);
      type O = { number: number; nickname: string; customer_id: string | null };
      const os = (data || []) as O[];
      const ids = [...new Set(os.map((x) => x.customer_id).filter(Boolean))] as string[];
      const cust = new Map<string, string>();
      for (let i = 0; i < ids.length; i += 200) { const { data: cs } = await sb.from("customers").select("id, company, name").in("id", ids.slice(i, i + 200)); for (const c of (cs || []) as { id: string; company: string; name: string }[]) cust.set(c.id, custLabel(c)); }
      setJobs(os.map((x) => ({ number: String(x.number), name: x.nickname || "", customer: cust.get(x.customer_id || "") || "" })));
    })();
  }, []);
  const t = q.trim().toLowerCase().replace(/^#/, "");
  const found = !t ? [] : jobs.filter((j) => (/^\d+$/.test(t) ? j.number.startsWith(t) : `${j.customer} ${j.name}`.toLowerCase().includes(t))).slice(0, 8);
  function add(j: Job) { setExtra((e) => (e.some((x) => x.number === j.number) ? e : [...e, j])); setCount((c) => ({ ...c, [j.number]: c[j.number] || 1 })); setQ(""); setSel(j.number); }

  // print the given jobs' labels in one print window
  async function print(nums: string[]) {
    setBusy(nums.length > 1 ? "all" : nums[0]); setMsg(null);
    const pages: { svg: string }[] = [];
    for (const n of nums) {
      const k = count[n] || 0; if (!k) continue;
      const s = await label(n);
      if (!s) { setBusy(""); return setMsg({ ok: false, text: `#${n}: couldn't make its label.` }); }
      for (let i = 0; i < k; i++) pages.push({ svg: s });
    }
    setBusy("");
    if (!pages.length) return;
    try { await printLabelPages(pages, `${nums.length > 1 ? title : `#${nums[0]}`} inbound labels`, SIZE); setMsg({ ok: true, text: `${plural(pages.length)} sent to print.` }); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't print." }); }
  }
  const total = list.reduce((a, j) => a + (count[j.number] || 0), 0);

  return (
    <div className="ibl">
      <div className="ibl-h">
        <button type="button" className="btn sm" onClick={onClose} aria-label="Back to the shipments">‹ Shipments</button>
        <b>Inbound labels · {title}</b>
      </div>
      <p className="ibl-why">One 3&quot; × 1.5&quot; label for each box that came in. Every label for a job is the same, so print more any time.</p>

      <div className="ibl-find">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add any job: customer, job name or #" aria-label="Find a job" />
        {found.length > 0 && <div className="ibl-hits">{found.map((j) => <button key={j.number} type="button" onClick={() => add(j)}><b>#{j.number}</b> <span data-notranslate>{j.customer}</span> <small data-notranslate>{j.name}</small></button>)}</div>}
      </div>

      {!list.length ? <div className="shp-none">Nothing on this truck yet. Find the job above.</div> : <div className="ibl-list">
        {list.map((j) => {
          const k = count[j.number] ?? 1;
          const set = (v: number) => setCount((c) => ({ ...c, [j.number]: Math.max(0, Math.min(99, Math.round(v || 0))) }));
          return (
            <div key={j.number} className={"ibl-r" + (sel === j.number ? " on" : "")} onClick={(e) => { if (!(e.target as HTMLElement).closest("button,input")) setSel(j.number); }}>
              <div className="ibl-w">
                <span><b className="ordno">#{j.number}</b> <span data-notranslate>{j.customer}</span></span>
                {j.name && <small data-notranslate>{j.name}</small>}
              </div>
              <div className="ibl-n">
                <button type="button" aria-label="One label fewer" onClick={() => set(k - 1)}>−</button>
                <input type="number" min={0} max={99} value={k} aria-label={`Labels for #${j.number}`} onChange={(e) => set(+e.target.value)} onFocus={(e) => e.target.select()} />
                <button type="button" aria-label="One label more" onClick={() => set(k + 1)}>+</button>
              </div>
              <button type="button" className="btn sm primary" disabled={!k || !!busy} onClick={() => void print([j.number])}>{busy === j.number ? "…" : `Print ${k || ""}`.trim()}</button>
            </div>
          );
        })}
      </div>}

      {sel && svg[sel] && <div className="ibl-pv">
        <div className="ibl-pvh"><b>#{sel}</b><small>3&quot; × 1.5&quot;, as it prints</small></div>
        <div className="ibl-pic" dangerouslySetInnerHTML={{ __html: svg[sel] }} />
      </div>}

      {msg && <p className={"ibl-msg" + (msg.ok ? " ok" : " bad")} role="status">{msg.text}</p>}
      {list.length > 1 && <button type="button" className="btn primary ibl-all" disabled={!total || !!busy} onClick={() => void print(list.map((j) => j.number))}>{busy === "all" ? "…" : `Print all ${plural(total)}`}</button>}
    </div>
  );
}

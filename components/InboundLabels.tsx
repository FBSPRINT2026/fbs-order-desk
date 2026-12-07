"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { custLabel } from "@/lib/format";
import { printLabelPages } from "@/lib/labelPrint";

/**
 * Inbound box labels (Nick, Dec 7 2026: "when the truck comes in we take each box and put a little label on each box that
 * puts it towards a job… an easy selection on that right side of the receiving page"). Opens in the Shipments pane in
 * place of the list: from a truck's group (S&S, SanMar, UPS and customers) with that truck's jobs listed, or for any job
 * (search a customer, job name or #). Each job: how many boxes came in now, its boxes labeled so far, Print; the label
 * (2" × 1": QR, job #, name, customer, BOX n and the day) shows before it prints. Boxes are numbered as they come in
 * (lib/inboundBoxes.ts), so 2 more on Wednesday after 3 today print BOX 4 and 5. Prints through the browser's own print
 * window on the computer's Zebra, like every label.
 */
export type InboundRow = { number: number; who: string; sub?: string; boxes?: number };
type Job = { number: string; name: string; customer: string };
type Lbl = { box: number; day: string; svg: string };
type Info = { job: Job & { qty: number }; labeled: { box: number; day: string }[] };

const post = (body: Record<string, unknown>) => fetch("/api/print", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "inbound", ...body }) })
  .then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) })).catch(() => ({ ok: false, j: { error: "Offline. Try again." } as Record<string, unknown> }));
const md = (d: string) => { const [, m, dd] = d.split("-"); return `${+m}/${+dd}`; };
const SIZE = { w: "2in", h: "1in" };

export default function InboundLabels({ title, rows, onClose }: { title: string; rows: InboundRow[]; onClose: () => void }) {
  const [info, setInfo] = useState<Record<string, Info>>({});
  const [count, setCount] = useState<Record<string, number>>({});
  const [extra, setExtra] = useState<Job[]>([]);
  const [sel, setSel] = useState<string>(rows[0] ? String(rows[0].number) : "");
  const [pic, setPic] = useState(""), [busy, setBusy] = useState(""), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [q, setQ] = useState(""), [jobs, setJobs] = useState<Job[]>([]);

  const list: Job[] = useMemo(() => [
    ...rows.filter((r) => r.number).map((r) => ({ number: String(r.number), name: r.sub || "", customer: r.who })),
    ...extra.filter((e) => !rows.some((r) => String(r.number) === e.number)),
  ], [rows, extra]);

  // what each job has had labeled so far, and a starting box count (the shipment's own count, less what's labeled today)
  async function load(n: string, start?: number) {
    const r = await post({ job: n, info: true });
    if (!r.ok) return;
    const it = r.j as Info;
    setInfo((m) => ({ ...m, [n]: it }));
    setCount((c) => (n in c ? c : { ...c, [n]: Math.max(1, start || 1) }));
  }
  useEffect(() => { for (const r of rows) if (r.number) void load(String(r.number), r.boxes); }, [rows.map((r) => r.number).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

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
  function add(j: Job) { setExtra((e) => (e.some((x) => x.number === j.number) ? e : [...e, j])); setQ(""); setSel(j.number); void load(j.number, 1); }

  // the picked job's next label, as it will print
  const cur = info[sel], n = count[sel] || 1;
  useEffect(() => {
    if (!sel) { setPic(""); return; }
    let live = true;
    void post({ job: sel, boxes: 1, preview: true }).then((r) => { if (live && r.ok) setPic(((r.j.labels as Lbl[]) || [])[0]?.svg || ""); });
    return () => { live = false; };
  }, [sel, cur?.labeled.length]); // eslint-disable-line react-hooks/exhaustive-deps

  async function print(num: string, body: Record<string, unknown>, what: string) {
    setBusy(num); setMsg(null);
    const r = await post({ job: num, ...body });
    setBusy("");
    const ls = (r.j.labels as Lbl[]) || [];
    if (!r.ok || !ls.length) return setMsg({ ok: false, text: String(r.j.error || "Couldn't make the labels.") });
    if (r.j.labeled) setInfo((m) => ({ ...m, [num]: { job: r.j.job as Info["job"], labeled: r.j.labeled as Info["labeled"] } }));
    void load(num);
    try { await printLabelPages(ls.map((l) => ({ svg: l.svg })), `#${num} box labels`, SIZE); setMsg({ ok: true, text: `#${num}: ${what}` }); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't print." }); }
  }
  const next = (num: string) => (info[num]?.labeled.at(-1)?.box || 0) + 1;
  const range = (num: string, k: number) => { const a = next(num); return k > 1 ? `BOX ${a}–${a + k - 1}` : `BOX ${a}`; };
  // every job's boxes in one print window (one dialog, not one per job)
  async function printAll() {
    setBusy("all"); setMsg(null);
    const pages: { svg: string }[] = [], done: string[] = [];
    for (const j of list) {
      const k = count[j.number] || 0; if (!k) continue;
      const r = await post({ job: j.number, boxes: k });
      const ls = (r.j.labels as Lbl[]) || [];
      if (!r.ok || !ls.length) { setBusy(""); return setMsg({ ok: false, text: `#${j.number}: ${String(r.j.error || "couldn't make its labels")}` }); }
      pages.push(...ls.map((l) => ({ svg: l.svg }))); done.push(`#${j.number} ${ls.length > 1 ? `BOX ${ls[0].box}–${ls.at(-1)!.box}` : `BOX ${ls[0].box}`}`);
      void load(j.number);
    }
    setBusy("");
    try { await printLabelPages(pages, `${title} box labels`, SIZE); setMsg({ ok: true, text: done.join(" · ") }); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't print." }); }
  }
  const total = list.reduce((a, j) => a + (count[j.number] || 0), 0);

  return (
    <div className="ibl">
      <div className="ibl-h">
        <button type="button" className="btn sm" onClick={onClose} aria-label="Back to the shipments">‹ Shipments</button>
        <b>Box labels · {title}</b>
      </div>
      <p className="ibl-why">One 2" × 1" label per box. Boxes are numbered as they come in: if 3 came today, the 2 that come later print BOX 4 and 5.</p>

      <div className="ibl-find">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add any job: customer, job name or #" aria-label="Find a job" />
        {found.length > 0 && <div className="ibl-hits">{found.map((j) => <button key={j.number} type="button" onClick={() => add(j)}><b>#{j.number}</b> <span data-notranslate>{j.customer}</span> <small data-notranslate>{j.name}</small></button>)}</div>}
      </div>

      {!list.length ? <div className="shp-none">Nothing on this truck yet. Find the job above.</div> : <div className="ibl-list">
        {list.map((j) => {
          const it = info[j.number], k = count[j.number] ?? 1;
          return (
            <div key={j.number} className={"ibl-r" + (sel === j.number ? " on" : "")} onClick={(e) => { if (!(e.target as HTMLElement).closest("button,input")) setSel(j.number); }}>
              <div className="ibl-w">
                <span><b className="ordno">#{j.number}</b> <span data-notranslate>{it?.job.customer || j.customer}</span></span>
                <small data-notranslate>{it?.job.name || j.name}</small>
                {it?.labeled.length ? <small className="ibl-had">Labeled: {it.labeled.length} box{it.labeled.length === 1 ? "" : "es"} ({[...new Set(it.labeled.map((l) => md(l.day)))].join(", ")}) · reprint {it.labeled.map((l) => <button key={l.box} type="button" className="ibl-re" onClick={() => void print(j.number, { reprint: [l.box] }, `BOX ${l.box} printed again`)}>{l.box}</button>)}</small> : <small className="ibl-had">No boxes labeled yet</small>}
              </div>
              <div className="ibl-n">
                <button type="button" aria-label="One box fewer" onClick={() => setCount((c) => ({ ...c, [j.number]: Math.max(0, k - 1) }))}>−</button>
                <input type="number" min={0} max={99} value={k} aria-label={`Boxes in now for #${j.number}`} onChange={(e) => setCount((c) => ({ ...c, [j.number]: Math.max(0, Math.min(99, Math.round(+e.target.value || 0))) }))} onFocus={(e) => e.target.select()} />
                <button type="button" aria-label="One box more" onClick={() => setCount((c) => ({ ...c, [j.number]: Math.min(99, k + 1) }))}>+</button>
              </div>
              <button type="button" className="btn sm primary" disabled={!k || busy === j.number} onClick={() => void print(j.number, { boxes: k }, `${range(j.number, k)} printed`)}>{busy === j.number ? "…" : k ? `Print ${range(j.number, k)}` : "Print"}</button>
            </div>
          );
        })}
      </div>}

      {sel && pic && <div className="ibl-pv">
        <div className="ibl-pvh"><b>#{sel}, next label</b><small>2" × 1", as it prints{n > 1 ? ` · then ${n - 1} more` : ""}</small></div>
        <div className="ibl-pic" dangerouslySetInnerHTML={{ __html: pic }} />
      </div>}

      {msg && <p className={"ibl-msg" + (msg.ok ? " ok" : " bad")} role="status">{msg.text}</p>}
      {list.length > 1 && <button type="button" className="btn primary ibl-all" disabled={!total || !!busy} onClick={() => void printAll()}>Print all {total} label{total === 1 ? "" : "s"}</button>}
    </div>
  );
}

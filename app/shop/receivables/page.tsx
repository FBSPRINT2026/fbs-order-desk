"use client";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useSticky } from "@/lib/useSticky";
import { money } from "@/lib/format";
import { arCheck, arList, arOk, type ArList } from "@/app/shop/receivables-actions";
import { setOwners } from "@/app/shop/customers/owners/actions";
import SendBillTool from "@/components/tools/SendBillTool";
import ArAccount from "@/components/ArAccount";
import type { ArCheck, ArRow, Finding } from "@/lib/receivables";

/**
 * Sales → Receivables (Nick, Dec 14 2026: "an accounts receivable… separated by Amanda and me… view my accounts and all
 * accounts… who's passed due, just like… QuickBooks… a tool… that checks… your invoices are finalized… these are good to
 * send a statement or send individual invoices, what would you like to do"). What every customer owes, aged like
 * QuickBooks' A/R Aging, by account owner (lib/receivables.ts). Check & send checks one customer's open invoices and
 * then opens Send a bill (components/tools/SendBillTool.tsx) as a statement or one email per invoice; Check my accounts
 * checks everyone in the view at once and sends to the ready ones one after another, each email seen before it goes.
 */
const first = (n: string) => n.trim().split(/\s+/)[0];
/** "Nicholas McCoy" → NM; an email with no name → its first two letters */
const initials = (name: string, email = "") => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (w.length) return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : w[0].slice(0, 2)).toUpperCase();
  return email.split("@")[0].replace(/[^a-z]/gi, "").slice(0, 2).toUpperCase() || "?";
};
const BK = ["Not due yet", "1–30 late", "31–60 late", "61–90 late", "91+ late"];
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
const VERDICT: Record<ArCheck["verdict"], [string, string]> = { ready: ["Ready to send", "ok"], fix: ["", "warn"], call: ["Call first", "bad"], clear: ["Nothing owed", "faint"] };
const verdictText = (c: ArCheck) => (c.verdict === "fix" ? `${c.found.filter((f) => f.fix).length} to fix` : VERDICT[c.verdict][0]);
type SendHow = "statement" | "each" | "some";

export default function Receivables() {
  const [d, setD] = useState<ArList | null>(null);
  const [err, setErr] = useState("");
  const [view, setView] = useSticky<string>("receivables.view", "mine");
  const [late, setLate] = useSticky<boolean>("receivables.late", false);
  // click a column's header to sort by it, again to flip it (Nick, Dec 16 2026: "organize it by customer or total")
  const [sort, setSort] = useSticky<string>("receivables.sort", "total:desc");
  const [sortKey, sortDir] = sort.split(":") as [string, "asc" | "desc"];
  const sortBy = (k: string) => setSort(sortKey === k ? `${k}:${sortDir === "asc" ? "desc" : "asc"}` : `${k}:${k === "name" || k === "owner" || k === "terms" ? "asc" : "desc"}`);
  const sortTh = (k: string, label: string, right = false) => (
    <th className={(right ? "r " : "") + "arx-sort" + (sortKey === k ? " on" : "")} aria-sort={sortKey === k ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => sortBy(k)}>{label}{sortKey === k ? (sortDir === "asc" ? " ↑" : " ↓") : ""}</button>
    </th>
  );
  const [q, setQ] = useState("");
  const [one, setOne] = useState<string | null>(null);
  const [many, setMany] = useState(false);
  /** "do I have any $0 items?": the $0 lines on everyone's open invoices in the view */
  const [zero, setZero] = useState(false);
  /** bills to review and send, one after another */
  const [queue, setQueue] = useState<{ id: string; how: SendHow }[]>([]);

  const load = useCallback(() => { void arList().then((r) => { if (r.ok) { setD(r.v); setErr(""); } else setErr(r.error); }); }, []);
  useEffect(() => { load(); }, [load]);
  const patch = (id: string, x: Partial<ArRow>) => setD((v) => (v ? { ...v, rows: v.rows.map((r) => (r.id === id ? { ...r, ...x } : r)) } : v));

  const me = d?.me || "";
  const others = (d?.owners || []).filter((o) => o !== me);
  const v = view === "mine" && !me ? "all" : view;
  const inView = useCallback((r: ArRow) => v === "all" ? true : v === "mine" ? r.owner === me : v === "none" ? !r.owner : r.owner === v.replace(/^owner:/, ""), [v, me]);
  const base = useMemo(() => (d?.rows || []).filter(inView), [d, inView]);
  const rows = useMemo(() => {
    const list = base.filter((r) => (!late || r.b.slice(1).some((x) => x > 0.004)) && (!q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase())));
    const val = (r: ArRow): string | number => sortKey === "name" ? r.name.toLowerCase() : sortKey === "owner" ? (r.owner || "~").toLowerCase() : sortKey === "terms" ? r.terms.toLowerCase() : /^b\d$/.test(sortKey) ? r.b[+sortKey[1]] : r.total;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...list].sort((x, y) => { const a = val(x), b = val(y); return (a < b ? -1 : a > b ? 1 : 0) * dir || y.total - x.total; });
  }, [base, late, q, sortKey, sortDir]);
  const sums = [0, 1, 2, 3, 4].map((i) => base.reduce((a, r) => a + r.b[i], 0));
  const total = sums.reduce((a, x) => a + x, 0);
  const tally = (f: (r: ArRow) => boolean) => { const l = (d?.rows || []).filter(f); return `${l.length} · ${money(l.reduce((a, r) => a + r.total, 0))}`; };
  const views: [string, string, string][] = [
    ...(me ? [["mine", "Mine", tally((r) => r.owner === me)] as [string, string, string]] : []),
    ...others.map((o): [string, string, string] => [`owner:${o}`, `${first(o)}'s`, tally((r) => r.owner === o)]),
    ["none", "No owner", tally((r) => !r.owner)],
    ["all", "All", tally(() => true)],
  ];
  const label = v === "mine" ? "my" : v === "all" ? "all" : v === "none" ? "the no-owner" : `${first(v.replace(/^owner:/, ""))}'s`;
  const oneRow = d?.rows.find((r) => r.id === one) || null;
  // sending to one: that customer goes to the top of the list and Send a bill opens right under it (Nick, Dec 16 2026:
  // "if you select from the list Aubrey, it pulls that to the top of the list and drops that screen underneath it")
  /** the customer picked to work their account (Nick, Dec 16 2026: "Select… What would you like to do?") */
  const [picked, setPicked] = useState<string | null>(null);
  const sendingId = queue[0]?.id || picked || "";
  const shown = useMemo(() => { if (!sendingId) return rows; const top = (d?.rows || []).find((r) => r.id === sendingId); return top ? [top, ...rows.filter((r) => r.id !== sendingId)] : rows; }, [rows, sendingId, d]);
  useEffect(() => { if (sendingId) window.scrollTo({ top: 0, behavior: "smooth" }); }, [sendingId]);
  const nextBill = () => setQueue((x) => { const rest = x.slice(1); if (!rest.length) load(); return rest; });

  const pickOwner = async (r: ArRow, owner: string) => {
    patch(r.id, { owner, ownerFrom: owner ? "set" : "" });
    const x = await setOwners([{ id: r.id, owner }]);
    if (!x.ok) { patch(r.id, { owner: r.owner, ownerFrom: r.ownerFrom }); setErr(x.error); }
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Receivables</h1><div className="eyebrow">Who owes us and how late, by account owner · as of {d ? dayOf(d.asOf + "T12:00:00") : "today"}{d?.qboAt ? ` · QuickBooks checked ${new Date(d.qboAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" })}` : ""}</div></div>
        <div className="row">
          <button type="button" className="btn" disabled={!rows.length} onClick={() => setZero(true)}>Any $0 lines?</button>
          <button type="button" className="btn primary" disabled={!rows.length} onClick={() => setMany(true)}>{`Check ${label} accounts`}</button>
        </div>
      </div>
      {err && <div className="err">{err}</div>}
      {d && <div className="stats">
        <button type="button" className="stat" onClick={() => setLate(false)}><span className="v">{money(total)}</span><span className="k">Open</span></button>
        {sums.map((s, i) => <button key={i} type="button" className="stat" onClick={() => setLate(i > 0)}><span className={"v" + (i >= 3 && s > 0.004 ? " alert" : "")}>{money(s)}</span><span className="k">{BK[i]}</span></button>)}
      </div>}
      <div className="toolbar" data-toolbar>
        <div className="chips">
          {views.map(([k, l, n]) => <button key={k} type="button" className={"chip" + (v === k ? " on" : "")} aria-pressed={v === k} onClick={() => setView(k)}>{l} <span className="arx-n">{n}</span></button>)}
        </div>
        <div className="chips"><button type="button" className={"chip" + (late ? " on" : "")} aria-pressed={late} onClick={() => setLate(!late)}>Past due only</button></div>
        <input className="arx-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a customer" aria-label="Find a customer" />
      </div>
      {!d ? <p className="faint">{err ? "" : "Adding up what everyone owes…"}</p> : !rows.length ? <p className="faint">Nobody here owes anything{late ? " past due" : ""}.</p> : (
        <div className="tbl-wrap">
          <table className="tbl arx-tbl">
            <thead><tr>{sortTh("name", "Customer")}{sortTh("owner", "Owner")}<th>Billing</th>{sortTh("terms", "Terms")}{BK.map((b, i) => <Fragment key={i}>{sortTh(`b${i}`, i ? b.replace(" late", "") : "Not due", true)}</Fragment>)}{sortTh("total", "Total", true)}<th aria-label="Actions" /></tr></thead>
            <tbody>{shown.map((r) => (<Fragment key={r.id}>
              <tr className={r.id === sendingId ? "arx-sending" : undefined} onClick={() => { setQueue([]); setPicked(picked === r.id ? null : r.id); }}>
                <td><Link href={`/shop/customers/${r.id}`} onClick={(e) => e.stopPropagation()} data-notranslate><b>{r.name}</b></Link>
                  <div className="sub">{r.count} invoice{r.count === 1 ? "" : "s"}</div></td>
                <td>{r.owner ? <span className="arx-ini" title={r.owner + (r.ownerFrom === "printavo" ? " (from their latest Printavo order)" : "")} data-notranslate>{initials(r.owner)}</span> : <span className="faint">—</span>}</td>
                <td className="nowrap">{r.billSet ? r.billPeople.map((x) => <span key={x.email} className="arx-ini bill" title={(x.name ? `${x.name} · ` : "") + x.email} data-notranslate>{initials(x.name, x.email)}</span>)
                  : <span className="faint" title="No billing contact yet">—</span>}</td>
                <td className="arx-terms">{r.terms}</td>
                {r.b.map((x, i) => <td key={i} className={"r nowrap" + (i >= 3 && x > 0.004 ? " arx-late" : "")}>{x > 0.004 ? money(x) : <span className="faint">—</span>}</td>)}
                <td className="r nowrap"><b>{money(r.total)}</b>{r.qbo !== null && Math.abs(r.qbo - r.total) > 0.009 && <div className="sub arx-warn" title="QuickBooks' A/R for this customer">QB {money(r.qbo)}</div>}</td>
                <td className="r" onClick={(e) => e.stopPropagation()}><button type="button" className={"btn sm" + (r.id === sendingId ? " primary" : "")} aria-pressed={r.id === sendingId} onClick={() => { setQueue([]); setPicked(picked === r.id ? null : r.id); }}>{r.id === sendingId ? "Selected" : "Select"}</button></td>
              </tr>
              {r.id === sendingId && !queue.length && <tr className="arx-tool"><td colSpan={BK.length + 6} data-nofit>
                <div className="arx-who">
                  <label>Owner <select className="arx-own" value={r.owner} aria-label={`Owner of ${r.name}`} onChange={(e) => void pickOwner(r, e.target.value)}>
                    <option value="">—</option>
                    {[...new Set([...(d.owners || []), ...(r.owner ? [r.owner] : [])])].map((o) => <option key={o} value={o}>{first(o)}</option>)}
                  </select></label>{r.ownerFrom === "printavo" && <span className="faint">from their latest Printavo order; picking one saves it</span>}
                  <span>Bills go to: {r.billSet ? <b data-notranslate>{r.billPeople.map((x) => (x.name ? `${x.name} (${x.email})` : x.email)).join(", ")}</b> : <span className="arx-warn">nobody yet (Send a bill asks to save who you send to)</span>}</span>
                </div>
                <ArAccount key={r.id} customerId={r.id} name={r.name} onClose={() => setPicked(null)} onChanged={load} onCheck={() => setOne(r.id)} />
              </td></tr>}
              {r.id === sendingId && queue.length > 0 && <tr className="arx-tool"><td colSpan={BK.length + 6} data-nofit>
                <SendBillTool inline key={queue[0].id + queue.length} customerId={queue[0].id} start={queue[0].how === "some" ? undefined : "ready"} how={queue[0].how === "each" ? "each" : queue[0].how === "statement" ? "statement" : undefined}
                  onClose={nextBill} />
                {queue.length > 1 && <p className="faint">Then {queue.length - 1} more to send.</p>}
              </td></tr>}
            </Fragment>))}</tbody>
            <tfoot><tr><td><b>{v === "all" ? "Everyone" : `${label[0].toUpperCase()}${label.slice(1)} accounts`}</b> <span className="faint">({base.length})</span></td><td /><td /><td />{sums.map((s, i) => <td key={i} className="r nowrap"><b>{money(s)}</b></td>)}<td className="r nowrap"><b>{money(total)}</b></td><td /></tr></tfoot>
          </table>
        </div>
      )}

      {oneRow && !queue.length && <CheckOne row={oneRow} onClose={() => setOne(null)} onChecked={(c) => patch(oneRow.id, { check: c })}
        onSend={(how) => { setOne(null); setQueue([{ id: oneRow.id, how }]); }} />}
      {many && d && !queue.length && <CheckMany rows={rows} label={label} onClose={() => setMany(false)} onChecked={(m) => setD((x) => (x ? { ...x, rows: x.rows.map((r) => (m[r.id] ? { ...r, check: m[r.id] } : r)) } : x))}
        onFix={(id) => { setMany(false); setOne(id); }} onSend={(list) => { setMany(false); setQueue(list); }} />}
      {zero && d && !queue.length && <ZeroPanel rows={rows} label={label} onClose={() => setZero(false)} onChecked={(m) => setD((x) => (x ? { ...x, rows: x.rows.map((r) => (m[r.id] ? { ...r, check: m[r.id] } : r)) } : x))} />}
    </>
  );
}

/** what each kind of finding lets staff do besides opening it */
function okLabel(f: Finding): string | null {
  if (f.kind === "ship") return "No charge";
  if (f.kind === "asked") return "Settled";
  if (f.kind === "qbo") return "QuickBooks is fine";
  if (f.kind === "making" || f.kind === "contact") return null;
  return "Fine as is";
}

/** Check & send, one customer: the check, then what to send */
function CheckOne({ row, onClose, onChecked, onSend }: { row: ArRow; onClose: () => void; onChecked: (c: ArCheck) => void; onSend: (how: SendHow) => void }) {
  const [c, setC] = useState<ArCheck | null>(null);
  const [err, setErr] = useState(""), [busy, setBusy] = useState("");
  const [how, setHow] = useState<SendHow>(row.billAs === "each" ? "each" : "statement");
  useEffect(() => { void arCheck([row.id]).then((r) => { if (r.ok && r.checks[row.id]) { setC(r.checks[row.id]); onChecked(r.checks[row.id]); } else if (!r.ok) setErr(r.error); }); }, [row.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const ok = async (f: Finding, all = false) => {
    setBusy(f.kind + (f.orderId || "") + (all ? "*" : ""));
    const r = await arOk(row.id, { kind: f.kind, orderId: f.kind === "zero" ? null : f.orderId || null, note: f.key || "", all });
    setBusy("");
    if (!r.ok) { setErr(r.error); return; }
    setC(r.check); onChecked(r.check);
  };
  const fixes = c ? c.found.filter((f) => f.fix) : [];
  const has = (...k: Finding["kind"][]) => !!c?.found.some((f) => k.includes(f.kind));
  const pastDue = row.b.slice(1).reduce((a, x) => a + x, 0);
  const passed = c ? [
    !has("qbo", "qbosync", "qbohold") && "Every open invoice is in QuickBooks, at the same total",
    !has("making", "notfinal") && "Every job is finished and final",
    !has("ship", "shiptbd") && "Shipping is charged on everything we shipped",
    !has("asked") && "No open questions from them",
    !has("zero") && "No $0 lines next to priced ones",
    !has("total") && "Every invoice still adds up to what it was billed",
  ].filter(Boolean) as string[] : [];
  return (
    <div className="dla-bg dock" role="dialog" aria-label={`Check and send: ${row.name}`}>
      <div className="dla arxc">
        <div className="arxc-head">
          <div><div className="arxc-eye">Check &amp; send</div><h2 data-notranslate>{row.name}</h2>
            <div className="faint">{row.owner ? `${first(row.owner)}'s account` : "No owner"} · {row.terms} · {row.billSet ? <>bills go to <span data-notranslate>{row.billTo.join(", ")}</span></> : "no billing contact yet"}</div></div>
          <button type="button" className="btn ghost sbl-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </div>
        <div className="arxc-nums">
          <div><span>Open</span><b>{money(row.total)}</b></div>
          <div><span>Past due</span><b className={pastDue > 0.004 ? "bad" : ""}>{money(pastDue)}</b></div>
          <div><span>Oldest</span><b className={row.late > 60 ? "bad" : ""}>{row.late > 0 ? `${row.late} days late` : "not due"}</b></div>
        </div>
        <section className="arxc-sec">
          <h3>Are the invoices final? {c && <small className="faint">{fixes.length ? `${fixes.length} to fix` : "all good"}</small>}</h3>
          {err && <p className="err">{err}</p>}
          {!c ? <p className="faint">Checking every open invoice…</p> : <>
            {passed.map((t) => <div key={t} className="arxc-pass"><svg viewBox="0 0 24 24" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{t}</div>)}
            {c.found.map((f, i) => (
              <div key={i} className={"arxc-find" + (f.fix ? " fix" : "")}>
                <div className="arxc-ft">{f.text}{f.lines && <ZeroLines lines={f.lines} />}</div>
                <div className="arxc-fa">
                  {f.href && <Link className="btn sm" href={f.href}>{f.kind === "ship" ? "Add shipping" : f.kind === "asked" ? "Open support" : f.kind === "zero" ? "Price it" : f.kind === "total" ? "Open invoice" : "Open"}</Link>}
                  {f.kind === "qbo" && <Link className="btn sm" href="/shop/settings?tab=quickbooks">QuickBooks sync</Link>}
                  {f.fix && okLabel(f) && <button type="button" className="btn sm" disabled={!!busy} onClick={() => void ok(f)}>{okLabel(f)}</button>}
                  {f.fix && f.kind === "ship" && <button type="button" className="btn sm" disabled={!!busy} title="Never asked again for this customer" onClick={() => void ok(f, true)}>Never for them</button>}
                </div>
              </div>
            ))}
          </>}
        </section>
        <section className="arxc-sec">
          <h3>What would you like to send?</h3>
          <div className="arxc-how" role="radiogroup" aria-label="What to send">
            {([["statement", "A statement", "Everything finished on one email, oldest first, with how late each is and one Pay button."],
              ["each", "Each invoice on its own", "One email per invoice, each with its own Pay button (good when they pay by job or PO)."],
              ["some", "Only some invoices", "Pick them: one bill, one Pay button."]] as [SendHow, string, string][]).map(([k, t, s]) => (
              <label key={k} className={"arxc-opt" + (how === k ? " on" : "")}><input type="radio" name="arxc-how" checked={how === k} onChange={() => setHow(k)} /><span><b>{t}</b><small>{s}</small></span></label>
            ))}
          </div>
          <p className="faint arxc-note">You see the email and who it goes to before it goes; a reminder follows 7 days later for what&apos;s still unpaid.</p>
        </section>
        <div className="sbl-acts">
          <button type="button" className="btn" onClick={onClose}>Close</button>
          {fixes.length > 0 && <button type="button" className="btn" disabled={!c} onClick={() => onSend(how)}>Send anyway</button>}
          <button type="button" className="btn primary" disabled={!c || fixes.length > 0} onClick={() => onSend(how)}>{fixes.length ? `Fix the ${fixes.length} first` : "Review the email"}</button>
        </div>
      </div>
    </div>
  );
}

/** Check my accounts: everyone in the view at once, sorted into ready / fix first / call first */
function CheckMany({ rows, label, onClose, onChecked, onFix, onSend }: { rows: ArRow[]; label: string; onClose: () => void; onChecked: (m: Record<string, ArCheck>) => void; onFix: (id: string) => void; onSend: (list: { id: string; how: SendHow }[]) => void }) {
  const [m, setM] = useState<Record<string, ArCheck> | null>(null);
  const [err, setErr] = useState("");
  const [pick, setPick] = useState<Record<string, boolean>>({});
  const [how, setHow] = useState<Record<string, SendHow>>({});
  const run = useCallback(() => {
    setM(null);
    void arCheck(rows.map((r) => r.id)).then((x) => {
      if (!x.ok) { setErr(x.error); return; }
      setM(x.checks); onChecked(x.checks);
      setPick(Object.fromEntries(rows.filter((r) => x.checks[r.id]?.verdict === "ready").map((r) => [r.id, true])));
      setHow(Object.fromEntries(rows.map((r) => [r.id, r.billAs === "each" ? "each" : "statement"])));
    });
  }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { run(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const group = (k: ArCheck["verdict"]) => rows.filter((r) => m?.[r.id]?.verdict === k);
  const ready = group("ready"), fix = group("fix"), call = group("call");
  const sum = (l: ArRow[]) => l.reduce((a, r) => a + r.total, 0);
  const picked = rows.filter((r) => pick[r.id]);
  return (
    <div className="dla-bg dock wide" role="dialog" aria-label={`Check ${label} accounts`}>
      <div className="dla arxc">
        <div className="arxc-head">
          <div><div className="arxc-eye">Check {label} accounts</div><h2>{rows.length} account{rows.length === 1 ? "" : "s"} · {money(sum(rows))}</h2>
            <div className="faint">Every open invoice checked against its order, its shipments and QuickBooks</div></div>
          <button type="button" className="btn ghost sbl-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </div>
        {err && <p className="err">{err}</p>}
        {!m ? <p className="faint">Checking {rows.length} account{rows.length === 1 ? "" : "s"}…</p> : <>
          <div className="arxc-nums">
            <div><span className="ok">Ready to send</span><b>{ready.length} · {money(sum(ready))}</b></div>
            <div><span className="warn">Fix first</span><b>{fix.length} · {money(sum(fix))}</b></div>
            <div><span className="bad">Call first</span><b>{call.length} · {money(sum(call))}</b></div>
          </div>
          {([["ready", "Ready to send", "everything is final: nothing to add", ready], ["fix", "Fix first", "fix it, and it moves up to Ready", fix], ["call", "Call first", "mostly over 90 days late: a call works better than another email", call]] as [string, string, string, ArRow[]][]).filter(([, , , l]) => l.length).map(([k, t, s, l]) => (
            <section key={k} className="arxc-sec">
              <h3 className={"arxc-g " + k}>{t} <small className="faint">{s}</small></h3>
              <div className="tbl-wrap"><table className="tbl arxc-tbl">
                <tbody>{l.map((r) => {
                  const c = m[r.id];
                  return (
                    <tr key={r.id}>
                      <td className="arxc-ck"><input type="checkbox" checked={!!pick[r.id]} aria-label={`Send to ${r.name}`} onChange={(e) => setPick((p) => ({ ...p, [r.id]: e.target.checked }))} /></td>
                      <td><b data-notranslate>{r.name}</b><div className="sub">{k === "ready" ? (r.billSet ? `to ${r.billTo.join(", ")}` : "no billing contact yet: you'll pick who") : c.found.filter((f) => f.fix || k === "call").map((f) => f.text).slice(0, 2).join(" · ") || `${r.late} days late`}</div></td>
                      <td className="r nowrap"><b>{money(r.total)}</b><div className="sub">{r.late > 0 ? `${r.late} days late` : "not due"}</div></td>
                      <td className="arxc-as">{k === "fix" ? <button type="button" className="btn sm" onClick={() => onFix(r.id)}>Fix</button>
                        : <select value={how[r.id] || "statement"} aria-label={`Send ${r.name} as`} onChange={(e) => setHow((h) => ({ ...h, [r.id]: e.target.value as SendHow }))}><option value="statement">Statement</option><option value="each">Each invoice</option><option value="some">Pick invoices</option></select>}</td>
                    </tr>
                  );
                })}</tbody>
              </table></div>
            </section>
          ))}
        </>}
        <div className="sbl-acts">
          <span className="faint arxc-left">{picked.length ? `${picked.length} picked · ${money(sum(picked))}. You see each email before it goes.` : "Tick the ones to send."}</span>
          <button type="button" className="btn" onClick={() => run()} disabled={!m}>Check again</button>
          <button type="button" className="btn primary" disabled={!picked.length} onClick={() => onSend(picked.map((r) => ({ id: r.id, how: how[r.id] || "statement" })))}>{`Review & send ${picked.length || ""}`.trim()}</button>
        </div>
      </div>
    </div>
  );
}

/** a finding's $0 lines: style, color, what it is, pieces */
function ZeroLines({ lines }: { lines: NonNullable<Finding["lines"]> }) {
  return <ul className="arxc-zl">{lines.map((l, i) => <li key={i}><b>{l.pcs} pcs</b> {[l.style, l.color].filter(Boolean).join(" · ") || "No style"}{l.what ? <span className="faint"> · {l.what}</span> : null}</li>)}</ul>;
}

/**
 * Any $0 lines? (Nick, Dec 14 2026: "add that as a tool to the page… do I have any $0 items on this report?"): the open
 * invoices in the view with lines that have pieces and no price beside priced ones, the "$0 line items" report kept live.
 * Price it on the order, or say it's fine (a free extra, a replacement): never asked about that invoice again.
 */
function ZeroPanel({ rows, label, onClose, onChecked }: { rows: ArRow[]; label: string; onClose: () => void; onChecked: (m: Record<string, ArCheck>) => void }) {
  const [m, setM] = useState<Record<string, ArCheck> | null>(null);
  const [err, setErr] = useState(""), [busy, setBusy] = useState("");
  useEffect(() => { void arCheck(rows.map((r) => r.id)).then((x) => { if (!x.ok) { setErr(x.error); return; } setM(x.checks); onChecked(x.checks); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hits = m ? rows.map((r) => ({ r, f: (m[r.id]?.found || []).filter((f) => f.kind === "zero") })).filter((x) => x.f.length) : [];
  const n = hits.reduce((a, x) => a + x.f.length, 0);
  const fine = async (r: ArRow, f: Finding) => {
    setBusy(f.key || "");
    const x = await arOk(r.id, { kind: "zero", orderId: null, note: f.key || "" });
    setBusy("");
    if (!x.ok) { setErr(x.error); return; }
    setM((v) => (v ? { ...v, [r.id]: x.check } : v)); onChecked({ [r.id]: x.check });
  };
  return (
    <div className="dla-bg dock wide" role="dialog" aria-label="$0 lines">
      <div className="dla arxc">
        <div className="arxc-head">
          <div><div className="arxc-eye">Any $0 lines?</div><h2>{!m ? "Looking…" : n ? `${n} invoice${n === 1 ? "" : "s"} with $0 lines` : "No $0 lines"}</h2>
            <div className="faint">Open invoices in {label} accounts with pieces and no price next to priced lines</div></div>
          <button type="button" className="btn ghost sbl-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </div>
        {err && <p className="err">{err}</p>}
        {!m ? <p className="faint">Reading every open invoice in {rows.length} account{rows.length === 1 ? "" : "s"}…</p>
          : !n ? <p className="faint">Every line with pieces on an open invoice has a price.</p>
          : hits.map(({ r, f }) => (
            <section key={r.id} className="arxc-sec">
              <h3 data-notranslate>{r.name} <small className="faint">{money(r.total)} open</small></h3>
              {f.map((x) => (
                <div key={x.key} className="arxc-find fix">
                  <div className="arxc-ft">{x.text}{x.lines && <ZeroLines lines={x.lines} />}</div>
                  <div className="arxc-fa">
                    {x.href && <Link className="btn sm" href={x.href}>Price it</Link>}
                    <button type="button" className="btn sm" disabled={!!busy} title="A free extra or a replacement: never asked about this invoice again" onClick={() => void fine(r, x)}>No charge, fine</button>
                  </div>
                </div>
              ))}
            </section>
          ))}
        <div className="sbl-acts"><button type="button" className="btn" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}

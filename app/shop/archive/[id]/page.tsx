"use client";
import JobLabor from "@/components/team/JobLabor";
import BackLink from "@/components/BackLink";
import CopyCustomerLink from "@/components/CopyCustomerLink";
import { bySizeOrder } from "@/lib/sizeOrder";
import JobFiles from "@/components/job/JobFiles";
import JobTalk from "@/components/JobTalk";
import { use, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fileUrls, type ArchivedRow, storedPath, withOurPayments, type OurOldPayment } from "@/lib/archive";
import ArchivedOrderView, { History } from "@/components/ArchivedOrderView";
import { downloadUrl, pvHandle } from "@/lib/printavoNames";
import ArchiveReorder from "@/components/ArchiveReorder";
import { TRACK, trackWord, trackingUrl } from "@/lib/goods";
import { archivedStatuses, setArchivedStatus } from "@/app/shop/archive/actions";
import { editedOrderOf, editHere } from "@/app/shop/archive/edit-actions";

/** An archived Printavo invoice or quote (read-only). Artwork shows from our storage copies, or from Printavo until copied. */
export default function ArchivedOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [row, setRow] = useState<ArchivedRow | null>(null);
  const [company, setCompany] = useState("");
  const [signed, setSigned] = useState<Record<string, string>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [state, setState] = useState<"loading" | "missing" | "ok">("loading");
  const [rev, setRev] = useState(0);
  // payments made here since Printavo closed (withOurPayments: the balance is ours, not Printavo's copy)
  const [pays, setPays] = useState<OurOldPayment[]>([]);
  // made editable here: the job is that order now (its page opens the order; ?copy=1 shows Printavo's copy)
  const [edited, setEdited] = useState<{ id: string; number: number } | null>(null);
  const copy = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("copy");
  useEffect(() => {
    void editedOrderOf(id).then((e) => { setEdited(e); if (e && !copy) window.location.replace(`/shop/orders/${e.id}`); });
  }, [id, copy]);

  useEffect(() => {
    const sb = createClient();
    (async () => {
      const { data } = await sb.from("archived_orders").select("*").eq("id", id).maybeSingle();
      if (!data) { setState("missing"); return; }
      const r = data as ArchivedRow;
      setRow(r); setState("ok");
      void sb.from("payments").select("id, amount, method, paid_on, created_at, note, processor_id").eq("archived_order_id", id).order("created_at").then(({ data: py }) => setPays((py || []) as OurOldPayment[]));
      const { data: c } = await sb.from("customers").select("company, name").eq("id", r.customer_id).maybeSingle();
      setCompany(c?.company || c?.name || "Customer");
      // the files' original names (looked up from Filestack; Printavo's API didn't give them)
      const handles = [...new Set([...Object.keys(r.files || {}), ...fileUrls(r.data)].map(pvHandle).filter((h): h is string => !!h))];
      for (let i = 0; i < handles.length; i += 150) {
        sb.from("printavo_file_names").select("handle, filename").in("handle", handles.slice(i, i + 150)).not("filename", "is", null)
          .then(({ data: nm }) => { if (nm?.length) setNames((x) => ({ ...x, ...Object.fromEntries((nm as { handle: string; filename: string }[]).map((n) => [n.handle, n.filename])) })); });
      }
      const stored = Object.entries(r.files || {}).filter(([, p]) => storedPath(p));
      if (stored.length) {
        const { data: s } = await sb.storage.from("proofs").createSignedUrls(stored.map(([, p]) => p), 3600);
        setSigned(Object.fromEntries(stored.map(([u], i) => [u, s?.[i]?.signedUrl || ""]).filter(([, v]) => v)));
      }
    })();
  }, [id, rev]);

  if (state === "loading") return <div className="empty">Loading…</div>;
  if (!row) return <><BackLink href="/shop/customers" label="Customers" /><div className="empty">This archived order doesn&apos;t exist.</div></>;
  return (
    <>
      {/* the back arrow at the start of the button row, not on a row of its own (Nov 2, Nick) */}
      <div className="row" style={{ gap: 8, flexWrap: "wrap", margin: "6px 0 4px" }}>
        <BackLink href={`/shop/customers/${row.customer_id}?area=orders`} label={`${company || "Customer"} · Orders`} here />
        {row.kind === "invoice" && <ArchiveReorder archivedId={row.id} />}
        <a className="btn" href={`/print/${row.id}/labels?a=1`} target="_blank" rel="noreferrer" title="Box labels for this job: the same label the Zebra prints">Box labels</a>
        <a className="btn" href={`/print/job/${row.visual_id}`} target="_blank" rel="noreferrer" title="A sheet with the job's QR code, for the press">Job ticket (QR)</a>
        <a className="btn" href={`/j/${row.visual_id}`} target="_blank" rel="noreferrer" title="The job's phone menu: press setup, notes, photos, Zebra box labels">Phone menu</a>
        <button type="button" className="btn" onClick={() => window.print()}>Print</button>
        <CopyCustomerLink kind="archive" id={row.id} />
        {!edited && <EditHere id={row.id} visual={String(row.visual_id)} />}
        {!edited && !(row as { locked?: boolean }).locked && <ArchiveStatus id={row.id} name={row.status_name || ""} onDone={() => setRev((n) => n + 1)} />}
      </div>
      {edited && <div className="pv-moved">Printavo&apos;s copy of the job, as it was when it came over. It&apos;s order #{edited.number} now: statuses, prices and everything else are changed there. <a className="btn sm primary" href={`/shop/orders/${edited.id}`}>Open #{edited.number}</a></div>}
      {!edited && (row as { removed_at?: string | null }).removed_at && <div className="pv-gone">Deleted in Printavo before it closed, so it&apos;s hidden from every list here.</div>}
      <ArchivedGoods id={row.id} groups={(row.data as unknown as { groups?: PvGroup[] }).groups || []} />
      <div style={{ marginTop: 10 }}>
        <ArchivedOrderView production={<JobFiles job={{ kind: "a", id: row.id }} inside />}
          below={<>{/* under the invoice, the width of Production notes & files: labor, then Printavo messages, emails & texts (Oct 15, Nick) */}
            <div style={{ marginTop: 10 }}><JobLabor archivedId={row.id} qty={+(row as unknown as { qty?: number }).qty! || 0} total={+(row as unknown as { total?: number }).total! || 0} /></div>
            <div className="pv-below"><JobTalk jobRef={`pv:${row.id}`} printavoCount={(row.data.messages?.length || 0) + (row.data.approvals?.length || 0)}
        printavo={<History o={row.data} fileUrl={(u) => signed[u] || u} dl={(u, name) => downloadUrl(signed[u] || u, name)} paths={row.files || {}} audience="shop" />} /></div></>} o={withOurPayments(row.data, row, pays)} importedAt={row.imported_at} customerHref={`/shop/customers/${row.customer_id}`} fileUrl={(u) => signed[u] || u} names={names} paths={row.files || {}} />
      </div>
    </>
  );
}

/**
 * Edit here (Nick, Nov 18 2026: "now that there's no Printavo… all our edits have to be done here"): the job becomes one
 * of our orders as Printavo had it, same number, prices and payments (app/shop/archive/edit-actions.ts), and opens.
 */
function EditHere({ id, visual }: { id: string; visual: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    setBusy(true); setErr("");
    const r = await editHere(id);
    if (!r.ok) { setErr(r.error); setBusy(false); return; }
    if (r.note) try { sessionStorage.setItem(`fbs:pvEditNote:${r.id}`, r.note); } catch { /* fine */ }
    window.location.href = `/shop/orders/${r.id}`;
  };
  return (
    <>
      <button type="button" className="btn" disabled={busy} onClick={() => void go()}
        title={`Makes #${visual} one of our orders exactly as Printavo had it (same number, prices, payments), so its status, prices and everything else can be changed here. QuickBooks keeps Printavo's invoice until the order changes.`}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ marginRight: 5, verticalAlign: "-2px" }}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
        {busy ? "Making it editable…" : "Edit here"}
      </button>
      {err && <span className="err">{err}</span>}
    </>
  );
}

type PvGroup = { lines?: { itemNumber?: string; color?: string; sizes?: Record<string, number> }[] };
type GLine = { id: string; supplier: string; supplier_order: string; style: string; color: string; size: string; qty_shipped: number; tracking: string; method: string; track_status: string; track_detail: string; est_delivery: string | null; ship_date: string | null; match_how: string };
const n = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, "");
const day = (d: string | null) => (d ? new Date(d.slice(0, 10) + "T12:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) : "");

/** Customer goods tied to this Printavo order from supplier manifests: what shipped vs what the order lists, with tracking. */
function ArchivedGoods({ id, groups }: { id: string; groups: PvGroup[] }) {
  const [lines, setLines] = useState<GLine[] | null>(null);
  useEffect(() => { createClient().from("supplier_manifest_lines").select("*").eq("archived_order_id", id).in("kind", ["goods", "blanks"]).then(({ data }) => setLines((data || []) as GLine[])); }, [id]);
  if (!lines?.length) return null;
  const sz = (z: string) => z.replace(/^size_/, "").toUpperCase().replace(/^XXL$/, "2XL").replace(/^XXXL$/, "3XL");
  const want = groups.flatMap((g) => (g.lines || []).flatMap((l) => Object.entries(l.sizes || {}).filter(([, q]) => +q > 0).map(([z, q]) => ({ style: l.itemNumber || "", color: l.color || "", size: sz(z), qty: +q })).sort((a, b) => bySizeOrder(a.size, b.size))));
  const got = (w: { style: string; color: string; size: string }) => lines.filter((l) => (n(l.style) === n(w.style) || n(w.style).endsWith(n(l.style))) && (n(l.color) === n(w.color) || n(w.color).includes(n(l.color)) || n(l.color).includes(n(w.color))) && l.size.toUpperCase() === w.size).reduce((a, l) => a + l.qty_shipped, 0);
  const trk = [...new Map(lines.map((l) => [l.tracking || l.supplier_order, l])).values()];
  return (
    <section className="panel" style={{ marginTop: 10 }}>
      <div className="panel-h"><b>{lines.every((l) => (l as GLine & { kind?: string }).kind === "blanks") ? "Our blanks for this job" : "Customer goods on the way"}</b><span className="faint" style={{ fontSize: 12.5 }}>from {[...new Set(lines.map((l) => (l.supplier === "sanmar" ? "SanMar" : "S&S")))].join(" + ")} manifests · {lines.reduce((a, l) => a + l.qty_shipped, 0)} pcs</span></div>
      <div className="panel-b stack" style={{ gap: 8 }}>
        <ul className="rv-ships">{trk.map((l) => (
          <li key={l.id}>{l.tracking ? <a href={trackingUrl("", l.tracking)} target="_blank" rel="noreferrer">{l.tracking}</a> : <span>{l.method || "local truck"}</span>}
            <span className="rv-st" title={TRACK[l.track_status] || ""}> {trackWord(l.track_status)}</span>{l.est_delivery && l.track_status !== "delivered" ? <span className="faint"> · arrives {day(l.est_delivery)}</span> : null}{l.track_detail ? <span className="faint"> · {l.track_detail}</span> : null}</li>
        ))}</ul>
        {want.length > 0 && (
          <div className="fit-wrap"><table className="rv-tbl">
            <thead><tr><th>Garment</th><th>Color</th><th>Size</th><th className="r">On the order</th><th className="r">Shipped</th></tr></thead>
            <tbody>{want.map((w, i) => { const g = got(w); return (
              <tr key={i} className={g < w.qty ? "low" : ""}><td>{w.style}</td><td>{w.color}</td><td>{w.size}</td><td className="r">{w.qty}</td><td className="r">{g}{g < w.qty ? <span className="bad"> ({w.qty - g} not shipped)</span> : null}</td></tr>
            ); })}</tbody>
          </table></div>
        )}
        <small className="faint">Linked {lines[0].match_how ? `(${lines[0].match_how})` : ""}. This order is still worked in Printavo; nothing is sent back to Printavo.</small>
      </div>
    </section>
  );
}

/**
 * Change an old Printavo job's status (Nick, Nov 15 2026: Printavo closed with some jobs still open). Printavo's own
 * statuses, in their colors; saved on our copy (app/shop/archive/actions.ts). Jobs before 2026 are locked.
 */
function ArchiveStatus({ id, name, onDone }: { id: string; name: string; onDone: () => void }) {
  const [list, setList] = useState<{ name: string; color: string }[]>([]);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  useEffect(() => { archivedStatuses().then((r) => { if (r.ok) setList(r.list); }, () => null); }, []);
  const cur = list.find((x) => x.name === name);
  const opts = cur || !name ? list : [{ name, color: "#888" }, ...list];
  async function pick(v: string) {
    if (!v || v === name) return;
    setBusy(true); setErr("");
    const r = await setArchivedStatus(id, v).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) }));
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    onDone();
  }
  return <>
    <select className="status-select" aria-label="Status" title="This job's status (it was made in Printavo)" style={{ ["--sc" as string]: cur?.color || "var(--ink-3)" }} value={name} disabled={busy || !list.length} onChange={(e) => void pick(e.target.value)}>
      {opts.map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}
    </select>
    {err && <span className="err" style={{ fontSize: 12.5 }}>{err}</span>}
  </>;
}

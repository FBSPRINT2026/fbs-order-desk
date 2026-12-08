"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { trackingUrl } from "@/lib/goods";
import { useSticky } from "@/lib/useSticky";
import { TruckButton, type DashTruckRow } from "./ReceivingDash";
import InboundLabels, { INBOUND_LABEL_EVENT } from "@/components/InboundLabels";

/**
 * Shipments, the right third of Goods & Receiving (Nick, Dec 1 2026, V2: "shipment should have everything coming to us
 * on the right side, just like the left panel does… the right pane always stays frozen"). Its own header line ("Shipments"
 * and what it is, nothing else), a summary card lined up with the left panel's (Arriving today / Arrived / On the way /
 * Late), chips (All / S&S / SanMar / UPS / Not linked) and a search, then every shipment under who's bringing it: the S&S
 * truck (with its Truck received button under it), SanMar, customer shipments, and the ones not linked to a job yet.
 */
type Focus = "today" | "arrived" | "way" | "late";
type Chip = "all" | "ss" | "sanmar" | "ups" | "unlinked";
const AWAY = 2 * 3600 * 1000;
const tm = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s?([AP])M/, (_, a: string) => a.toLowerCase());
const dshort = (d: string) => new Date(d.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric" });
const TRACK_WORD: Record<string, string> = { pre_transit: "Label made", in_transit: "In transit", out_for_delivery: "Out for delivery", available_for_pickup: "At the carrier", return_to_sender: "Returning", failure: "Problem", cancelled: "Cancelled", error: "Problem", unknown: "Label made" };

export default function ShipmentsPane({ rows, localDay, truckAt, onTruck, onLink, onOpen, onAll, loading, phone }: {
  rows: DashTruckRow[]; localDay: (iso: string | null | undefined) => string; truckAt: string | null; onTruck: () => void;
  /** Link order on a shipment not on a job yet */ onLink: (key: string) => void; /** what's in it */ onOpen?: (key: string) => void;
  /** the full lists: by carrier, ignored ones, old manifests */ onAll?: () => void; loading?: boolean; /** on a phone: no header (the phone's own tabs say where you are) */ phone?: boolean;
}) {
  const [focus, setFocus] = useSticky<Focus>("receiving.shipFocus", "today", AWAY);
  const [chip, setChip] = useSticky<Chip>("receiving.shipChip", "all", AWAY);
  const [q, setQ] = useState("");
  const [moreUnl, setMoreUnl] = useState(false);
  // inbound labels for a truck's jobs, or any job (Nick, Dec 7 2026: "go to the S&S truck and on the right… print inbound labels")
  // the pane's two tabs, like Counting · Issue Center on the left (Nick, Dec 8 2026: "on the right panel make it shipments
  // and inbound labels"); a truck's "Inbound labels", or a job's from the Counting list, opens the labels tab with them
  const [tab, setTab] = useSticky<"ship" | "labels">("receiving.shipTab", "ship", AWAY);
  const [lbl, setLbl] = useState<{ title: string; rows: DashTruckRow[]; n: number }>({ title: "any job", rows: [], n: 0 });
  const openLabels = (title: string, rows: DashTruckRow[]) => { setLbl((l) => ({ title, rows, n: l.n + 1 })); setTab("labels"); };
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<{ number: number; who: string; sub?: string }>).detail; if (d?.number) openLabels(`#${d.number}`, [{ key: `job:${d.number}`, number: d.number, who: d.who, sub: d.sub } as DashTruckRow]); };
    window.addEventListener(INBOUND_LABEL_EVENT, on);
    return () => window.removeEventListener(INBOUND_LABEL_EVENT, on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const t0 = localDay(new Date().toISOString());
  const isLate = (r: DashTruckRow) => r.state !== "arrived" && (!!r.late || !!r.problem);
  const bucket = useMemo(() => ({
    today: rows.filter((r) => !r.unlinked && ((r.state !== "arrived" && localDay(r.at) === t0) || (r.state === "arrived" && localDay(r.deliveredAt) === t0))),
    arrived: rows.filter((r) => !r.unlinked && r.state === "arrived" && localDay(r.deliveredAt) === t0),
    way: rows.filter((r) => !r.unlinked && r.state !== "arrived"),
    late: rows.filter((r) => !r.unlinked && isLate(r)),
  }), [rows, t0]); // eslint-disable-line react-hooks/exhaustive-deps
  const unlinked = rows.filter((r) => r.unlinked && r.state !== "arrived");
  const chipOk = (r: DashTruckRow, c: Chip = chip) => c === "all" || c === "unlinked" ? true : c === "ups" ? r.via === "ups" : r.supplier === c;
  const term = q.trim().toLowerCase().replace(/^#/, "");
  const hit = (r: DashTruckRow) => !term || [r.number ? String(r.number) : "", r.who, r.sub, r.po, ...(r.trks || []).map((k) => k.tracking)].join(" ").toLowerCase().includes(term);
  // searching looks at every shipment, whatever card is picked
  const base = term ? rows.filter((r) => !r.unlinked) : bucket[focus];
  const shown = chip === "unlinked" ? [] : base.filter((r) => chipOk(r) && hit(r));
  const unlShown = (chip === "all" || chip === "unlinked") ? unlinked.filter(hit) : [];
  const byAt = (a: DashTruckRow, b: DashTruckRow) => (a.state === "arrived" ? 1 : 0) - (b.state === "arrived" ? 1 : 0) || (a.at || "9999").localeCompare(b.at || "9999") || a.who.localeCompare(b.who);
  const groups: { k: string; label: string; cls: string; rows: DashTruckRow[] }[] = [
    // S&S sends two ways (Nick, Dec 8 2026): its own truck from Fort Worth, and UPS; each its own list
    { k: "ss", label: "S&S truck", cls: "ss", rows: shown.filter((r) => r.supplier === "ss" && r.via !== "ups").sort(byAt) },
    { k: "ssups", label: "S&S by UPS", cls: "ss", rows: shown.filter((r) => r.supplier === "ss" && r.via === "ups").sort(byAt) },
    { k: "sanmar", label: "SanMar", cls: "sm", rows: shown.filter((r) => r.supplier === "sanmar").sort(byAt) },
    { k: "other", label: "Customer shipments", cls: "cs", rows: shown.filter((r) => r.supplier !== "ss" && r.supplier !== "sanmar").sort(byAt) },
  ];
  const boxes = (rs: DashTruckRow[]) => rs.reduce((a, r) => a + (r.boxes || 0), 0);
  const pill = (r: DashTruckRow) => {
    if (r.state === "arrived") return <span className="shp-pill ok">✓ Arrived{r.deliveredAt && r.deliveredAt.length > 10 ? ` ${localDay(r.deliveredAt) === t0 ? tm(r.deliveredAt) : dshort(r.deliveredAt)}` : ""}</span>;
    if (r.problem) return <span className="shp-pill bad">{r.problem}</span>;
    if (r.late && r.need && r.at && localDay(r.at) > r.need) return <span className="shp-pill bad">Arrives after it&apos;s needed</span>;
    if (r.late) return <span className="shp-pill bad">Late{r.at ? ` · was ${dshort(r.at)}` : ""}</span>;
    const st = (r.trks || []).map((k) => k.status).find((s) => s === "out_for_delivery");
    if (st) return <span className="shp-pill info">Out for delivery</span>;
    return <span className="shp-pill">{r.at ? (localDay(r.at) === t0 ? "Today" : dshort(r.at)) : TRACK_WORD[(r.trks || [])[0]?.status || ""] || "On the way"}</span>;
  };
  const subOf = (r: DashTruckRow) => {
    const k = (r.trks || []).find((x) => x.tracking);
    return [r.sub, k ? `${/^1Z/i.test(k.tracking) ? "UPS" : k.carrier} ${k.tracking.length > 10 ? "…" + k.tracking.slice(-4) : k.tracking}` : "", r.boxes ? `${r.boxes} box${r.boxes === 1 ? "" : "es"}` : "", r.need && r.state !== "arrived" && r.late ? `needed ${dshort(r.need)}` : ""].filter(Boolean).join(" · ");
  };
  const row = (r: DashTruckRow) => (
    <div key={r.key} className={"shp-r" + (onOpen ? " click" : "")} onClick={(e) => { if (onOpen && !(e.target as HTMLElement).closest("a,button")) onOpen(r.key); }}>
      <span className="shp-no">{r.number ? <Link className="ordno" href={r.href}>#{r.number}</Link> : <span className="faint">—</span>}</span>
      <span className="shp-w"><b data-notranslate>{r.who}</b><small data-notranslate>{subOf(r)}</small>
        {(r.trks || []).length > 0 && (r.trks || [])[0].tracking && <a className="shp-trk" href={trackingUrl((r.trks || [])[0].carrier, (r.trks || [])[0].tracking)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title="Track it">Track</a>}</span>
      <span className="shp-s">{r.unlinked ? <button type="button" className="btn sm" onClick={() => onLink(r.key)}>Link order</button> : pill(r)}</span>
    </div>
  );
  const cards: [Focus, string, number, string][] = [
    ["today", "Arriving today", bucket.today.length, "trucks + UPS"], ["arrived", "Arrived", bucket.arrived.length, "today"],
    ["way", "On the way", bucket.way.length, "in transit"], ["late", "Late", bucket.late.length, "too late or a problem"],
  ];
  const chips: [Chip, string][] = [["all", "All"], ["ss", "S&S"], ["sanmar", "SanMar"], ["ups", "UPS"], ["unlinked", "Unlinked"]];
  const unlN = unlinked.length;
  return (
    <section className={"panel shp" + (phone ? " phone" : "")}>
      {!phone && <div className="rv2-h">
        <div className="rv2-sw" role="tablist" aria-label="Shipments or inbound labels">
          <button type="button" role="tab" aria-selected={tab === "ship"} className={tab === "ship" ? "on" : ""} onClick={() => setTab("ship")}>Shipments</button>
          <button type="button" role="tab" aria-selected={tab === "labels"} className={tab === "labels" ? "on" : ""} onClick={() => { if (tab !== "labels") setLbl((l) => ({ ...l })); setTab("labels"); }}>Inbound labels</button>
        </div>
        <span className="rv2-d">{tab === "labels" ? "A label for each box that came in" : "Everything coming to us · trucks, UPS, customers"}</span>
      </div>}
      {!phone && tab === "labels" ? <div className="rv2-b"><InboundLabels key={lbl.n} title={lbl.title} rows={lbl.rows} onClose={() => setTab("ship")} /></div> :
      <div className="rv2-b">
        <div className="rvd-dcards shp-cards" role="tablist" aria-label="Shipments">
          {cards.map(([k, l, n, s]) => <button key={k} type="button" role="tab" aria-selected={focus === k && !term} className={"rvd-dc" + (focus === k && !term ? " on" : "") + (k === "late" && n ? " st-issue" : k === "arrived" ? " ok" : "")} onClick={() => { setFocus(k); setQ(""); if (chip === "unlinked") setChip("all"); }}>
            <b>{l}</b><span>{loading ? "…" : n}</span><small>{s}</small></button>)}
        </div>
        <div className="shp-tools">
          {/* a one-line switch with short words (house rule for 3+ options in a panel) */}
          <div className="shp-seg" role="tablist" aria-label="Who's bringing it">{chips.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={chip === k} className={chip === k ? "on" : ""} onClick={() => setChip(k)} title={k === "unlinked" ? "Not linked to a job yet" : undefined}>{l}{k === "unlinked" && unlN ? <em>{unlN}</em> : null}</button>)}</div>
          <input type="search" className="shp-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: customer, PO, tracking…" aria-label="Search shipments" />
        </div>
        {loading ? <div className="empty">Loading the shipments…</div> : <div className="shp-list">
          {groups.map((g) => {
            // the S&S truck always shows on today (its Truck received button lives under it); the others only with something in them
            if (!g.rows.length && !(g.k === "ss" && focus === "today" && !term && (chip === "all" || chip === "ss"))) return null;
            return (
              <div key={g.k} className={"shp-g " + g.cls}>
                <div className="shp-gh"><b>{g.label}</b><small>{g.rows.length ? `${g.rows.length} ${g.k === "other" ? "shipment" : "order"}${g.rows.length === 1 ? "" : "s"}${boxes(g.rows) ? ` · ${boxes(g.rows)} box${boxes(g.rows) === 1 ? "" : "es"}` : ""}` : "nothing on the manifests"}</small>
                  <button type="button" className="shp-lbl" onClick={() => openLabels(g.label, g.rows.filter((r) => r.number))} title={`Print an inbound label for each box ${g.label === "Customer shipments" ? "from these shipments" : `off the ${g.label}`}`}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="1" /><path d="M7 14h10v7H7z" /></svg>Inbound labels</button></div>
                {g.rows.map(row)}
                {g.k === "ss" && focus === "today" && !term && <div className="shp-truck"><TruckButton at={truckAt} onClick={onTruck} sm /></div>}
              </div>
            );
          })}
          {!shown.length && chip !== "unlinked" && !groups.some((g) => g.k === "ss" && focus === "today") && <div className="shp-none">{term ? "No shipment matches." : focus === "late" ? "Nothing late." : focus === "arrived" ? "Nothing has arrived yet today." : "Nothing on the way."}</div>}
          {unlShown.length > 0 && <div className="shp-g nl">
            <div className="shp-gh"><b>Not linked to a job</b><small>{unlShown.length} · link them</small></div>
            {(moreUnl || chip === "unlinked" || term ? unlShown : unlShown.slice(0, 4)).map(row)}
            {!moreUnl && chip !== "unlinked" && !term && unlShown.length > 4 && <button type="button" className="shp-more" onClick={() => setMoreUnl(true)}>Show all {unlShown.length}</button>}
          </div>}
          {chip === "unlinked" && !unlShown.length && <div className="shp-none">Every shipment is linked to a job.</div>}
          {onAll && <button type="button" className="shp-all" onClick={onAll}>Full shipment lists: by carrier, ignored, older ›</button>}
        </div>}
      </div>}
    </section>
  );
}

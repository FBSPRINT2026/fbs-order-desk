"use client";
import CrewSignOut from "@/components/job/CrewSignOut";
import LabelPrinterPick from "@/components/LabelPrinterPick";
import { myPrinter } from "@/lib/labelPrinter";
import { ViewAsBar } from "@/components/crew/ViewAs";
import PinchView from "@/components/job/PinchView";
import PhotoEdit, { type PhotoEditApi } from "@/components/job/PhotoEdit";
import { useEffect, useRef, useState } from "react";
import type { JobCard } from "@/lib/jobCard";
import type { JobActor } from "@/lib/jobAccess";
import { inkWord, type ShipSettings } from "@/lib/pricing";
import type { Shipment } from "@/lib/shipping";
import type { CheckJob } from "@/lib/checkinShared";
import type { ShipTarget } from "@/components/ShipWindow";
import { addNote, addPhoto, NOTE_TAGS, useJobFiles, type JobFile } from "./JobFiles";
import MobileShip from "./MobileShip";
import PhoneCheckin, { countGuard } from "./PhoneCheckin";
import { ScanJob } from "@/components/crew/CrewMenu";
import PressSheetCard from "./PressSheetCard";
import PressTimer from "./PressTimer";
import WeeklyRun, { runTitle, type RunPO } from "@/components/WeeklyRun";
import PhoneInks from "./PhoneInks";
import type { PhoneInks as PhoneInksData } from "@/lib/jobInksServer";
import type { PressOption, PressSheet } from "@/lib/pressActual";
import { LangToggle, useT } from "./lang";
import PostCount from "./PostCount";
import { OPENS_ON, TILES, type JobTile } from "@/lib/crewView";

type View = "home" | "setup" | "notes" | "photos" | "labels" | "ship" | "checkin" | "timer" | "inks" | "post" | "proof" | "wo";
const VIEWS: View[] = ["setup", "notes", "photos", "labels", "ship", "checkin", "timer", "inks", "post", "proof", "wo"];

const fmtDay = (d: string | null, loc = "en-US") => (d ? new Date(d.slice(0, 10) + "T12:00").toLocaleDateString(loc, { weekday: "short", month: "short", day: "numeric" }) : "—");
const when = (d: string, loc = "en-US") => new Date(d).toLocaleString(loc, { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const I = {
  setup: "M4 6h16M4 12h16M4 18h16M8 4v4M14 10v4M10 16v4",
  notes: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5",
  photo: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  label: "M6 9V3h12v6M6 18H4v-8h16v8h-2M7 14h10v7H7z",
  ship: "M3 6h11v10H3zM14 9h4l3 4v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  checkin: "M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9M9 15l2 2 4-4",
  time: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 3",
  ink: "M12 3c-3 4.5-6 7.6-6 11a6 6 0 0 0 12 0c0-3.4-3-6.5-6-11zM9.5 15a2.5 2.5 0 0 0 2.5 2.5",
  open: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  post: "M4 7h16v13H4zM4 7l2-3h12l2 3M9 12h6M9 16h4",
  proof: "M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6M15 9h.01",
  wo: "M7 3h10v4H7zM5 7h14v14H5zM9 12h6M9 16h6",
  menu: "M4 6h16M4 12h16M4 18h16",
};

/** The phone menu for one job (opened by scanning its QR code). */
export default function JobMobile(p: {
  who: JobActor; missing?: string; card?: JobCard; box?: number | null; designs?: Record<string, { number: number; name: string; url: string }>; press?: PressSheet[]; presses?: PressOption[]; /** the press this job is booked on, or this person crews */ myPress?: string; inks?: PhoneInksData | null;
  ship?: { t: ShipTarget; existing: Shipment | null } | null; shipSettings?: ShipSettings; checkin?: CheckJob | null; printer?: { ready: boolean; dpi: number };
  /** the weekly run this job is on (its press and run day, its POs): scanning it offers the whole run */ run?: { machine: string; day: string; pos: RunPO[] } | null;
  /** the groups' mockup pictures (signed links), for the Proof tool */ mockups?: { name: string; urls: string[]; thumb?: string }[];
}) {
  const { who, card } = p;
  const { t, locale } = useT();
  const [view, setView] = useState<View>("home");
  // Every view is in the address (?v=checkin, ?v=menu for the job menu), so going back, a reload or the page being drawn
  // again lands on the same screen (Nov 13, Linda's video: ← Job menu after a count in flashed the menu, then the
  // page came back on Check in goods, because the arrival rule "a receiving scan opens Count in" ran again).
  // ?v=<tool> opens straight on that tool (?v=photos from the production mockup's QR, the crew menu's rows, the
  // receiving dashboard's Count in); a plain scan opens the tool the person's phone view starts on (lib/crewView.ts),
  // once, with the job menu under it.
  const urlView = (): View | null => { const v = new URLSearchParams(location.search).get("v"); return v === "menu" ? "home" : v && VIEWS.includes(v as View) ? (v as View) : null; };
  const urlFor = (v: View) => { const u = new URL(location.href); u.searchParams.set("v", v === "home" ? "menu" : v); return u.pathname + u.search; };
  useEffect(() => {
    const has = (x: View) => (x === "ship" ? !!p.ship : x === "checkin" ? !!p.checkin : x === "inks" ? !!p.inks?.inks.length : x === "timer" ? who.kind === "employee" : true);
    const v = urlView();
    if (v === "home") { setView("home"); return; }
    const start = OPENS_ON[who.view] as View | undefined;
    const first = v && has(v) ? v : !v && start && has(start) ? start : null;
    if (!first) { history.replaceState({ jm: "home" }, "", urlFor("home")); return; }
    // already here (drawn again, or back from another screen): just show it
    if (history.state?.jm === first) { setView(first); return; }
    history.replaceState({ jm: "home" }, "", urlFor("home")); history.pushState({ jm: first }, "", urlFor(first)); setView(first);
  }, [who.view]); // eslint-disable-line react-hooks/exhaustive-deps
  // each tool is its own history entry, so the phone's Back button returns to the menu
  const go = (v: View) => { if (v !== "home") history.pushState({ jm: v }, "", urlFor(v)); setView(v); scrollTo(0, 0); };
  // a count in left halfway asks first (save to finish later, or reset to uncounted), the phone's Back button too
  useEffect(() => {
    const on = () => {
      if (countGuard.busy()) { history.pushState({ jm: "checkin" }, "", urlFor("checkin")); countGuard.ask(() => { history.back(); }); return; }
      setView(urlView() || "home");
    };
    addEventListener("popstate", on); return () => removeEventListener("popstate", on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // ← Job menu swaps this screen for the menu in place: no trip back through history, which reloads the page
  const back = () => countGuard.ask(() => { history.replaceState({ jm: "home" }, "", urlFor("home")); setView("home"); scrollTo(0, 0); });


  if (!card) return (
    <div className="jm" translate="no"><header className="jm-top"><img src="/brand/fbs-logo-white.svg" alt="FBS Print" /><span className="jm-top-who">{who.name}</span><LangToggle /><CrewSignOut /></header>
      <main className="jm-main"><div className="jm-card"><h1 className="jm-h">{t("No job #{0}", p.missing || "")}</h1><p>{t("This code doesn't match a job in the portal or in Printavo. Check the number on the label.")}</p></div></main></div>
  );
  const job = { kind: card.kind, id: card.id };
  const title: Record<View, string> = { home: "", setup: t("Press setup"), notes: t("Notes"), photos: t("Photos"), labels: t("Box labels"), ship: t("Ship"), checkin: t("Check in goods"), timer: t("Press timer"), inks: t("Inks"), post: t("Post count"), proof: t("Proof"), wo: t("Work order") };

  return (
    <div className="jm" translate="no">
      <header className="jm-top"><img src="/brand/fbs-logo-white.svg" alt="FBS Print" /><span className="jm-top-who">{who.name}</span><LangToggle /><CrewSignOut /></header>
      {who.viewAs && <ViewAsBar name={who.name} />}
      <section className={"jm-job" + (view === "checkin" ? " slim" : "")}>
        <div className="jm-navrow">
          <a className="jm-menu" href="/crew" onClick={(e) => { if (countGuard.busy()) { e.preventDefault(); countGuard.ask(() => { location.href = "/crew"; }); } }}><Icon d={I.menu} />{t("Main menu")}</a>
          {view !== "home" && <button type="button" className="jm-back" onClick={back}>{t("← Job menu")}</button>}
        </div>
        <div className="jm-num"><b>#{card.number}</b>{card.rush && <span className="jm-rush">{t("RUSH")}</span>}{card.priority && <span className="jm-rush prio" title={card.priorityNote || undefined}>{t("PRIORITY")}</span>}{p.box ? <span className="jm-box">{t("Box {0}", p.box)}</span> : null}</div>
        <div className="jm-cust">{card.customer || "—"}</div>
        {card.name && <div className="jm-name">{card.name}</div>}
        <div className="jm-facts"><span><b>{card.qty}</b> {t("pcs")}</span><span>{t("Due")} <b>{fmtDay(card.due, locale)}</b></span>{card.status && <span>{t(card.status)}</span>}<span>{card.delivery === "tbd" ? "TBD" : t(card.delivery === "ship" ? "Ship|delivery" : card.delivery === "deliver" ? "Delivery|delivery" : "Pickup|delivery")}</span></div>
        {view !== "home" && <h1 className="jm-viewh">{title[view]}</h1>}
      </section>
      <main className="jm-main">
        {/* a job on a weekly run: the run is worked as one job (Nick, Dec 1 2026: "do you want to start the weekly run?") */}
        {p.run && (view === "home" || view === "timer") && (() => {
          const r = p.run!, left = r.pos.filter((x) => x.status !== "done"), title = t(runTitle(r.pos.map((x) => x.name)));
          const live = left.some((x) => x.status === "running"), held = !live && left.some((x) => x.status === "paused");
          return (
            <div className="jm-card jm-wrun">
              <div className="jm-wrun-k">{live ? t("PRINTING") : held ? t("PAUSED ON THE PRESS") : left.length ? t("THIS JOB IS ON A WEEKLY RUN") : t("PRINTED")}</div>
              <h2 className="jm-h">{live || held ? title : left.length ? t("Start the {0}?", title) : title}</h2>
              <p className="jm-wrun-s">{t("{0} POs · {1} pcs", r.pos.length, r.pos.reduce((a, x) => a + x.qty, 0))}</p>
              <WeeklyRun machine={r.machine} day={r.day} title={title} t={t} pos={r.pos} onChanged={() => location.reload()} />
              <div className="cr-runl">{r.pos.map((x) => <span key={x.slotId} className={x.status === "done" ? "done" : ""}><b>#{x.number}</b>{x.name}<small>{t("{0} pcs", x.qty)}</small></span>)}</div>
            </div>
          );
        })()}
        {view === "home" && <Home p={p} job={job} go={go} />}
        {view === "setup" && <Setup card={card} job={job} designs={p.designs || {}} press={p.press || []} presses={p.presses || []} />}
        {view === "notes" && <Notes card={card} job={job} />}
        {view === "photos" && <Photos job={job} />}
        {view === "labels" && <Labels card={card} box={p.box || null} printer={p.printer} perBox={p.shipSettings?.perBox || 72} staff={who.kind === "staff"} />}
        {view === "ship" && p.ship && p.shipSettings && <MobileShip t={p.ship.t} existing={p.ship.existing} settings={p.shipSettings} box={p.box || null} />}
        {view === "checkin" && p.checkin && <Checkin job={p.checkin} onLeave={back} />}
        {view === "inks" && p.inks && <PhoneInks card={card} data={p.inks} />}
        {view === "timer" && <PressTimer card={card} presses={p.presses || []} myPress={p.myPress || ""} mockups={p.mockups || []} run={p.run ? { machine: p.run.machine, day: p.run.day, title: t(runTitle(p.run.pos.map((x) => x.name))), pos: p.run.pos } : null} />}
        {view === "post" && <PostCount card={card} checkin={p.checkin} job={job} />}
        {view === "proof" && <Proof mockups={p.mockups || []} card={card} designs={p.designs || {}} />}
        {view === "wo" && (card.kind === "o" ? <iframe className="jm-wo" src={`/print/${card.id}?work=1&embed=1`} title={t("Work order")} /> : <div className="jm-card"><p className="jm-faint">{t("This job's work order is in Printavo.")}</p></div>)}
      </main>
    </div>
  );
}

function Home({ p, job, go }: { p: Parameters<typeof JobMobile>[0]; job: { kind: "o" | "a"; id: string }; go: (v: View) => void }) {
  const card = p.card!;
  const { t } = useT();
  const cam = useRef<HTMLInputElement>(null);
  const [shot, setShot] = useState<File | null>(null);
  const { items, load } = useJobFiles(job);
  const recent = (items || []).filter((x) => x.kind === "note").slice(0, 2);
  const tile = (v: View | "time" | "open", label: string, icon: string, sub = "", hot = false) => {
    const inner = <><Icon d={icon} /><b>{label}</b>{sub && <small>{sub}</small>}</>;
    if (v === "time") return <a key={v} className="jm-tile" href={`/work?job=${card.number}`}>{inner}</a>;
    if (v === "open") return <a key={v} className="jm-tile" href={card.href}>{inner}</a>;
    return <button key={v} type="button" className={"jm-tile" + (hot ? " hot" : "")} onClick={() => go(v)}>{inner}</button>;
  };
  const prints = card.groups.reduce((a, g) => a + g.prints.length, 0);
  const nNotes = (items || []).filter((x) => x.kind === "note").length;
  return (
    <>
      <button type="button" className="jm-cam" onClick={() => cam.current?.click()}><Icon d={I.photo} />{t("Take a photo of the print")}</button>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setShot(f); }} />
      {shot && <PhotoSave job={job} file={shot} onDone={() => { setShot(null); load(); }} />}
      <div className="jm-tiles">
        {TILES[p.who.view].map((k: JobTile) => {
          const nMock = (p.mockups || []).reduce((a, m) => a + m.urls.length, 0);
          switch (k) {
            case "post": return tile("post", t("Post count"), I.post, p.checkin?.checkins?.[0] ? t("From the count-in") : t("Count what's here"), p.who.view === "catcher");
            case "timer": return p.who.kind === "employee" ? tile("timer", t("Press timer"), I.time, t("Start · pause · complete"), p.who.view === "press") : null;
            case "time": return p.who.kind === "staff" ? tile("time", t("Log time"), I.time, t("Start / finish")) : null;
            case "proof": return tile("proof", t("Proof"), I.proof, nMock ? (nMock === 1 ? t("1 picture") : t("{0} pictures", nMock)) : t("The prints"));
            case "wo": return tile("wo", t("Work order"), I.wo, t("Sizes, prints, notes"));
            case "setup": return tile("setup", t("Press setup"), I.setup, prints ? (prints === 1 ? t("1 print") : t("{0} prints", prints)) + (p.press?.length ? ` · ${t("screens")}` : "") : "");
            case "inks": return p.inks && p.inks.inks.length > 0 ? tile("inks", t("Inks"), I.ink, p.inks.inks.length === 1 ? t("1 ink · how much") : t("{0} inks · how much", p.inks.inks.length)) : null;
            case "notes": return tile("notes", t("Notes"), I.notes, items ? (nNotes === 1 ? t("1 shop note") : t("{0} shop notes", nNotes)) : "");
            case "photos": return tile("photos", t("Photos"), I.photo, items ? ((n) => (n === 1 ? t("1 saved") : t("{0} saved", n)))((items || []).filter((x) => x.kind !== "note").length) : "");
            case "labels": return tile("labels", t("Box labels"), I.label, p.printer?.ready ? t("Print to the Zebra") : t("Printer not set up"));
            case "ship": return p.ship ? tile("ship", t("Ship"), I.ship, t("Boxes, weights, rates")) : null;
            case "checkin": return p.checkin ? tile("checkin", t("Check in goods"), I.checkin, p.checkin.state === "checked" ? t("Counted") : p.checkin.state === "issue" ? t("Problem open") : t("{0} pcs expected", p.checkin.ordered), p.checkin.state === "ready" || p.who.view === "receiving") : null;
            case "open": return p.who.can.open ? tile("open", t("Full job"), I.open, t("Open in the shop")) : null;
          }
        })}
      </div>
      {recent.length > 0 && (
        <div className="jm-card">
          <div className="jm-cardh"><b>{t("Latest notes")}</b><button type="button" className="jm-link" onClick={() => go("notes")}>{t("All notes")}</button></div>
          {recent.map((n) => <NoteRow key={n.id} n={n} />)}
        </div>
      )}
      {(card.productionNote || card.customerNote) && (
        <div className="jm-card">
          {card.productionNote && <><div className="jm-label">{t("Production note")}</div><p className="jm-pre">{card.productionNote}</p></>}
          {card.customerNote && <><div className="jm-label">{t("Order note")}</div><p className="jm-pre">{card.customerNote}</p></>}
        </div>
      )}
    </>
  );
}

function NoteRow({ n }: { n: JobFile }) {
  const { t, locale } = useT();
  return <div className="jm-note">{n.tag && <span className="jm-tag">{t(n.tag)}</span>}<p>{n.body}</p><small>{n.by_name} · {when(n.created_at, locale)}</small></div>;
}

/** What's printed where: the imprints, the designs, and how each separation goes on the press. */
function Setup({ card, job, designs, press, presses }: { card: JobCard; job: { kind: "o" | "a"; id: string }; designs: Record<string, { number: number; name: string; url: string }>; press: PressSheet[]; presses: PressOption[] }) {
  const { t } = useT();
  const [sheets, setSheets] = useState(press);
  return (
    <>
      {sheets.map((sh) => <PressSheetCard key={sh.id} sheet={sh} presses={presses} job={job} onSaved={setSheets} />)}
      {card.groups.map((g, gi) => (
        <div key={gi} className="jm-card">
          <div className="jm-cardh"><b>{card.groups.length > 1 ? g.name : t("Prints")}</b><span className="jm-faint">{t("{0} pcs", g.rows.reduce((a, r) => a + r.total, 0))}</span></div>
          {g.prints.map((pr, i) => {
            const d = pr.designId ? designs[pr.designId] : null;
            return (
              <div key={i} className="jm-print">
                {(d?.url || pr.image) && <img src={d?.url || pr.image} alt="" />}
                <div>
                  <b>{[pr.location, pr.method].filter(Boolean).map((x) => t(x)).join(" · ") || t("Imprint")}</b>
                  {d && <small>D-{d.number} {d.name}</small>}
                  <ul>
                    {pr.colors && <li>{t(pr.colors)}</li>}
                    {pr.inks && <li><span>{t(inkWord(pr.method))}</span> {pr.inks}</li>}
                    {pr.size && <li><span>{t("Size")}</span> {pr.size}</li>}
                    {pr.drop && <li><span>{t("Drop")}</span> {pr.drop}</li>}
                  </ul>
                  {pr.notes && <p className="jm-pre">{pr.notes}</p>}
                </div>
              </div>
            );
          })}
          {!g.prints.length && <p className="jm-faint">{t("No imprints entered.")}</p>}
          <table className="jm-sizes"><tbody>{g.rows.map((r, ri) => (
            <tr key={ri}><td><b>{r.style || r.desc}</b><small>{r.color}</small></td><td data-notranslate>{r.sizes.map((z) => `${z.label} ${z.qty}`).join(" · ")}</td><td className="r"><b>{r.total}</b></td></tr>
          ))}</tbody></table>
        </div>
      ))}
    </>
  );
}

/** Shop notes: press setup or ink changes, problems, OKs, saved on the job for next time. */
function Notes({ card, job }: { card: JobCard; job: { kind: "o" | "a"; id: string } }) {
  const { t } = useT();
  const { items, load, err } = useJobFiles(job);
  const [body, setBody] = useState(""), [tag, setTag] = useState("Press setup"), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  return (
    <>
      <div className="jm-card">
        <div className="jm-label">{t("Add a note to this job")}</div>
        <div className="jm-chips">{NOTE_TAGS.map((k) => <button key={k} type="button" className={"jm-chip" + (tag === k ? " on" : "")} onClick={() => setTag(k)}>{t(k)}</button>)}</div>
        <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t(tag === "Ink / colors" ? "e.g. Switched PMS 186 to the darker red, customer OK'd" : tag === "Press setup" ? "e.g. White on head 3, 156 mesh, flash 8 sec" : "What should the next person know?")} />
        {msg && <div className="jm-err">{t(msg)}</div>}
        <button type="button" className="jm-go" disabled={!body.trim() || busy} onClick={async () => { setBusy(true); setMsg(""); const r = await addNote(job, body, tag); setBusy(false); if (r.ok) { setBody(""); load(); } else setMsg(r.error); }}>{busy ? t("Saving…") : t("Save note")}</button>
      </div>
      {err && <div className="jm-err">{t(err)}</div>}
      {(items || []).filter((x) => x.kind === "note").map((n) => <div key={n.id} className="jm-card tight"><NoteRow n={n} /></div>)}
      {(card.productionNote || card.customerNote) && (
        <div className="jm-card">
          {card.productionNote && <><div className="jm-label">{t("Production note (from the order)")}</div><p className="jm-pre">{card.productionNote}</p></>}
          {card.customerNote && <><div className="jm-label">{t("Order note")}</div><p className="jm-pre">{card.customerNote}</p></>}
        </div>
      )}
    </>
  );
}

function PhotoSave({ job, file, onDone, tag0 = "Approved print", left = 0 }: { job: { kind: "o" | "a"; id: string }; file: File; onDone: () => void;
  /** the tag it starts on (photos picked from the library: "Sample") */ tag0?: string; /** more picked photos waiting after this one */ left?: number }) {
  const { t } = useT();
  const [cap, setCap] = useState(""), [tag, setTag] = useState(tag0), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  // crop, rotate and zoom before it's saved (Nov 10, Nick)
  const ed = useRef<PhotoEditApi | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const tags = [...new Set([tag0, "Approved print", "Press setup", "Print issue", "General"])];
  return (
    <div className="jm-card jm-shot">
      <PhotoEdit key={file.name + file.size + file.lastModified} file={file} apiRef={ed} labels={{ rotate: t("Rotate"), reset: t("Undo all"), hint: t("Pinch to zoom, drag to move, drag the corners to crop") }} />
      <div className="jm-chips">{tags.map((k) => <button key={k} type="button" className={"jm-chip" + (tag === k ? " on" : "")} onClick={() => setTag(k)}>{t(k)}</button>)}</div>
      <input type="text" value={cap} onChange={(e) => setCap(e.target.value)} placeholder={t("Caption (optional)")} />
      {msg && <div className="jm-err">{t(msg)}</div>}
      <div className="jm-row">
        <button type="button" className="jm-ghost" disabled={busy} onClick={onDone}>{left ? t("Skip") : t("Cancel")}</button>
        <button type="button" className="jm-go" disabled={busy} onClick={async () => { setBusy(true); setMsg(""); const f = ed.current ? await ed.current.edited() : file; setPct(0); const r = await addPhoto(job, f, cap, tag === "General" ? "" : tag, setPct); setBusy(false); setPct(null); if (r.ok) { setCap(""); onDone(); } else setMsg(r.error || "Couldn't save the photo."); }}>{busy ? (pct != null && pct < 100 ? t("Sending… {0}%", pct) : t("Saving…")) : left ? t("Save photo ({0} more)", left) : t("Save photo")}</button>
      </div>
    </div>
  );
}

/**
 * Pictures from the texts (and emails) with this job's customer (Oct 21, Nick: "add from my messages… I'll text the
 * client… I click into that text message chain and add the photos"). The phone's own Messages app can't be opened from
 * a web page, but the texts are already here (the Mac bridge): the ones filed to this job first, then the rest.
 */
type TextPic = { key: string; src: "text" | "email"; url: string; name: string; date: string; fromMe: boolean; body: string; job: string; here: boolean; chat?: string; with?: string; missing?: boolean };
function FromTexts({ job, onAdded, onClose }: { job: { kind: "o" | "a"; id: string }; onAdded: () => void; onClose: () => void }) {
  const { t, locale } = useT();
  const [items, setItems] = useState<TextPic[] | null>(null), [err, setErr] = useState("");
  // pick the text chain first, then its pictures (Oct 21, Nick: "select the text chain and then see the photos I've
  // sent to that person and select it")
  const [chat, setChat] = useState<string | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set()), [done, setDone] = useState<Set<string>>(new Set()), [busy, setBusy] = useState("");
  useEffect(() => {
    fetch(`/api/jobs/text-photos?kind=${job.kind}&id=${job.id}`).then((r) => r.json()).then((j) => { if (j.error) setErr(j.error); else setItems(j.items || []); }).catch(() => setErr(t("Couldn't load the messages.")));
  }, [job.kind, job.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const chainOf = (x: TextPic) => (x.src === "email" ? "email" : x.chat || "text");
  const chains = [...new Map((items || []).map((x) => [chainOf(x), x])).values()].map((x) => {
    const k = chainOf(x), its = (items || []).filter((y) => chainOf(y) === k);
    return { k, label: k === "email" ? t("Emails") : x.with || t("Texts"), n: its.length, last: its.map((y) => y.date).sort().pop() || "" };
  }).sort((a, b) => b.last.localeCompare(a.last));
  const pics = (items || []).filter((x) => chat && chainOf(x) === chat).sort((a, b) => b.date.localeCompare(a.date));
  async function addSel() {
    for (const key of sel) {
      setBusy(key); setErr("");
      const r = await fetch("/api/jobs/text-photos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: job.kind, id: job.id, key }) }).then((y) => y.json()).catch(() => ({ error: t("Offline. Try again.") }));
      if (r.error && !/already/i.test(r.error)) { setErr(r.error); break; }
      setDone((d) => new Set(d).add(key));
    }
    setBusy(""); setSel(new Set()); onAdded();
  }
  return (
    <div className="jm-texts">
      <div className="jm-texts-h">
        {chat ? <button type="button" className="jm-link" onClick={() => { setChat(null); setSel(new Set()); }}>‹ {t("All messages")}</button> : <b>{t("Pick the text chain")}</b>}
        <button type="button" className="jm-link" onClick={onClose}>{t("Close")}</button>
      </div>
      {err && <p className="jm-err">{err}</p>}
      {items === null ? (!err && <p className="jm-faint">{t("Loading…")}</p>) : !chat ? (
        !chains.length ? <p className="jm-faint">{t("No pictures in the texts with this customer.")}</p> : (
          <div className="jm-chains">{chains.map((c) => (
            <button key={c.k} type="button" onClick={() => setChat(c.k)}>
              <b>{c.label}</b><span>{t("{0} pictures", c.n)} · {when(c.last, locale)}</span>
            </button>
          ))}</div>
        )
      ) : (
        <>
          <div className="jm-texts-g">{pics.map((x) => (
            x.missing ? (
              <div key={x.key} className="jm-miss" title={x.body}>
                <span>{t("On your iPhone only")}</span>
                <small>{x.fromMe ? t("We sent") : t("They sent")} · {when(x.date, locale)}{x.body ? ` · ${x.body}` : ""}</small>
              </div>
            ) : (
              <button key={x.key} type="button" className={sel.has(x.key) ? "sel" : done.has(x.key) ? "on" : ""} disabled={!!busy || done.has(x.key)}
                onClick={() => setSel((s0) => { const n = new Set(s0); if (n.has(x.key)) n.delete(x.key); else n.add(x.key); return n; })}>
                <img src={x.url} alt="" loading="lazy" />
                <span>{done.has(x.key) ? `✓ ${t("Added")}` : busy === x.key ? t("Saving…") : `${x.fromMe ? t("We sent") : t("They sent")} · ${when(x.date, locale)}`}</span>
              </button>
            )
          ))}</div>
          {pics.some((x) => x.missing) && <p className="jm-faint">{t("Pictures marked On your iPhone only aren't on the shop's Mac yet. Open this chat in Messages on the Mac mini and scroll up to them; they come in within a day.")}</p>}
          <button type="button" className="jm-cam" disabled={!sel.size || !!busy} onClick={() => void addSel()}>{busy ? t("Saving…") : sel.size ? t("Add {0} photos", sel.size) : t("Tap the photos to add")}</button>
        </>
      )}
    </div>
  );
}

function Photos({ job }: { job: { kind: "o" | "a"; id: string } }) {
  const { t, locale } = useT();
  const { items, load } = useJobFiles(job);
  const cam = useRef<HTMLInputElement>(null);
  const [shot, setShot] = useState<File | null>(null), [big, setBig] = useState<JobFile | null>(null), [queue, setQueue] = useState<File[]>([]);
  // pictures already on the phone (Oct 21, Nick: "upload photos directly from his iPhone without… email the photos")
  const lib = useRef<HTMLInputElement>(null);
  const [upl, setUpl] = useState(""), [err, setErr] = useState("");
  const [msgs, setMsgs] = useState<[] | null>(null);
  const photos = (items || []).filter((x) => x.kind === "photo");
  return (
    <>
      <button type="button" className="jm-cam" onClick={() => setMsgs((x) => (x ? null : []))}><Icon d={I.photo} />{t("Add from my messages")}</button>
      {msgs && <FromTexts job={job} onAdded={load} onClose={() => setMsgs(null)} />}
      <button type="button" className="jm-cam jm-lib" disabled={!!upl} onClick={() => lib.current?.click()}><Icon d={I.photo} />{upl || t("Add from my photos")}</button>
      <button type="button" className="jm-cam jm-lib" onClick={() => cam.current?.click()}><Icon d={I.photo} />{t("Take a photo")}</button>
      {/* picked from the library: each opens in the editor in turn (crop, rotate, zoom) before it's saved (Nov 10, Nick) */}
      <input ref={lib} type="file" accept="image/*" multiple hidden onChange={(e) => {
        const fs = [...(e.target.files || [])]; e.target.value = ""; if (!fs.length) return;
        setErr(""); setQueue(fs);
      }} />
      {queue.length > 0 && <PhotoSave job={job} file={queue[0]} tag0="Sample" left={queue.length - 1} onDone={() => { setQueue((q) => q.slice(1)); load(); }} />}
      {err && <p className="jm-err">{err}</p>}
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setShot(f); }} />
      {shot && <PhotoSave job={job} file={shot} onDone={() => { setShot(null); load(); }} />}
      {items === null ? <p className="jm-faint">{t("Loading…")}</p> : !photos.length ? <p className="jm-faint">{t("No photos on this job yet.")}</p> : (
        <div className="jm-gallery">{photos.map((x) => (
          <button key={x.id} type="button" onClick={() => setBig(x)}><img src={x.url} alt={x.body || ""} loading="lazy" /><span>{x.tag ? t(x.tag) : x.body || when(x.created_at, locale)}</span></button>
        ))}</div>
      )}
      {big && <div className="jm-lightbox" onClick={() => setBig(null)}><img src={big.url} alt="" /><p>{[big.tag && t(big.tag), big.body].filter(Boolean).join(" · ")}<br /><small>{big.by_name} · {when(big.created_at, locale)}</small></p></div>}
    </>
  );
}

/** Count the goods in: what was counted before (if anything), else the size-by-size counter. */
function Checkin({ job, onLeave }: { job: CheckJob; onLeave: () => void }) {
  const { t, locale } = useT();
  const [done, setDone] = useState(job.checkins[0] || null), [again, setAgain] = useState(false), [fresh, setFresh] = useState(false), [next, setNext] = useState(false);
  if (done && !again) {
    const issues = done.lines.filter((l) => l.issue);
    return (
      <div className="jm-card">
        {fresh && <div className="jm-ok" role="status">{t("Checked in. Thanks!")}</div>}
        {/* what's next, right away (Nick, Nov 13: "they're just gonna keep going") */}
        {fresh && !next && <div className="jm-ck-next">
          <button type="button" className="jm-go" onClick={() => setNext(true)}>{t("Count in another job")}</button>
          <a className="jm-ghost jm-ck-menu" href="/crew">{t("Main menu")}</a>
        </div>}
        {fresh && next && <ScanJob open={(n) => { location.href = `/j/${n}?v=checkin`; }} />}
        <div className="jm-cardh"><b>{t("Counted in")}</b><span className="jm-faint">{done.by} · {when(done.created_at, locale)}</span></div>
        <p style={{ margin: 0 }}>{t("{0} of {1} counted", done.received, done.expected)}{done.boxes ? ` · ${t(done.boxes === 1 ? "in 1 box" : "in {0} boxes", done.boxes)}` : ""}</p>
        {issues.length > 0 && <ul className="jm-ck-plist">{issues.map((l, k) => <li key={k}>{l.item} · {l.size}: {t("got {0} of {1}", l.received, l.expected)}{l.bad ? ` · ${t(l.issue === "mispick" ? "{0} wrong" : "{0} damaged", l.bad)}` : ""}</li>)}</ul>}
        {done.status === "issue" && !done.resolved_at && <div className="jm-warn">{t("Each one is flagged in Goods & Receiving until it's resolved.")}</div>}
        <button type="button" className="jm-ghost" onClick={() => { setAgain(true); setFresh(false); }}>{t("Count again")}</button>
      </div>
    );
  }
  return <PhoneCheckin job={job} onLeave={onLeave} onDone={(c) => { setDone(c); setAgain(false); setFresh(true); scrollTo(0, 0); }} />;
}

/** Print box labels on the Zebra: how many boxes, all of them or just this one. */
function Labels({ card, box, printer, perBox, staff }: { card: JobCard; box: number | null; printer?: { ready: boolean; dpi: number }; perBox: number; staff: boolean }) {
  const { t } = useT();
  const [n, setN] = useState(Math.max(box || 0, Math.max(1, Math.ceil((card.qty || 0) / Math.max(1, perBox)))));
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // box count not known yet (most days): labels print BOX ___ OF ___ to write in (Nick, Nov 13)
  const [known, setKnown] = useState(!!box);
  async function print(only?: number) {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/print", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "box", job: { kind: card.kind, id: card.id }, boxes: n, known, only: known ? only : undefined, printer: myPrinter() }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : { message: "Offline. Try again." };
    setBusy(false); setMsg({ ok: !!r?.ok && j.ok !== false, text: t(j.message || j.error || "Done.") });
  }
  return (
    <div className="jm-card">
      <LabelPrinterPick />
      {!printer?.ready && <div className="jm-warn">{t("The label printer isn't set up yet (Shipping Center → Settings → Label printer).")}</div>}
      <div className="jm-label">{t("How many labels?")}</div>
      <div className="jm-count">
        <button type="button" aria-label={t("One fewer box")} onClick={() => setN(Math.max(1, n - 1))}>−</button>
        <input inputMode="numeric" value={n} onChange={(e) => setN(Math.max(1, Math.min(99, +e.target.value.replace(/\D/g, "") || 1)))} aria-label={t("Boxes")} />
        <button type="button" aria-label={t("One more box")} onClick={() => setN(Math.min(99, n + 1))}>+</button>
      </div>
      <label className="jm-check"><input type="checkbox" checked={known} onChange={(e) => setKnown(e.target.checked)} /> {t("I know my box count")}</label>
      <p className="jm-faint">{known ? t("{0} pcs · about {1} per box. Each label says box 1 of {2}, 2 of {2}…", card.qty, perBox, n) : t("Each label says BOX ___ OF ___ to write in.")}</p>
      <button type="button" className="jm-go" disabled={busy} onClick={() => print()}>{busy ? t("Sending…") : n === 1 ? t("Print 1 label") : t("Print {0} labels", n)}</button>
      {known && box && box <= n && <button type="button" className="jm-ghost" disabled={busy} onClick={() => print(box)}>{t("Just box {0} of {1}", box, n)}</button>}
      {msg && <div className={msg.ok ? "jm-ok" : "jm-err"} role="status">{msg.text}</div>}
      {staff && card.kind === "o" && <a className="jm-alt" href={`/print/${card.id}/labels?boxes=${n}`}>{t("Open the printable labels instead")}</a>}
    </div>
  );
}

/** The proof, big: the groups' mockup pictures (tap one to see it full screen), else the prints' art. */
function Proof({ mockups, card, designs }: { mockups: { name: string; urls: string[] }[]; card: JobCard; designs: Record<string, { number: number; name: string; url: string }> }) {
  const { t } = useT();
  const shots = mockups.filter((m) => m.urls.length);
  const art = card.groups.flatMap((g) => g.prints.map((pr) => ({ label: [pr.location, pr.inks].filter(Boolean).join(" · "), url: (pr.designId && designs[pr.designId]?.url) || pr.image || "" }))).filter((x) => x.url);
  // every picture in one row to swipe through, opened full screen to pinch and zoom (Nick, Nov 13 2026)
  const all = shots.length ? shots.flatMap((m) => m.urls.map((u) => ({ url: u, title: shots.length > 1 ? m.name : "" }))) : art.map((a) => ({ url: a.url, title: a.label }));
  const [zoom, setZoom] = useState<number | null>(null);
  if (!all.length) return <div className="jm-card"><p className="jm-faint">{t("No mockup saved on this job yet.")}</p></div>;
  let k = 0;
  return (
    <div className="jm-proof">
      <p className="jm-faint jm-proof-tip">{t("Tap a picture to zoom in with two fingers.")}</p>
      {shots.length ? shots.map((m, i) => (
        <div key={i} className="jm-card">
          {shots.length > 1 && <b>{m.name}</b>}
          {m.urls.map((u) => { const n = k++; return <button key={n} type="button" className="jm-proof-pic" onClick={() => setZoom(n)} aria-label={t("Zoom in")}><img src={u} alt={m.name} /></button>; })}
        </div>
      )) : art.map((a, i) => <div key={i} className="jm-card"><b>{a.label}</b><button type="button" className="jm-proof-pic" onClick={() => setZoom(i)} aria-label={t("Zoom in")}><img src={a.url} alt="" /></button></div>)}
      {zoom != null && <PinchView urls={all.map((x) => x.url)} titles={all.map((x) => x.title)} start={zoom} onClose={() => setZoom(null)} />}
    </div>
  );
}

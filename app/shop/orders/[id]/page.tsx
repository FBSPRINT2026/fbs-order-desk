"use client";
import { choicesOf, copyAsOption, optionName, withPicked } from "@/lib/quoteOptions";
import { pickOptionsByHand } from "@/app/shop/quote-option-actions";
import OrderShipments from "@/components/OrderShipments";
import GoodsGlance from "@/components/GoodsGlance";
import RunTogether from "@/components/RunTogether";
import { runChanged } from "@/app/shop/run-actions";
import MoneyField from "@/components/MoneyField";
import DraftArtKeep from "@/components/DraftArtKeep";
import { accountOfMethod, carrierOf, isThirdParty, notOurShipping, onAccountMethod, type ThirdParty, type SuppliedLabel } from "@/lib/thirdParty";
import { trackingInName } from "@/lib/shipping";
import { allRows } from "@/lib/readAll";
import { bySupplierStyle } from "@/lib/garmentSup";
import { ownedFiles } from "@/lib/ownedFiles";
import ProofHistory from "@/components/ProofHistory";
import CustomerPick from "@/components/CustomerPick";
import BillToBox from "@/components/BillToBox";
import ProofSide from "@/components/ProofSide";
import SuppliedFilms from "@/components/SuppliedFilms";
import OrderGoodsPanel from "@/components/OrderGoodsPanel";
import OrderStages from "@/components/OrderStages";
import JobLabor from "@/components/team/JobLabor";
import BackLink from "@/components/BackLink";
import { previousStep, type TrailStep } from "@/lib/navTrail";
import JobFiles from "@/components/job/JobFiles";
import JobTalk, { OriginalJobTalk } from "@/components/JobTalk";
import { stampKey, stampOrderMockups } from "@/lib/mockupStamp";
import { NotMovedBanner, needsMove } from "@/components/CustomerMove";
import ProductionHolder from "@/components/tools/ProductionHolder";
import CopyCustomerLink, { customerLink } from "@/components/CopyCustomerLink";
import PrintavoCopyLink from "@/components/PrintavoCopyLink";
import { Fragment, type FocusEvent, type ReactNode, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSticky } from "@/lib/useSticky";
import { openOrderCheck } from "@/components/tools/OrderReview";
import Link from "next/link";
import RequestAsk from "@/components/RequestAsk";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { setupWords,
  calcOrder, designLabel, ALL_LOCATIONS, mergeSettings, newGroup, orderGroups, PAY_METHODS, priceList, finishingList, persOf, SHIP_METHODS, matchShipMethod, ST, STATUSES, statusText, CLOSED_QUOTE, CANCELED, isCanceled, REVISION, type SampleRule, isClosedQuote, statusKey, uid,
  type ArtFile, type Customer, type Delivery, type Design, type Garment, type GLine, type Group, type Message, type Order, type OrderEvent, type Payment, type PriceType, type Proof, type Settings, type StatusKey,
} from "@/lib/pricing";
import GroupEditor, { saveFinishing } from "@/components/GroupEditor";
import { OrderInkCtx } from "@/components/InkSelect";
import ReorderPick from "@/components/tools/ReorderPick";
import { orderInks } from "@/lib/orderInks";
import FinishingPicker from "@/components/FinishingPicker";
import { isRelabel } from "@/components/NeckLabelPick";
import type { NeckLabelSet } from "@/lib/neckLabels";
import OrderSeparations from "@/components/OrderSeparations";
import { previewUrls, uploadDesign } from "@/lib/designs";
import { custLabel, fmtDate, fmtDateLong, fmtStamp, money, todayISO } from "@/lib/format";
import { markDeclined, undoDeclined } from "@/app/shop/jobs/actions";
import { autoSepsNow } from "@/app/shop/sep-auto-actions";
import { takeOffHold } from "@/app/shop/hold-order-actions";
import { orderStatusEmail } from "@/app/shop/customer-email-actions";
import HoldDialog from "@/components/HoldDialog";
import { holdOf, holdsOf } from "@/lib/holds";
import { upFront } from "@/lib/payTerms";
import type { Flag } from "@/lib/orderStages";
import ProductionPanel from "@/components/ProductionPanel";
import { isReorder } from "@/components/ReorderPanel";
import OrderTypeRow, { orderTypeOf, ORDER_TYPE_LABEL } from "@/components/OrderTypeRow";
import CustomerArtwork from "@/components/CustomerArtwork";
import { labelFileName } from "@/lib/printavoNames";
import ProjectPicker from "@/components/ProjectPicker";
import { Pill } from "@/components/bits";
import { MixStrip, useMixParts } from "@/components/MixStrip";
import { IssueTag, useOpenIssues } from "@/components/IssueTag";
import ShipCheck from "@/components/ShipCheck";
import { markPrinted } from "@/app/shop/parts-actions";
import { kindsOf, MIX_WORD } from "@/lib/mixParts";
import SendProofTool from "@/components/tools/SendProofTool";
import { acceptRequest, requestProofApproval, staffMessage } from "../../actions";
import DigitizerTool from "@/components/tools/DigitizerTool";
import MenuItem from "@/components/MenuItem";
import SimpleLines from "@/components/SimpleLines";
import { KINDS, isSimpleKind, kindLabel, newSimpleGroup, type ProductKind } from "@/lib/simpleOrders";
import PayReadiness from "@/components/PayReadiness";
import { checkOrder } from "@/lib/orderChecks";
import { ADJUST } from "@/lib/printavoOld";
import { keepConfirmed, orderNeedsDetails } from "@/lib/productionDetails";
import { dropUnsaved, keepUnsaved, readUnsaved, savedUnsaved, watchPerson } from "@/lib/unsavedCopy";
import { specialtyGarment } from "@/lib/fabric";
import { withPrivate } from "@/lib/crm/private";
import { FillFromText, type StatusLine } from "@/components/OrderAssist";
import Timeline from "@/components/Timeline";
import { useCan, useRole, useSeesMoney } from "@/components/RoleContext";
import { firstName, renderTemplate, TEMPLATES, type TemplateKey } from "@/lib/crm/templates";
import { owedOf, shapeGroups, PAY_TERMS, SIZES, SUPPLIED_PRESS_ID, PATCH_APPLY_ID, patchEach, specialLocEach, isShipFee, lineQty, colorCosts, supplierSizeUp, sizeUpEach, newGLine, newImprint, type Size, type Imprint } from "@/lib/pricing";
import OrderHelper from "@/components/OrderHelper";
import type { HelperAction, HelperOrder } from "@/lib/orderHelperShared";
import { BIG_SIZES, cardForOrder, finishingIncluded, programForOrder, type DesignCtx, type DesignPrice, type RateCard } from "@/lib/programs";
import { programAsk, programCard, type ProgramCardOpt } from "@/app/shop/program-pricing-actions";
import { PriceSuggestions, ProgramNotes } from "@/components/ProgramPricing";
import ShipQuote from "@/components/ShipQuote";
import { fmtPhone } from "@/lib/phone";
import { archiveOrderArt, draftArtCount, orderArtForDelete, type ArtItem } from "@/app/shop/draft-art-actions";
import { qboOrderState, qboSyncOrder, voidOrderInQbo } from "@/app/shop/qbo-order-actions";
import { resetToRequest, unlinkPrintavo } from "@/app/shop/orders/delete-actions";
import QbLogo from "@/components/QbLogo";
import { clickUpJobOfOrder, reopenClickUpJob } from "@/app/shop/clickup/actions";
import OrderOrigin from "@/components/OrderOrigin";
import { mockupGone, mockupHref, mockupStale, remakeMockup } from "@/lib/mockupFresh";
import type { DgzSewout } from "@/lib/digitizeStatus";
import { garmentFor, sameBrand } from "@/lib/garmentMatch";
import SampleRunTool, { SampleBar, SampleHead } from "@/components/tools/SampleRunTool";
import type { SampleKind } from "@/lib/samples";
import { syncSamples, samplesLast, sampleOnLines, samplePieces } from "@/lib/samples";

const EVENT_LABEL: Record<string, string> = {
  details: "Production details",
  created: "Created", sent: "Sent to customer", approved: "Customer approved quote", changes: "Customer asked for changes",
  proof_approved: "Proof approved", proof_changes: "Proof changes requested", proof_restored: "Went back to an earlier proof", proofs_requested: "Proof approval requested",
  art_approved: "Art marked approved by staff", seps_requested: "Separations requested",
  payment: "Payment received", viewed: "Customer viewed", request_submitted: "Customer sent in the request", reorder: "Reordered by the customer",
};

const GOODS_WORD: Record<string, string> = { waiting: "Waiting on goods", on_way: "On the way", arrived: "Arrived, checking in", partial: "Partly arrived", received: "Received", issue: "Receiving issue" };

// the order tabs' icons: on a phone the tabs show these instead of their names (Oct 15, Nick: "the middle tool bar
// has a horizontal scroll… just make those icons without words")
const TAB_ICONS: Record<string, ReactNode> = {
  // goods is a t-shirt, the same as the left menu's Goods (Oct 29, Nick: "should be a T-shirt not a box")
  goods: <path d="M9 3.5L4 5.8 2.5 10.2l3.2 1.3.9-2.2V20.5h10.8V9.3l.9 2.2 3.2-1.3L20 5.8 15 3.5c-.4 1.6-1.6 2.6-3 2.6s-2.6-1-3-2.6z" />,
  order: <><path d="M9 3.5h6v3H9z" /><path d="M7 5H5v15.5h14V5h-2" /><path d="M8.5 11h7M8.5 15h4.5" /></>,
  prod: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M21 16l-5-5-9 8" /></>,
  msg: <path d="M4 5h16v11H10l-5 4v-4H4z" />,
  // where it came from: an inbox tray (Nick, Nov 16 2026)
  from: <><path d="M3 13l3-8h12l3 8v6H3z" /><path d="M3 13h5l1 2h6l1-2h5" /></>,
  pay: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h3" /></>,
  act: <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>,
};

/**
 * A Documents / Production menu closes when you move on, but a beat later: on a phone a tapped link takes no focus, so
 * closing on the spot pulled the menu away before the tap landed (Oct 26, Nick: "click like work order… it's not pulling
 * it… doesn't pop up").
 */
/** An unsaved copy that matches the server has nothing to bring back. */
const sameEdits = (k: Order, d: Order) => JSON.stringify(k.groups) + k.nickname + JSON.stringify(k.fees) === JSON.stringify(d.groups) + d.nickname + JSON.stringify(d.fees);
const closeSoon = (e: FocusEvent<HTMLDetailsElement>) => { const d = e.currentTarget; setTimeout(() => { if (!d.contains(document.activeElement)) d.open = false; }, 250); };

export default function OrderEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const sb = useMemo(() => createClient(), []);
  const [o, setO] = useState<Order | null>(null);
  // a mixed job's parts (screen print done, embroidery printing…) beside its status
  const mixO = useMixParts(useMemo(() => (o ? [o] : []), [o]));
  const issO = useOpenIssues(useMemo(() => (o ? [o] : []), [o]));
  const canPay = useCan("payments");
  const canTake = useCan("takePayments");
  const seesMoney = useSeesMoney(); // crew (production, receiving, shipping): quantities and what's ordered, no money
  // the production mockup (Oct 21, Nick: "a production view of the mock-up… confirm details, look at the last order, what we
  // did"): Nick and Jose open it from the order; the order page itself is the same for everyone
  const who = useRole();
  const prodRole = who.realRole === "owner" || who.realRole === "production";
  const [missing, setMissing] = useState(false);
  const [settings, setSettings] = useState<Settings>(mergeSettings({}));
  // a duplicate just made (?reprint=1): offer the reprint screen fee once
  const [reprintAsk, setReprintAsk] = useState(false);
  // the Digitizer open for one embroidered print (Oct 27)
  const [digitize, setDigitize] = useState<string | null>(null);
  // the Sample tool (components/tools/SampleRunTool.tsx): a new pre-production sample, or a sample group's Edit
  const [sampleTool, setSampleTool] = useState<null | { kind: SampleKind; groupId?: string }>(null);
  useEffect(() => { if (!o?.id) return; try { const k = "fbs:sampleAsk:" + o.id; if (localStorage.getItem(k) === "pre") { localStorage.removeItem(k); if (!o.groups.some((g) => g.sample)) setSampleTool({ kind: "pre" }); } } catch { /* */ } }, [o?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { const u = new URL(window.location.href); if (u.searchParams.get("reprint") === "1") { setReprintAsk(true); u.searchParams.delete("reprint"); window.history.replaceState(window.history.state, "", u.toString()); } } catch { /* */ } }, []);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const custOpts = useMemo(() => customers.map((c) => ({ id: c.id, label: custLabel(c), sub: c.company && c.name ? c.name : c.email || "" })), [customers]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [proofs, setProofs] = useState<(Proof & { url?: string })[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [events, setEvents] = useState<OrderEvent[]>([]);
  const [prodNotes, setProdNotes] = useState("");
  const [catalog, setCatalog] = useState<Garment[]>([]);
  const [lookingUp, setLookingUp] = useState("");
  // this customer's designs (logos) for the imprint design pickers
  const [designs, setDesigns] = useState<Design[]>([]);
  const [designUrls, setDesignUrls] = useState<Record<string, string>>({});
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  // Style not in the catalog yet: pull it from S&S (saves it to the catalog too)
  async function lookupStyle(style: string, styleID?: number, supplier?: string, brand?: string): Promise<Garment | null> {
    const key = style.trim().toUpperCase();
    if (!key || lookingUp === key) return null;
    setLookingUp(key);
    try {
      const r = await fetch(`/api/ss/lookup?${styleID ? `styleid=${styleID}` : `style=${encodeURIComponent(key)}`}${bySupplierStyle(supplier) ? `&supplier=${supplier}` : ""}${brand?.trim() ? `&brand=${encodeURIComponent(brand.trim())}` : ""}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.garment) { say(j.error || "Couldn't find that style at S&S or SanMar."); return null; }
      const g = j.garment as Garment;
      setCatalog((c) => [...c.filter((x) => x.id !== g.id), g].sort((a, b) => a.style.localeCompare(b.style)));
      return g;
    } finally { setLookingUp(""); }
  }
  const [art, setArt] = useState<(ArtFile & { url?: string })[]>([]);
  // a stamped customer mockup's picture without the stamp (Oct 22, Nick: "a button… you have to hold it down so you can
  // see it, but then when you release it, it pops back up"): the customer's original file, signed when it's on the page
  const [plain, setPlain] = useState<Record<string, string>>({});
  useEffect(() => {
    const stamped = art.map((a) => ({ a, k: a.file_path.match(/custmockup-([a-z0-9]+)\.jpg$/)?.[1] })).filter((x) => x.k && !plain[x.a.id]);
    if (!stamped.length || !o) return;
    const origs = (o.groups || []).flatMap((g) => g.customerMockups || []).map((m) => m.path);
    const pairs = stamped.map(({ a, k }) => ({ id: a.id, path: origs.find((p0) => stampKey(p0) === k) })).filter((x): x is { id: string; path: string } => !!x.path);
    if (!pairs.length) return;
    void sb.storage.from("proofs").createSignedUrls(pairs.map((x) => x.path), 3600).then(({ data }) => {
      setPlain((m) => ({ ...m, ...Object.fromEntries(pairs.map((x, i) => [x.id, data?.[i]?.signedUrl || ""]).filter(([, u]) => u)) }));
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art, o?.groups]);
  const guessed = useRef(false);
  const [newCust, setNewCust] = useState<null | { company: string; name: string; email: string; phone: string; price_type: PriceType; /** staff only: saved to customer_private */ account_owner?: string }>(null);
  const [saveState, setSaveState] = useState("");
  const [flash, setFlash] = useState("");
  const [armed, setArmed] = useState("");
  const [confirmRetail, setConfirmRetail] = useState(false);
  const [jdTab, setJdTab] = useState<"details" | "type">("details");
  const [pickCust, setPickCust] = useState(false); // the customer picker open to change who it is
  const [addrOpen, setAddrOpen] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  // on a phone (Oct 29, Nick): the top buttons fold into one Actions button, the customer into just the name
  const [actsOpen, setActsOpen] = useState(false);
  // In Production means booked on a press (Nick, Nov 16 2026: "you shouldn't be able to just select that… if it's an
  // automated thing, you've got to make it automated"): the status menu offers it only once a booking exists
  const [booked, setBooked] = useState<boolean | null>(null);
  useEffect(() => { if (!id) return; void sb.from("production_slots").select("id", { count: "exact", head: true }).eq("order_id", id).then(({ count }) => setBooked((count || 0) > 0)); }, [id, sb]); // eslint-disable-line react-hooks/exhaustive-deps
  const [cuOpen, setCuOpen] = useState(false);
  const [discEdit, setDiscEdit] = useState(false); // typing the discount // the customer's address, email and notes shown
  // Customer artwork (Oct 24): which group is bringing in a mockup from another of the customer's orders
  const [custArt, setCustArt] = useState<number | null>(null);
  // where Customer artwork opens: their saved mockups (Saved mockup) or their brands and logos (Saved logo)
  const [custArtAt, setCustArtAt] = useState<"mockups" | "brands">("mockups");
  // the program pricing details: folded away until asked for (Oct 21, Nick: "by default mostly hidden… an arrow you click")
  const [progOpen, setProgOpen] = useSticky("order.programOpen", false);
  /** the customer's program rate card (Program chip), and the base shirt's blank cost now */
  // the customer's program: every rate card (Nine18 has one per location or brand), the design prices and whether new
  // orders take it by themselves; prog = the card this order uses (picked on the order, else guessed from its name)
  const [progAll, setProgAll] = useState<{ cards: ProgramCardOpt[]; items: DesignPrice[]; applyMode: "auto" | "ask" } | null>(null);
  const progCard = progAll ? cardForOrder(progAll.cards, { program_card: o?.program_card, nickname: o?.nickname, po_number: o?.po_number, ship_to: o?.ship_to }) : null;
  const prog = useMemo(() => (progAll ? { card: progCard?.card || null, baseCost: progCard?.baseCost ?? null, items: progAll.items } : null), [progAll, progCard]);
  const [custOwed, setCustOwed] = useState<{ n: number; owed: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notesTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Order | null>(null);
  // Ship… from the Production menu (components/ShipCheck.tsx)
  const [shipAsk, setShipAsk] = useState(false);
  // the saved version of the order on screen (its updated_at): an unsaved copy belongs to it (lib/unsavedCopy)
  const baseAt = useRef("");
  useEffect(() => { watchPerson(); }, []);
  // the customer's own carrier account (customers.ship_on, e.g. Nine18 FEDEX): its name and carrier, for the ship methods
  const [ownAcct, setOwnAcct] = useState<{ id: string; name: string; carrier: string } | null>(null);
  // the page's tabs (Oct 15, Nick: "too much information on one page… tabs at the top"); ?tab= keeps it on refresh
  type Tab = "order" | "prod" | "goods" | "msg" | "from" | "pay" | "act";
  const [tab, setTabS] = useState<Tab>("order");
  // a sent quote's lock (Nov 3, Nick): "" none, "quick" a change on the phone to the version they opened, "closed" a
  // declined (closed) quote opened anyway to pull the art
  const [lockOverride, setLockOverride] = useState<"" | "quick" | "closed">("");
  const [closedAsk, setClosedAsk] = useState(false);
  // a customer's order request isn't a quote or an invoice yet: it's processed in the Job Center (Nov 2, Nick: "you're
  // clicking on a customer's order request. Would you like to open this in the job center?… filter by that customer… that one
  // selected so that you can hit process"); every link to it lands here, so the question is asked here, once per visit
  const [rqAsk, setRqAsk] = useState(false);
  // once you're working in a request (opened with ?stay=1), coming back to it from its own tools in this tab (saving a
  // mockup, the Mockup Creator's Back, any tool that returns to the order) doesn't ask again (Nov 10, Amanda: saving a
  // mockup on #50009 asked to open it in the Job Center)
  useEffect(() => {
    if (!o || o.status !== "request" || !(o as Order & { submitted_at?: string | null }).submitted_at) return;
    const key = `fbs:rq-stay:${o.id}`;
    try {
      if (new URL(window.location.href).searchParams.get("stay") === "1") { sessionStorage.setItem(key, "1"); return; }
      if (sessionStorage.getItem(key) === "1") return;
    } catch { /* */ }
    setRqAsk(true);
  }, [o?.id, o?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  const setTab = (t: Tab) => { setTabS(t); try { const u = new URL(window.location.href); if (t === "order") u.searchParams.delete("tab"); else u.searchParams.set("tab", t); window.history.replaceState(window.history.state, "", u.toString()); } catch { /* */ } };
  useEffect(() => { try { const t = new URL(window.location.href).searchParams.get("tab"); if (t && ["order", "prod", "goods", "msg", "from", "pay", "act"].includes(t)) setTabS(t as Tab); else if (window.location.hash === "#messages") setTabS("msg"); } catch { /* */ } }, []);
  const [talkN, setTalkN] = useState(0);
  const [goodsSt, setGoodsSt] = useState<{ status: string; updated_by: string | null } | null>(null);

  const say = (m: string) => { setFlash(m); setTimeout(() => setFlash(""), 4000); };
  const arm = (k: string) => { setArmed(k); setTimeout(() => setArmed((a) => (a === k ? "" : a)), 3500); };

  const loadSide = useCallback(async () => {
    const [p, pr, m, e, a] = await Promise.all([
      sb.from("payments").select("*").eq("order_id", id).order("paid_on"),
      sb.from("proofs").select("*").eq("order_id", id).is("archived_at", null).order("created_at", { ascending: false }),
      sb.from("messages").select("*").is("hidden_at", null).eq("order_id", id).order("created_at"),
      sb.from("order_events").select("*").eq("order_id", id).order("created_at", { ascending: false }),
      sb.from("art_files").select("*").eq("order_id", id).order("created_at"),
    ]);
    setPayments((p.data || []) as Payment[]);
    setMessages((m.data || []) as Message[]);
    setEvents((e.data || []) as OrderEvent[]);
    const arts = (a.data || []) as ArtFile[];
    const list = (pr.data || []) as Proof[];
    // the art and proof links are signed together, not one after the other
    const [au, pu] = await Promise.all([
      arts.length ? sb.storage.from("proofs").createSignedUrls(arts.map((x) => x.file_path), 3600) : Promise.resolve({ data: [] }),
      list.length ? sb.storage.from("proofs").createSignedUrls(list.map((x) => x.file_path), 3600) : Promise.resolve({ data: [] }),
    ]);
    setArt(arts.map((x, i) => ({ ...x, url: au.data?.[i]?.signedUrl || undefined })));
    // what the unlabeled production files probably are, for staff to confirm (once a page; each file looked at once)
    if (!guessed.current && arts.some((x) => !x.category && x.guess == null)) {
      guessed.current = true;
      void fetch("/api/production/guess", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order: id }) }).then((r) => r.json()).then((j: { guesses?: Record<string, { kind: string }> }) => {
        const g = j.guesses || {};
        if (Object.keys(g).length) setArt((xs) => xs.map((x) => (g[x.id] ? { ...x, guess: g[x.id].kind } : x)));
      }).catch(() => null);
    }
    setProofs(list.map((x, i) => ({ ...x, url: pu.data?.[i]?.signedUrl || undefined })));
  }, [sb, id]);

  useEffect(() => {
    (async () => {
      // payments, proofs, messages, history and art load alongside the order instead of after it
      const side = loadSide();
      const [ord, cu, st, inn, cat] = await Promise.all([
        sb.from("orders").select("*").eq("id", id).maybeSingle(),
        allRows((a, b) => sb.from("customers").select("*").order("id").range(a, b)),
        sb.from("settings").select("data").eq("id", 1).maybeSingle(),
        sb.from("order_internal").select("production_notes").eq("order_id", id).maybeSingle(),
        sb.from("garments").select("*").order("style"),
      ]);
      if (!ord.data) { setMissing(true); await side.catch(() => null); return; }
      const d = ord.data as Order;
      d.groups = orderGroups(d);
      if (!d.groups.length) d.groups = [newGroup()];
      d.delivery_method = d.delivery_method || "pickup";
      d.price_type = d.price_type || "retail";
      d.fees = d.fees || [];
      d.discount_pct = +d.discount_pct || 0;
      d.discount_amt = +(d.discount_amt || 0);
      d.discount_type = d.discount_type === "amt" ? "amt" : "pct";
      d.tax_rate = d.tax_rate === null ? null : +d.tax_rate;
      if (Array.isArray(d.groups)) shapeGroups(d.groups); // every print and line whole, whoever wrote it
      // test companies are offered too: the picker only shows what's typed, so they come up when typed for (lib/format testFound)
      // the customers, settings and catalog are ready BEFORE the order is drawn: drawn first, it showed for a moment with no
      // customer, list prices and a wrong total (Nick, Nov 16 2026, #40483: "it shows quote for a second… then it goes to the real")
      const custs = (await withPrivate(sb, (cu.data || []) as Customer[])).sort((a, b) => custLabel(a).localeCompare(custLabel(b)));
      setCustomers(custs);
      setSettings(mergeSettings(st.data?.data));
      setO(d);
      latest.current = d;
      setCatalog((cat.data || []) as Garment[]);
      setProdNotes(inn.data?.production_notes || "");
      setSaveState("Saved");
      // the shop has now seen the customer's sent order: from here they can only ask us to cancel it (Oct 24, Nick)
      { const x = d as Order & { submitted_at?: string | null; staff_seen_at?: string | null }; if (x.submitted_at && !x.staff_seen_at) void sb.from("orders").update({ staff_seen_at: new Date().toISOString() }).eq("id", id).is("staff_seen_at", null); }
      // changes a person made that never reached the server (the connection dropped, the tab closed mid-save): offer
      // them back, only while the server still has the version they were made on (lib/unsavedCopy)
      baseAt.current = String((d as Order & { updated_at?: string }).updated_at || "");
      { const keep = readUnsaved<Order>(d.id, baseAt.current, (k) => sameEdits(k, d)); if (keep) setRecover(keep); }
      await side;
      // mark customer messages read
      await sb.from("messages").update({ read_at: new Date().toISOString() }).eq("order_id", id).eq("author_type", "customer").is("read_at", null);
    })();
  }, [sb, id, loadSide]);

  const calc = useMemo(() => (o ? calcOrder(o, settings, payments) : null), [o, settings, payments]);
  // options on a quote (lib/quoteOptions.ts): each option's letter and what the order comes to if it's the one picked
  const optInfo = useMemo(() => {
    const m = new Map<string, { letter: string; of: number; first: boolean; total: number | null }>();
    if (!o) return m;
    for (const ch of choicesOf(o.groups)) ch.options.forEach((x, k) => m.set(x.g.id, { letter: x.letter, of: ch.options.length, first: k === 0, total: calcOrder(withPicked(o, x.g.id), settings, payments).total }));
    return m;
  }, [o, settings, payments]);

  const custId = o?.customer_id || "";
  // what else this customer owes (other invoices), shown on the customer card
  useEffect(() => {
    if (!custId) { setCustOwed(null); return; }
    (async () => {
      const { data: os } = await sb.from("orders").select("id,total,status,type,declined_at,discarded_at").eq("customer_id", custId).eq("type", "invoice").neq("id", id);
      const ids = (os || []).map((x) => x.id);
      if (!ids.length) return setCustOwed({ n: 0, owed: 0 });
      const { data: ps } = await sb.from("payments").select("order_id,amount").in("order_id", ids);
      const paid: Record<string, number> = {};
      (ps || []).forEach((p) => { paid[p.order_id] = (paid[p.order_id] || 0) + (+p.amount || 0); });
      const owing = (os || []).map((x) => owedOf(x, +x.total || 0, paid[x.id] || 0)).filter((b) => b > 0.004);
      setCustOwed({ n: owing.length, owed: Math.round(owing.reduce((a, b) => a + b, 0) * 100) / 100 });
    })();
  }, [sb, custId, id]);
  const loadDesigns = useCallback(async () => {
    if (!custId) { setDesigns([]); setDesignUrls({}); return; }
    const { data } = await sb.from("designs").select("*").eq("customer_id", custId).order("number", { ascending: false });
    const list = (data || []) as Design[];
    setDesigns(list);
    setDesignUrls(await previewUrls(sb, list));
  }, [sb, custId]);
  useEffect(() => { loadDesigns(); }, [loadDesigns]);
  // the order's sew-outs (each print's digitizing stamp: Waiting on customer, Sew-out approved with its photo)
  const [sewouts, setSewouts] = useState<(DgzSewout & { url?: string })[]>([]);
  const loadSewouts = useCallback(async () => {
    const { data } = await sb.from("sewouts").select("order_id, imprint_id, status, archived_at, photo_path, sent_at, decided_at, created_at, version").eq("order_id", id).is("archived_at", null);
    const list = (data || []) as (DgzSewout & { photo_path: string })[];
    const paths = list.map((x) => x.photo_path).filter(Boolean);
    const { data: su } = paths.length ? await sb.storage.from("proofs").createSignedUrls(paths, 3600) : { data: [] };
    setSewouts(list.map((x) => ({ ...x, url: su?.find((u) => u.path === x.photo_path)?.signedUrl || "" })));
  }, [sb, id]);
  useEffect(() => { void loadSewouts(); }, [loadSewouts, designs]);
  // the saved mockup pictures drawn again by themselves when what they show changed since (lib/mockupFresh.ts; Oct 28,
  // Nick: "the little boxes aren't updating… what's a permanent fix"): saved first, then each group out of sight, then
  // the order read again. Once a session per change, so a picture that can't be drawn doesn't loop
  const [redrawing, setRedrawing] = useState<string[]>([]);
  const redrawBusy = useRef(false);
  // checked each time the order is read (its logos are read with it), not on every edit here
  useEffect(() => {
    const o = latest.current;
    if (!o || !designs.length || redrawBusy.current || ["request", "completed"].includes(o.status)) return;
    const due = o.groups.filter((g) => {
      if (!mockupStale(g, designs)) return false;
      const k = `fbs:redrawn:${g.id}:${g.mockupAt}`;
      try { if (sessionStorage.getItem(k)) return false; sessionStorage.setItem(k, "1"); } catch { /* */ }
      return true;
    });
    if (!due.length) return;
    redrawBusy.current = true;
    void (async () => {
      setRedrawing(due.map((g) => g.id));
      try { await save(); } catch { /* */ }
      for (const g of due) await remakeMockup(o.id, g);
      setRedrawing([]); redrawBusy.current = false;
      window.dispatchEvent(new CustomEvent("fbs:order-changed", { detail: { orderId: o.id } }));
    })();
  }, [designs]); // eslint-disable-line react-hooks/exhaustive-deps
  async function starDesign(d: Design, starred: boolean) {
    setDesigns((ds) => ds.map((x) => (x.id === d.id ? { ...x, starred } : x)));
    const { error } = await sb.rpc("set_design_star", { p_design: d.id, p_starred: starred });
    if (error) setDesigns((ds) => ds.map((x) => (x.id === d.id ? { ...x, starred: !starred } : x)));
  }
  // signed links for the saved mockup thumbnails on each group
  const thumbKey = (o?.groups || []).flatMap((g) => [...(g.mockupThumbs || []), ...(g.customerMockups || []).map((m) => m.path), ...g.imprints.map((d) => d.shownArt || "").filter(Boolean), ...g.imprints.map((d) => d.supplied?.picture?.path || "").filter(Boolean), ...g.imprints.map((d) => d.placeRef?.path || "").filter(Boolean)]).join("|");
  useEffect(() => {
    const paths = thumbKey ? thumbKey.split("|").filter((p) => !thumbUrls[p]) : [];
    if (!paths.length) return;
    sb.storage.from("proofs").createSignedUrls(paths, 3600).then(({ data }) => {
      const m: Record<string, string> = {};
      paths.forEach((p, i) => { if (data?.[i]?.signedUrl) m[p] = data[i].signedUrl; });
      setThumbUrls((u) => ({ ...u, ...m }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thumbKey, sb]);
  async function uploadOrderDesign(file: File, name: string): Promise<Design | null> {
    if (!custId) { say("Pick a customer first. New art is saved to their account."); return null; }
    try {
      const { data: u } = await sb.auth.getUser();
      const d = await uploadDesign(sb, { draft: true, file, name, customer_id: custId, by: u.user?.email || "" }); // on this order; in their library once the order goes ahead
      await loadDesigns();
      say(`Added ${designLabel(d)} to this order. It goes in the customer's logos when the order goes ahead.`);
      return d;
    } catch (e) { say("Upload failed: " + (e instanceof Error ? e.message : String(e))); return null; }
  }

  const lastSup = useRef("");
  const save = useCallback(async () => {
    const d = latest.current;
    if (!d) return;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    setSaveState("Saving…");
    // production may have confirmed a reorder's print details while this was open: keep what they confirmed
    if (orderNeedsDetails(d.groups)) {
      const { data: cur } = await sb.from("orders").select("groups").eq("id", d.id).maybeSingle();
      const k = keepConfirmed(d.groups, (cur?.groups || null) as Group[] | null);
      if (k.changed) { d.groups = k.groups; latest.current = d; setO((x) => (x && x.id === d.id ? { ...x, groups: k.groups } : x)); }
    }
    const c = calcOrder(d, settings);
    const startedAt = Date.now();
    const { data: savedRow, error } = await sb.from("orders").update({
      customer_id: d.customer_id || null, nickname: d.nickname, due_date: d.due_date || null, groups: d.groups, lines: [], fees: d.fees,
      price_type: d.price_type || "retail", order_type: d.order_type || null, sample: d.order_type === "sample" ? d.sample || null : null, from_sample: d.from_sample || null, product_kind: isSimpleKind(d.product_kind) ? d.product_kind : null, use_program: !!d.use_program, program_card: d.program_card || null, po_number: d.po_number || "", production_date: d.production_date || null, invoice_date: d.invoice_date || null, rush: !!d.rush, priority: !!d.priority, priority_note: d.priority ? (d.priority_note || "").trim() || null : null, firm: !!d.firm, due_time: d.due_time ?? null, delivery_method: d.delivery_method || "pickup",
      bill_to: d.bill_to || null, ship_to: d.ship_to || "", ship_method: d.ship_method || "", tracking: d.tracking || "", third_party: d.third_party || null,
      discount_pct: +d.discount_pct || 0, discount_amt: +(d.discount_amt || 0), discount_type: d.discount_type === "amt" ? "amt" : "pct", tax_exempt: d.tax_exempt, tax_rate: d.tax_rate === null || (d.tax_rate as unknown) === "" ? null : +d.tax_rate,
      waive_setup: d.waive_setup, notes: d.notes, notes_on_invoice: !!d.notes_on_invoice, total: c.total, qty: c.qty,
    }).eq("id", d.id).select("updated_at").maybeSingle();
    setSaveState(error ? "Save failed: " + error.message : "Saved");
    if (!error) { const at = String((savedRow as { updated_at?: string } | null)?.updated_at || ""); if (at) baseAt.current = at; savedUnsaved(d.id, startedAt, at); }
    // run together: the other orders in the run are priced again with this one's pieces
    if (!error && d.run_id) void runChanged(d.id);
    // their transfers ticked, named or unticked: the Goods panel shows them (order_supplies, kept in step by the database)
    const sup = JSON.stringify(d.groups.flatMap((g) => g.imprints.filter((im) => im.supplied).map((im) => [im.id, im.supplied?.by || "", im.supplied?.ref || "", im.supplied?.where || "", im.location])));
    if (!error && sup !== lastSup.current) { lastSup.current = sup; window.dispatchEvent(new CustomEvent("fbs:goods-changed", { detail: { orderId: d.id } })); }
  }, [sb, settings]);
  // a print's colorway or a logo mockup's background changed on this page (GroupEditor): that group's pictures drawn
  // again now, the same way as above
  useEffect(() => {
    const on = (e: Event) => {
      const id = (e as CustomEvent<{ groupId?: string }>).detail?.groupId;
      const o = latest.current, g = o?.groups.find((x) => x.id === id);
      if (!o || !g || redrawBusy.current) return;
      redrawBusy.current = true;
      void (async () => {
        setRedrawing([g.id]);
        try { await save(); } catch { /* */ }
        await remakeMockup(o.id, g);
        setRedrawing([]); redrawBusy.current = false;
        window.dispatchEvent(new CustomEvent("fbs:order-changed", { detail: { orderId: o.id } }));
      })();
    };
    window.addEventListener("fbs:redraw-mockup", on);
    return () => window.removeEventListener("fbs:redraw-mockup", on);
  }, [save]);

  useEffect(() => () => { if (timer.current) save(); }, [save]);
  // a garment taken off a group that its mockup still shows: asked whether to take it off the mockup too (Nick, Nov 12)
  const [goneKept, setGoneKept] = useState<string[]>([]);
  const goneAsk = (g: Group) => {
    const gone = mockupGone(g), key = `${g.id}:${gone.join(",")}`;
    if (!gone.length || goneKept.includes(key)) return undefined;
    return <div className="mk-gone"><span>The mockup still shows {gone.join(", ")}, not on this group now. Take {gone.length > 1 ? "them" : "it"} off the mockup?</span>
      <span className="mk-gone-b"><button type="button" className="btn sm primary" onClick={() => window.dispatchEvent(new CustomEvent("fbs:redraw-mockup", { detail: { groupId: g.id } }))}>Take off the mockup</button>
      <button type="button" className="btn sm" onClick={() => setGoneKept((k) => [...k, key])}>Keep</button></span></div>;
  };
  // an order made or changed outside this page (a tool, the server, by hand) can carry a total that isn't what its
  // lines work out to: the lists, the portal and QuickBooks read the saved total, so it's saved here once it's open
  // (Nick, Nov 12: Dear Heart's six reorders showed $0 on the customer's orders). Not a finished job.
  const totalChecked = useRef("");
  useEffect(() => {
    if (!o || saveState !== "Saved" || totalChecked.current === o.id || o.status === "completed") return;
    const t = setTimeout(() => {
      const d = latest.current;
      if (!d || d.id !== o.id || timer.current) return;
      totalChecked.current = o.id;
      if (Math.abs(calcOrder(d, settings).total - (+d.total || 0)) > 0.005) void save();
    }, 3000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o?.id, saveState, settings, save]);
  // the order check on the right (components/tools/OrderReview.tsx, Oct 23): what's typed here is saved before it changes
  // the order, and the order shows its changes as soon as they're made (no reload, no lost typing)
  useEffect(() => {
    const onSave = (e: Event) => {
      const d = (e as CustomEvent<{ orderId: string; handled: boolean; done: () => void }>).detail;
      if (d?.orderId !== id) return;
      d.handled = true;
      void (async () => { if (timer.current) await save(); d.done(); })();
    };
    const onChanged = async (e: Event) => {
      if ((e as CustomEvent<{ orderId: string }>).detail?.orderId !== id) return;
      if (timer.current) return; // typing here right now: their next save keeps both
      const { data } = await sb.from("orders").select("*").eq("id", id).maybeSingle();
      if (!data) return;
      const d = data as Order;
      d.groups = orderGroups(d);
      d.fees = d.fees || [];
      d.discount_pct = +d.discount_pct || 0;
      d.discount_amt = +(d.discount_amt || 0);
      d.discount_type = d.discount_type === "amt" ? "amt" : "pct";
      d.tax_rate = d.tax_rate === null ? null : +d.tax_rate;
      d.delivery_method = d.delivery_method || "pickup";
      d.price_type = d.price_type || "retail";
      if (Array.isArray(d.groups)) shapeGroups(d.groups);
      setO(d); latest.current = d;
      // the server's copy is on screen now: a person's change that didn't reach it is offered back right here
      baseAt.current = String((d as Order & { updated_at?: string }).updated_at || "");
      { const keep = readUnsaved<Order>(d.id, baseAt.current, (k) => sameEdits(k, d)); if (keep) setRecover(keep); }
      void loadDesigns(); void loadSide();
    };
    // coming back to this tab from another page (the production view, the Mockup Creator, Reorder Details): the order as
    // it is now, so an edit here can't save old copies of what was changed there (Oct 23: #40133's notes and drops came
    // back after they were changed elsewhere)
    const onFocus = () => { if (document.visibilityState === "visible") void onChanged(new CustomEvent("fbs:order-changed", { detail: { orderId: id } })); };
    window.addEventListener("fbs:order-save", onSave);
    window.addEventListener("fbs:order-changed", onChanged);
    window.addEventListener("focus", onFocus);
    return () => { window.removeEventListener("fbs:order-save", onSave); window.removeEventListener("fbs:order-changed", onChanged); window.removeEventListener("focus", onFocus); };
  }, [id, save, sb, loadDesigns, loadSide]);
  // closing the tab mid-edit: save now and ask the browser to wait
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (timer.current) { save(); e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [save]);

  // a garment without its cost (a portal request, a Printavo reorder, a line the AI added): filled from the garment catalog
  // once, on any retail order still being quoted (Nov 3, Nick: Fossil's reorder had no cost on its 64000, so the shirt was
  // priced at nothing). Orders already sent or approved keep their price.
  const costsFilled = useRef(false);
  useEffect(() => {
    if (!o || !["request", "quote"].includes(o.status) || o.price_type === "wholesale" || costsFilled.current || !catalog.length) return;
    costsFilled.current = true;
    const find = (l: GLine) => garmentFor(catalog, l.style, l.brand);
    const missing = (o.groups || []).some((g) => g.lines.some((l) => (l.cost === "" || l.cost === null || l.cost === undefined) && find(l)));
    if (missing) patch((d) => { d.groups.forEach((g) => g.lines.forEach((l) => { const gm = find(l); if ((l.cost === "" || l.cost == null) && gm) {
      l.cost = colorCosts(gm, l.color).base || gm.cost;
      // 2XL+ material charge from the supplier's size prices (this color's), same as picking the style here
      Object.assign(l, supplierSizeUp(gm, settings, l.color));
    } })); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o, catalog]);

  // the order's groups as staff see them: a run's pre-production sample is a line in its group, not a group (lib/samples.ts)
  const runCount = (o?.groups || []).filter((x) => !x.sample?.follows).length;
  // contract jobs: specialty ink (poly / nylon / dyed garments) follows the garments on each group, unless staff set it
  // by hand. Only while the order is still being quoted or worked up, so a printed job's price doesn't move.
  useEffect(() => {
    if (!o || o.price_type !== "wholesale" || !catalog.length || ["production", "fulfillment", "ready", "completed"].includes(o.status)) return;
    const want = o.groups.map((g) => {
      const hits = g.lines.filter((l) => (l.style || l.garment || "").trim()).map((l) => {
        const cat = garmentFor(catalog, l.style, l.brand);
        return specialtyGarment({ style: l.style, brand: l.brand, garment: `${l.garment || ""} ${cat?.description || ""}`, color: l.color, fabric: cat?.fabric, supplier: cat?.supplier || undefined });
      });
      const yes = hits.filter((h) => h.yes);
      return { on: yes.length > 0, why: yes.map((h) => h.why).join("; ").slice(0, 200) };
    });
    if (o.groups.some((g, i) => !g.specialtyInkSet && (!!g.specialtyInk !== want[i].on || (g.fabricNote || "") !== want[i].why)))
      patch((d) => d.groups.forEach((g, i) => { if (g.specialtyInkSet || !want[i]) return; g.specialtyInk = want[i].on || undefined; g.fabricNote = want[i].why || undefined; }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o, catalog]);

  // program pricing (Oct 14, Nick: Peticolas, Nine18, Furry Feline): the customer's rate card, for the Program chip
  useEffect(() => {
    if (!custId || !seesMoney) { setProgAll(null); return; }
    let live = true;
    programCard(custId).then((r) => { if (live) setProgAll(r.ok && (r.cards.length || r.items.length) ? { cards: r.cards, items: r.items, applyMode: r.applyMode } : null); }, () => live && setProgAll(null));
    return () => { live = false; };
  }, [custId, seesMoney]);
  // a new order for a program customer starts on Program (once per order: switching to Retail / Wholesale stays)
  const autoProg = useRef("");
  /** this order was put on the program by itself (not by staff), so taking it off teaches the program to ask */
  const autoOn = useRef(false);
  useEffect(() => {
    if (!o || !prog || autoProg.current === o.id) return;
    autoProg.current = o.id;
    const empty = !o.groups.some((g) => g.lines.some((l) => Object.values(l.sizes || {}).some((n) => +(n || 0) > 0)));
    // "Ask" customers get an Apply button instead (Oct 17)
    if (!o.use_program && empty && progAll?.applyMode !== "ask" && ["quote", "request"].includes(o.status)) { autoOn.current = true; patch((d) => { d.use_program = true; }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o?.id, prog]);
  /** what a group's design is called, for the designs' own program prices: the order's name and its prints' designs */
  const designCtx = (d: Pick<Order, "nickname">, g: Group): DesignCtx => ({ items: prog?.items || [], text: [d.nickname || "", ...g.imprints.map((x) => designs.find((y) => y.id === x.design_id)?.name || "")].join(" "),
    art: g.imprints.map((x) => designs.find((y) => y.id === x.design_id)?.name || "").join(" "),
    garments: g.lines.map((l) => lineText(l)).join(" "), lineGarments: Object.fromEntries(g.lines.map((l) => [l.id, lineText(l)])),
    designs: Object.fromEntries(designs.map((y) => [y.id, { brand: (y as { brand_id?: string | null }).brand_id || null, live: !(y as { archived_at?: string | null }).archived_at }])) });
  const lineText = (l: Group["lines"][number]) => [l.style, l.brand, l.garment, garmentFor(catalog, l.style, l.brand)?.description || ""].join(" ");
  // with Program on, each line gets the card's price (GLine.prog, saved as the line's price so every total agrees);
  // a price typed by hand wins and stays; off, or not covered (under the minimum, a print the card doesn't have), the
  // line goes back to normal pricing. Not once the job is in production.
  useEffect(() => {
    if (!o) return;
    // in production the prices stay as they are, except what's below (frozen)
    const frozen = ["production", "fulfillment", "ready", "completed"].includes(o.status);
    const on = !!o.use_program && !!prog;
    const findGm = (l: GLine) => garmentFor(catalog, l.style, l.brand);
    // flat: a design's own price. Finishing on the job is added on top of it (Oct 21, Nick: Mewjira's tagging is $1 a
    // piece on top of $5.50) unless the card says designs are all-in (Nine18: then only extras the program prices itself,
    // like personalization $5)
    const finishingExtra = (d: Order, g: Group, flat: boolean) => {
      const pl = priceList(settings, d.price_type || "retail");
      const list = finishingList(settings, pl, g.customFin);
      const own = prog!.card?.extraPrices || {};
      // personalization is never folded into a piece's price: it's charged per name on the line (Nov 1, Nick on #40345:
      // the jackets showed $8.75 = $3.75 + $5, and the three names $5 each on top, "it's not adding up")
      const fs = (g.finishing || []).map((id) => list.find((f) => f.id === id)).filter((f): f is NonNullable<typeof f> => !!f && !/personali[sz]/i.test(`${f.id} ${f.name}`) && !finishingIncluded(prog!.card, f) && (!flat || !prog!.card?.designsAllIn || own[f.id] != null));
      // the tag print's price typed on the group wins, then the program's own price, then the list's
      const price = (f: { id: string; price: number }) => (f.id === "relabel" && g.tagPrice != null ? +g.tagPrice : own[f.id] != null ? +own[f.id] : +f.price || 0);
      return fs.length ? { each: fs.reduce((a, f) => a + price(f), 0), names: fs.map((f) => f.name).join(", ") } : null;
    };
    // in production: an extra the program folded into a line's price for finishing that's since come off the group (or
    // that's no longer folded in, like personalization) comes back out; nothing else is repriced
    if (frozen) {
      if (!on) return;
      const unfold = (d: Order) => d.groups.forEach((g) => g.lines.forEach((l) => {
        // the price still the folded one, or typed back to the base by hand (then only the stale extra is cleared)
        if (!l.prog || l.prog.base == null || !l.prog.adds || l.progOff || (l.priceOverride !== l.prog.each && l.priceOverride !== l.prog.base)) return;
        if (finishingExtra(d, g, false)) return;
        const base = l.prog.base;
        l.prog = { each: base, note: l.prog.note.split(" + ")[0] };
        l.priceOverride = base;
      }));
      const t: Order = JSON.parse(JSON.stringify(o));
      unfold(t);
      if (JSON.stringify(t.groups) !== JSON.stringify(o.groups)) patch(unfold);
      return;
    }
    const apply = (d: Order) => {
      // a patch (Imprint.patch) is its own fee, added on top: the program prices the group as if it weren't there
      const noPatch = (g: Group): Group => (g.imprints.some((im) => im.patch) ? { ...g, imprints: g.imprints.filter((im) => !im.patch) } : g);
      const plans = on ? programForOrder(d.groups.map(noPatch), prog!.card, prog!.baseCost, (g) => designCtx(d, g)) : [];
      // personalizations (Oct 30): a line made by the first version (its own one-piece line, `pers`) becomes a name under
      // the line like the rest; each name priced at the program's own personalization price (Nine18 $5), else the list's
      const ownX: Record<string, number> = (on && prog?.card?.extraPrices) || {}, pk = Object.keys(ownX).find((k) => /personal/i.test(k));
      d.groups.forEach((g) => g.lines.forEach((l) => {
        if (l.pers && !l.persList?.length) { l.persList = persOf(l); if (l.note === `Personalization: ${l.pers}`) delete l.note; delete l.pers; }
        for (const e of l.persList || []) { const want = pk ? +ownX[pk] : undefined; if (want == null) { if (e.price != null) delete e.price; } else if (e.price !== want) e.price = want; }
      }));
      // pressing their own transfers at the program's price (Oct 31, Nick: Cedar Promos $1.50 a location), else the list's
      { const sp = ownX[SUPPLIED_PRESS_ID] != null ? +ownX[SUPPLIED_PRESS_ID] : undefined;
        d.groups.forEach((g) => g.imprints.forEach((im) => { if (!im.supplied) return; if (sp == null) { if (im.supplied.price != null) delete im.supplied.price; } else if (im.supplied.price !== sp) im.supplied.price = sp; })); }
      // the Patch Application fee at the program's price (extraPrices.patch_apply), else the list's
      { const pp = ownX[PATCH_APPLY_ID] != null ? +ownX[PATCH_APPLY_ID] : undefined;
        d.groups.forEach((g) => g.imprints.forEach((im) => { if (!im.patch) return; if (pp == null) { if (im.patch.price != null) delete im.patch.price; } else if (im.patch.price !== pp) im.patch.price = pp; })); }
      // a group priced by a program design's flat price is everything in: no setup on it (Oct 30, Nick: "the program
      // pricing overrides the setup… zero setups")
      d.groups.forEach((g, gi) => { const all = !!(on && plans[gi]?.ok && plans[gi]?.flat); if (all) { if (!g.allIn) g.allIn = true; } else if (g.allIn) delete g.allIn; });
      d.groups.forEach((g, gi) => g.lines.forEach((l) => {
        // their extras print free: never priced by the program
        if (l.extras) return;
        if (l.progOff) { if (l.priceOverride == null) delete l.progOff; else return; }
        if (l.prog && l.priceOverride !== l.prog.each) { l.progOff = true; delete l.prog; return; }
        const want0 = on ? plans[gi]?.lines[l.id] || null : null;
        // finishing on this job that isn't part of their program price is added on top (Oct 17: the card says what's
        // included, e.g. Peticolas's roll & rubber band and neck labels); a design's flat price is everything in
        const extra0 = want0 ? finishingExtra(d, g, !!plans[gi]?.flat) : null;
        // a patch on this group: its fee on top of the program price (MEI: the hat's price + $2.50 for the flag)
        const pList = priceList(settings, (d.price_type || "retail") as PriceType);
        const patchAdd = Math.round(g.imprints.filter((im) => im.patch).reduce((a, im) => a + patchEach(im, pList), 0) * 100) / 100;
        // a special location (a sleeve, a pocket: a left chest on a pocket tee) on top of the program price, like the list
        // price adds it (Nov 1, Nick on #40352: "I changed it to pocket and it still didn't update"), unless the card prices it
        const locAdd = want0 && !plans[gi]?.flat && ownX.special_location == null ? specialLocEach(g, pList) : want0 && ownX.special_location != null ? specialLocEach(g, { ...pList, specialLocPrice: +ownX.special_location }) : 0;
        const adds = [extra0?.each ? { each: extra0.each, name: extra0.names } : null, patchAdd ? { each: patchAdd, name: "Patch application" } : null, locAdd ? { each: locAdd, name: "Special location" } : null].filter(Boolean) as { each: number; name: string }[];
        const extra = want0 && adds.length ? { each: Math.round(adds.reduce((a, x) => a + x.each, 0) * 100) / 100, names: adds.map((x) => x.name).join(", ") } : extra0;
        const want = want0 && extra && extra.each ? { each: Math.round((want0.each + extra.each) * 100) / 100, note: `${want0.note} + ${extra.names} ${extra.each.toFixed(2)} (not in the program)`, base: want0.each, adds: `${extra.names.replace(/\s*\([^)]*\)/g, "")} ${extra.each.toFixed(2)}` } : want0;
        if (want) {
          const up: GLine["sizeUp"] = {};
          // a design's flat price is everything in: no 2XL+ charge; else the card's
          for (const z of BIG_SIZES) if (plans[gi]?.flat) up[z] = 0; else if (prog!.card?.sizeUp?.[z] != null) up[z] = +prog!.card.sizeUp[z]!;
          if (!l.prog || l.prog.each !== want.each || l.prog.note !== want.note || l.prog.base !== (want as { base?: number }).base) { l.prog = want; l.priceOverride = want.each; }
          if (JSON.stringify(l.sizeUp || {}) !== JSON.stringify(up)) l.sizeUp = up;
        } else if (l.prog) {
          delete l.prog; l.priceOverride = null;
          const gm = findGm(l);
          Object.assign(l, gm ? supplierSizeUp(gm, settings, l.color) : { sizeUp: undefined, sizeUpMarkup: undefined });
        }
      }));
      // program rules for every job: the price per screen (Tiger Blue $15) on each group with a screen print
      d.groups.forEach((g) => {
        const want = on && prog!.card?.screenFee != null && g.imprints.some((x) => x.method === "screen") ? +prog!.card.screenFee : undefined;
        if (want == null) { if (g.screenFee != null) delete g.screenFee; } else if (g.screenFee !== want) g.screenFee = want;
        const yt = !!(on && prog!.card?.youthTogether);
        if (!yt) { if (g.youthTogether) delete g.youthTogether; } else if (!g.youthTogether) g.youthTogether = true;
      });
      // the card's "no setup": while Program is on, setup is waived when every group is on program prices (never when
      // the card prices the screens)
      if (on && prog!.card?.noSetupEver) { if (!d.waive_setup) d.waive_setup = true; }
      else if (on && (prog!.card ? prog!.card.waiveSetup && prog!.card.screenFee == null : true)) {
        const all = d.groups.every((g, gi) => plans[gi]?.ok || !g.lines.some((l) => Object.values(l.sizes || {}).some((n) => +(n || 0) > 0)));
        if (d.waive_setup !== all) d.waive_setup = all;
      }
    };
    const trial: Order = JSON.parse(JSON.stringify(o));
    apply(trial);
    if (JSON.stringify(trial.groups) !== JSON.stringify(o.groups) || trial.waive_setup !== o.waive_setup) patch(apply);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o, prog, catalog, designs]);

  // a customer's own mockup goes in the job's Production files as a reference, stamped "CUSTOMER SUPPLIED MOCKUP"
  // across it (we remake the mockup ourselves for the separations). Made once per file: the stamped file is named
  // after the original's path.
  const [filesBump, setFilesBump] = useState(0);
  // the job's photos in Production files too (Oct 23, Nick: "I added some pictures to the production details. Those should
  // be on the production files now"): this run's, and last time's (the production view files photos of the old job on
  // that job, so the next reorder has them)
  const [jobPics, setJobPics] = useState<{ id: string; name: string; url: string; mime: string; note: string }[]>([]);
  useEffect(() => {
    let live = true;
    (async () => {
      type JF = { id: string; kind: string; url: string; file_name: string; file_type: string; body: string };
      const get = (k: "o" | "a", jid: string) => fetch(`/api/jobs/files?kind=${k}&id=${jid}`).then((x) => x.json()).then((j) => ((j.items || []) as JF[]).filter((x) => x.kind === "photo" && x.url)).catch(() => [] as JF[]);
      const mine = await get("o", id);
      const { data: ev } = await sb.from("order_events").select("detail").eq("order_id", id).eq("kind", "reorder").order("created_at").limit(1).maybeSingle();
      const num = String(ev?.detail || "").match(/Printavo #(\d{3,7})/)?.[1];
      let prev: JF[] = [];
      if (num) { const { data: ao } = await sb.from("archived_orders").select("id").is("removed_at", null).eq("visual_id", num).limit(1).maybeSingle(); if (ao?.id) prev = await get("a", ao.id as string); }
      if (!live) return;
      setJobPics([...mine.map((x) => ({ id: "jf-" + x.id, name: x.body || x.file_name || "Photo", url: x.url, mime: x.file_type || "image/jpeg", note: "Photo of this run" })),
        ...prev.map((x) => ({ id: "jf-" + x.id, name: x.body || x.file_name || "Photo", url: x.url, mime: x.file_type || "image/jpeg", note: `Photo from last time (#${num})` }))]);
    })();
    return () => { live = false; };
  }, [id, filesBump, sb]);
  // opened from an email (Inbox → Edit details): a way back to it once the order is checked
  const [fromEmail, setFromEmail] = useState("");
  const [backTo, setBackTo] = useState<TrailStep | null>(null);
  useEffect(() => { setBackTo(previousStep(/^\/shop\/artwork\/mockup/)); }, [id]);
  useEffect(() => { setFromEmail(new URLSearchParams(window.location.search).get("email") || ""); }, []);
  // an order made from an email (Create order / Edit details) keeps its way back to that email however it's opened
  const orderSource = o?.source || "", orderIdNow = o?.id || "";
  useEffect(() => {
    if (fromEmail || orderSource !== "email" || !orderIdNow) return;
    sb.from("activities").select("id").eq("order_id", orderIdNow).eq("kind", "email").order("occurred_at", { ascending: true }).limit(1).then(({ data }) => { const a = (data || [])[0] as { id: string } | undefined; if (a) setFromEmail(a.id); });
  }, [orderSource, orderIdNow, fromEmail, sb]);
  const stamping = useRef(new Set<string>());
  const custMockKey = o ? `${o.id}|${o.groups.flatMap((g) => (g.customerMockups || []).map((m) => m.path)).join("|")}` : "";
  useEffect(() => {
    if (!o || !custMockKey.includes("|") || custMockKey.endsWith("|")) return;
    const todo = o.groups.flatMap((g, gi) => (g.customerMockups || []).map((m) => ({ m, gi }))).filter(({ m }) => !stamping.current.has(m.path));
    if (!todo.length) return;
    todo.forEach(({ m }) => stamping.current.add(m.path));
    stampOrderMockups(sb, o.id, o.groups).then((n) => { if (n) { setFilesBump((k) => k + 1); loadSide(); } }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [custMockKey]);

  function patch(fn: (d: Order) => void) {
    setO((prev) => {
      if (!prev) return prev;
      const n: Order = JSON.parse(JSON.stringify(prev));
      fn(n);
      // a sample of the run takes the run's art on every change (lib/samples.ts syncSamples)
      syncSamples(n.groups || []); samplesLast(n.groups || []);
      latest.current = n;
      // a copy in this browser until the server has it (Oct 24, Nick: "maybe somebody loses their internet connection"):
      // offered back on the next open if it never got saved
      keepUnsaved(n, baseAt.current);
      return n;
    });
    setSaveState("Editing…");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, 700);
  }
  const setGroup = (i: number, fn: (g: Group) => void) => patch((d) => fn(d.groups[i]));
  /** the order type (More → Order type): a simple kind starts with one empty item when the order has no garments yet */
  const [kindOpen, setKindOpen] = useState(false);
  const setKind = (k: ProductKind) => {
    setKindOpen(false);
    patch((d) => {
      d.product_kind = k === "apparel" ? null : k;
      if (isSimpleKind(k) && !d.groups.some((g) => g.lines.some((l) => (l.style || l.garment || "").trim() || l.spec))) d.groups = [newSimpleGroup(k)];
    });
  };
  // finishing: picked once for the whole order (the usual case) or per group. Embroidery extras stay on their group.
  const [finSplit, setFinSplit] = useState<boolean | null>(null);
  // finishing picked for the whole order: not embroidery extras, not the tag print (it's on each group's imprints)
  const isFin = (id: string) => !id.startsWith("emb_") && id !== "relabel";
  const finKey = (g: Group) => (g.finishing || []).filter(isFin).sort().join(",");
  const finPerGroup = finSplit ?? (!!o && new Set(o.groups.map(finKey)).size > 1);
  const orderFinList = o?.price_type === "wholesale" && settings.wholesale.finishing?.length ? settings.wholesale.finishing : settings.finishing;
  const setOrderFin = (id: string, on: boolean) => patch((d) => { for (const g of d.groups) { const set = new Set(g.finishing || []); if (on) set.add(id); else set.delete(id); g.finishing = [...set]; } });
  const finishingSame = () => { setFinSplit(false); patch((d) => { const base = (d.groups[0]?.finishing || []).filter(isFin), cf = d.groups[0]?.customFin || []; for (const g of d.groups) { g.finishing = [...(g.finishing || []).filter((x) => !isFin(x)), ...base]; g.customFin = [...cf]; g.neckLabel = d.groups[0]?.neckLabel; } }); };
  const cloneGroup = (g: Group): Group => ({ id: uid(), lines: g.lines.map((l) => ({ ...l, id: uid() })), imprints: g.imprints.map((d) => ({ ...d, id: uid() })), finishing: [...(g.finishing || [])], ...(g.customFin?.length ? { customFin: [...g.customFin] } : {}) });

  /** Groups the AI read from an email: fill blank costs and details from the catalog, then add or replace. */
  function applyProposal(groups: Group[], p: { nickname?: string; due_date?: string | null; notes?: string; po_number?: string }, mode: "replace" | "add") {
    // a line naming its brand takes only that brand's garment; a bare number, the catalog's only one (lib/garmentMatch.ts)
    const find = (l: GLine) => (l.brand?.trim() ? garmentFor(catalog, l.style, l.brand) : (catalog.filter((g) => g.style.toLowerCase() === (l.style || "").trim().toLowerCase()).length === 1 ? garmentFor(catalog, l.style) : undefined));
    groups.forEach((g) => g.lines.forEach((l) => {
      const gm = find(l);
      if (!gm) return;
      l.brand = gm.brand; l.garment = l.garment || gm.description;
      if (o?.price_type !== "wholesale") l.cost = +colorCosts(gm, l.color).base || +gm.cost || "";
      Object.assign(l, supplierSizeUp(gm, settings, l.color));
      const run = (gm.sizes || []).filter((z) => (SIZES as readonly string[]).includes(z));
      if (run.length) { l.sizeRun = run; if (run.length === 1 && run[0] === "OS") l.oneSize = true; }
    }));
    patch((d) => {
      const g0 = d.groups[0];
      const blank = d.groups.length === 1 && !g0.lines.some((l) => l.style || l.color || Object.keys(l.sizes || {}).length) && !g0.imprints.some((x) => x.design_id) && !(g0.customerMockups || []).length && !g0.mockupAt;
      d.groups = mode === "replace" || blank ? groups : [...d.groups, ...groups];
      if (!d.nickname && p.nickname) d.nickname = p.nickname.slice(0, 120);
      if (!d.due_date && p.due_date && /^\d{4}-\d{2}-\d{2}$/.test(p.due_date)) d.due_date = p.due_date;
      if (!d.po_number && p.po_number) d.po_number = p.po_number.slice(0, 60);
      if (p.notes && !d.notes.includes(p.notes)) d.notes = (d.notes ? d.notes + "\n" : "") + p.notes;
    });
    say(`Added ${groups.length} group${groups.length === 1 ? "" : "s"} from the email. Check styles, colors and sizes.`);
  }

  /* ---------- Ask AI (components/OrderHelper.tsx): the order as it is on screen, and the changes it sends back ---------- */
  const helperUndo = useRef<Order | null>(null);
  function helperSnapshot(): HelperOrder | null {
    if (!o || !calc) return null;
    const pl = priceList(settings, o.price_type || "retail");
    const c = customers.find((x) => x.id === o.customer_id);
    const big = ["2XL", "3XL", "4XL", "5XL", "6XL"];
    return {
      number: o.number, nickname: o.nickname || "", customer: c ? custLabel(c) : "", due_date: o.due_date, po_number: o.po_number || "", notes: o.notes || "",
      price_type: o.price_type || "retail", fees: o.fees.map((f) => ({ label: f.label, amount: +f.amount || 0 })),
      discount: o.discount_type === "amt" ? (o.discount_amt ? money(+o.discount_amt) : "") : o.discount_pct ? `${o.discount_pct}%` : "", total: calc.total,
      groups: o.groups.map((g, gi) => ({
        name: g.name || "",
        lines: g.lines.map((l, li) => {
          const gm = garmentFor(catalog, l.style, l.brand);
          const lc = calc.groups[gi]?.lines[li];
          const sizeCharges: Record<string, number> = {};
          for (const z of big) if ((l.sizeRun || []).includes(z) || l.sizes?.[z as Size]) {
            const v = l.sizeUpSet?.[z as Size] != null ? +l.sizeUpSet[z as Size]! : o.price_type !== "wholesale" && l.sizeUp && l.sizeUp[z as Size] !== undefined ? sizeUpEach(l, z as Size) : +(pl.upcharges as Record<string, number | undefined>)[z]! || 0;
            if (v) sizeCharges[z] = Math.round(v * 100) / 100;
          }
          return { style: l.style, brand: l.brand, color: l.color, description: l.garment, sizes: Object.fromEntries(Object.entries(l.sizes || {}).filter(([, v]) => +(v as number) > 0)) as Record<string, number>,
            colors: gm?.colors, run: l.sizeRun || gm?.sizes?.filter((z) => (SIZES as readonly string[]).includes(z)), each: seesMoney && lc ? Math.round(lc.each * 100) / 100 : undefined, priceSetByHand: l.priceOverride != null, sizeCharges };
        }),
        imprints: g.imprints.map((d) => ({ location: d.location, method: d.method, colors: d.colors, inks: d.inks, size: d.size })),
      })),
    };
  }
  async function applyHelper(acts: HelperAction[]): Promise<string[]> {
    if (!o) return [];
    helperUndo.current = JSON.parse(JSON.stringify(o));
    const done: string[] = [];
    const cleanSizes = (sz: Record<string, unknown> | undefined) => Object.fromEntries(Object.entries(sz || {}).filter(([k, v]) => (SIZES as readonly string[]).includes(k) && Number.isFinite(+(v as number)) && +(v as number) > 0).map(([k, v]) => [k, Math.round(+(v as number))])) as GLine["sizes"];
    const sizesText = (sz: GLine["sizes"]) => Object.entries(sz).map(([k, v]) => `${k} ${v}`).join(", ") || "no sizes";
    // styles the order doesn't know yet: pulled from S&S / SanMar first, by brand and number (lib/garmentMatch.ts: Rabbit
    // Skins 3400 is not Colortone 3400)
    const found: Garment[] = [];
    const want = new Map<string, { st: string; br: string }>();
    for (const a of acts) if ((a.kind === "add_line" || a.kind === "set_line") && a.style) { const st = String(a.style).trim().toUpperCase(), br = String(a.brand || "").trim(); want.set(`${st}|${br.toLowerCase()}`, { st, br }); }
    for (const { st, br } of want.values()) {
      const hit = garmentFor(catalog, st, br) || (await lookupStyle(st, undefined, undefined, br).catch(() => null));
      if (hit && (!br || sameBrand(hit.brand, br))) found.push(hit); else done.push(`${br ? `${br} ` : ""}${st}: couldn't find that style at S&S or SanMar${hit ? ` (only ${hit.brand}'s ${st})` : ""}, added without catalog details`);
    }
    const fill = (l: GLine) => {
      const gm = garmentFor(found, l.style, l.brand) || garmentFor(catalog, l.style, l.brand);
      if (!gm) return;
      l.brand = gm.brand; l.garment = gm.description;
      if (o.price_type !== "wholesale") l.cost = +colorCosts(gm, l.color).base || +gm.cost || "";
      Object.assign(l, supplierSizeUp(gm, settings, l.color));
      const run = (gm.sizes || []).filter((z) => (SIZES as readonly string[]).includes(z));
      if (run.length) { l.sizeRun = run; l.oneSize = run.length === 1 && run[0] === "OS"; }
      // the catalog's spelling of the color ("purple" → Purple)
      const cc = (gm.colors || []).find((x) => x.toLowerCase().replace(/[^a-z0-9]/g, "") === l.color.toLowerCase().replace(/[^a-z0-9]/g, ""));
      if (cc) l.color = cc;
    };
    patch((d) => {
      const named = new Map<string, number>();
      const groupOf = (ref: unknown): number => {
        if (typeof ref === "number" && d.groups[ref]) return ref;
        const name = String(ref ?? "").trim();
        if (/^\d+$/.test(name) && d.groups[+name]) return +name;
        const key = name.toLowerCase();
        if (named.has(key)) return named.get(key)!;
        let i = d.groups.findIndex((g) => (g.name || "").trim().toLowerCase() === key && key);
        const blank = (g: Group) => !g.lines.some((l) => l.style || l.color || Object.keys(l.sizes || {}).length);
        if (i < 0 && d.groups.length === 1 && blank(d.groups[0])) { i = 0; if (name) d.groups[0].name = name; }
        if (i < 0) { const ng = newGroup(); ng.name = name || undefined; d.groups.push(ng); i = d.groups.length - 1; }
        named.set(key, i);
        return i;
      };
      const linesOf = (a: { group?: number; line?: number }) => (a.group != null && d.groups[a.group]
        ? (a.line != null && d.groups[a.group].lines[a.line] ? [d.groups[a.group].lines[a.line]] : d.groups[a.group].lines)
        : d.groups.flatMap((g) => g.lines)).filter((l) => l.style || lineQty(l));
      const name = (l: GLine) => `${l.style || "line"}${l.color ? ` ${l.color}` : ""}`;
      const removals: [number, number][] = [];
      for (const a of acts) {
        try {
          if (a.kind === "set_sizes") {
            const l = d.groups[a.group]?.lines[a.line]; if (!l) continue;
            const sz = cleanSizes(a.sizes);
            l.sizes = a.mode === "add" ? Object.fromEntries([...new Set([...Object.keys(l.sizes || {}), ...Object.keys(sz)])].map((k) => [k, (+(l.sizes?.[k as Size] || 0)) + (+(sz[k as Size] || 0))])) as GLine["sizes"] : sz;
            done.push(`${name(l)}: ${sizesText(l.sizes)} (${lineQty(l)})`);
          } else if (a.kind === "add_line") {
            const g = d.groups[groupOf(a.group)];
            const l: GLine = { ...newGLine(), style: String(a.style || "").trim().toUpperCase(), brand: a.brand || "", color: String(a.color || "").trim(), sizes: cleanSizes(a.sizes) };
            fill(l);
            // the new group's empty first line is used rather than left blank
            const empty = g.lines.findIndex((x) => !x.style && !x.color && !lineQty(x));
            if (empty >= 0) g.lines[empty] = l; else g.lines.push(l);
            done.push(`Added ${name(l)}${l.garment ? ` (${l.garment})` : ""}: ${sizesText(l.sizes)} (${lineQty(l)})`);
          } else if (a.kind === "set_line") {
            const l = d.groups[a.group]?.lines[a.line]; if (!l) continue;
            const was = name(l);
            if (a.style) l.style = String(a.style).trim().toUpperCase();
            if (a.brand != null && String(a.brand).trim()) l.brand = String(a.brand).trim();
            if (a.color != null) l.color = String(a.color).trim();
            if (a.style || a.color || a.brand) fill(l);
            done.push(`${was} → ${name(l)}`);
          } else if (a.kind === "remove_line") {
            if (d.groups[a.group]?.lines[a.line]) { removals.push([a.group, a.line]); done.push(`Removed ${name(d.groups[a.group].lines[a.line])}`); }
          } else if (a.kind === "set_imprint") {
            const g = d.groups[groupOf(a.group)];
            const loc = String(a.location || "Full Front").trim();
            let im = g.imprints.find((x) => x.location.toLowerCase() === loc.toLowerCase());
            if (!im) { im = g.imprints.length === 1 && !g.imprints[0].design_id && !g.imprints[0].inks ? g.imprints[0] : undefined; if (im) im.location = loc; }
            if (!im) { im = newImprint(loc); g.imprints.push(im); }
            if (a.method && ["screen", "embroidery", "dtf"].includes(a.method)) im.method = a.method as Imprint["method"];
            if (a.colors != null && +a.colors >= 1) im.colors = Math.min(20, Math.round(+a.colors));
            if (a.inks != null) im.inks = String(a.inks);
            if (a.size != null) im.size = String(a.size);
            done.push(`${g.name || `Group ${d.groups.indexOf(g) + 1}`}: ${im.method} ${im.location}, ${im.colors} color${im.colors === 1 ? "" : "s"}${im.inks ? ` (${im.inks})` : ""}`);
          } else if (a.kind === "set_size_charge") {
            const ls = linesOf(a);
            for (const l of ls) {
              const m = { ...(l.sizeUpSet || {}) };
              for (const [z, v] of Object.entries(a.sizes || {})) { if (!(SIZES as readonly string[]).includes(z)) continue; if (v == null) delete m[z as Size]; else m[z as Size] = Math.max(0, Math.round(+v * 100) / 100); }
              l.sizeUpSet = Object.keys(m).length ? m : undefined;
            }
            done.push(`${Object.entries(a.sizes || {}).map(([z, v]) => (v == null ? `${z} back to automatic` : `${z} +${money(+v)} each`)).join(", ")} on ${ls.length === 1 ? name(ls[0]) : `${ls.length} lines`}`);
          } else if (a.kind === "set_price") {
            const ls = linesOf(a);
            for (const l of ls) { l.priceOverride = a.each == null ? null : Math.max(0, Math.round(+a.each * 100) / 100); if (l.prog) l.progOff = a.each != null; }
            done.push(`${a.each == null ? "Price list price" : `${money(+a.each)} each`} on ${ls.length === 1 ? name(ls[0]) : `${ls.length} lines`}`);
          } else if (a.kind === "add_fee") {
            d.fees.push({ label: String(a.label || "Fee").slice(0, 80), amount: Math.round(+a.amount * 100) / 100 || 0 });
            done.push(`Fee: ${a.label} ${money(+a.amount || 0)}`);
          } else if (a.kind === "set_discount") {
            if (a.type === "amt") { d.discount_type = "amt"; d.discount_amt = Math.max(0, +a.value || 0); } else { d.discount_type = "pct"; d.discount_pct = Math.max(0, Math.min(100, +a.value || 0)); }
            done.push(`Discount ${a.type === "amt" ? money(+a.value || 0) : `${+a.value || 0}%`}`);
          } else if (a.kind === "set_order") {
            if (a.nickname) { d.nickname = String(a.nickname).slice(0, 120); done.push(`Job name: ${d.nickname}`); }
            if (a.due_date && /^\d{4}-\d{2}-\d{2}$/.test(a.due_date)) { d.due_date = a.due_date; done.push(`In-hands date: ${a.due_date}`); }
            if (a.po_number) { d.po_number = String(a.po_number).slice(0, 60); done.push(`PO: ${d.po_number}`); }
            if (a.notes_append) { d.notes = [d.notes, String(a.notes_append)].filter(Boolean).join("\n"); done.push("Added to the notes"); }
            if (a.group_name && d.groups[a.group_name.group]) { d.groups[a.group_name.group].name = String(a.group_name.name).slice(0, 80); done.push(`Group renamed: ${a.group_name.name}`); }
          }
        } catch { /* one bad change doesn't stop the rest */ }
      }
      for (const [gi, li] of removals.sort((x, y) => y[0] - x[0] || y[1] - x[1])) { d.groups[gi].lines.splice(li, 1); if (!d.groups[gi].lines.length) d.groups[gi].lines.push(newGLine()); }
    });
    return done;
  }
  function undoHelper() {
    const b = helperUndo.current; if (!b) return false;
    helperUndo.current = null;
    patch((d) => { Object.assign(d, JSON.parse(JSON.stringify(b))); });
    return true;
  }

  /** take a group's mockup off the order so a new one can be made: the mockups are archived (never deleted) */
  async function removeMockup(gi: number) {
    if (!o) return;
    const g = o.groups[gi]; if (!g) return;
    let q = sb.from("mockups").update({ archived_at: new Date().toISOString() }).eq("order_id", o.id).is("archived_at", null);
    q = o.groups.length === 1 ? q.or(`group_id.eq.${g.id},group_id.is.null`) : q.eq("group_id", g.id);
    const { error } = await q;
    if (error) return say("Couldn't remove the mockup: " + error.message);
    // a clean slate (Oct 30, Nick: "if you delete a mockup that's already there that you built the [prices] up, that is a…
    // clean slate, wipe this imprints, get rid of it"): its prints, their screens and setups, where they sat on the shirts,
    // and a program's flat price that came with it all go; the garments, sizes and any price staff typed stay
    patch((d) => {
      const x = d.groups[gi]; if (!x) return;
      const flat = !!x.allIn || x.masterMockup != null;
      x.imprints = [];
      x.mockupThumbs = [];
      for (const k of ["mockupAt", "mockupSkipped", "mockupKind", "masterMockup", "mockupArt", "mockupSize", "mockupOffsets", "allIn", "reprintOf", "fromMockup", "remake", "reprintAsked"] as const) delete x[k];
      x.lines.forEach((l) => { delete l.shade; if (flat) l.priceOverride = null; });
    });
    setArmed("");
    say("Mockup and its prints removed. Create mockup starts this group fresh.");
  }

  /** a garment line moved to another group (dragged there, or picked from its Move menu; Oct 30, Nick: Printavo's "add to
   *  first group"). It takes its sizes, cost and price with it; a group left with no garments goes, like Remove group.
   *  Undo puts everything back. */
  const [movedMsg, setMovedMsg] = useState("");
  function moveLine(lineId: string, from: string, to: string) {
    if (!o) return;
    helperUndo.current = JSON.parse(JSON.stringify(o));
    const fg0 = o.groups.find((x) => x.id === from), ln0 = fg0?.lines.find((l) => l.id === lineId);
    if (!fg0 || !ln0) return;
    const name = (x: Group | undefined, i: number) => x?.name?.trim() || `Group ${i + 1}`;
    const ti = o.groups.findIndex((x) => x.id === to);
    const tg0 = ti >= 0 ? o.groups[ti] : undefined;
    patch((d) => {
      const fg = d.groups.find((x) => x.id === from); if (!fg) return;
      const li = fg.lines.findIndex((l) => l.id === lineId); if (li < 0) return;
      const [ln] = fg.lines.splice(li, 1);
      let tg = to === "new" ? undefined : d.groups.find((x) => x.id === to);
      if (!tg) {
        tg = { ...newGroup(), lines: [], imprints: [] };
        if (fg.finishing) tg.finishing = [...fg.finishing];
        if (fg.customFin?.length) tg.customFin = [...fg.customFin];
        d.groups.splice(d.groups.indexOf(fg) + 1, 0, tg);
      }
      tg.lines.push(ln);
      if (!fg.lines.length) d.groups.splice(d.groups.indexOf(fg), 1);
    });
    const what = [ln0.style, ln0.color].filter((x) => (x || "").trim()).join(" ") || "The garment";
    const left = fg0.lines.length === 1 ? ` ${name(fg0, o.groups.indexOf(fg0))} had nothing else in it, so it's gone.` : "";
    const stale = tg0?.mockupAt ? " Its mockup doesn't show it yet: Edit mockup to add it." : "";
    const msg = to === "new" ? `${what} moved to a new group of its own.${left}` : `${what} moved to ${name(tg0, ti)}.${left}${stale}`;
    setMovedMsg(msg);
    // Undo puts the whole order back as it was, so it's only offered for a little while after the move
    window.setTimeout(() => setMovedMsg((m) => (m === msg ? "" : m)), 15000);
  }

  async function saveToCatalog(l: GLine) {
    const row = { style: l.style.trim(), brand: l.brand || "", description: l.garment, colors: l.color ? [l.color] : [], cost: +l.cost || 0 };
    const { data, error } = await sb.from("garments").insert(row).select("*").single();
    if (error) return say("Couldn't save to catalog: " + error.message);
    setCatalog((c) => [...c, data as Garment].sort((a, b) => a.style.localeCompare(b.style)));
    say(`${row.style} saved to your garment catalog.`);
  }

  async function addCustomer() {
    if (!newCust) return;
    if (!newCust.company.trim() && !newCust.name.trim()) return say("Enter a company or contact name.");
    const { account_owner: owner, ...pub } = newCust;
    const { data, error } = await sb.from("customers").insert({ ...pub, email: pub.email.trim().toLowerCase() }).select("*").single();
    if (error || !data) return say("Couldn't add customer: " + error?.message);
    // who owns the account, asked when the customer is made (Oct 26, Nick: "something in our customer intake")
    if (owner) await sb.from("customer_private").upsert({ customer_id: data.id, account_owner: owner });
    setCustomers((cs) => [...cs, data as Customer].sort((a, b) => custLabel(a).localeCompare(custLabel(b))));
    patch((d) => { d.customer_id = data.id; d.price_type = (data.price_type as PriceType) || "retail"; });
    setNewCust(null);
  }

  // art files (shop only)
  const [artUploading, setArtUploading] = useState(false);
  async function uploadArt(files: FileList | null) {
    if (!o || !files?.length) return;
    setArtUploading(true);
    for (const f of Array.from(files)) {
      const path = `art/${o.id}/${uid()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
      const up = await sb.storage.from("proofs").upload(path, f, { contentType: f.type || undefined, upsert: false });
      if (up.error) { say("Upload failed: " + up.error.message); continue; }
      await sb.from("art_files").insert({ order_id: o.id, name: f.name, file_path: path, file_type: f.type });
    }
    setArtUploading(false);
    loadSide();
  }
  async function delArt(a: ArtFile) {
    // only a file this order owns leaves storage (an old Printavo job's file or a logo stays for everyone else)
    const mine = ownedFiles(o?.id || "", [a.file_path]);
    if (mine.length) await sb.storage.from("proofs").remove(mine);
    await sb.from("art_files").delete().eq("id", a.id);
    loadSide();
  }
  const numOr = (v: string): number | "" => (v === "" ? "" : isNaN(+v) ? "" : +v);

  /** options on the quote: which one to keep before it becomes an order (Nick, Nov 19 2026) */
  const [pickAsk, setPickAsk] = useState<{ k: StatusKey; picks: Record<string, string>; busy?: boolean; err?: string } | null>(null);
  async function pickAndGo() {
    if (!o || !pickAsk) return;
    setPickAsk({ ...pickAsk, busy: true, err: "" });
    await save();
    const r = await pickOptionsByHand(o.id, pickAsk.picks);
    if (!r.ok) return setPickAsk({ ...pickAsk, busy: false, err: r.error });
    const gs = r.groups as Group[];
    setO((p) => (p ? { ...p, groups: gs } : p));
    if (latest.current) latest.current = { ...latest.current, groups: gs };
    const k = pickAsk.k;
    setPickAsk(null);
    say(`Kept ${r.picked}.`);
    await setStatus(k, true);
  }
  async function setStatus(k: StatusKey | "closed" | "canceled", picked = false) {
    if (!o || statusKey(o) === k) return;
    // a quote with options becoming an order: which option did they pick? (lib/quoteOptions.ts)
    if (!picked && k !== "closed" && k !== "canceled" && ST[k]?.type === "invoice") {
      const cs = choicesOf(o.groups);
      if (cs.length) { setPickAsk({ k, picks: Object.fromEntries(cs.map((c) => [c.set, ""])) }); return; }
    }
    await save();
    // Closed Quote: the same as the Job Center's Mark declined (stored as completed, its mockups to the Archive)
    if (k === "closed") {
      const r = await markDeclined(o.id, "Closed by the shop");
      if (!r.ok) return say(("error" in r && r.error) || "Couldn't close it.");
      const now = new Date().toISOString();
      setO((p) => (p ? ({ ...p, status: "completed", type: "quote", declined_at: now, declined_reason: "Closed by the shop" } as Order) : p));
      if (latest.current) latest.current = { ...latest.current, status: "completed", type: "quote" };
      setLockOverride("");
      return loadSide();
    }
    // Canceled (an invoice called off): declined and finished, so every open list drops it (Nov 11, Nick)
    if (k === "canceled") {
      const r = await markDeclined(o.id, "Canceled by the shop");
      if (!r.ok) return say(("error" in r && r.error) || "Couldn't cancel it.");
      await createClient().from("orders").update({ status: "completed" }).eq("id", o.id);
      setO((p) => (p ? ({ ...p, status: "completed", declined_at: new Date().toISOString(), declined_reason: "Canceled by the shop" } as Order) : p));
      if (latest.current) latest.current = { ...latest.current, status: "completed" };
      return loadSide();
    }
    // out of Canceled: put it back on first
    if (isCanceled(o as never)) {
      const r = await undoDeclined(o.id);
      if (!r.ok) return say(("error" in r && r.error) || "Couldn't reopen it.");
      setO((p) => (p ? ({ ...p, declined_at: null, declined_reason: "" } as Order) : p));
    }
    // out of a closed quote: put it back on first (clears the decline, brings its mockups back)
    if (isClosedQuote(o)) {
      const r = await undoDeclined(o.id);
      if (!r.ok) return say(("error" in r && r.error) || "Couldn't reopen it.");
      setO((p) => (p ? ({ ...p, status: "quote", declined_at: null, declined_reason: "" } as Order) : p));
      if (k === "quote") { if (latest.current) latest.current = { ...latest.current, status: "quote", type: "quote" }; return loadSide(); }
    }
    // Revision is a quote with revision_at; any other status clears it
    const dbk = (k === "revision" ? "quote" : k) as StatusKey, rev = k === "revision" ? new Date().toISOString() : null;
    const { error } = await sb.from("orders").update({ status: dbk, type: ST[k].type, revision_at: rev }).eq("id", o.id);
    if (error) return say("Couldn't change status: " + error.message);
    await sb.from("order_events").insert({ order_id: o.id, kind: "status", detail: k, actor: "shop" });
    setO((p) => (p ? ({ ...p, status: dbk, type: ST[k].type, revision_at: rev } as Order) : p));
    if (latest.current) latest.current = { ...latest.current, status: dbk, type: ST[k].type, revision_at: rev } as Order;
    loadSide();
    if (ST[k].type === "invoice") sepsIfReady("status");
    // Ready (pickup) / Completed (our delivery): the customer's email, if they get it (lib/customerEmailServer.ts)
    if (k === "ready" || k === "completed") void orderStatusEmail(o.id, k).catch(() => null);
  }

  const [accepting, setAccepting] = useState<string | null>(null), [acceptBusy, setAcceptBusy] = useState(false);
  const [acceptMode, setAcceptMode] = useState<"as_is" | "changes">("as_is");
  async function accept() {
    if (!o || accepting == null) return;
    setAcceptBusy(true);
    await save();
    const r = await acceptRequest(o.id, accepting, acceptMode);
    setAcceptBusy(false);
    if (!r.ok) return say(r.error || "Couldn't accept it.");
    setAccepting(null);
    const st = ("status" in r && r.status ? r.status : "approved") as Order["status"];
    setO((p) => (p ? { ...p, status: st, type: "invoice" } : p));
    // with changes: straight to the mockup to change it, then send the proof from the order
    if (acceptMode === "changes") { const g = o.groups.find((x) => x.fromMockup || x.mockupAt) || o.groups[0]; if (g) { router.push(mockupHref(o.id, g)); return; } }
    say(r.warn ? `Accepted. The message didn't send: ${r.warn}` : st === "production" ? "Accepted: In production (their goods are here)." : st === "blanks" ? "Accepted: Waiting on goods." : "Accepted.");
    loadSide();
  }

  const [recover, setRecover] = useState<{ at: number; o: Order } | null>(null);
  /** a customer's portal reorder of an old-system job: the Create reorder tool, filling in this order (Nov 1) */
  const [pvReorder, setPvReorder] = useState(false);
  // ---- drafts: Save gives it its number; Discard sets it aside (never deleted; it never had a number) ----
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  async function commitDraft() {
    if (!o) return false;
    if (timer.current) await save();
    const { data, error } = await sb.rpc("order_commit", { p_id: o.id });
    if (error) { say(error.message); return false; }
    setO((p) => (p ? { ...p, draft: false, number: Number(data) || p.number } : p));
    say(`Saved as #${data}.`);
    return true;
  }
  async function discardDraft(to = "/shop/orders") {
    if (!o) return;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const { error } = await sb.rpc("order_discard", { p_id: o.id });
    if (error) return say(error.message);
    router.push(to);
  }
  // leaving a draft asks first (links and menus; a refresh keeps it, it's saved as you go)
  useEffect(() => {
    if (!o?.draft) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || u.pathname === location.pathname) return;
      e.preventDefault(); e.stopPropagation();
      setLeaveTo(u.pathname + u.search);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [o?.draft]);

  // before Send to customer opens: the draft saved and the order checked (the inks match each print's colors)
  async function beforeSend() {
    if (!o) return false;
    if (o.draft && !(await commitDraft())) return false;
    const bad = (o.groups || []).flatMap((g) => g.imprints).find((d) => (d.method === "embroidery" || (d.method === "screen" && d.colors < 11)) && d.inks.trim() && d.inks.split(/[,;/+]|\s&\s/).map((x) => x.trim()).filter(Boolean).length !== d.colors);
    if (bad) { say(`${bad.location || "An imprint"}: the inks listed don't match its number of colors. Fix that before sending.`); return false; }
    await save();
    return true;
  }
  /** take the opened version back from the customer to change it: it's a quote again (they can't approve the old one),
   *  and the next send is the next version */
  async function makeChanges() {
    if (!o) return;
    const { error } = await sb.from("orders").update({ status: "quote" }).eq("id", o.id).eq("status", "quote_sent");
    if (error) return say(error.message);
    await sb.from("order_events").insert([{ order_id: o.id, kind: "status", detail: "quote" }, { order_id: o.id, kind: "note", detail: `Making changes: version ${quoteLock.version + 1} (the customer had opened version ${quoteLock.version})` }]);
    setO((p) => (p ? { ...p, status: "quote" } : p));
    setLockOverride("");
    say(`Making changes. Resend to customer sends version ${quoteLock.version + 1}.`);
  }
  async function reopenClosed() {
    if (!o) return;
    // the Job Center's Put back on: clears the decline and brings its mockups back out of the Archive
    const r = await undoDeclined(o.id);
    if (!r.ok) return say(("error" in r && r.error) || "Couldn't reopen it.");
    setO((p) => (p ? ({ ...p, status: p.status === "completed" && p.type === "quote" ? "quote" : p.status, declined_at: null, declined_reason: "" } as Order) : p));
    setClosedAsk(false); setLockOverride("");
  }
  async function afterSend(m: string) {
    say(m);
    if (!o) return;
    const { data } = await sb.from("orders").select("status, sent_at").eq("id", o.id).maybeSingle();
    if (data) setO((p) => (p ? { ...p, status: data.status, sent_at: data.sent_at } : p));
    loadSide();
  }

  // Reorder (Nov 2, Nick: "instead of duplicate, it should just say reorder… the same thing… with the reorder helper"):
  // the Create reorder pop-up (components/tools/ReorderPick.tsx) on this order; it was "Duplicate" (Oct 20)
  const [ownReorder, setOwnReorder] = useState(false);

  // Delete asks first, showing the art that goes with the order (Oct 17, Nick: "when we delete an order can we delete
  // the art that goes with it"): the drafts made for it and its mockups are ticked, library logos are offered unticked,
  // and a logo another order uses is never taken. Taken off = archived (kept, can be put back).
  // the ClickUp job it was made from: put back on the New list (ticked), so deleting the order doesn't lose the job
  // (Oct 22, Nick: Hudson Band was made into an order, deleted, and gone from New)
  // in QuickBooks: asked before deleting (Oct 24, Nick: "this order has already been synced… would you like me to void the
  // order in QuickBooks?"); qbVoid = the yes
  type QbState = { synced: boolean; voided: boolean; qboId?: string; docNumber?: string; source?: string; issue?: string; pending?: boolean };
  const [delAsk, setDelAsk] = useState<null | { loading?: boolean; error?: string; logos: ArtItem[]; mockups: ArtItem[]; pick: Set<string>; busy?: boolean; cu?: { id: string; name: string; team: string } | null; cuBack?: boolean; /** sent in by the customer: back to Portal requests instead of deleted */ req?: boolean; reqBack?: boolean; gone?: boolean; qb?: QbState | null; qbVoid?: boolean; }>(null);
  // the small QB ✓ beside the status: is this order's invoice in QuickBooks
  const [qbSt, setQbSt] = useState<QbState | null>(null);
  // an invoice also asks QuickBooks itself, so one sent before orders kept their link (TEST-40135) is found and linked
  // asked again after each save (a change turns it yellow until it syncs), and every minute while the page is open
  const [qbMenu, setQbMenu] = useState(false), [qbBusy, setQbBusy] = useState(false), [qbNote, setQbNote] = useState("");
  async function qbSync() {
    if (!o) return;
    setQbBusy(true);
    const r = await qboSyncOrder(o.id).catch((e) => ({ ok: false, message: e instanceof Error ? e.message : String(e) }));
    setQbBusy(false); setQbMenu(false);
    // no message: the color says it (Oct 24, Nick: "I don't need that little pop-up… just go through the colors"); a
    // sync that couldn't run shows its reason on hover
    setQbNote(r.ok ? "" : r.message);
    qboOrderState(o.id).then((x) => setQbSt(x.ok ? x : null), () => null);
  }
  // what the customer did while this page was open (approved, asked for changes, declined, paid) shows when you come back
  // to the tab, without a reload (Nov 3, Nick: approved in another tab, and Separations still said "waiting on the
  // customer"). Only the fields they change: nothing being typed here is touched.
  useEffect(() => {
    if (!o?.id) return;
    const back = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await sb.from("orders").select("status, type, approved_at, approved_name, sent_at, declined_at, declined_reason, flags").eq("id", o.id).maybeSingle();
      if (data) setO((p) => (p && (p.status !== data.status || p.type !== data.type || (p as { declined_at?: string | null }).declined_at !== data.declined_at || p.approved_at !== data.approved_at || JSON.stringify((p as { flags?: unknown }).flags || []) !== JSON.stringify(data.flags || [])) ? ({ ...p, ...data } as Order) : p));
      loadSide();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [o?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!qbMenu) return; const h = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest?.(".qb-wrap")) setQbMenu(false); }; document.addEventListener("click", h); return () => document.removeEventListener("click", h); }, [qbMenu]);
  const qbDeep = useRef("");
  useEffect(() => {
    if (!o?.id) return;
    const ask = () => { const deep = o.type === "invoice" && qbDeep.current !== o.id; if (deep) qbDeep.current = o.id; qboOrderState(o.id, deep).then((r) => setQbSt(r.ok ? r : null), () => null); };
    const t0 = setTimeout(ask, 1500); // after the save's queue row is written
    const t = setInterval(ask, 30000);
    // coming back to the tab (after Sync now on the QuickBooks page) asks again right away
    const back = () => { if (document.visibilityState === "visible") ask(); };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => { clearTimeout(t0); clearInterval(t); document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); };
  }, [o?.id, o?.type, o?.status, saveState]); // eslint-disable-line react-hooks/exhaustive-deps
  async function del() {
    if (!o) return;
    setDelAsk({ loading: true, logos: [], mockups: [], pick: new Set() });
    const [r, cu, qs] = await Promise.all([orderArtForDelete(o.id), clickUpJobOfOrder(o.id, o.number).catch(() => null), qboOrderState(o.id, true).catch(() => null)]);
    const qb: QbState | null = qs && qs.ok ? qs : null;
    const qbVoid = !!qb?.synced && !qb.voided && (qb.source === "created" || qb.source === "test");
    // the customer sent it in (their portal, or a ClickUp job brought in as a request): never deleted, only reset to what
    // they sent, back in Portal requests; ClickUp is left alone (Nov 3, Nick: "you just can't delete anymore. You can reset it")
    const req = !!o.submitted_at;
    if (!r.ok) return setDelAsk({ error: r.error, logos: [], mockups: [], pick: new Set(), cu, cuBack: !req, req, reqBack: req, qb, qbVoid });
    // a copy of another order's mockup goes with it (nothing is lost); art made only on this order starts as Keep (Nov 2, Nick)
    const pick = new Set<string>(r.mockups.filter((m) => m.copyOf).map((m) => m.id));
    setDelAsk({ logos: r.logos, mockups: r.mockups, pick, cu, cuBack: !req, req, reqBack: req, qb, qbVoid });
  }
  async function confirmDel() {
    if (!o || !delAsk) return;
    setDelAsk({ ...delAsk, busy: true });
    // void it in QuickBooks first; if that fails, nothing is deleted
    if (delAsk.qbVoid) {
      const v = await voidOrderInQbo(o.id);
      if (!v.ok) { setDelAsk({ ...delAsk, busy: false, error: `Couldn't void it in QuickBooks: ${v.message} The order wasn't deleted.` }); return; }
    }
    const lg = delAsk.logos.filter((l) => delAsk.pick.has(l.id) && !l.elsewhere).map((l) => l.id), mk = delAsk.mockups.filter((m) => delAsk.pick.has(m.id)).map((m) => m.id);
    if (lg.length || mk.length) { const r = await archiveOrderArt(o.id, lg, mk); if (!r.ok) { setDelAsk({ ...delAsk, busy: false, error: r.error }); return; } }
    // a customer's order: reset to what they sent, back in Portal requests (same number, nothing in ClickUp touched)
    if (delAsk.req) {
      const b = await resetToRequest(o.id);
      if (!b.ok) { setDelAsk({ ...delAsk, busy: false, error: b.error }); return; }
      // and the helper's conversation kept in this tab
      try { for (const k of [`fbs:orderCheck:${o.id}`, `fbs:orderDock:${o.id}`]) sessionStorage.removeItem(k); } catch { /* */ }
      location.assign(`/shop/jobs?req=${o.id}`); return;
    }
    // one that was sent to Printavo: its link is only history now (Printavo closed Nov 14), cleared so the database's
    // old "delete it in Printavo first" rule (migration 258) lets it go
    if ((o as { printavo_id?: string | null }).printavo_id) { const u = await unlinkPrintavo(o.id); if (!u.ok) { setDelAsk({ ...delAsk, busy: false, error: u.error }); return; } }
    // the order goes first; the ClickUp job goes back on New only once it's really gone (else it could be made twice)
    const gone = await reallyDel(false);
    if (!gone) { setDelAsk({ ...delAsk, busy: false, qbVoid: false, error: `Couldn't delete the order${delErr.current ? `: ${delErr.current}` : "."}${delAsk.qbVoid ? " (It was already voided in QuickBooks.)" : ""} Nothing else was changed in ClickUp.` }); return; }
    if (delAsk.cu && delAsk.cuBack) {
      const r = await reopenClickUpJob(delAsk.cu.id).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) }));
      const say2 = !r.ok ? `Order deleted, but the ClickUp job couldn't be put back on New: ${r.error}` : "note" in r && r.note ? `Order deleted and the job is back on New. ${r.note}` : "";
      if (say2) { setDelAsk({ ...delAsk, busy: false, gone: true, error: say2 }); return; }
    }
    leave();
  }
  const leave = () => {
    if (!o) return;
    // made from a ClickUp job: back to ClickUp Jobs (Oct 23, Nick: deleting an order to remake it "goes back to a blank
    // mock-up screen. Should either go home or back to the ClickUp screen it was on before it started the order creator")
    if (delAsk?.cu) { location.assign("/shop/clickup"); return; }
    // back to wherever it was opened from (the customer's page, the orders list…), but never to the Mockup Creator or
    // this order's own pages; else the email it was made from, else the customer
    let ref: URL | null = null;
    try { ref = document.referrer ? new URL(document.referrer) : null; } catch { ref = null; }
    const okBack = !!ref && ref.origin === location.origin && !ref.pathname.startsWith("/shop/artwork/mockup") && !ref.pathname.startsWith(`/shop/orders/${o.id}`);
    if (okBack && window.history.length > 1) router.back();
    else if (new URLSearchParams(location.search).get("email") || o.source === "email") router.replace("/shop/inbox");
    else router.replace(o.customer_id ? `/shop/customers/${o.customer_id}` : "/shop/orders");
  };
  // this order's art that's still a draft (not in the customer's library until the order goes out)
  const [drafts, setDrafts] = useState({ logos: 0, mockups: 0 });
  useEffect(() => { if (o?.id) draftArtCount(o.id).then((r) => setDrafts({ logos: r.logos, mockups: r.mockups })); }, [o?.id, o?.status]);
  const delErr = useRef("");
  async function reallyDel(go = true): Promise<boolean> {
    if (!o) return false;
    if (timer.current) clearTimeout(timer.current);
    latest.current = null;
    const paths = ownedFiles(o.id, [...proofs.map((p) => p.file_path), ...art.map((a) => a.file_path)]);
    if (paths.length) await sb.storage.from("proofs").remove(paths);
    const { error } = await sb.from("orders").delete().eq("id", o.id);
    if (error) { delErr.current = error.message; say("Couldn't delete: " + error.message); return false; }
    if (go) leave();
    return true;
  }

  // payments
  const [payAmt, setPayAmt] = useState("");
  const [payMethod, setPayMethod] = useState("Card");
  const [payDate, setPayDate] = useState(todayISO());
  async function addPayment() {
    if (!o || !+payAmt) return say("Enter a payment amount.");
    const { error } = await sb.from("payments").insert({ order_id: o.id, amount: Math.round(+payAmt * 100) / 100, method: payMethod, paid_on: payDate || todayISO() });
    if (error) return say(error.message);
    await sb.from("order_events").insert({ order_id: o.id, kind: "payment", detail: `${money(+payAmt)} ${payMethod}`, actor: "shop" });
    setPayAmt("");
    loadSide();
    sepsIfReady("paid");
  }
  // the order may be ready for separations now: they ask for themselves (lib/autoSeps.ts)
  const [sepN, setSepN] = useState(0);
  // On hold (lib/holds.ts): the pop-up from the status menu, and taking it off
  const [holdAsk, setHoldAsk] = useState(false);
  async function offHold() {
    if (!o) return;
    const r = await takeOffHold(o.id);
    if (!r.ok) return say(r.error);
    setO((p) => (p ? ({ ...p, flags: r.flags } as Order) : p));
    loadSide(); setSepN((x) => x + 1);
  }
  async function statusPicked(v: string) {
    if (!o) return;
    if (v === "hold") return setHoldAsk(true);
    // another status while it's on hold: off hold, then the status
    if (holdOf((o as { flags?: unknown }).flags)) await offHold();
    // Ready for Pickup / Ready for Delivery / Shipping: Ready, leaving that way
    if (v.startsWith("ready:")) {
      const dm = v.slice(6) as Order["delivery_method"];
      if (dm !== o.delivery_method) {
        const { error } = await sb.from("orders").update({ delivery_method: dm }).eq("id", o.id);
        if (error) return say(error.message);
        if (latest.current) latest.current = { ...latest.current, delivery_method: dm };
        setO((p) => (p ? { ...p, delivery_method: dm } : p));
      }
      if (statusKey(o) !== "ready") await setStatus("ready");
      return;
    }
    if (v !== statusKey(o)) await setStatus(v as StatusKey | "closed" | "canceled");
  }
  function sepsIfReady(why: string) {
    if (!o) return;
    void autoSepsNow(o.id, why).then((r) => { if (r.made) { say(`Separations requested for ${r.made} location${r.made === 1 ? "" : "s"}: they're in the Separation Center under Working.`); setSepN((x) => x + 1); } }, () => null);
  }
  async function delPayment(pid: string) {
    if (armed !== "pay" + pid) return arm("pay" + pid);
    await sb.from("payments").delete().eq("id", pid);
    loadSide();
  }

  // proofs
  const [uploading, setUploading] = useState(false);
  const [proofTitle, setProofTitle] = useState("");
  async function upload(files: FileList | null) {
    if (!o || !files?.length) return;
    setUploading(true);
    for (const f of Array.from(files)) {
      const path = `${o.id}/${uid()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
      const up = await sb.storage.from("proofs").upload(path, f, { contentType: f.type, upsert: false });
      if (up.error) { say("Upload failed: " + up.error.message); continue; }
      await sb.from("proofs").insert({ order_id: o.id, title: proofTitle || f.name.replace(/\.[^.]+$/, ""), file_path: path, file_type: f.type });
    }
    setProofTitle("");
    setUploading(false);
    loadSide();
  }
  async function delProof(p: Proof) {
    if (armed !== "proof" + p.id) return arm("proof" + p.id);
    await sb.storage.from("proofs").remove([p.file_path]);
    await sb.from("proofs").delete().eq("id", p.id);
    loadSide();
  }
  async function askProofs() {
    if (!o) return;
    const r = await requestProofApproval(o.id);
    say(!r.ok ? r.error || "Couldn't send" : r.emailed ? "Emailed the customer to review the proofs." : "Proofs are in their portal. Email is off, so send them the portal link.");
    loadSide();
  }

  // messages
  const [draftMsg, setDraftMsg] = useState("");
  async function postMessage() {
    if (!o || !draftMsg.trim()) return;
    const r = await staffMessage(o.id, draftMsg);
    if (!r.ok) return say(r.error || "Couldn't send");
    setDraftMsg("");
    loadSide();
  }

  // saved as you type (Oct 23, Nick: "the production notes aren't saving… I've tried to delete this like 3 times"): the
  // save was built but never sent (a Supabase query only runs once it's awaited), so nothing typed here was kept
  const [noteState, setNoteState] = useState("");
  const notesPending = useRef<string | null>(null);
  const flushNotes = useCallback(async () => {
    const v = notesPending.current; if (v === null) return;
    notesPending.current = null;
    if (notesTimer.current) { clearTimeout(notesTimer.current); notesTimer.current = null; }
    setNoteState("Saving…");
    const { error } = await sb.from("order_internal").upsert({ order_id: id, production_notes: v });
    setNoteState(error ? "Couldn't save: " + error.message : "Saved");
  }, [sb, id]);
  function onProdNotes(v: string) {
    setProdNotes(v); notesPending.current = v; setNoteState("Not saved yet…");
    if (notesTimer.current) clearTimeout(notesTimer.current);
    notesTimer.current = setTimeout(() => { void flushNotes(); }, 700);
  }
  useEffect(() => () => { void flushNotes(); }, [flushNotes]);

  useEffect(() => {
    if (!o?.id || o.price_type !== "wholesale") { setGoodsSt(null); return; }
    sb.from("order_goods").select("status, updated_by").eq("order_id", o.id).maybeSingle().then(({ data }) => setGoodsSt((data as { status: string; updated_by: string | null } | null) || null), () => setGoodsSt(null));
  }, [o?.id, o?.price_type]); // eslint-disable-line react-hooks/exhaustive-deps

  if (missing) return <><BackLink href="/shop/orders" label="Orders" /><div className="empty">This order was deleted or doesn&apos;t exist.</div></>;
  if (!o || !calc) return <div className="empty">Loading…</div>;

  const st = ST[statusKey(o)] || ST.quote;
  const cust = customers.find((c) => c.id === o.customer_id);
  const portalLink = typeof window !== "undefined" ? customerLink("order", o.id) : "";
  const pendingProofs = proofs.filter((p) => p.status === "pending").length;
  const checks = checkOrder(o, calc, cust, proofs);
  // Printavo's setup adjustment shows as part of setup in Totals (Oct 21, Nick: order page cleanup); it stays its own fee
  const adjFee = o.fees.filter((f) => f.label === ADJUST).reduce((t, f) => t + (+f.amount || 0), 0);
  // where the job stands, for Order check (Oct 15, Nick: "we're on time, goods have been received, art looks good,
  // approved by customer… big bullet points")
  const status: StatusLine[] = (() => {
    const out: StatusLine[] = [];
    const day = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    const done = o.status === "completed";
    const isQuote = o.type === "quote";
    // on time
    if (isClosedQuote(o)) out.push({ tone: "wait", text: "Closed quote", sub: "The customer declined it" });
    else if (done) out.push({ tone: "ok", text: "Done", sub: o.completed_at ? `Completed ${fmtDate(o.completed_at.slice(0, 10))}` : undefined });
    else if (!o.due_date) out.push({ tone: "wait", text: "No in-hands date yet" });
    else {
      const n = Math.round((new Date(o.due_date + "T12:00:00").getTime() - new Date(new Date().toDateString()).getTime()) / 864e5);
      const ready = o.status === "ready";
      out.push(n < 0 && !ready ? { tone: "bad", text: `Late: due ${day(o.due_date)}`, sub: `${-n} day${n === -1 ? "" : "s"} past the in-hands date` }
        : { tone: "ok", text: ready ? "Ready on time" : "On time", sub: `In hands ${day(o.due_date)}${n === 0 ? " (today)" : n === 1 ? " (tomorrow)" : n > 1 ? ` (${n} days)` : ""}` });
    }
    // goods
    if (o.price_type === "wholesale") {
      const g = goodsSt?.status || "waiting", pv = goodsSt?.updated_by === "Printavo" ? " in Printavo" : "";
      out.push(g === "received" ? { tone: "ok", text: "Goods received" + pv } : g === "issue" ? { tone: "bad", text: "Problem with the goods" }
        : g === "partial" ? { tone: "wait", text: "Goods partly here" + pv } : g === "arrived" ? { tone: "wait", text: "Goods here, checking in" } : { tone: isQuote ? "info" : "wait", text: g === "on_way" ? "Goods on the way" : "Waiting on the customer's goods" });
    } else if (!isQuote) out.push(["blanks", "production", "fulfillment", "ready", "completed"].includes(o.status) ? { tone: "ok", text: "Garments ordered" } : { tone: "wait", text: "Garments not ordered yet" });
    // art
    const ap = proofs.filter((p) => p.status === "approved").length, ch = proofs.filter((p) => p.status === "changes").length;
    const mock = o.groups.length > 0 && o.groups.every((g) => g.mockupAt || g.mockupSkipped || (g.customerMockups || []).length || g.imprints.some((d) => d.supplied?.picture));
    // approved by staff another way (a call, an email: Request separations' "approved another way"), or a Printavo job past art
    const staffArt = events.find((e) => e.kind === "art_approved");
    // a 40,000 job run from Printavo past its art step: its art was approved there
    const pvPast = !!(o as { printavo_id?: string | null }).printavo_id && ["blanks", "production", "fulfillment", "ready", "completed"].includes(o.status);
    out.push(ch ? { tone: "bad", text: "Art changes asked for" } : ap ? { tone: "ok", text: "Art approved" } : staffArt ? { tone: "ok", text: "Art approved", sub: staffArt.detail || undefined } : pvPast ? { tone: "ok", text: "Art approved", sub: "In Printavo" } : pendingProofs ? { tone: "wait", text: "Proof waiting on the customer" }
      : mock ? { tone: isQuote ? "info" : "ok", text: "Mockup done", sub: isQuote ? undefined : "No proof sent" } : { tone: "wait", text: "No mockup yet" });
    // approval
    out.push(o.approved_at ? { tone: "ok", text: `Approved by ${o.approved_name || "the customer"}`, sub: fmtDate(o.approved_at.slice(0, 10)) }
      : !isQuote ? { tone: "ok", text: "Approved", sub: "Invoice" }
      : o.status === "quote_sent" ? { tone: "wait", text: "Waiting on the customer's approval" } : { tone: "info", text: "Quote not sent yet" });
    // paid
    if (seesMoney && calc.total > 0) out.push(calc.balance < -0.004 ? { tone: "info", text: `${money(-calc.balance)} credit`, sub: "Overpaid: the customer can use it or get it back (Receive a Payment)" } : calc.balance <= 0.004 ? { tone: "ok", text: "Paid in full" } : calc.paid > 0 ? { tone: "wait", text: `${money(calc.balance)} still due`, sub: `${money(calc.paid)} paid` } : { tone: isQuote ? "info" : "wait", text: `${money(calc.balance)} due`, sub: "Nothing paid yet" });
    return out;
  })();
  const tv = { first: firstName(cust?.name), number: o.number, job: o.nickname ? `"${o.nickname}"` : "your order", total: money(calc.total), balance: money(calc.balance),
    due: o.due_date ? fmtDateLong(o.due_date) : "", tracking: o.tracking || "", days: "", dueLine: "", dueText: "", balanceLine: calc.balance > 0.004 ? ` The balance is ${money(calc.balance)}.` : "" };
  const QUICK: TemplateKey[] = ["proof_ready", "ready_pickup", "shipped", "payment_reminder", "deposit_request", "quote_followup", "request_received", "thanks"];

  // where a quote with the customer stands (Nov 3, Nick): the version they have is the newest proof version sent; it's
  // opened once they opened it; declined is a closed quote
  const quoteLock = (() => {
    const sentV = proofs.filter((p) => p.version != null);
    const version = sentV.reduce((m, p) => Math.max(m, p.version || 0), 0) || (o.sent_at ? 1 : 0);
    const cur = sentV.filter((p) => (p.version || 0) === version);
    const openedAt = cur.map((p) => (p as { viewed_at?: string | null }).viewed_at || "").filter(Boolean).sort()[0] || "";
    const closed = !!(o as { declined_at?: string | null }).declined_at && o.type === "quote";
    const opened = o.status === "quote_sent" && !!openedAt;
    const locked = (closed && lockOverride !== "closed") || (opened && lockOverride !== "quick");
    const why = (o as { declined_reason?: string | null }).declined_reason || "";
    const bar = closed ? (
      <div className="ql-bar ql-closed"><span className="ql-ic" aria-hidden>⊘</span><span><b>Closed quote{/^closed by the shop$/i.test(why) ? "." : ": declined by the customer."}</b>{why && !/^closed by the shop$/i.test(why) ? ` “${why}”` : ""}{lockOverride === "closed" ? " Opened anyway: you can look and pull the art." : " It's grayed out; Open anyway to look at it."}</span>
        {lockOverride === "closed" && <button type="button" className="linkbtn" onClick={() => void reopenClosed()}>Make it a live quote again</button>}</div>
    ) : o.status === "quote_sent" ? (
      opened && lockOverride !== "quick"
        ? <div className="ql-bar ql-lock"><span className="ql-ic" aria-hidden>🔒</span><span><b>Opened by the customer {fmtStamp(openedAt)}. Version {version} is locked.</b> Make changes starts version {version + 1} and takes it back from them while you work.</span><button type="button" className="linkbtn" title="A change on the phone: it saves to the version they already have" onClick={() => setLockOverride("quick")}>Quick edit this version</button></div>
        : opened
          ? <div className="ql-bar ql-quick"><span className="ql-ic" aria-hidden>✎</span><span><b>Quick edit of version {version}</b>, the one the customer already opened: your changes save to it right away. Resend to customer when you&apos;re done if they should see it again.</span><button type="button" className="linkbtn" onClick={() => setLockOverride("")}>Lock it again</button></div>
          : <div className="ql-bar ql-sent"><span className="ql-ic" aria-hidden>➤</span><span>Sent to the customer{o.sent_at ? ` ${fmtStamp(o.sent_at)}` : ""}{version > 1 ? ` (version ${version})` : ""} · <b>not opened yet</b>, so you can still change it. Saving keeps the same version.</span></div>
    ) : null;
    return { version, opened, closed, locked, bar };
  })();

  // a customer's order request: just the question, never its invoice (Nov 2, Nick: "you shouldn't be able to get into that
  // invoice"); the Job Center's "Open the order" for a form request comes with ?stay=1
  if (rqAsk) return <RequestAsk order={o} customer={cust?.company || cust?.name || ""} closeLabel="Go back" onClose={() => (window.history.length > 1 ? router.back() : router.push("/shop/jobs"))} />;
  return (
    <div className="ord">
      {/* back to where you came from (Oct 23, Nick: "it's just supposed to go from wherever you were last… I was in the
          order screen, so it should go back to the order screen"): the page before this one in the tab's trail, the email
          (in Email, not Conversations) only when that's where you were or the order was opened on its own */}
      {/* the back arrow beside the title (Oct 29, Nick: option A), saving first when it goes back to where you came from */}
      {backTo
        ? <BackLink href={backTo.url} label={/^\/shop\/(inbox|conversations)/.test(backTo.path) ? "the email" : backTo.label} saves go={async () => { if (timer.current) await save(); router.push(backTo.url); }} />
        : fromEmail
        ? <BackLink href={`/shop/inbox?open=${fromEmail}`} label="the email" saves go={async () => { if (timer.current) await save(); router.push(`/shop/inbox?open=${fromEmail}`); }} />
        : <BackLink href="/shop/orders" label="Orders" />}
      {/* a draft (Oct 24, Nick: "only assign a number… once it's either saved, sent… if they click not, then it exits,
          nothing happens to it"): every change is kept as you go, but it's not an order until it's saved or sent */}
      {o.draft && (
        <div className="draft-bar" role="status">
          <span><b>Draft.</b> Your changes are kept as you go, but this isn&apos;t an order yet: no number, not in any list.</span>
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={() => void discardDraft()}>Discard</button>
          <button type="button" className="btn primary" onClick={() => void commitDraft()}>Save</button>
        </div>
      )}
      {(o as Order & { simple_order?: { reorder?: unknown } | null }).simple_order?.reorder && o.status === "request" && (() => {
        // a customer's reorder of an old-system job (the portal's simple reorder form): their sizes, art and words are in,
        // the rest is the Create reorder tool on the old job, filling in this order
        const re = (o as Order & { simple_order: { reorder: { archived_id?: string; order_id?: string; own?: boolean; visual: string; art?: string; changes?: string; off?: string[] } } }).simple_order.reorder;
        const pcs = orderGroups(o).reduce((a, g) => a + g.lines.reduce((b, l) => b + Object.values(l.sizes || {}).reduce((c, v) => c + (+v || 0), 0), 0), 0);
        return (
          <div className="draft-bar" role="status">
            <span><b>Customer reorder of {re.own ? "" : "old job "}#{re.visual}.</b> They sent {pcs ? `${pcs} pcs in sizes` : "their sizes in a file"}, {re.art === "new" ? "new art" : "the same art"}{re.off?.length ? `, left off ${re.off.length}` : ""}{re.changes ? `, and changes: “${re.changes.slice(0, 120)}”` : ""}. Price it and send it back for their OK.</span>
            <span className="spacer" />
            {/* their order in the new system came over whole (art, prints, mockups): it's priced here like any order */}
            {re.archived_id && <button type="button" className="btn primary" onClick={() => setPvReorder(true)}>Make the reorder</button>}
          </div>
        );
      })()}
      {ownReorder && <ReorderPick orderId={o.id} onClose={() => setOwnReorder(false)} />}
      {pvReorder && (() => {
        const re = (o as Order & { simple_order: { reorder: { archived_id?: string; visual: string } } }).simple_order.reorder;
        if (!re.archived_id) return null;
        const lines = orderGroups(o).flatMap((g) => g.lines.map((l) => ({ style: l.style, color: l.color, sizes: Object.fromEntries(Object.entries(l.sizes || {}).filter(([, v]) => +v! > 0).map(([z, v]) => [z, +v!])) })));
        return <ReorderPick archivedId={re.archived_id} into={o.id} given={lines.some((l) => Object.keys(l.sizes).length) ? { source: "the customer's reorder", lines } : undefined} onClose={() => setPvReorder(false)} />;
      })()}
      {digitize != null && o && <DigitizerTool orderId={o.id} imprintId={digitize || undefined} onClose={() => setDigitize(null)} />}
      {(o as Order & { cancel_requested_at?: string | null }).cancel_requested_at && (
        <div className="draft-bar" role="alert">
          <span><b>The customer asked to cancel</b> ({(o as Order & { cancel_reason?: string }).cancel_reason || "no reason given"}) on {new Date(String((o as Order & { cancel_requested_at?: string | null }).cancel_requested_at)).toLocaleDateString()}. Their note is in Messages; reply there and change the status if you cancel it.</span>
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={() => setTab("msg")}>Open Messages</button>
        </div>
      )}
      {recover && (
        <div className="draft-bar" role="alert">
          <span><b>Unsaved changes found.</b> Changes from {new Date(recover.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} didn&apos;t reach the server (the connection may have dropped). Bring them back?</span>
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={() => { dropUnsaved(o.id); setRecover(null); }}>Throw them away</button>
          <button type="button" className="btn primary" onClick={() => { const r = recover; setRecover(null); patch((d) => { Object.assign(d, { ...r.o, id: d.id, number: d.number, draft: d.draft, status: d.status, type: d.type }); }); }}>Bring them back</button>
        </div>
      )}
      {leaveTo && (
        <div className="dla-bg" role="dialog" aria-modal="true" aria-label="Save this draft?" onClick={() => setLeaveTo(null)}>
          <div className="dla" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <h3>Save this draft?</h3>
            <p className="dla-sub">It isn&apos;t an order yet. Save it to give it a number and put it in your lists, or discard it and nothing is kept.</p>
            <div className="dla-acts">
              <button type="button" className="btn ghost" onClick={() => setLeaveTo(null)}>Keep editing</button>
              <button type="button" className="btn ghost danger" onClick={async () => { const to = leaveTo; setLeaveTo(null); await discardDraft(to); }}>Discard</button>
              <button type="button" className="btn primary" autoFocus onClick={async () => { const to = leaveTo; setLeaveTo(null); if (await commitDraft()) router.push(to); }}>Save</button>
            </div>
          </div>
        </div>
      )}
      <div className="ed-head" style={{ marginTop: 8 }}>
        <div className="ed-title">
          <h1>{/* the number first, so it shows when a long name is cut off (Oct 31, Nick) */}{!o.draft && <span className="ot-no ot-no1">#{o.number}</span>}{o.nickname || "Untitled Job"}{o.draft ? <span className="ot-no ot-draft"> – Draft, not saved</span> : null}{o.rush && <span className="rush">RUSH</span>}{o.priority && <span className="rush prio" title={o.priority_note || "High priority: an extra set of eyes on this job"}>PRIORITY</span>}{o.firm && <span className="rush firm">FIRM{o.due_date ? ` ${new Date(o.due_date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" })}` : ""}{o.due_time != null ? ` ${((Math.floor(o.due_time / 60) + 11) % 12) + 1}:${String(o.due_time % 60).padStart(2, "0")}${o.due_time >= 720 ? "p" : "a"}` : ""}</span>}</h1>
        </div>
        <div className={"ed-actions" + (actsOpen ? " open" : "")}>
          {/* the order's top buttons (Oct 21, Nick): status first, then Ask AI, then Documents and Production menus, More */}
          {/* a 40,000 job sent to Printavo: its status is Printavo's and is changed there (Oct 15, Nick: "just have it mirror back") */}
          {/* QuickBooks, beside the status (Oct 24, Nick: "grayed out… it's a quote… not available yet to sync. Once it goes
              to invoice and it's ready to be synced but not synced yet, yellow. Once it's synced, green. If it has an issue,
              red") */}
          {(() => {
            const inv = o.type === "invoice";
            const changed = !!qbSt?.synced && !qbSt.voided && !!qbSt.pending;
            const k = qbSt?.issue ? "bad" : qbSt?.voided ? "void" : changed ? "wait" : qbSt?.synced ? "ok" : inv ? "wait" : "off";
            const tip = k === "bad" ? `Didn't sync to QuickBooks: ${qbSt!.issue}` : k === "void" ? `Voided in QuickBooks${qbSt!.docNumber ? ` (invoice ${qbSt!.docNumber})` : ""}` : k === "ok" ? `Synced to QuickBooks${qbSt!.docNumber ? ` (invoice ${qbSt!.docNumber}${qbSt!.source === "test" ? ", a test" : ""})` : ""}` : k === "wait" ? (changed ? `Changed since it went to QuickBooks${qbSt!.docNumber ? ` (invoice ${qbSt!.docNumber})` : ""}: waiting to sync` : "Not synced to QuickBooks yet") : "A quote: quotes don't sync to QuickBooks";
            // just the QB mark, in its color (Oct 24, Nick: "remove the check mark… just use the QB logo and the color
            // coordination… when you hover over it, it should say the status")
            // right-click: Sync now, this order only (Oct 24, Nick: "right click the QB thing at the top… sync now… it'll force
            // it to sync that invoice")
            return <span className="qb-wrap">
              <span className={"qb-tick qb-" + k + (qbBusy ? " busy" : "")} title={`${tip}.${qbNote ? ` Last Sync now: ${qbNote}` : ""} Right-click to sync now.`} aria-label={tip} role="img" onContextMenu={(e) => { e.preventDefault(); setQbMenu(true); }}><QbMark /></span>
              {qbMenu && <span className="qb-menu" role="menu" onMouseLeave={() => setQbMenu(false)}>
                <button type="button" role="menuitem" disabled={qbBusy || !inv} onClick={() => void qbSync()}>{qbBusy ? "Syncing…" : inv ? "Sync now" : "Quotes don't sync"}</button>
                <a role="menuitem" href="/shop/settings/quickbooks">QuickBooks settings</a>
              </span>}
            </span>;
          })()}
          <select className={"status-select" + (holdOf((o as { flags?: unknown }).flags) ? " ohs-held" : "")} style={{ ["--sc" as string]: holdOf((o as { flags?: unknown }).flags) ? "var(--warn)" : st.c }} aria-label="Status" value={holdOf((o as { flags?: unknown }).flags) ? "hold" : statusKey(o) === "ready" && ["pickup", "deliver", "ship"].includes(o.delivery_method || "") ? `ready:${o.delivery_method}` : statusKey(o)} onChange={(e) => void statusPicked(e.target.value)}>
            {/* a hold is for an order (Nov 3, Nick: "once it goes to invoice, it should say on hold"); a quote isn't held */}
            {(o.type === "invoice" || !!holdOf((o as { flags?: unknown }).flags)) && <optgroup label="Hold"><option value="hold">{holdOf((o as { flags?: unknown }).flags) ? `On hold · ${holdOf((o as { flags?: unknown }).flags)!.reason}` : "On hold…"}</option></optgroup>}
            <optgroup label="Quote">{[...STATUSES.filter((s) => s.type === "quote").flatMap((s) => (s.k === "quote_sent" ? [s, REVISION] : [s])), CLOSED_QUOTE].map((s) => <option key={s.k} value={s.k}>{s.label}</option>)}</optgroup>
            <optgroup label="Invoice">{[...STATUSES.filter((s) => s.type === "invoice"), CANCELED].flatMap((s) => {
              // Ready's sub statuses, each its own pick (Nick, Nov 19 2026: "4 statuses: Ready, the sub status of ready
              // pickup, ready for delivery, shipping… when a job is TBD it just becomes ready"): picking one sets how it leaves
              if (s.k === "ready") return [...(["pickup", "deliver", "ship"] as const).map((dm) => <option key={"ready:" + dm} value={"ready:" + dm}>{statusText("ready", dm)}</option>),
                ...(!["pickup", "deliver", "ship"].includes(o.delivery_method || "") ? [<option key="ready" value="ready">Ready</option>] : [])];
              const lock = s.k === "production" && booked === false && statusKey(o) !== "production"; return [<option key={s.k} value={s.k} disabled={lock} title={lock ? "Book it on the schedule: booking a job puts it In Production" : undefined}>{statusText(s.k, o.delivery_method)}</option>]; })}</optgroup>
          </select>
          {mixO[o.id] && <span className="mxs-h"><MixStrip parts={mixO[o.id]} /></span>}
          <IssueTag issues={issO[o.id]} />
          {/* phone only: Documents, Production, Ask AI and More behind one button (the next step stays showing under it) */}
          <button type="button" className="btn ed-acts-tog" aria-expanded={actsOpen} onClick={() => setActsOpen((v) => !v)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>
            {actsOpen ? "Close" : "Actions"}
          </button>
          <span className="ed-br" aria-hidden />
          {/* the next steps (Nov 1, Nick): Send to Printavo first, then Send to customer; no Convert to invoice ("that's
              redundant… like in Printavo, all you do is drop down and change the status": the status menu above does it,
              any invoice status makes it an invoice); then the menus: Documents, Production, Ask AI, More. On a phone the
              next steps are full-width buttons and the menus sit two by two under them */}
          <span className="ed-main">
          {/* no Send to Printavo any more (Nov 9, Nick: "we're not using Printavo anymore… we don't wanna send things that way") */}
          {/* a held press spot shows as a small tag; it's made in Production ▾ → Production holder (components/tools/ProductionHolder.tsx) */}
          {!o.draft && ["quote", "quote_sent", "art"].includes(o.status) && o.type === "quote" && <ProductionHolder chip order={{ id: o.id, number: o.number, nickname: o.nickname || null, due_date: o.due_date || null, groups: o.groups, customer_id: o.customer_id }} customer={cust ? custLabel(cust) : ""} />}
          {/* Send to customer: the proof, the quote, the sew-outs, one email (components/tools/SendProofTool.tsx) */}
          {quoteLock.closed && !lockOverride ? <button type="button" className="btn" onClick={() => setClosedAsk(true)}>Open anyway</button>
            : o.status === "quote_sent" && quoteLock.locked ? <button type="button" className="btn primary" onClick={() => void makeChanges()}>Make changes</button>
            : (o.status === "quote" || o.status === "quote_sent") && <SendProofTool target={{ kind: "order", orderId: o.id }} label={o.sent_at ? "Resend to customer" : "Send to customer"} before={beforeSend} onDone={(m) => { setLockOverride(""); void afterSend(m); }} />}
          {/* an invoice with something owed: Send a bill, the same pop-up as Send to customer with the bill ticked (pay in full,
              a deposit or the final bill; from your email, as a reply; Nick, Nov 19 2026) */}
          {seesMoney && o.type === "invoice" && !o.draft && o.customer_id && calc.balance > 0.004 && <SendProofTool target={{ kind: "order", orderId: o.id }} label="Send a bill" primary={false} bill before={beforeSend} onDone={(m) => { void afterSend(m); loadSide(); }} />}
          {/* the customer's portal link to this order, one tap (Nov 18, Nick) */}
          {!o.draft && o.customer_id && <CopyCustomerLink kind="order" id={o.id} />}
          {/* an old Printavo job made editable here: Printavo's copy (its files, messages, history) one tap away */}
          {(o as { printavo_id?: string | null }).printavo_id && o.number < 40000 && <PrintavoCopyLink orderId={o.id} />}
          </span>
          <span className="ed-menus">
          <details className="ot-more" onBlur={closeSoon}>
            <summary className="btn">Documents ▾</summary>
            <div className="ot-menu">
              <a href={`/print/${o.id}`} target="_blank" rel="noreferrer"><MenuItem icon="invoice" tone="blue" title={o.type === "quote" ? "Quote PDF" : "Invoice PDF"} sub="Prices, totals and balance" /></a>
              <a href={`/print/${o.id}?proof=1`} target="_blank" rel="noreferrer" title="The art proof for the customer to approve: every mockup big, each print up close with its size and inks"><MenuItem icon="proof" tone="salmon" title="Proof PDF" sub="Mockups for the customer to approve" /></a>
              <a href={`/print/${o.id}?work=1`} target="_blank" rel="noreferrer"><MenuItem icon="clipboard" tone="orange" title="Work order" sub="What the press crew runs from" /></a>
              {/* promotional products are bought from a vendor: a PO with pictures and quantities, no prices (Nick, Nov 23 2026) */}
              {o.product_kind === "promo" && <a href={`/print/${o.id}/po`} target="_blank" rel="noreferrer"><MenuItem icon="invoice" tone="green" title="Purchase order" sub="To the vendor: items, pictures, ship to us" /></a>}
            </div>
          </details>
          {shipAsk && <ShipCheck number={String(o.number)} onClose={() => setShipAsk(false)} onReady={() => { setShipAsk(false); window.location.href = `/shop/outbound?scan=${o.number}`; }} />}
          <details className="ot-more" onBlur={closeSoon}>
            <summary className="btn">Production ▾</summary>
            <div className="ot-menu">
              {prodRole && <Link href={`/shop/orders/${o.id}/production`} title="The mockup as production prints it: confirm the real size, placement, inks and screens, and see what we did last time"><MenuItem icon="press" tone="violet" title="Production mockup" sub="Confirm size, placement and inks" /></Link>}
              <a href={`/print/${o.id}?work=1`} target="_blank" rel="noreferrer"><MenuItem icon="clipboard" tone="orange" title="Work order" sub="What the press crew runs from" /></a>
              <a href={`/print/${o.id}/labels`} target="_blank" rel="noreferrer"><MenuItem icon="label" tone="green" title="Box labels" sub="Print the labels for the boxes" /></a>
              <a href={`/j/${o.number}`} target="_blank" rel="noreferrer" title="The job's phone menu (what scanning the QR code opens)"><MenuItem icon="phone" tone="blue" title="Phone menu" sub="What scanning the QR code opens" /></a>
              {/* printed by part, after the fact, and Ship (Nick, Nov 19 2026: "mark printed for each… then it'll just say screen
                  printed"; lib/partsPrinted.ts, components/ShipCheck.tsx) */}
              {!o.draft && o.type === "invoice" && ["approved", "production", "fulfillment"].includes(o.status) && kindsOf(orderGroups(o)).map((k) => (
                <button key={"mp" + k} type="button" onMouseDown={(e) => e.preventDefault()} onClick={async (e) => { (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open"); await save(); const r = await markPrinted([o.id], k); if (!r.ok) return say(r.error); say(r.done ? `${MIX_WORD[k]} marked printed${r.moved ? "; everything's printed, so the order moved on to Ready" : ""}.` : `${MIX_WORD[k]} was already printed.`); const { data } = await sb.from("orders").select("status").eq("id", o.id).maybeSingle(); if (data) setO((p) => (p ? { ...p, status: data.status } : p)); loadSide(); }}>
                  <MenuItem icon="press" tone="green" title={`Mark ${MIX_WORD[k].toLowerCase()} printed`} sub="Printed already: off its schedule" /></button>))}
              {!o.draft && o.type === "invoice" && ["approved", "production", "fulfillment", "ready"].includes(o.status) && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={async (e) => { (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open"); await save(); setShipAsk(true); }}>
                <MenuItem icon="label" tone="orange" title="Ship…" sub="Asks first if a part isn't printed" /></button>}
              {/* a pre-production sample run inside this order (Nov 11, Nick; lib/samples.ts) */}
              {/* a Sample order: start the real order from it, linked both ways (the sample's credited charges come off it) */}
              {!o.draft && o.order_type === "sample" && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={async (e) => { (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open"); await save(); const r = await fetch("/api/orders/from-sample", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: o.id, group: "all" }) }).then((x) => x.json()).catch(() => ({ error: "Couldn't reach the server." })); if (r.id) router.push(`/shop/orders/${r.id}`); else if (r.error) setFlash(r.error); }}><MenuItem icon="invoice" tone="green" title="Make the order" sub="The real order from this sample, linked to it" /></button>}
              {!o.draft && o.order_type !== "sample" && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open"); const ex = o.groups.find((g) => g.sample?.kind === "pre"); setSampleTool(ex ? { kind: "pre", groupId: ex.id } : { kind: "pre" }); }}><MenuItem icon="shirt" tone="violet" title={o.groups.some((g) => g.sample?.kind === "pre") ? "Sample run" : "Add a sample run"} sub="Pre-production samples, their charges" /></button>}
              {/* save press time for a quote before its art is in (Nov 10, Nick: "under production… say production holder") */}
              {!o.draft && ["quote", "quote_sent", "art"].includes(o.status) && o.type === "quote" && <ProductionHolder order={{ id: o.id, number: o.number, nickname: o.nickname || null, due_date: o.due_date || null, groups: o.groups, customer_id: o.customer_id }} customer={cust ? custLabel(cust) : ""} />}
            </div>
          </details>
          <OrderHelper orderId={o.id} snapshot={helperSnapshot} apply={applyHelper} undo={undoHelper} onChat={async () => { await save(); openOrderCheck(o.id); }}
            onDigitize={orderGroups(o).some((g) => g.imprints.some((d) => d.method === "embroidery" && d.design_id)) ? async () => { await save(); setDigitize(""); } : undefined} />
          <details className="ot-more" onBlur={closeSoon}>
            <summary className="btn">More ▾</summary>
            <div className="ot-menu">
              {/* what the order sells (Nov 4, Nick): apparel, or an outsourced kind with simple item lines (lib/simpleOrders.ts) */}
              <div className="ot-kind">
                <button type="button" aria-haspopup="menu" aria-expanded={kindOpen} onClick={() => setKindOpen(!kindOpen)}><MenuItem icon="grid" tone="violet" title="Order type" sub={kindLabel(o.product_kind)} /></button>
                {kindOpen && <div className="ot-kind-sub" role="menu" aria-label="Order type">
                  {KINDS.map((k) => <button key={k.k} type="button" role="menuitemradio" aria-checked={(o.product_kind || "apparel") === k.k} className={(o.product_kind || "apparel") === k.k ? "on" : ""} onClick={() => setKind(k.k)}><MenuItem icon={k.k === "apparel" ? "shirt" : k.k === "paper" || k.k === "general" ? "invoice" : k.k === "promo" ? "label" : "proof"} tone={(o.product_kind || "apparel") === k.k ? "blue" : "gray"} title={k.label} sub={k.sub} /></button>)}
                </div>}
              </div>
              <button type="button" onClick={async () => { await save(); setOwnReorder(true); }}><MenuItem icon="copy" tone="gray" title="Reorder" sub="Same sizes, new sizes from a file, or type them" /></button>
              {o.submitted_at
                ? <button type="button" onClick={del}><MenuItem icon="refresh" title="Reset to the customer's request" sub="Back to Portal requests as they sent it (a customer's order is never deleted)" /></button>
                : <button type="button" className="danger" onClick={del}><MenuItem icon="trash" tone="danger" title="Delete order" sub="Asks first, with what goes with it" /></button>}
            </div>
          </details>
          </span>
          {/* only while saving or when a save failed (Oct 21, Nick: "I really don't like that invoice saved created button") */}
          {(/…/.test(saveState) || /failed/i.test(saveState)) && <span className={"save-state" + (/failed/i.test(saveState) ? " bad" : "")} title={saveState}>{/failed/i.test(saveState) ? "Not saved" : saveState}</span>}
        </div>
      </div>
      {flash && <div className="banner" role="status" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{flash}</div>}
      {movedMsg && <div className="banner moved-msg" role="status" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
        <span>{movedMsg}</span>
        <button type="button" className="btn sm" onClick={() => { undoHelper(); setMovedMsg(""); }}>Undo</button>
        <button type="button" className="btn sm ghost" aria-label="Close" onClick={() => setMovedMsg("")}>✕</button>
      </div>}
      {/* the draft art note lives in Art & production now (Nov 1, Nick: "annoying that it's just always there"): DraftArtKeep */}
      {delAsk && (
        <div className="dla-bg" role="dialog" aria-modal="true" aria-label={delAsk.req ? "Reset order" : "Delete order"} onClick={() => !delAsk.busy && setDelAsk(null)} onKeyDown={(e) => { if (e.key === "Escape" && !delAsk.busy) setDelAsk(null); }}>
          <div className="dla" onClick={(e) => e.stopPropagation()}>
            <h3>{delAsk.req ? `Reset #${o.number} to the customer\u2019s request?` : `Delete order #${o.number}?`}</h3>
            {delAsk.loading ? <p className="faint">Looking at the order&apos;s art…</p> : delAsk.error && !delAsk.logos.length && !delAsk.mockups.length ? <p className="err">{delAsk.error}</p> : (
              <>
                {/* what deleting it does to its art, said plainly (Nov 2, Nick: "if you're copying an order and you go to delete
                    it, you don't even need to ask… unless it's unique… if… it's originally made [here]… would you like me to
                    save it"): art another order also has stays, said in one line; art made only here is asked, Keep or Delete */}
                {(() => {
                  const shared = [...delAsk.logos.filter((l) => l.elsewhere), ...delAsk.mockups.filter((m) => m.copyOf)];
                  const own = [...delAsk.logos.filter((l) => !l.elsewhere).map((a) => ({ a, kind: "Logo" })), ...delAsk.mockups.filter((m) => !m.copyOf).map((a) => ({ a, kind: "Mockup" }))];
                  const others = [...new Set(shared.map((x) => x.also || x.copyOf).filter(Boolean))].join(", ") || "another order";
                  const who = cust?.company || cust?.name || "the customer";
                  if (!own.length) return <div className="odl-ok"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M8 12l3 3 5-6" /></svg>
                    <span>{shared.length ? <>All its art is also on {others}. Nothing will be lost; {others} keeps everything.</> : "It has no art of its own. Nothing else is changed."}</span></div>;
                  return (
                    <>
                      <p className="dla-sub">{shared.length ? <>Some of its art is also on {others} and stays there. This was made on this order:</> : <>This art was made on this order. Keep it in {who}&apos;s art library, or delete it with the order?</>}</p>
                      <div className="odl-list">
                        {own.map(({ a, kind }) => {
                          const del = delAsk.pick.has(a.id);
                          return (
                            <div key={a.id} className="odl-it">
                              <span className="odl-th">{a.url ? <img src={a.url} alt="" /> : null}</span>
                              <span className="odl-t"><b>{kind}: {a.label}</b><small>only on this order</small></span>
                              <span className="odl-seg" role="radiogroup" aria-label={`${a.label}: keep or delete`}>
                                {(["keep", "delete"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={(k === "delete") === del} className={(k === "delete") === del ? "on" + (k === "delete" ? " del" : "") : ""} disabled={delAsk.busy}
                                  onClick={() => setDelAsk((d) => { if (!d) return d; const p = new Set(d.pick); if (k === "delete") p.add(a.id); else p.delete(a.id); return { ...d, pick: p }; })}>{k === "keep" ? "Keep" : "Delete"}</button>)}
                              </span>
                            </div>
                          );
                        })}
                        {shared.filter((x) => delAsk.logos.includes(x)).map((a) => (
                          <div key={a.id} className="odl-it odl-shared">
                            <span className="odl-th">{a.url ? <img src={a.url} alt="" /> : null}</span>
                            <span className="odl-t"><b>Logo: {a.label}</b><small>also on {a.also || "another order"}: stays either way</small></span>
                            <span className="odl-stays">Stays</span>
                          </div>
                        ))}
                      </div>
                      <p className="odl-note">Deleted art is archived: it can be put back.</p>
                    </>
                  );
                })()}
                {delAsk.qb?.synced && (
                  <div className="dla-qb">
                    <b><QbMark /> This order is already in QuickBooks{delAsk.qb.docNumber ? ` (invoice ${delAsk.qb.docNumber})` : ""}.</b>
                    {delAsk.qb.voided ? <span className="faint">It&apos;s already voided there.</span>
                      : delAsk.qb.source === "created" || delAsk.qb.source === "test" ? (
                        <label><input type="checkbox" checked={!!delAsk.qbVoid} disabled={delAsk.busy} onChange={(e) => setDelAsk((d) => (d ? { ...d, qbVoid: e.target.checked } : d))} /> Void it in QuickBooks</label>
                      ) : <span className="faint">Printavo made that invoice, so void it in QuickBooks yourself.</span>}
                    <small className="faint">Voided invoices stay in QuickBooks at $0. Number #{o.number} is never used again.</small>
                  </div>
                )}
                {delAsk.req && <p className="dla-sub">The customer sent this order in, so it can&apos;t be deleted. Reset puts it back in <b>Portal requests</b> as they sent it, with the same number. What was made from it is cleared; the art below is kept unless you choose Delete.</p>}
                {delAsk.cu && !delAsk.req && (
                  <label className="dla-cu">
                    <input type="checkbox" checked={!!delAsk.cuBack} disabled={delAsk.busy} onChange={(e) => setDelAsk((d) => (d ? { ...d, cuBack: e.target.checked } : d))} />
                    <span>Put the ClickUp job <b data-notranslate>{delAsk.cu.name}</b> back on the New list <small className="faint">({delAsk.cu.team}; In Printavo is unticked in ClickUp)</small></span>
                  </label>
                )}
                {delAsk.error && <p className="err">{delAsk.error}</p>}
              </>
            )}
            <div className="dla-acts">
              {delAsk.gone ? <button type="button" className="btn primary" onClick={() => { setDelAsk(null); leave(); }}>OK</button> : <>
              <button type="button" className="btn ghost" disabled={delAsk.busy} onClick={() => setDelAsk(null)}>Cancel</button>
              {<button type="button" className="btn danger" disabled={delAsk.loading || delAsk.busy} onClick={confirmDel}>{delAsk.req ? (delAsk.busy ? "Resetting…" : "Reset to their request") : delAsk.busy ? "Deleting…" : "Delete order"}</button>}</>}
            </div>
          </div>
        </div>
      )}
      {o.status === "request" && !((o as Order & { simple_order?: { reorder?: unknown } | null }).simple_order != null && !(o as Order & { simple_order?: { reorder?: unknown } | null }).simple_order?.reorder) && (
        <div className="callout req-callout">
          <h2>Order request from the customer{o.submitted_at ? ` · sent ${new Date(o.submitted_at).toLocaleDateString()}` : " · still being built by the customer"}</h2>
          <div className="muted">They built this in their portal without prices. Prices below are <b>suggested from your pricing matrix</b>, with blank costs filled in from the garment catalog. Adjust anything, answer their questions in Messages, then finalize. They&apos;ll get it back as a quote for their final approval.</div>
          {/* a wholesale customer's order sent in at their prices: accept it, with a note to their Messages (Oct 24, Nick) */}
          {accepting != null ? (
            <div className="req-accept">
              <label className="mk-f"><span>Message to them (goes to their Messages)</span><textarea rows={2} value={accepting} onChange={(e) => setAccepting(e.target.value)} /></label>
              <div className="faint" style={{ fontSize: 12.5 }}>{acceptMode === "as_is" ? "Their mockup is the approved art: no proof. It becomes an invoice at Approved, ready to book on the schedule." : "You'll go to their mockup to change it. Then send the proof from the order with a note on what you changed; it waits on their OK."}</div>
              <div className="row"><button type="button" className="btn primary" disabled={acceptBusy} onClick={accept}>{acceptBusy ? "Accepting…" : acceptMode === "as_is" ? "Accept as is & send message" : "Accept & change the art"}</button><button type="button" className="btn ghost" onClick={() => setAccepting(null)}>Cancel</button></div>
            </div>
          ) : (
            <div className="row">
              {o.submitted_at && o.price_type === "wholesale" && <>
                <button type="button" className="btn primary" onClick={() => { setAcceptMode("as_is"); setAccepting("Thanks for the order! We've got it and we're good to go. We'll keep you posted here as it moves along."); }}>Accept as is</button>
                <button type="button" className="btn" onClick={() => { setAcceptMode("changes"); setAccepting("Thanks for the order! We're making a small change to the art and will send you a proof to approve."); }}>Accept with changes</button>
              </>}
              {/* the one Send (proof + quote + sew-outs together), not a quote-only send (Nov 10, Nick: #40470 / #40473's quotes went
                  out without their mockups, so the Job Center had them under Ready and Sent at once) */}
              <SendProofTool target={{ kind: "order", orderId: o.id }} label="Finalize & send for approval" primary={!(o.submitted_at && o.price_type === "wholesale")} disabled={!o.submitted_at} before={beforeSend} onDone={afterSend} />
              <button type="button" className="btn ghost" onClick={() => setTab("msg")}>Their questions</button>
            </div>
          )}
        </div>
      )}

      {(reprintAsk || isReorder(o) || o.groups.some((g) => g.fromGroup)) && o.price_type === "wholesale" && ["request", "quote", "quote_sent"].includes(o.status) && (() => {
        // a duplicate / reorder of a wholesale order still at new screens: offer the reprint fee (kept on its reorders);
        // asked until it's answered (Oct 20, Nick: "you didn't ask me to change the screen price to $15")
        // a group on a program screen price pays it new or remake: nothing to ask
        const ims = o.groups.filter((g) => !g.reprintAsked && g.screenFee == null).flatMap((g) => g.imprints.filter((im) => im.method === "screen" && !(im.remake ?? g.remake)));
        const wl = settings.wholesale;
        if (!ims.length || wl.remakeFee == null || wl.remakeFee >= wl.screenFee) return null;
        const n = [...new Map(ims.map((im) => [`${im.design_id || ""}|${im.location}|${im.colors}`, im])).values()].reduce((a, im) => a + Math.max(1, +im.colors || 1), 0);
        return (
          <div className="eo-fee">
            <span>This copy is priced as <b>new screens</b> ({n} screen{n === 1 ? "" : "s"} at {money(wl.screenFee)}). It&apos;s a reorder: charge the <b>reprint fee, {money(wl.remakeFee)} a screen</b>? It stays that way on this design&apos;s reorders.</span>
            <button type="button" className="btn sm primary" onClick={() => { patch((d) => { for (const g of d.groups) for (const im of g.imprints) if (im.method === "screen") im.remake = true; }); setReprintAsk(false); }}>Yes, reprint fee {money(wl.remakeFee)}</button>
            <button type="button" className="btn sm ghost" onClick={() => { patch((d) => { for (const g of d.groups) g.reprintAsked = true; }); setReprintAsk(false); }}>No, keep {money(wl.screenFee)}</button>
          </div>
        );
      })()}
      {/* moving off Printavo: a 40,000-series order waits until its customer has been moved (checklist done) */}
      {cust && o.number >= 40000 && needsMove(cust as unknown as Record<string, unknown>) && <NotMovedBanner customerId={cust.id} name={custLabel(cust)} what="this order"
        onMoved={async () => { const { data } = await sb.from("customers").select("*").eq("id", cust.id).maybeSingle(); if (data) setCustomers((cs) => cs.map((x) => (x.id === cust.id ? (data as Customer) : x))); }} />}
      {/* the summary bar across the top was taken off (Oct 29, Nick: "just unneeded information") */}
      {/* the customer, a short strip under the job name (Oct 29, Nick: "the customer panel should be right underneath the job
          name… short and squatty… c") */}
      <section className={"panel cu-strip" + (cuOpen ? " open" : "")}>
              {/* the customer, quiet (Oct 29, Nick: "I don't need all of this info all the time… the customer name twice…
                  we don't need what they owe on other orders… terms… tax… we're never going to change… little symbols… address,
                  email, notes as a dropdown… pricing at the bottom… it's going to drop down to do program pricing") */}
              <div className="panel-b cu-b">
                {newCust ? (
                  <div className="stack" style={{ gap: 8 }}>
                    <div className="grid g2">
                      <div className="field"><label htmlFor="nc-co">Company</label><input id="nc-co" type="text" autoFocus value={newCust.company} onChange={(e) => setNewCust({ ...newCust, company: e.target.value })} /></div>
                      <div className="field"><label htmlFor="nc-nm">Contact name</label><input id="nc-nm" type="text" value={newCust.name} onChange={(e) => setNewCust({ ...newCust, name: e.target.value })} /></div>
                      <div className="field"><label htmlFor="nc-em">Email</label><input id="nc-em" type="email" value={newCust.email} onChange={(e) => setNewCust({ ...newCust, email: e.target.value })} /></div>
                      <div className="field"><label htmlFor="nc-ph">Phone</label><input id="nc-ph" type="tel" value={newCust.phone} onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })} /></div>
                      <div className="field"><label htmlFor="nc-pt">Customer type</label><select id="nc-pt" value={newCust.price_type} onChange={(e) => setNewCust({ ...newCust, price_type: e.target.value as PriceType })}><option value="retail">Retail (we supply garments)</option><option value="wholesale">Wholesale (they supply garments)</option></select></div>
                      {(settings.accountOwners || []).length > 0 && <div className="field"><label htmlFor="nc-own">Account owner</label><select id="nc-own" value={newCust.account_owner || ""} onChange={(e) => setNewCust({ ...newCust, account_owner: e.target.value })}><option value="">No one yet</option>{(settings.accountOwners || []).map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}</select></div>}
                    </div>
                    <div className="row"><button className="btn primary sm" type="button" onClick={addCustomer}>Add and use</button><button className="btn ghost sm" type="button" onClick={() => setNewCust(null)}>Cancel</button></div>
                  </div>
                ) : (
                  <>
                    {/* type to find (Oct 22, Nick: "type PET and then select Peticolas"): shown until one's picked, or to change it */}
                    {(!cust || pickCust) && <div className="cu-pick"><CustomerPick field value={o.customer_id || null} options={custOpts} placeholder="Type a customer: company, name or email" onPick={(v) => {
                      const c = customers.find((x) => x.id === v);
                      patch((d) => { d.customer_id = v || null; if (c?.tax_exempt) d.tax_exempt = true; if (c) d.price_type = c.price_type || "retail"; });
                      if (v) setPickCust(false);
                    }} /><button className="linkbtn" type="button" onClick={() => setNewCust({ company: "", name: "", email: "", phone: "", price_type: "retail" })}>+ New customer</button>{cust && <button className="linkbtn" type="button" onClick={() => setPickCust(false)}>Cancel</button>}</div>}
                    {cust && !pickCust ? (
                      <div className="cu">
                        <span className="cu-av" aria-hidden>{custLabel(cust).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span>
                        <div className="cu-who">
                          <div className="cu-co">{custLabel(cust)}<Link className="cu-pen" href={`/shop/customers/${cust.id}`} title="Edit customer" aria-label="Edit customer"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg></Link>
                            {/* change the customer: beside their name, not off on the right by Pricing (Nov 2, Nick) */}
                            <button type="button" className="linkbtn cu-chg" onClick={() => setPickCust(true)}>Change</button>
                            {/* tax and terms as two small symbols: set once for a customer, rarely looked at */}
                            <span className="cu-sym money-only">
                              {o.tax_exempt && <span className="cu-ic" title="Tax exempt on this order"><span>Exempt</span></span>}
                              <span className="cu-ic" title={`Payment terms: ${PAY_TERMS[cust.payment_terms || "receipt"]} (set on the customer)`}><span>{({ receipt: "On receipt", net30: "Net 30", deposit: "50/50", prepay: "Pre-pay" } as Record<string, string>)[cust.payment_terms || "receipt"]}</span></span>
                            </span>
                          </div>
                          <div className="cu-line">
                            {[cust.company && cust.name && cust.name !== cust.company ? cust.name : "", fmtPhone(cust.phone)].filter(Boolean).map((x, i) => <span key={i}>{x}</span>)}
                            {(cust.address || cust.email || cust.notes || (cust.tags || []).length > 0) && <button type="button" className="cu-addr" aria-expanded={addrOpen} onClick={() => setAddrOpen((v) => !v)}>{addrOpen ? "▾" : "▸"} Address, email, notes</button>}
                            {/* bill this order to a department (Nov 5, Nick: "a drop down… change billing" beside the address one) */}
                            <button type="button" className="cu-addr" aria-expanded={billOpen} onClick={() => setBillOpen((v) => !v)}>{billOpen ? "▾" : "▸"} {o.bill_to?.dept ? `Billing: ${o.bill_to.dept}` : "Change billing"}</button>
                          </div>
                          {addrOpen && <div className="cu-more">
                            {cust.address && <div style={{ whiteSpace: "pre-line" }}>{cust.address}</div>}
                            {cust.email && <div>{cust.email}</div>}
                            {(cust.tags || []).length > 0 && <div className="row" style={{ gap: 4 }}>{(cust.tags || []).map((t) => <span key={t} className="tag">{t}</span>)}</div>}
                            {cust.notes && <div className="cc-note" title="Customer notes (shop only)">{cust.notes}</div>}
                          </div>}
                          {/* bill this one order to a department of the account (components/BillToBox.tsx; Nov 5) */}
                          {(billOpen || !!o.bill_to?.dept) && <BillToBox customerId={cust.id} accountName={custLabel(cust)} value={o.bill_to || null} open={billOpen} setOpen={setBillOpen} onChange={(b) => patch((d) => { d.bill_to = b; })} />}
                        </div>
                    <div className="cu-price money-only">
                      <label className="cu-k" htmlFor="o-pt">Pricing</label>
                      <div className="cu-pv">
                        <select id="o-pt" className="jl-in" value={o.use_program ? (progAll && progAll.cards.length > 1 && progCard ? `card:${progCard.id}` : "program") : o.price_type === "wholesale" ? "wholesale" : "retail"} onChange={(e) => {
                          const v = e.target.value;
                          // a new quote that started on the program taken off it: this customer's quotes start on standard
                          // pricing from now on (programAsk), the Apply button one click away
                          if (!v.startsWith("card:") && v !== "program" && o.use_program && autoProg.current === o.id && autoOn.current && progAll?.applyMode !== "ask" && custId) {
                            autoOn.current = false;
                            void programAsk(custId).then((r) => { if (r.ok) { setProgAll((p) => (p ? { ...p, applyMode: "ask" } : p)); say(`${cust ? custLabel(cust) : "This customer"}'s new quotes will start on standard pricing now. Their program is one click away (Apply).`); } });
                          }
                          if (v.startsWith("card:")) { setConfirmRetail(false); patch((d) => { d.use_program = true; d.program_card = v.slice(5); }); setProgOpen(true); }
                          else if (v === "program") { setConfirmRetail(false); patch((d) => { d.use_program = true; }); setProgOpen(true); }
                          else if (v === "wholesale") { setConfirmRetail(false); patch((d) => { d.price_type = "wholesale"; d.use_program = false; }); }
                          else if (o.price_type === "wholesale" && cust?.price_type === "wholesale") setConfirmRetail(true);
                          else patch((d) => { d.price_type = "retail"; d.use_program = false; });
                        }}>
                          <option value="retail">Retail</option><option value="wholesale">Wholesale</option>
                          {progAll && progAll.cards.length > 1
                            ? <optgroup label="Their program">{progAll.cards.map((c) => <option key={c.id} value={`card:${c.id}`}>{c.name}</option>)}</optgroup>
                            : (prog || o.use_program) && <option value="program">Program{progCard ? `: ${progCard.name}` : ""}</option>}
                        </select>
                        {cust && !o.use_program && o.price_type !== (cust.price_type || "retail") && <span className="faint pt-ch">Changed for this order</span>}
                      </div>
                    </div>
                        {o.use_program && prog && <button type="button" className="pt-applied" onClick={() => setProgOpen(!progOpen)} aria-expanded={progOpen} title={progOpen ? "Hide the program pricing details" : "Show how the program prices this order"}><span className="pt-dot" aria-hidden />Applied<span className="pt-car" aria-hidden>{progOpen ? "▴" : "▾"}</span></button>}
                        {/* phone only: the name alone; this opens the contact, address, pricing and Change */}
                        <button type="button" className="cu-tog" aria-expanded={cuOpen} aria-label={cuOpen ? "Hide customer details" : "Show customer details"} onClick={() => setCuOpen((v) => !v)}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6l6-6" /></svg>
                        </button>
                      </div>
                    ) : null}
                    {o.use_program && !prog && <div className="pt-row money-only"><span className="faint pt-ch">No rate card on their Program tab</span></div>}
                    {!o.use_program && progAll && progAll.applyMode === "ask" && progAll.cards.length > 0 && ["quote", "request"].includes(o.status) && (
                      <div className="prg-ask"><span><b>{cust ? custLabel(cust) : "This customer"}</b> has program pricing.</span><button type="button" className="btn sm primary" onClick={() => { setConfirmRetail(false); patch((d) => { d.use_program = true; }); }}>Apply program pricing</button></div>
                    )}
                    {o.use_program && prog && progOpen && <ProgramNotes groups={o.groups} card={prog.card} baseCost={prog.baseCost} ctx={(g) => designCtx(o, g)} />}
                    {o.use_program && prog && progOpen && !["production", "fulfillment", "ready", "completed"].includes(o.status) && <PriceSuggestions groups={o.groups} ctx={(g) => designCtx(o, g)} settings={settings}
                      onUse={(gid, price) => { patch((d) => { const g = d.groups.find((x) => x.id === gid); g?.lines.forEach((l) => { if (!l.extras && Object.values(l.sizes || {}).some((n) => +(n || 0) > 0)) { l.priceOverride = price; delete l.prog; l.progOff = true; } }); }); say(`Price set to ${money(price)}.`); }}
                      onSaved={() => { if (custId) programCard(custId).then((r) => { if (r.ok && (r.cards.length || r.items.length)) setProgAll({ cards: r.cards, items: r.items, applyMode: r.applyMode }); }); }} />}
                    {/* the "Last time…" past-price line is gone (Oct 15, Nick: it matched a job they had never printed) */}
                    {confirmRetail && cust && (
                      <div className="confirm-bar">
                        <span><b>{custLabel(cust)}</b> is a wholesale customer. Are you sure you want to price this order as retail?</span>
                        <button type="button" className="btn sm primary" onClick={() => { setConfirmRetail(false); patch((d) => { d.price_type = "retail"; }); }}>Yes, switch to retail</button>
                        <button type="button" className="btn sm ghost" onClick={() => setConfirmRetail(false)}>Cancel</button>
                      </div>
                    )}
                  </>
                )}
              </div>
      </section>

      <nav className="aa-nav ot-nav" aria-label="Order sections">
        {([["order", "Order", 0], ["prod", "Art & production", art.length], ["goods", "Goods", 0], ["msg", "Messages", talkN + messages.length], ["from", "Where it came from", 0], ...(seesMoney ? [["pay", "Payments", payments.length]] : []), ["act", "Activity", 0]] as [Tab, string, number][]).map(([k, l, n]) =>
          <button key={k} type="button" className={"aa-tab" + (tab === k ? " on" : "")} aria-current={tab === k ? "page" : undefined} onClick={() => setTab(k)} aria-label={l} title={l}><svg className="ot-ic" viewBox="0 0 24 24" aria-hidden>{TAB_ICONS[k]}</svg><span className="ot-l">{l}</span>{n > 0 && <span className="aa-n">{n}</span>}</button>)}
      </nav>
      <div className="ot-panes" inert={(cust && o.number >= 40000 && needsMove(cust as unknown as Record<string, unknown>)) || undefined} style={cust && o.number >= 40000 && needsMove(cust as unknown as Record<string, unknown>) ? { opacity: 0.45 } : undefined}>

        {/* Order: what's being made and what it costs (Oct 15, Nick: "too much information on one page… tabs at the top") */}
        {/* a quote with the customer (Nov 3, Nick: "once it's sent to a client, you should be able to edit it until they open
            it… once they open it, you can't make changes… make changes, resend… version 2"; "declined… closed quote… grayed
            out… you could still click in it, but you'd have to override it"): one line above the order, the order under it
            grayed and locked while it's theirs to look at */}
        {/* On hold: why, who and since when, on every tab (Nov 3, Nick: "no one on my team knows why") */}
        {holdsOf((o as { flags?: unknown }).flags).map((h) => (
          <div key={h.key} className="ohb">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M10 4v16M14 4v16" /></svg>
            <span><b>On hold · {h.reason}.</b>{h.note ? ` ${h.note}` : ""}
              <small>{h.by === "Automatic" ? "Put on hold automatically" : `By ${h.by}`} · {fmtStamp(h.at)} · the customer sees {h.show === "none" || (!h.show && ["hold_qc", "hold_shop"].includes(h.key)) ? "nothing" : h.show === "hold" ? "\u201cOn hold\u201d only" : "this message"}{h.key === "hold_payment" ? " · comes off by itself when it's paid" : ""}</small></span>
            <button type="button" className="btn sm" onClick={() => void offHold()}>Take off hold</button>
          </div>
        ))}
        {holdAsk && <HoldDialog orderId={o.id} owed={money(Math.max(0, upFront(cust?.payment_terms, calc.total, settings.depositPct, calc.paid).amount) || Math.max(0, calc.balance))} onClose={() => setHoldAsk(false)} onDone={(fl: Flag[]) => { setHoldAsk(false); setO((p) => (p ? ({ ...p, flags: fl } as Order) : p)); loadSide(); }} />}
        {tab === "order" && quoteLock.bar}
        {closedAsk && (
          <div className="dla-bg" role="dialog" aria-modal="true" aria-label="Open a closed quote" onClick={() => setClosedAsk(false)}>
            <div className="dla" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
              <h3>This quote is closed</h3>
              <p className="dla-sub">The customer declined it. Open it anyway to look at it or pull the art? It stays closed unless you make it a live quote again.</p>
              <div className="dla-acts"><button type="button" className="btn ghost" onClick={() => setClosedAsk(false)}>Cancel</button><button type="button" className="btn" onClick={() => void reopenClosed()}>Make it a live quote</button><button type="button" className="btn primary" autoFocus onClick={() => { setLockOverride("closed"); setClosedAsk(false); }}>Open it</button></div>
            </div>
          </div>
        )}
        <div className={"ed-grid" + (quoteLock.locked ? " ql-locked" : "")} hidden={tab !== "order"} inert={quoteLock.locked || undefined}>
          {quoteLock.closed && !lockOverride && <div className="ql-stamp" aria-hidden><b>Closed quote</b><small>{/^closed by the shop$/i.test((o as { declined_reason?: string | null }).declined_reason || "") ? "Closed by the shop" : "Declined by the customer"}</small></div>}
          <div className="stack">
            {/* the Reorder section (mockup, pricing check, print specs, AI spec history) is gone from the order page (Oct 20,
                Nick: "get rid of this whole section… it's overbearing… we handled it in the resolution center"): the
                Resolution Center asks, Reorder Details confirms, the print row's stamp says what's waiting */}
          <datalist id="locs">{ALL_LOCATIONS.map((x) => <option key={x} value={x} />)}</datalist>
          {custArt !== null && o.customer_id && o.groups[custArt] && (
            <CustomerArtwork customerId={o.customer_id} orderId={o.id} group={o.groups[custArt]} start={custArtAt} onClose={() => setCustArt(null)}
              onPick={async (p) => {
                const gi = custArt, gid = o.groups[gi].id;
                // a logo from their brand: the print goes on, the group's mockup (if any) stays as it is
                if (p.keepMockup) {
                  setGroup(gi, (x) => { x.imprints = p.imprints; delete x.mockupSkipped; });
                  setCustArt(null);
                  await new Promise((r) => setTimeout(r, 80));
                  await save();
                  void sb.from("order_events").insert({ order_id: o.id, kind: "note", detail: `Added ${p.label} to ${o.groups[gi].name || "the group"} (Customer artwork, brand rules).` });
                  return;
                }
                if (!p.helperFile || p.open) setGroup(gi, (x) => {
                  x.imprints = p.imprints; x.mockupOffsets = p.offsets; delete x.mockupSkipped;
                  // the saved mockup it came from (M-1125): its number shows with the picture and on the colorway (M-1125-B)
                  if (p.mockup) x.fromMockup = p.mockup;
                  if (p.thumbs) { x.mockupThumbs = p.thumbs; x.mockupAt = new Date().toISOString(); } else { delete x.mockupThumbs; delete x.mockupAt; } delete x.mockupArt; // the picture brought in is kept as it is (lib/mockupFresh.ts)
                });
                setCustArt(null);
                await new Promise((r) => setTimeout(r, 80)); // the change lands in latest.current before saving
                await save();
                void sb.from("order_events").insert({ order_id: o.id, kind: "note", detail: p.helperFile ? `Opened ${p.label}'s old mockup in the Mockup Creator's Helper (Customer artwork).` : `Brought in the mockup${p.imprints.length ? " and prints" : ""} from ${p.label} (Customer artwork)${p.remake ? ", made again on this order's garments" : ", the same picture"}.` });
                // made again on this group's garments: the Mockup Creator builds it and saves, then comes back here
                if (p.remake) router.push(`/shop/artwork/mockup?order=${o.id}&group=${gid}&auto=1`);
                // an old job's mockup PDF: the Mockup Creator opens with the Helper reading it
                else if (p.open) router.push(mockupHref(o.id, { id: gid, mockupKind: o.groups.find((x) => x.id === gid)?.mockupKind }, p.helperFile ? `&helper=1&helperFile=${encodeURIComponent(p.helperFile)}` : ""));
                else if (p.helperFile) router.push(`/shop/artwork/mockup?order=${o.id}&group=${gid}&helper=1&helperFile=${encodeURIComponent(p.helperFile)}`);
              }} />
          )}
          {isSimpleKind(o.product_kind) ? <SimpleLines orderId={o.id} customerId={o.customer_id} kind={o.product_kind} groups={o.groups} onLogo={o.customer_id ? async (gid) => { await save(); router.push(`/shop/artwork/mockup?order=${o.id}&group=${gid}&logo=1`); } : undefined} hidePrices={!seesMoney || undefined} update={(fn) => patch((d) => fn(d.groups))} save={save} /> : <>
          <OrderInkCtx.Provider value={orderInks(o.groups)}>{o.groups.map((g, gi) => g.sample?.follows ? null : (<div key={g.id} className={g.sample ? "smr-grp" : "smr-grp0"}>
            {g.sample && <SampleBar g={g} orderId={o.id} me={who.staffName || who.email || ""} patch={patch} onEdit={() => setSampleTool({ kind: g.sample?.kind || "only", groupId: g.id })} />}
            {/* a pre-production sample of this run is a line in it (GroupSample.follows; Nick, Nov 17 2026, option A) */}
            <GroupEditor samples={o.groups.flatMap((x, xi) => x.sample?.follows === g.id ? [{ id: x.id, done: x.sample.stage === "approved",
              head: <SampleHead g={x} me={who.staffName || who.email || ""} patch={patch} onEdit={() => setSampleTool({ kind: "pre", groupId: x.id })} />,
              lines: x.lines, calc: sampleOnLines(calc.groups[xi]?.lines || [], calc.groups[xi]?.sampleCharges || []).lines,
              setSize: (li: number, z: string, v: number) => patch((d) => { const y = d.groups.find((q) => q.id === x.id); const ln = y?.lines[li]; if (!ln) return; const sz = ln.sizes as Record<string, number>; if (v) sz[z] = v; else delete sz[z]; }),
              // the price each: the sample's charges come to it × its pieces (its first charge takes the difference)
              setEach: (v: number) => patch((d) => { const y = d.groups.find((q) => q.id === x.id); if (!y?.sample) return; const pcs = samplePieces(y); const cs = y.sample.charges.length ? y.sample.charges : [{ id: uid(), label: "Sample fee", amount: 0 }]; const others = cs.slice(1).reduce((a, c) => a + (+(c.amount || 0)), 0); cs[0] = { ...cs[0], amount: Math.round((v * pcs - others) * 100) / 100 }; y.sample.charges = cs; }) }] : [])} persPrice={(() => { const x: Record<string, number> = (o.use_program && prog?.card?.extraPrices) || {}; const k = Object.keys(x).find((kk) => /personal/i.test(kk)); return k ? +x[k] : undefined; })()} finishingAt={finPerGroup || runCount === 1 ? "group" : "order"} neckSets={((cust as unknown as { neck_labels?: NeckLabelSet[] } | undefined)?.neck_labels) || []} customerId={o.customer_id || undefined} hidePrices={!seesMoney || undefined} key={g.id} gi={gi} g={g} gc={calc.groups[gi]} settings={settings} prices={priceList(settings, o.price_type)} catalog={catalog} canRemove={runCount > 1}
              onCustomerArt={o.customer_id ? (at) => { setCustArtAt(at); setCustArt(gi); } : undefined}
              armed={armed} arm={arm} update={(fn) => setGroup(gi, fn)} onSaveToCatalog={saveToCatalog} onLookup={lookupStyle} lookingUp={lookingUp} designs={designs} designUrls={designUrls} onUploadDesign={uploadOrderDesign} thumbUrls={thumbUrls} onStarDesign={starDesign} noLock={o.status === "request"} detailsHref={`/shop/details?order=${o.id}`} orderId={o.id} sewouts={sewouts} mockupExtra={redrawing.includes(g.id) ? <span className="faint mk-when">Redrawing with the new art…</span> : goneAsk(g)} onMockup={async () => { await save(); router.push(mockupHref(o.id, g)); }} onLogo={async () => { await save(); router.push(`/shop/artwork/mockup?order=${o.id}&group=${g.id}&logo=1`); }} onRemoveMockup={() => void removeMockup(gi)}
              mockupBlock={!o.customer_id ? "Pick a customer first. Mockups and art are saved to their account." : !g.lines.some((l) => (l.style || "").trim()) ? "Add at least one garment first." : ""}
              onDuplicate={() => patch((d) => { d.groups.splice(gi + 1, 0, cloneGroup(d.groups[gi])); })}
              option={optInfo.get(g.id) || null}
              onAddOption={o.type === "quote" ? () => patch((d) => {
                // the copy goes after the last option of this choice, and the first one becomes Option A
                const { src, copy } = copyAsOption(d.groups[gi], uid);
                d.groups[gi] = src;
                let at = gi; d.groups.forEach((x, xi) => { if (x.opt?.set === src.opt!.set) at = Math.max(at, xi); });
                d.groups.splice(at + 1, 0, copy);
              }) : undefined}
              onRemove={() => patch((d) => {
                d.groups = d.groups.filter((x) => x.id !== g.id && x.sample?.follows !== g.id);
                // an option left on its own isn't a choice any more: back to an ordinary group (Nick, Nov 25: "once you click
                // the Add Option button, there's no way to remove it")
                const n: Record<string, number> = {};
                for (const x of d.groups) if (x.opt) n[x.opt.set] = (n[x.opt.set] || 0) + 1;
                for (const x of d.groups) if (x.opt && n[x.opt.set] < 2) delete x.opt;
              })}
              moveTo={o.groups.flatMap((x, xi) => (x.id === g.id ? [] : [{ id: x.id, label: [x.name?.trim() || `Group ${xi + 1}`, x.lines.map((l) => l.style).filter(Boolean).slice(0, 2).join(", ")].filter(Boolean).join(" · ") }]))}
              onMoveLine={moveLine} />
          </div>))}</OrderInkCtx.Provider>
          {sampleTool && <SampleRunTool o={o} patch={patch} kind={sampleTool.kind} groupId={sampleTool.groupId} onClose={() => setSampleTool(null)} />}
          {pickAsk && <div className="qopk-bg" role="dialog" aria-modal="true" aria-label="Which option did they pick?" onMouseDown={(e) => { if (e.target === e.currentTarget && !pickAsk.busy) setPickAsk(null); }}>
            <div className="qopk-dlg">
              <h3>Which option did they pick?</h3>
              <p className="faint">The one you keep stays on the order. The others come off it (they stay in its history).</p>
              {choicesOf(o.groups).map((ch) => <div key={ch.set} className="qopk-ch" role="radiogroup">
                {ch.options.map((x) => <label key={x.g.id} className={"qopk-o" + (pickAsk.picks[ch.set] === x.g.id ? " on" : "")}>
                  <input type="radio" name={"qopk-" + ch.set} checked={pickAsk.picks[ch.set] === x.g.id} onChange={() => setPickAsk({ ...pickAsk, picks: { ...pickAsk.picks, [ch.set]: x.g.id } })} />
                  <span><b>{optionName(x)}</b><small>{x.g.name || ""}{optInfo.get(x.g.id)?.total != null ? ` · order total ${money(optInfo.get(x.g.id)!.total!)}` : ""}</small></span>
                </label>)}
              </div>)}
              {pickAsk.err && <p className="err">{pickAsk.err}</p>}
              <div className="qopk-acts">
                <button type="button" className="btn" disabled={pickAsk.busy} onClick={() => setPickAsk(null)}>Cancel</button>
                <button type="button" className="btn primary" disabled={pickAsk.busy || Object.values(pickAsk.picks).some((v) => !v)} onClick={() => void pickAndGo()}>{pickAsk.busy ? "Saving…" : `Keep it and mark ${ST[pickAsk.k]?.label || pickAsk.k}`}</button>
              </div>
            </div>
          </div>}
          <div className="row grp-add">
            <button className="btn" type="button" onClick={() => patch((d) => { const ng = newGroup(); if (!finPerGroup) { ng.finishing = (d.groups[0]?.finishing || []).filter(isFin); if (d.groups[0]?.customFin?.length) ng.customFin = [...d.groups[0].customFin]; } d.groups.push(ng); })}>+ Add line item group</button>
            <span className="faint grp-hint" style={{ fontSize: 12 }}>Garments in the same group share imprints, and their quantities add up for the price break.</span>
            <FillFromText orderId={o.id} hasContent={o.groups.some((g) => g.lines.some((l) => l.style || Object.keys(l.sizes || {}).length))} onApply={applyProposal} />
          </div>
          {/* one group: its finishing is inside the group (Oct 21, Nick: order page cleanup) */}
          {orderFinList.length > 0 && runCount > 1 && (
            <section className="panel fin-panel">
              <div className="panel-h"><h2>Finishing</h2>
                <div className="chips" role="group" aria-label="Apply finishing to">
                  <button type="button" className={"chip" + (!finPerGroup ? " on" : "")} onClick={finishingSame}>Apply to all groups</button>
                  <button type="button" className={"chip" + (finPerGroup ? " on" : "")} onClick={() => setFinSplit(true)}>Apply to individual groups</button>
                </div>
              </div>
              <div className="panel-b">
                {finPerGroup ? <div className="faint" style={{ fontSize: 13 }}>Pick finishing in each group above.</div> : (<>
                  <FinishingPicker list={orderFinList.filter((f) => !isRelabel(f))} hidePrices={!seesMoney}
                    custom={(o.groups[0]?.customFin || [])}
                    isOn={(id) => o.groups.length > 0 && o.groups.every((g) => (g.finishing || []).includes(id))} onToggle={setOrderFin}
                    onAddCustom={(f) => patch((d) => { for (const g of d.groups) { g.customFin = [...(g.customFin || []).filter((x) => x.id !== f.id), f]; g.finishing = [...new Set([...(g.finishing || []), f.id])]; } })}
                    onRemoveCustom={(id) => patch((d) => { for (const g of d.groups) { g.customFin = (g.customFin || []).filter((x) => x.id !== id); g.finishing = (g.finishing || []).filter((y) => y !== id); } })}
                    onSave={saveFinishing(o.price_type === "wholesale")} />
                </>)}
              </div>
            </section>
          )}
          </>}
            <div className="grid g2 fees-notes">
            <section className="panel money-only">
              <div className="panel-h"><h2>Fees & adjustments</h2></div>
              <div className="panel-b stack">
                <div className="fee-row fee-head"><span>Description</span><span>Amount</span><span /></div>
                {(o.fees.some((f) => !isShipFee(f)) ? o.fees : [...o.fees, { label: "", amount: "" as number | "" }]).map((f, i) => {
                  if (isShipFee(f)) return null; // shipping: the Shipping quote card and Totals
                  // an order with no fees still shows one blank row to type into
                  const edit = (fn: (x: { label: string; amount: number | "" }) => void) => patch((d) => { if (!d.fees[i]) d.fees[i] = { label: "", amount: "" }; fn(d.fees[i]); });
                  return (
                    <div key={i} className="fee-row">
                      <input type="text" aria-label="Fee description" placeholder="Rush fee, art time, shipping…" value={f.label} onChange={(e) => edit((x) => { x.label = e.target.value; })} />
                      <MoneyField aria-label="Fee amount" placeholder="0.00" value={f.amount} onChange={(e) => edit((x) => { x.amount = numOr(e.target.value); })} />
                      {o.fees[i] ? <button className="btn icon ghost" type="button" tabIndex={-1} aria-label="Remove fee" onClick={() => patch((d) => { d.fees.splice(i, 1); })}>✕</button> : <span />}
                    </div>
                  );
                })}
                <button className="btn sm add-wide" type="button" onClick={() => patch((d) => { if (!d.fees.some((f) => !isShipFee(f))) d.fees.push({ label: "", amount: "" }); d.fees.push({ label: "", amount: "" }); })}>+ Add fee</button>
              </div>
            </section>
            <section className="panel">
              <div className="panel-h"><h2>Customer notes</h2></div>
              <div className="panel-b stack">
                <div className="field"><label htmlFor="o-notes">Customer notes</label><textarea id="o-notes" rows={4} value={o.notes} onChange={(e) => patch((d) => { d.notes = e.target.value; })} /></div>
                {/* off unless it matters (Oct 30, Nick: "check a box… if it is important we will add it to the invoice. If not, it doesn't show") */}
                <label className="check"><input type="checkbox" checked={!!o.notes_on_invoice} onChange={(e) => patch((d) => { d.notes_on_invoice = e.target.checked; })} /> Add customer notes to the invoice</label>
              </div>
            </section>
            </div>
          </div>
          <aside className="ed-aside">
          <section className="panel jd-panel">
              {/* the job and its type (Oct 29, Nick: "job details and type… production date above the in-hands date… a clock
                  symbol to set a time… firm and rush… little check boxes… in the header… job type at the bottom… stand out") */}
              <div className="panel-h"><h2>Job details &amp; type</h2>
                <span className="jd-flags">
                  <label className={"jd-ck k-firm" + (o.firm ? " on" : "")} title="Firm in-hands date: it can't move (⛰️ on the production calendar)"><input type="checkbox" checked={!!o.firm} onChange={(e) => patch((d) => { d.firm = e.target.checked; })} />Firm</label>
                  <label className={"jd-ck k-rush" + (o.rush ? " on" : "")} title="Rush job (🔥 on the production calendar)"><input type="checkbox" checked={!!o.rush} onChange={(e) => patch((d) => { d.rush = e.target.checked; })} />Rush</label>
                  <label className={"jd-ck k-prio" + (o.priority ? " on" : "")} title="High priority: this job needs a little more attention, an extra set of eyes (shown on the schedule, the work order and the crew's phones; never to the customer)"><input type="checkbox" checked={!!o.priority} onChange={(e) => patch((d) => { d.priority = e.target.checked; })} />Priority</label>
                </span>
              </div>
              <div className="panel-b stack">
                <div className="jl">
                  <label className="jl-k" htmlFor="o-nick">Job name</label>
                  <div className="jl-v"><input id="o-nick" className="jl-in" type="text" value={o.nickname} placeholder="Fall league shirts" onChange={(e) => patch((d) => { d.nickname = e.target.value; })} /></div>
                  {o.priority && <><label className="jl-k" htmlFor="o-prio">Priority</label>
                  <div className="jl-v"><input id="o-prio" className="jl-in" type="text" value={o.priority_note || ""} placeholder="Why: high profile, new account…" onChange={(e) => patch((d) => { d.priority_note = e.target.value; })} /></div></>}
                  <label className="jl-k" htmlFor="o-po">PO #</label>
                  <div className="jl-v"><input id="o-po" className="jl-in" type="text" value={o.po_number || ""} placeholder="None" onFocus={(e) => { e.currentTarget.dataset.was = e.currentTarget.value; }} onChange={(e) => patch((d) => { d.po_number = e.target.value; })}
                    // a new PO: the suppliers' manifests waiting for it are matched now (lib/manifest.ts resolvePending), once it's saved
                    onBlur={(e) => { if (e.currentTarget.value.trim() && e.currentTarget.value !== e.currentTarget.dataset.was) setTimeout(() => { void save().then(() => fetch("/api/goods/manifest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ retry: true }) })).catch(() => null); }, 300); }} /></div>
                  {o.type === "invoice" && <>
                    {/* the invoice's date, to date one back (Nick, Nov 26 2026): blank = the day it was finished; terms count from it */}
                    <label className="jl-k" htmlFor="o-invd">Invoice date</label>
                    <div className="jl-v"><input id="o-invd" className="jl-in jl-date" type="date" title={o.completed_at ? `Blank: the day it was finished (${o.completed_at.slice(0, 10)})` : "Blank: the day it's finished"} value={o.invoice_date || ""} onChange={(e) => patch((d) => { d.invoice_date = e.target.value || null; })} /></div>
                  </>}
                  <label className="jl-k" htmlFor="o-prod">Production</label>
                  <div className="jl-v"><input id="o-prod" className="jl-in jl-date" type="date" value={o.production_date || ""} onChange={(e) => patch((d) => { d.production_date = e.target.value || null; })} /></div>
                  <label className="jl-k" htmlFor="o-due">In hands</label>
                  <div className="jl-v">
                    <input id="o-due" className="jl-in jl-date" type="date" value={o.due_date || ""} onChange={(e) => patch((d) => { d.due_date = e.target.value || null; })} />
                    {o.due_time != null && <input className="jl-in jl-time" type="time" step={900} aria-label="Due by" value={`${String(Math.floor(o.due_time / 60)).padStart(2, "0")}:${String(o.due_time % 60).padStart(2, "0")}`} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); if (!isNaN(h)) patch((d) => { d.due_time = h * 60 + (m || 0); d.firm = true; }); }} />}
                    <button type="button" className={"jl-clock" + (o.due_time != null ? " on" : "")} aria-pressed={o.due_time != null} title={o.due_time != null ? "Clear the time" : "Set a time: needed by a set time that day (makes the date firm)"} onClick={() => patch((d) => { d.due_time = d.due_time != null ? null : 600; if (d.due_time != null) d.firm = true; })}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></button>
                  </div>
                </div>
                <div className="grid jd-grid">
                  <ProjectPicker orderId={o.id} customerId={o.customer_id} value={(o as { project_id?: string | null }).project_id || null} />
                </div>
                {/* the job's type, standing out at the bottom: the dropdown, and what it means for this order under it */}
                <div className="jd-typebox">
                  <OrderTypeRow o={o} patch={patch} bare onSample={() => { const ex = o.groups.find((g) => g.sample?.kind === "pre"); setSampleTool(ex ? { kind: "pre", groupId: ex.id } : { kind: "pre" }); }} sampleRule={(cust as { sample_rule?: SampleRule | null } | undefined)?.sample_rule || null} me={who.staffName || who.email || ""} />
                </div>
                {/* run together with other orders of theirs (components/RunTogether.tsx): one run, the same print priced together */}
                <RunTogether orderId={o.id} runId={o.run_id} ctx={o.run_ctx} onChanged={() => { void sb.from("orders").select("run_id, run_ctx, total").eq("id", o.id).maybeSingle().then(({ data }) => { if (!data) return; const rd = data as { run_id: string | null; run_ctx: Order["run_ctx"] }; setO((x) => (x ? { ...x, run_id: rd.run_id, run_ctx: rd.run_ctx } : x)); if (latest.current) latest.current = { ...latest.current, run_id: rd.run_id, run_ctx: rd.run_ctx }; }); }} />
                <div className="faint jd-made">{o.type === "quote" ? "Quote" : "Invoice"} · created {fmtDateLong(o.created_at.slice(0, 10))}{o.approved_at ? ` · approved${o.approved_name ? ` by ${o.approved_name}` : ""} ${fmtDate(o.approved_at.slice(0, 10))}` : ""}</div>
              </div>
          </section>
          {!seesMoney && (
            <section className="panel">
              <div className="panel-h"><h2>Quantity</h2></div>
              <div className="panel-b"><div className="totals"><div className="tr big"><span>Total pieces</span><span className="num">{calc.qty}</span></div></div></div>
            </section>
          )}
          <section className="panel money-only">
            <div className="panel-h"><h2>Totals</h2><span className="faint num">{calc.qty} pcs</span></div>
            <div className="panel-b">
              <div className="totals">
                <div className="tr"><span>Line items</span><span>{money(calc.items - calc.finishing.reduce((a, f) => a + f.amount, 0))}</span></div>
                {calc.finishing.map((f) => <div className="tr" key={f.name + f.each}><span>{f.name} <span className="faint">{f.qty.toLocaleString()} × {money(f.each)}</span></span><span>{money(f.amount)}</span></div>)}
                <div className="tr"><span title={adjFee ? `Includes ${money(adjFee)} setup adjustment from Printavo` : undefined}>{setupWords(calc) ? `Setup (${setupWords(calc)})` : "Setup"}</span><span>{money(calc.setup + adjFee)}</span></div>
                {calc.materials ? <div className="tr"><span>2XL+ Materials Charge</span><span>{money(calc.materials)}</span></div> : null}
                {calc.fees - calc.shipping - adjFee ? <div className="tr"><span>Fees</span><span>{money(calc.fees - calc.shipping - adjFee)}</span></div> : null}
                {(calc.hasShipping || o.delivery_method === "ship") && (
                  <div className="tr"><span className="row" style={{ gap: 8 }}>Shipping
                    {calc.hasShipping && !calc.shippingTbd && <label className="check" style={{ fontSize: 12, color: "var(--ink-2)" }}><input type="checkbox" checked={calc.freeShipping} onChange={(e) => patch((d) => { const f = d.fees.find(isShipFee); if (f) f.free = e.target.checked || undefined; })} /> Free shipping</label>}</span>
                    <span>{!calc.hasShipping ? <span className="faint">not added</span> : calc.shippingTbd ? <b title="Shipping to be decided: not in the total yet">TBD</b> : calc.freeShipping ? "Free" : money(calc.shipping)}</span></div>
                )}
                {/* discount and tax in line, no boxes until you use them (Oct 29, Nick: "tax is never not 8.25%… you either click
                    exempt or not… discount… a toggle… percent or a dollar sign… the entry right in line… only when you click it") */}
                <div className="tr"><span className="row tt-row">Discount
                  <span className="tt-seg" role="group" aria-label="Discount in">
                    {(["pct", "amt"] as const).map((k) => <button key={k} type="button" className={(o.discount_type === "amt" ? "amt" : "pct") === k ? "on" : ""} aria-pressed={(o.discount_type === "amt" ? "amt" : "pct") === k}
                      onClick={() => patch((d) => { const v = d.discount_type === "amt" ? d.discount_amt || 0 : d.discount_pct || 0; d.discount_type = k; if (k === "amt") { d.discount_amt = v; d.discount_pct = 0; } else { d.discount_pct = Math.min(100, v); d.discount_amt = 0; } })}>{k === "pct" ? "%" : "$"}</button>)}
                  </span>
                </span>
                {/* the amount is the place to click: it turns into the box while you type (Oct 29, Nick: "click to the right… it
                    shouldn't be highlighted by default… when you click on it, you should just be able to fill it in") */}
                {discEdit ? <MoneyField min="0" className="tt-in" autoFocus aria-label={o.discount_type === "amt" ? "Discount in dollars" : "Discount percent"} placeholder={o.discount_type === "amt" ? "0.00" : "0"}
                    value={(o.discount_type === "amt" ? o.discount_amt : o.discount_pct) || ""} onBlur={() => setDiscEdit(false)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") setDiscEdit(false); }}
                    onChange={(e) => patch((d) => { const v = Math.max(0, +e.target.value || 0); if (d.discount_type === "amt") d.discount_amt = v; else d.discount_pct = Math.min(100, v); })} />
                  : <button type="button" className="tt-val" title="Click to add a discount" onClick={() => setDiscEdit(true)}>{calc.discount ? <>{o.discount_type !== "amt" && o.discount_pct ? <small className="faint">{o.discount_pct}% · </small> : null}−{money(calc.discount)}</> : money(0)}</button>}</div>
                <div className="tr"><span className="row tt-row">Tax <span className="faint">{o.tax_rate ?? settings.taxRate}%</span>
                  <button type="button" className={"tt-ex" + (o.tax_exempt ? " on" : "")} aria-pressed={o.tax_exempt} title={o.tax_exempt ? "Tax exempt: click to charge tax" : "Click if this order is tax exempt"} onClick={() => patch((d) => { d.tax_exempt = !d.tax_exempt; })}>Exempt</button>
                </span><span>{o.tax_exempt ? "Exempt" : money(calc.tax)}</span></div>
                <div className="tr big"><span>Total{calc.shippingTbd ? <small className="faint" style={{ fontSize: 12, fontWeight: 400, marginLeft: 6 }}>+ shipping TBD</small> : null}</span><span>{money(calc.total)}</span></div>
                <div className="tr"><span>Paid</span><span>{money(calc.paid)}</span></div>
                <div className="tr bal"><span>{calc.balance < -0.004 ? "Credit (overpaid)" : "Balance due"}</span><span style={{ color: calc.balance > 0.004 ? "var(--ink)" : "var(--ok)" }}>{money(calc.balance)}</span></div>
              </div>
            </div>
          </section>
          {/* Delivery: its own panel under Totals (Oct 29, Nick: "it should be delivery and should be its own panel so that you
              can get the quote in there") */}
          {cust?.ship_on && ownAcct?.id !== cust.ship_on && <OwnAcctLoad id={cust.ship_on} onLoad={setOwnAcct} />}
          <section className="panel dl-panel">
            <div className="panel-h"><h2>Delivery</h2>{o.due_date && <span className="faint">In hands {new Date(o.due_date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</span>}</div>
            <div className="panel-b stack">
              <div className="dl-seg" role="group" aria-label="Pickup, ship or delivery">
                {([["pickup", "Pickup"], ["ship", "Ship"], ["deliver", "Deliver"], ["tbd", "TBD"]] as [Delivery, string][]).map(([k, l]) => <button key={k} type="button" className={(o.delivery_method || "pickup") === k ? "on" : ""} aria-pressed={(o.delivery_method || "pickup") === k}
                  onClick={() => patch((d) => { d.delivery_method = k; if (k !== "pickup" && k !== "tbd" && !d.ship_to && cust) d.ship_to = cust.ship_address || cust.address || ""; if (k === "ship" && !d.ship_method) d.ship_method = ownAcct && cust?.ship_on === ownAcct.id ? onAccountMethod(`${ownAcct.carrier} Ground`, ownAcct.name) : "UPS Ground"; if (k === "ship" && accountOfMethod(d.ship_method)) d.fees = d.fees.filter((f) => !isShipFee(f)); })}>{l}</button>)}
              </div>
              <div className="grid jd-grid">
                  {o.delivery_method === "ship" && (
                    <div className="field"><label htmlFor="o-sm">Ship method</label>
                      <select id="o-sm" value={accountOfMethod(o.ship_method) ? o.ship_method : matchShipMethod(o.ship_method) || (o.ship_method ? "__other" : "")} onChange={(e) => patch((d) => { d.ship_method = e.target.value === "__other" ? " " : e.target.value; if (accountOfMethod(d.ship_method)) d.fees = d.fees.filter((f) => !isShipFee(f)); })}>
                        <option value="">Choose…</option>
                        {/* their own account first (Oct 30, Nick: "FedEx 918 ground account… just add it from the dropdown… $0") */}
                        {ownAcct && cust?.ship_on === ownAcct.id && <optgroup label={`${ownAcct.name} (their account: $0)`}>{SHIP_METHODS.filter((m) => m.startsWith(ownAcct.carrier)).map((m) => <option key={m} value={onAccountMethod(m, ownAcct.name)}>{onAccountMethod(m, ownAcct.name)}</option>)}</optgroup>}
                        {accountOfMethod(o.ship_method) && !(ownAcct && accountOfMethod(o.ship_method) === ownAcct.name) && <option value={o.ship_method}>{o.ship_method}</option>}
                        <optgroup label="UPS">{SHIP_METHODS.filter((m) => m.startsWith("UPS")).map((m) => <option key={m} value={m}>{m}</option>)}</optgroup>
                        <optgroup label="FedEx">{SHIP_METHODS.filter((m) => m.startsWith("FedEx")).map((m) => <option key={m} value={m}>{m}</option>)}</optgroup>
                        <optgroup label="USPS">{SHIP_METHODS.filter((m) => m.startsWith("USPS")).map((m) => <option key={m} value={m}>{m}</option>)}</optgroup>
                        <option value="__other">Other…</option>
                      </select>
                      {accountOfMethod(o.ship_method) && <p className="faint" style={{ margin: "4px 0 0" }}>Ships on {accountOfMethod(o.ship_method)}: they pay FedEx, no shipping charge.</p>}
                      {o.ship_method && !matchShipMethod(o.ship_method) && !accountOfMethod(o.ship_method) && <input type="text" aria-label="Other ship method" placeholder="Freight, customer's account #…" value={o.ship_method.trim()} onChange={(e) => patch((d) => { d.ship_method = e.target.value || " "; })} style={{ marginTop: 4 }} />}
                    </div>
                  )}
                  </div>
                {/* how it left: each shipment's tracking, or when it was picked up / delivered (Nick, Nov 19 2026) */}
                <OrderShipments orderId={o.id} method={o.delivery_method || null} status={o.status} />
                {/* Bill third party (Oct 30, Nick): their carrier account pays the shipping; remembered on the customer */}
                {o.delivery_method === "ship" && (() => {
                  const tp = o.third_party || null;
                  const setTp = (fn: (t: ThirdParty) => void) => patch((d) => { const t: ThirdParty = { ...(d.third_party || { carrier: carrierOf(d.ship_method), account: "" }) }; fn(t); d.third_party = t; });
                  // the customer's shipping account (the same one the Shipping center bills: customers.ship_bill + its account)
                  const remember = () => {
                    const t = latest.current?.third_party;
                    if (!cust || !t || !(t.account || "").trim() || !t.carrier) return;
                    const up = { ship_bill: (t.carrier === "UPS" ? "ups" : "fedex") as "ups" | "fedex", [t.carrier === "UPS" ? "ship_ups_account" : "ship_fedex_account"]: t.account.trim(), ship_bill_zip: (t.zip || "").trim() };
                    sb.from("customers").update(up).eq("id", cust.id).then(() => setCustomers((cs) => cs.map((x) => (x.id === cust.id ? { ...x, ...up } : x))));
                  };
                  // a label file read: each page of a PDF is one box's label, with the tracking printed on it (Dec 1 2026)
                  const readLabels = async (path: string, name: string): Promise<SuppliedLabel[]> => {
                    const j = await fetch("/api/shipping/label-read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path }) }).then((r) => r.json()).catch(() => null) as { pages?: { tracking: string; carrier: string }[] } | null;
                    const pages = j?.pages?.length ? j.pages : [{ tracking: "", carrier: "" }];
                    return pages.map((p, i) => ({ path, name, ...(pages.length > 1 ? { page: i + 1 } : {}), ...(p.tracking || trackingInName(name) ? { tracking: p.tracking || trackingInName(name) } : {}), ...(p.carrier ? { carrier: p.carrier } : {}) }));
                  };
                  return (
                    <div className="tp-wrap">
                      <label className="check"><input type="checkbox" checked={!!tp && !tp.supplied} onChange={(e) => patch((d) => {
                        if (!e.target.checked) { d.third_party = null; return; }
                        const car = carrierOf(d.ship_method) || (cust?.ship_bill === "ups" ? "UPS" : cust?.ship_bill === "fedex" ? "FedEx" : "");
                        const acct = car === "UPS" ? cust?.ship_ups_account || "" : car === "FedEx" ? cust?.ship_fedex_account || "" : "";
                        d.third_party = { carrier: car, account: acct, zip: acct ? cust?.ship_bill_zip || "" : "", name: cust?.company || "" };
                        // they pay the carrier: no shipping charge on our invoice
                        d.fees = d.fees.filter((f) => !isShipFee(f));
                      })} /><b>Bill third party</b></label>
                      {/* customer supplied labels (Nick, Dec 1 2026: "sometimes our resellers will supply us labels… upload"): the
                          files, one a box; Ship starts from them (ThirdParty.supplied / labels) */}
                      <label className="check"><input type="checkbox" checked={!!tp?.supplied} onChange={(e) => patch((d) => {
                        if (!e.target.checked) { d.third_party = null; return; }
                        d.third_party = { carrier: "", account: "", supplied: true, labels: d.third_party?.labels || [] };
                        d.fees = d.fees.filter((f) => !isShipFee(f));
                      })} /><b>Customer supplied labels</b></label>
                      {tp?.supplied && (
                        <div className="tp-box">
                          <label className="btn sm"><input type="file" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,application/pdf,image/*" onChange={async (e) => {
                            const files = Array.from(e.target.files || []); e.target.value = "";
                            const add: SuppliedLabel[] = [];
                            for (const f of files) {
                              const path = `shipping/${o.id}/${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
                              const r = await sb.storage.from("proofs").upload(path, f, { upsert: true, contentType: f.type || "application/octet-stream" });
                              if (!r.error) add.push(...(await readLabels(path, f.name)));
                            }
                            if (add.length) patch((d) => { if (d.third_party?.supplied) d.third_party = { ...d.third_party, labels: [...(d.third_party.labels || []), ...add] }; });
                          }} />{(tp.labels || []).length ? "+ Add labels" : "Upload their labels"}</label>
                          {(tp.labels || []).map((l, i) => (
                            <div key={`${l.path}#${l.page || 0}`} className="tp-lbl">
                              <span className="faint">Box {i + 1}</span>
                              <button type="button" className="linkbtn" title="Open it to print" onClick={async () => { const { data } = await sb.storage.from("proofs").createSignedUrl(l.path, 3600); if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener"); }}>{l.name}{l.page ? ` · page ${l.page}` : ""}</button>
                              <input type="text" aria-label={`Box ${i + 1} tracking`} placeholder="Tracking #" value={l.tracking || ""} onChange={(e) => patch((d) => { const ls = [...(d.third_party?.labels || [])]; ls[i] = { ...ls[i], tracking: e.target.value.trim() }; d.third_party = { ...d.third_party!, labels: ls }; })} />
                              <button type="button" className="btn icon ghost sm" aria-label="Remove this label" onClick={() => patch((d) => { d.third_party = { ...d.third_party!, labels: (d.third_party?.labels || []).filter((_, j) => j !== i) }; })}>✕</button>
                            </div>
                          ))}
                          {(tp.labels || []).some((l) => !l.tracking && !l.page) && <button type="button" className="linkbtn" style={{ alignSelf: "flex-start" }} onClick={async () => {
                            const ls = tp.labels || [], out: SuppliedLabel[] = [];
                            for (const l of ls) out.push(...(!l.tracking && !l.page ? await readLabels(l.path, l.name) : [l]));
                            patch((d) => { if (d.third_party?.supplied) d.third_party = { ...d.third_party, labels: out }; });
                          }}>Read the tracking off the labels</button>}
                          <p className="faint">They send the labels: no shipping is charged. When it&apos;s ready, Ship (here or in the Shipping Center) opens with these as the boxes; Mark shipped sends the tracking and completes the order.</p>
                        </div>
                      )}
                      {tp && !tp.supplied && (
                        <div className="tp-box">
                          <div className="tp-row">
                            <div className="field"><label htmlFor="o-tpc">Carrier</label><select id="o-tpc" value={tp.carrier} onChange={(e) => setTp((t) => { t.carrier = e.target.value as ThirdParty["carrier"]; })} onBlur={remember}><option value="">Choose…</option><option value="FedEx">FedEx</option><option value="UPS">UPS</option></select></div>
                            <div className="field"><label htmlFor="o-tpa">Account #</label><input id="o-tpa" type="text" inputMode="numeric" autoComplete="off" data-notranslate value={tp.account} onChange={(e) => setTp((t) => { t.account = e.target.value; })} onBlur={remember} /></div>
                            <div className="field"><label htmlFor="o-tpz">Billing ZIP</label><input id="o-tpz" type="text" inputMode="numeric" value={tp.zip || ""} onChange={(e) => setTp((t) => { t.zip = e.target.value; })} onBlur={remember} /></div>
                          </div>
                          <div className="field"><label htmlFor="o-tpn">Account name</label><input id="o-tpn" type="text" value={tp.name || ""} onChange={(e) => setTp((t) => { t.name = e.target.value; })} onBlur={remember} /></div>
                          {tp.carrier && carrierOf(o.ship_method) && tp.carrier !== carrierOf(o.ship_method) && <p className="emb-warn-1">The ship method is {carrierOf(o.ship_method)}, but this account is {tp.carrier}.</p>}
                          {tp.carrier === "UPS" && !(tp.zip || "").trim() && <p className="faint">UPS needs the account&apos;s billing ZIP to bill it.</p>}
                          {cust && <p className="faint">Saved on {cust.company || cust.name}&apos;s customer page too: next time it fills in by itself.</p>}
                        </div>
                      )}
                    </div>
                  );
                })()}
                {o.delivery_method !== "pickup" && o.delivery_method !== "tbd" && (
                  <div className={"grid g2" + (o.delivery_method === "ship" && o.third_party?.supplied ? " tp-off" : "")} title={o.delivery_method === "ship" && o.third_party?.supplied ? "Their labels have the address and tracking" : undefined}>
                    <div className="field"><label htmlFor="o-st">{o.delivery_method === "ship" ? "Ship to" : "Deliver to"}</label><textarea id="o-st" rows={3} value={o.ship_to || ""} onChange={(e) => patch((d) => { d.ship_to = e.target.value; })} /></div>
                    {o.delivery_method === "ship" && <div className="field"><label htmlFor="o-tr">Tracking #</label><input id="o-tr" type="text" value={o.tracking || ""} onChange={(e) => patch((d) => { d.tracking = e.target.value; })} /></div>}
                  </div>
                )}
              {/* Shipping quote: live UPS / FedEx rates under Totals when the order ships; a click puts one on the invoice (Oct 16, Nick) */}
          {o.delivery_method === "ship" && !notOurShipping(o) && seesMoney && calc && (
            <ShipQuote pieces={calc.qty} shipTo={o.ship_to || ""} settings={settings.ship} shipMethod={o.ship_method || ""} due={o.due_date} shipOn={o.production_date}
              garments={o.groups.flatMap((g) => g.lines.map((l) => {
                // the supplier's weight for each size ordered (S&S unitWeight), when the catalog has it
                const gm = garmentFor(catalog, l.style, l.brand);
                const w = gm?.specs?.weights;
                const vals = w ? Object.values(w).filter((v) => v > 0) : [];
                const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
                const lbs = w && avg ? Object.entries(l.sizes || {}).reduce((a, [z, q]) => a + (+q || 0) * (w[z] || avg), 0) || lineQty(l) * avg : undefined;
                return { desc: `${l.garment || ""} ${l.style || ""}`, qty: lineQty(l), lbs };
              }))}
              current={(() => { const f = o.fees.find(isShipFee); return f ? { label: f.label, amount: +f.amount || 0 } : null; })()}
              onAdd={(label, amount, method) => patch((d) => {
                const i = d.fees.findIndex(isShipFee);
                const fee = { label, amount: Math.round(amount * 100) / 100, ship: true, ...(i >= 0 && d.fees[i].free ? { free: true } : {}) };
                if (i >= 0) d.fees[i] = fee; else { d.fees = d.fees.filter((x) => (x.label || "").trim() || x.amount !== ""); d.fees.push(fee); }
                d.ship_method = method;
              })}
              onSet={(amount) => patch((d) => { const f = d.fees.find(isShipFee); if (f) f.amount = amount; })}
              // to be decided later, or taken off (Oct 27, Nick: "once you select a shipping thing, you can't unselect it")
              tbd={!!o.fees.find(isShipFee)?.tbd}
              onTbd={(on) => patch((d) => { const i = d.fees.findIndex(isShipFee); if (i >= 0) { if (on) d.fees[i].tbd = true; else delete d.fees[i].tbd; } else if (on) d.fees.push({ label: "Shipping · to be decided", amount: 0, ship: true, tbd: true }); })}
              onClear={() => patch((d) => { d.fees = d.fees.filter((f) => !isShipFee(f)); d.ship_method = ""; })} />
          )}
            </div>
          </section>
          {/* where the job is in the shop, its holds, and what the customer sees (Oct 21, the order statuses doc): on the
              right under Totals; then Customer supplied goods, then Printavo (Nick, Oct 21) */}
          {/* Goods, right under Totals (Oct 29, Nick): who ordered them, from where, the PO, arrival, tracking */}
          {/* Customer supplied goods: now inside the Goods panel above (Oct 29, Nick: "merge those together") */}
          {/* Printavo panel removed (Nov 10, Nick: "remove the printavo tab on the invoices… we're not syncing back with Printavo") */}
          {/* Order check (ChecksPanel in OrderAssist): off for now; it joins Shop steps later (Oct 21, Nick). checks/status are still worked out for it */}
          </aside>
        </div>

        {/* Art & production */}
        <div className="ed-grid" hidden={tab !== "prod"}>
          <div className="stack">
            {["quote", "request"].includes(o.status) && <DraftArtKeep key={`${o.id}:${drafts.logos}:${drafts.mockups}`} orderId={o.id} customerId={o.customer_id} customer={(() => { const c = customers.find((x) => x.id === o.customer_id); return c ? custLabel(c) : "the customer"; })()} onKept={(m) => { setDrafts({ logos: 0, mockups: 0 }); say(m); }} />}
            <ProofHistory orderId={o.id} bump={proofs.length * 1000 + events.length} />
            <OrderSeparations o={o} stamp={`${sepN}|${proofs.map((p) => `${p.id}:${p.status}`).join(",")}`} />
          <ProductionPanel note={prodNotes} onNote={onProdNotes} noteState={noteState} uploading={artUploading}
            files={[...art.map((a) => ({ id: a.id, name: a.name, url: a.url, mime: a.file_type, fileName: labelFileName(a.name), category: a.category, guess: a.guess, note: a.note, ...(plain[a.id] ? { plain: plain[a.id] } : {}) })), ...jobPics.map((x) => ({ id: x.id, name: x.name, url: x.url, mime: x.mime, fileName: x.name, category: "photo", note: x.note, readOnly: true, removable: x.note === "Photo of this run" }))]}
            onFileNote={(f, t) => { if (f.id.startsWith("jf-")) return; setArt((xs) => xs.map((x) => (x.id === f.id ? { ...x, note: t || null } : x))); void sb.from("art_files").update({ note: t || null }).eq("id", f.id).then(({ error }) => { if (error) say("Couldn't save the note: " + error.message); }); }}
            onCategory={(f, c) => { if (f.id.startsWith("jf-")) return; setArt((xs) => xs.map((x) => (x.id === f.id ? { ...x, category: c } : x))); void sb.from("art_files").update({ category: c }).eq("id", f.id).then(({ error }) => { if (error) say("Couldn't save the label: " + error.message); }); }}
            onUpload={(fl) => uploadArt(fl)} onRemove={(f) => {
              // a job photo of this order is archived (kept, out of sight), like Remove under Notes & photos
              if (f.id.startsWith("jf-")) { void fetch("/api/jobs/files", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: f.id.slice(3), archived: true }) }).then((r) => { if (!r.ok) say("Couldn't remove the photo"); setFilesBump((k) => k + 1); }); return; }
              const a = art.find((x) => x.id === f.id); if (a) delArt(a);
            }}>
            {/* the job's notes & photos (one panel, Oct 15: there were two "Production files & notes") */}
            <JobFiles job={{ kind: "o", id: o.id }} bump={filesBump} inside onChanged={() => setFilesBump((k) => k + 1)} />
          </ProductionPanel>
          </div>
          <aside className="ed-aside">
            {/* every mockup save, and the customer's approval: opened?, remind, approved another way (Oct 16, Nick) */}
            {prodRole && (
              <div className="panel pm-side">
                <div className="panel-b">
                  <b>Production mockup</b>
                  <span className="faint">The real size, placement, inks and screens, confirmed by production, and what we did last time.</span>
                  <Link className="btn primary sm" href={`/shop/orders/${o.id}/production`}>Open production mockup</Link>
                </div>
              </div>
            )}
            {/* the customer's own separations, printed as sent (Nov 6, Nick: Tiger Blue sends his) */}
            <SuppliedFilms orderId={o.id} orderNumber={o.number} customerId={o.customer_id} onChanged={loadSide} />
            <ProofSide orderId={o.id} bump={proofs.length * 1000 + events.length} onChanged={loadSide} customer={cust?.name || cust?.company || ""} email={cust?.email || ""} />
            <JobLabor orderId={o.id} qty={o.qty} total={+o.total || 0} />
          </aside>
        </div>

        {/* Messages: the job's emails and texts, the customer's portal, calls & notes */}
        {/* Goods: its own tab (Oct 29, Nick: "move the goods panel up into its own part of the toolbar… orders, art production,
            then goods, messages") */}
        {/* the goods on the left, Where the goods are in a panel on the right (Nick, Nov 17 2026: "it's a right side panel") */}
        <div className="ed-grid" hidden={tab !== "goods"}>
          <div className="stack">
          {o.status !== "request" ? <OrderGoodsPanel orderId={o.id} wholesale={o.price_type === "wholesale" && o.type === "invoice"} customerId={o.customer_id} groups={o.groups} thumbUrls={thumbUrls} onPrints={(ids, fn) => patch((d) => { for (const g of d.groups) for (const im of g.imprints) if (ids.includes(im.id)) fn(im); })} />
            : <div className="faint" style={{ padding: 20 }}>Goods are tracked once the request is accepted.</div>}

          </div>
          <aside className="ed-aside">
            {o.status !== "request" && tab === "goods" && <GoodsGlance orderId={o.id} />}
          </aside>
        </div>
        <div className="ed-grid" hidden={tab !== "msg"}>
          <div className="stack">
            <JobTalk jobRef={`o:${o.id}`} onCount={setTalkN} />
            <OriginalJobTalk notes={o.notes} orderId={o.id} />
          </div>
          <aside className="ed-aside">
          <section className="panel" id="messages">
            <div className="panel-h"><h2>Customer portal</h2><Pill status={statusKey(o)} portal /></div>
            <div className="panel-b stack">
              {o.status !== "quote" && <div className="comm-sum">
                <div><span>Quote</span><b>{o.approved_at ? `Approved by ${o.approved_name || "customer"}` : o.sent_at ? `Sent ${fmtStamp(o.sent_at)}` : "In portal"}</b></div>
                {o.approved_at && <div><span>Approved</span><b>{fmtStamp(o.approved_at)}</b></div>}
                {proofs.length > 0 && <div><span>Proofs</span><b>{[proofs.filter((p) => p.status === "approved").length && `${proofs.filter((p) => p.status === "approved").length} approved`, pendingProofs && `${pendingProofs} waiting`, proofs.filter((p) => p.status === "changes").length && `${proofs.filter((p) => p.status === "changes").length} changes requested`].filter(Boolean).join(" · ")}</b></div>}
                <div><span>Messages</span><b>{messages.length ? `${messages.length} · last ${messages[messages.length - 1].author_type === "staff" ? "from you" : "from customer"} ${fmtStamp(messages[messages.length - 1].created_at)}` : "None yet"}</b></div>
              </div>}
              {o.status === "quote" ? (
                <>
                  <SendProofTool target={{ kind: "order", orderId: o.id }} label="Send to customer" before={beforeSend} onDone={afterSend} />
                </>
              ) : (
                <>
                  <div className="muted" style={{ fontSize: 13 }}>{o.sent_at ? `Sent ${fmtStamp(o.sent_at)}.` : "Visible in the customer's portal."} {o.approved_at ? `Approved by ${o.approved_name}.` : o.type === "quote" ? "Waiting for approval." : ""}</div>
                  <SendProofTool target={{ kind: "order", orderId: o.id }} label="Send to customer" primary={false} before={beforeSend} onDone={afterSend} />
                  <SendProofTool target={{ kind: "order", orderId: o.id }} mode="copy" onDone={say} />
                </>
              )}
              {o.status !== "quote" && (
                <div className="row">
                  <input type="text" readOnly value={portalLink} aria-label="Portal link" onFocus={(e) => e.target.select()} />
                  <button className="btn sm" type="button" onClick={() => navigator.clipboard?.writeText(portalLink).then(() => say("Link copied"))}>Copy</button>
                </div>
              )}
              {o.status !== "quote" && (
                <>
              <div className="lbl" style={{ marginTop: 4 }}>MESSAGES</div>
              {messages.length ? (
                <div className="thread">
                  {messages.map((m) => (
                    <div key={m.id} className={"msg " + (m.author_type === "staff" ? "me" : "them")}>
                      <div className="who">{m.author_type === "staff" ? "You" : m.author_name || m.author_email} · {fmtStamp(m.created_at)}</div><span className="msg-b">{m.body}</span>
                    </div>
                  ))}
                </div>
              ) : <div className="faint" style={{ fontSize: 13 }}>No messages yet. Customers can write to you from their portal.</div>}
              <div className="qr-row">
                <select aria-label="Quick reply" value="" onChange={(e) => { const k = e.target.value as TemplateKey; if (k) setDraftMsg(renderTemplate(k, tv).body); }}>
                  <option value="">Quick reply…</option>
                  {QUICK.map((k) => <option key={k} value={k}>{TEMPLATES[k].label}</option>)}
                </select>
                <span className="faint" style={{ fontSize: 11.5 }}>Fills the box below. Edit before sending.</span>
              </div>
              <div className="composer">
                <textarea aria-label="Message to customer" placeholder="Write to the customer…" value={draftMsg} onChange={(e) => setDraftMsg(e.target.value)} />
                <button className="btn primary" type="button" onClick={postMessage} disabled={!draftMsg.trim()}>Send</button>
              </div>
                </>
              )}
            </div>
          </section>
          <section className="panel">
            <div className="panel-h"><h2>Calls &amp; notes</h2><span className="faint" style={{ fontSize: 12 }}>Shop only</span></div>
            <div className="panel-b"><Timeline customerId={o.customer_id} orderId={o.id} compact /></div>
          </section>
          </aside>
        </div>

        {/* Payments */}
        {seesMoney && <div className="ed-grid" hidden={tab !== "pay"}>
          <div className="stack">
          <section className="panel money-only">
            <div className="panel-h"><h2>Payments</h2></div>
            <div className="panel-b stack">
              {payments.length ? <div>{payments.map((p) => (
                <div key={p.id} className="pay-row"><span>{fmtDate(p.paid_on)} · {p.method}{p.stripe_session_id ? " (online)" : ""}</span>
                  <span className="row"><b className="num">{money(p.amount)}</b>{canPay && <button className={"btn icon ghost sm" + (armed === "pay" + p.id ? " danger armed" : "")} type="button" aria-label="Remove payment" onClick={() => delPayment(p.id)}>✕</button>}</span></div>
              ))}</div> : <div className="faint" style={{ fontSize: 13 }}>No payments recorded.</div>}
              {canPay && <div className="pay-add">
                <MoneyField placeholder="Amount" aria-label="Payment amount" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} />
                <select aria-label="Payment method" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</select>
                <input type="date" aria-label="Payment date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
                <button className="btn" type="button" onClick={addPayment}>Record</button>
              </div>}
              {canPay && calc.balance > 0.004 && calc.total > 0 && (
                <div className="row">
                  <button className="btn sm" type="button" onClick={() => setPayAmt(((calc.total * settings.depositPct) / 100).toFixed(2))}>{settings.depositPct}% deposit</button>
                  <button className="btn sm" type="button" onClick={() => setPayAmt(calc.balance.toFixed(2))}>Full balance</button>
                </div>
              )}
              {canPay && String(o.status) !== "void" && <PayReadiness order={o as Order & { pay_mode?: string | null; pay_not_final?: boolean | null; pay_note?: string | null }} paid={calc.paid} depositPct={settings.depositPct} terms={cust?.payment_terms || "receipt"} deposit={Math.min(calc.balance, Math.round(calc.total * settings.depositPct) / 100)} />}
              {/* a card run or a check recorded: the one Receive a Payment tool, opened on this order (Nov 11, Nick) */}
              {canTake && calc.balance > 0.004 && o.customer_id && <a className="btn sm" href={`/shop/receive-payment?customer=${o.customer_id}&order=${o.id}`}>Receive a payment</a>}
            </div>
          </section>
          </div>
          <aside className="ed-aside">
          <section className="panel money-only">
            <div className="panel-h"><h2>Totals</h2><span className="faint num">{calc.qty} pcs</span></div>
            <div className="panel-b">
              <div className="totals">
                <div className="tr"><span>Line items</span><span>{money(calc.items - calc.finishing.reduce((a, f) => a + f.amount, 0))}</span></div>
                {calc.finishing.map((f) => <div className="tr" key={f.name + f.each}><span>{f.name} <span className="faint">{f.qty.toLocaleString()} × {money(f.each)}</span></span><span>{money(f.amount)}</span></div>)}
                <div className="tr"><span title={adjFee ? `Includes ${money(adjFee)} setup adjustment from Printavo` : undefined}>{setupWords(calc) ? `Setup (${setupWords(calc)})` : "Setup"}</span><span>{money(calc.setup + adjFee)}</span></div>
                {calc.materials ? <div className="tr"><span>2XL+ Materials Charge</span><span>{money(calc.materials)}</span></div> : null}
                {calc.fees - calc.shipping - adjFee ? <div className="tr"><span>Fees</span><span>{money(calc.fees - calc.shipping - adjFee)}</span></div> : null}
                {calc.hasShipping ? <div className="tr"><span>Shipping</span><span>{calc.freeShipping ? "Free" : money(calc.shipping)}</span></div> : null}
                <div className="tr"><span className="row" style={{ gap: 6 }}>Discount
                  <MoneyField min="0" aria-label="Discount" style={{ width: 66, padding: "3px 6px" }} placeholder="0"
                    value={(o.discount_type === "amt" ? o.discount_amt : o.discount_pct) || ""}
                    onChange={(e) => patch((d) => { const v = Math.max(0, +e.target.value || 0); if (d.discount_type === "amt") d.discount_amt = v; else d.discount_pct = Math.min(100, v); })} />
                  <select aria-label="Discount type" style={{ width: 52, padding: "3px 4px" }} value={o.discount_type === "amt" ? "amt" : "pct"}
                    onChange={(e) => patch((d) => { const v = d.discount_type === "amt" ? d.discount_amt || 0 : d.discount_pct || 0; d.discount_type = e.target.value === "amt" ? "amt" : "pct"; if (d.discount_type === "amt") { d.discount_amt = v; d.discount_pct = 0; } else { d.discount_pct = Math.min(100, v); d.discount_amt = 0; } })}>
                    <option value="pct">%</option><option value="amt">$</option>
                  </select></span><span>{calc.discount ? `−${money(calc.discount)}` : money(0)}</span></div>
                <div className="tr"><span className="row" style={{ gap: 6 }}>Tax <MoneyField aria-label="Tax rate percent" style={{ width: 66, padding: "3px 6px" }} placeholder={String(settings.taxRate)} value={o.tax_rate ?? ""} onChange={(e) => patch((d) => { d.tax_rate = e.target.value === "" ? null : +e.target.value; })} />%</span><span>{o.tax_exempt ? "Exempt" : money(calc.tax)}</span></div>
                <label className="check" style={{ fontSize: 12, color: "var(--ink-2)" }}><input type="checkbox" checked={o.tax_exempt} onChange={(e) => patch((d) => { d.tax_exempt = e.target.checked; })} /> Tax exempt</label>
                <div className="tr big"><span>Total{calc.shippingTbd ? <small className="faint" style={{ fontSize: 12, fontWeight: 400, marginLeft: 6 }}>+ shipping TBD</small> : null}</span><span>{money(calc.total)}</span></div>
                <div className="tr"><span>Paid</span><span>{money(calc.paid)}</span></div>
                <div className="tr bal"><span>{calc.balance < -0.004 ? "Credit (overpaid)" : "Balance due"}</span><span style={{ color: calc.balance > 0.004 ? "var(--ink)" : "var(--ok)" }}>{money(calc.balance)}</span></div>
              </div>
            </div>
          </section>
          </aside>
        </div>}

        {/* Where it came from: what the customer sent, word for word, beside the Job Center's view of the job (Nick, Nov 16
            2026, option A) */}
        {tab === "from" && <div className="ot-one"><OrderOrigin order={{ id: o.id, number: o.number, nickname: o.nickname || "", created_at: (o as unknown as { created_at: string }).created_at, due_date: o.due_date || null, customer_id: (o.customer_id as string | null) || null, status: o.status }} customer={cust?.company || cust?.name || ""} onSay={say} /></div>}

        {/* Activity */}
        <div className="ot-one" hidden={tab !== "act"}>
          <section className="panel">
            <div className="panel-h"><h2>History</h2></div>
            <div className="panel-b hist">
              {events.length ? events.filter((e) => seesMoney || e.kind !== "payment").map((e) => (
                <div key={e.id}>{e.kind === "status" ? <Pill status={e.detail} /> : <b>{EVENT_LABEL[e.kind] || e.kind}</b>}<span>{e.kind !== "status" && e.detail ? e.detail + " · " : ""}{fmtStamp(e.created_at)}</span></div>
              )) : <div>No activity yet.</div>}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

/** QuickBooks' mark, small, in QuickBooks green (the order's "in QuickBooks" check and the delete question) */
function QbMark() {
  return <QbLogo className="qb-mark" />;
}

/** loads the name and carrier of a customer's own EasyPost carrier account (customers.ship_on) once */
function OwnAcctLoad({ id, onLoad }: { id: string; onLoad: (a: { id: string; name: string; carrier: string }) => void }) {
  useEffect(() => {
    let live = true;
    fetch("/api/shipping/accounts").then((r) => r.json()).then((j) => {
      const a = (j.accounts || []).find((x: { id: string }) => x.id === id) as { id: string; description: string; readable: string } | undefined;
      if (live) onLoad({ id, name: a ? a.description || `${a.readable} account` : "their account", carrier: a && /ups/i.test(a.readable) ? "UPS" : "FedEx" });
    }).catch(() => { if (live) onLoad({ id, name: "their account", carrier: "FedEx" }); });
    return () => { live = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

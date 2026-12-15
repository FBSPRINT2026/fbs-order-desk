"use client";
import VersionTag from "@/components/VersionTag";
import { NEEDS_REPLY_FILTER } from "@/lib/messages";
import { newCustomer, newQuote } from "@/lib/quickNew";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { recordVisit, touchCurrent } from "@/lib/navTrail";
import { AppLaunch } from "@/components/AppStart";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import { mergeSettings } from "@/lib/pricing";
import { saveShortcuts, type Shortcut } from "@/app/shop/shortcut-actions";
import { applyDecisions, computeFollowUps, loadAssistantData, loadDecisions } from "@/lib/crm/followups";
import SearchInput from "@/components/SearchInput";
import { useRole } from "@/components/RoleContext";
import { sideOfMethod, useProdSide } from "@/lib/prodSide";
import { qboProblemCount } from "@/app/shop/qbo-order-actions";
import QbLogo from "@/components/QbLogo";
import { canOpen, ROLES } from "@/lib/roles";
import { needsDetails, ordersNeedingDetails } from "@/lib/productionDetails";
import { getInboxUnread } from "@/app/shop/mail-actions";
import { setViewAs } from "@/app/shop/view-as-actions";
import { isStationEmail, STATIONS, stationEmail, stationOf } from "@/lib/stations";
import { CREW_VIEWS } from "@/lib/crewView";
import SupportButton from "@/components/SupportButton";
import ScreenShareDock from "@/components/ScreenShare";
import { AddToCustomerHost } from "@/components/AddToCustomer";
import PasswordButton from "@/components/PasswordButton";
import TimeBubble from "@/components/time/TimeBubble";
import { useSticky } from "@/lib/useSticky";

const ICONS: Record<string, React.ReactNode> = {
  // First Shirts (the press's first-shirt checks; Dec 8 2026): a tee with a check
  shirtok: <svg viewBox="0 0 24 24"><path d="M8 3 3 6l2 5 2-1v11h10V10l2 1 2-5-5-3" /><path d="M8 3c1 2.5 7 2.5 8 0" /><path d="m9.5 14 2 2 3.5-4" /></svg>,
  // Work Orders (the color printer's page; Nov 13): a printer
  print: <svg viewBox="0 0 24 24"><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" /></svg>,
  home: <svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></svg>,
  inbox: <svg viewBox="0 0 24 24"><path d="M4 13l2.5-7h11L20 13v6H4z" /><path d="M4 13h4.5l1 2h5l1-2H20" /></svg>,
  assistant: <svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.6L18.5 9l-4.7 1.5L12 15l-1.8-4.5L5.5 9l4.7-1.4z" /><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z" /></svg>,
  necks: <svg viewBox="0 0 24 24"><path d="M8 3 3 6l2 5 2-1v11h10V10l2 1 2-5-5-3" /><path d="M8 3c1 2.5 7 2.5 8 0" /><path d="M8.5 7.5h7" /></svg>,
  qb: <QbLogo />,
  // a bank check: the Payroll Center (Oct 30, Nick: "a little dollar sign or a check symbol")
  // payday: a calendar page with a dollar sign (Oct 30, Nick picked it; the bill icon looked like the Artwork Builder's)
  boxlabel: <svg viewBox="0 0 24 24"><path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z" /><path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9" /><path d="M14.5 14l3.5-1.7" /></svg>,
  /* Sales → Receivables (Dec 14 2026): an invoice with a clock, money waiting */
  receivables: <svg viewBox="0 0 24 24"><path d="M6 3.5h9l3 3v6M6 3.5v17h7" /><path d="M9 8.5h6M9 12h4" /><circle cx="17.5" cy="17.5" r="4" /><path d="M17.5 15.5v2l1.4 1" /></svg>,
  takepay: <svg viewBox="0 0 24 24"><rect x="2.5" y="5.5" width="19" height="13" rx="2" /><path d="M2.5 9.5h19M6 14.5h4" /></svg>,
  contacts: <svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2" /><circle cx="12" cy="10" r="3" /><path d="M7.5 17.5c.8-2 2.5-3 4.5-3s3.7 1 4.5 3M2 7h2M2 12h2M2 17h2" /></svg>,
  moveport: <svg viewBox="0 0 24 24"><path d="M4 12h11M11 7l5 5-5 5" /><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4" /></svg>,
  payroll: <svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 9.5h17M8 3v4M16 3v4" /><path d="M13.7 12.3c-.3-.4-.9-.6-1.5-.6-.9 0-1.5.4-1.5 1.1 0 1.5 3.1.8 3.1 2.3 0 .7-.7 1.1-1.6 1.1-.7 0-1.2-.3-1.6-.7M12.2 11v.7M12.2 16.2v.7" /></svg>,
  incoming: <svg viewBox="0 0 24 24"><path d="M3 13l3-8h12l3 8v6H3z" /><path d="M3 13h5l1 3h6l1-3h5" /></svg>,
  orders: <svg viewBox="0 0 24 24"><path d="M7 3h10l3 3v15H4V3z" /><path d="M8 9h8M8 13h8M8 17h5" /></svg>,
  // a screen printing press seen from above: the center hub and its platens
  board: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.2" /><path d="M12 9.8V7M12 14.2V17M9.8 12H7M14.2 12H17" /><rect x="9.5" y="2.5" width="5" height="4.5" rx="1" /><rect x="9.5" y="17" width="5" height="4.5" rx="1" /><rect x="2.5" y="9.5" width="4.5" height="5" rx="1" /><rect x="17" y="9.5" width="4.5" height="5" rx="1" /></svg>,
  calendar: <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>,
  stores: <svg viewBox="0 0 24 24"><path d="M4 8h16l-1.2 11.2a1 1 0 0 1-1 .8H6.2a1 1 0 0 1-1-.8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>,
  proof: <svg viewBox="0 0 24 24"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><path d="M14 3v5h5" /><path d="m9 14 2 2 4-4" /></svg>,
  projects: <svg viewBox="0 0 24 24"><path d="M3 7h6l2 2h10v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /><path d="M3 7V5a1 1 0 0 1 1-1h5l2 2" /></svg>,
  customers: <svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .8 3.1 2.6 3.5 5.2" /></svg>,
  catalog: <svg viewBox="0 0 24 24"><path d="M8 3l-5 3 2 4 2-1v12h10V9l2 1 2-4-5-3c-.5 1.7-2 3-4 3S8.5 4.7 8 3z" /></svg>,
  team: <svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="3" /><circle cx="16.5" cy="9" r="2.5" /><path d="M2.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" /><path d="M14 14.3c.8-.4 1.6-.6 2.5-.6 2.2 0 3.9 1.5 4.5 4.3" /></svg>,
  clock: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
  clickup: <svg viewBox="0 0 24 24"><path d="M5 15.5l3.2-2.5c1.8 2.3 3.4 3.3 3.8 3.3s2-1 3.8-3.3l3.2 2.5c-2.6 3.4-5 4.9-7 4.9s-4.4-1.5-7-4.9z" /><path d="M7.5 9.5 12 5.6l4.5 3.9" /></svg>,
  // a t-shirt (the blanks we receive)
  cart: <svg viewBox="0 0 24 24"><path d="M3 4h2.5l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L21 8H6.6" /><circle cx="9.5" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" /></svg>,
  goods: <svg viewBox="0 0 24 24"><path d="M9 3.5L4 5.8 2.5 10.2l3.2 1.3.9-2.2V20.5h10.8V9.3l.9 2.2 3.2-1.3L20 5.8 15 3.5c-.4 1.6-1.6 2.6-3 2.6s-2.6-1-3-2.6z" /></svg>,
  shipping: <svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4v10l-9 4-9-4z" /><path d="M3 7l9 4 9-4M12 11v10" /></svg>,
  // a folded shirt going into a bag (fulfillment: folding, bagging, tags)
  fulfill: <svg viewBox="0 0 24 24"><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6a3 3 0 016 0v2" /><path d="M9 13h6" /></svg>,
  // a truck (outbound: ship, deliver, pickup)
  outbound: <svg viewBox="0 0 24 24"><path d="M2 6h11v10H2zM13 9h4l4 4v3h-8z" /><circle cx="6" cy="18" r="1.8" /><circle cx="17" cy="18" r="1.8" /></svg>,
  artwork: <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-8 9" /></svg>,
  spool: <svg viewBox="0 0 24 24"><path d="M6 3h12M6 21h12" /><path d="M8 3v18M16 3v18" /><path d="M8 7l8 2M8 11l8 2M8 15l8 2" /></svg>,
  artbuild: <svg viewBox="0 0 24 24"><rect x="3" y="4" width="13" height="13" rx="2" /><path d="M6 14l3-4 3 3 2-2" /><path d="M19 8v8M15 12h8" /></svg>,
  gang: <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" /><rect x="6" y="6" width="5" height="4" /><rect x="13" y="6" width="5" height="4" /><rect x="6" y="13" width="5" height="4" /><rect x="13" y="13" width="5" height="4" /></svg>,
  needle: <svg viewBox="0 0 24 24"><path d="M19 3 6.5 15.5" /><path d="M17.5 4.5l2 2" /><path d="M6.5 15.5 4 20l4.5-2.5" /><path d="M14 8c-3 1-6 2-7 6s4 5 7 2" /></svg>,
  search: <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.3-4.3" /></svg>,
  ink: <svg viewBox="0 0 24 24"><path d="M12 3c3.5 4.2 6 7.6 6 10.6A6 6 0 0 1 6 13.6C6 10.6 8.5 7.2 12 3z" /><path d="M9.5 14.5a2.6 2.6 0 0 0 2.5 2.5" /></svg>,
  chat: <svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></svg>,
  cal: <svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>,
  // a sparkle in a workbench tray: the AI Workbench
  ai: <svg viewBox="0 0 24 24"><path d="M12 3.5l1.6 4.2 4.2 1.6-4.2 1.6L12 15.1l-1.6-4.2-4.2-1.6 4.2-1.6z" /><path d="M3.5 15.5v3a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-3" /></svg>,
  bell: <svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>,
  details: <svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1" /><path d="M8.5 12.5l2.3 2.3 4.7-4.8" /></svg>,
  // crop marks around a registration target (Nick, Dec 2 2026: "a crop mark and symbol")
  film: <svg viewBox="0 0 24 24"><path d="M3 7h3V4M17 4v3h3M3 17h3v3M17 20v-3h3" /><circle cx="12" cy="12" r="3.6" /><path d="M12 6.5v11M6.5 12h11" /></svg>,
  seps: <svg viewBox="0 0 24 24"><rect x="3" y="3" width="12" height="12" rx="2" /><rect x="6" y="6" width="12" height="12" rx="2" /><rect x="9" y="9" width="12" height="12" rx="2" /></svg>,
  support: <svg viewBox="0 0 24 24"><path d="M4 13v-1a8 8 0 0 1 16 0v1" /><rect x="3" y="13" width="4" height="6" rx="1.5" /><rect x="17" y="13" width="4" height="6" rx="1.5" /><path d="M19 19c0 1.5-2 2.5-5 2.5" /></svg>,
  settings: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>,
};

const greet = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

/** shorter names for the tightest menu (two links a row) */
/** Shop Tools / Admin Tools tiles: a short name under each icon, two lines at most (Nov 11 2026, Nick); a tool not
 *  listed shows its own name (Dec 2 2026: Films had none) */
const TOOL_LBL: Record<string, string> = { "AI Workbench": "AI", "Order Goods": "Order", "Time Clock": "Time", "Gang Sheet Builder": "Gang", "Customer Artwork Builder": "Art", "Receive a Payment": "Payment", "Portal customers": "Portal", "QuickBooks": "QBO", "ClickUp Jobs": "ClickUp", "Payroll Center": "Payroll", "Necklines": "Necks", "Support": "Support" };
const SHORT: Record<string, string> = { "ClickUp Jobs": "ClickUp", "Merch Stores": "Stores", "Incoming Orders": "Incoming", "Shipping Center": "Shipping", "Goods & Receiving": "Receiving", "Order Goods": "Order", "Reorder Details": "Details", "Conversations": "Chats", "AI Workbench": "AI", "Thread Wall": "Threads", "Digitizing": "Digitize" };
/** the menu's tightness steps add up: step 2 has step 1's rules too */
const sdClass = (l: number) => "side-in" + [1, 2, 3].filter((k) => k <= l).map((k) => " sd-" + k).join("");

/**
 * A menu link that loads its page when the pointer reaches it, not as soon as it's on screen (Oct 31: every shop page
 * fetched all 25+ menu pages in the background as it opened, each a trip to the server, alongside its own data).
 */
function NavLink(props: React.ComponentProps<typeof Link>) {
  const router = useRouter();
  const href = typeof props.href === "string" ? props.href : "";
  const warm = () => { if (href) router.prefetch(href); };
  return <Link {...props} prefetch={false} onMouseEnter={(e) => { warm(); props.onMouseEnter?.(e); }} onFocus={(e) => { warm(); props.onFocus?.(e); }} />;
}

export default function ShopNav({ email, firstName, fullName = "", brand, shortcuts, people = [] }: { email: string; firstName: string; /** whose menu it is (the person viewed as, when viewing as someone) */ fullName?: string; brand: { sideLogoUrl: string; sideLogoWidth: number; sideTagline: string }; shortcuts: Shortcut[]; people?: { email: string; name: string; role: string }[] }) {
  const path = usePathname();
  // breadcrumbs (Oct 14): every page visited in this tab, with its address as you left it, for the "←" links
  useEffect(() => { recordVisit(path, window.location.pathname + window.location.search); }, [path]);
  useEffect(() => {
    // the email page keeps the open email in its address (replaceState): the trail keeps the latest
    const h = window.history as History & { __trail?: boolean };
    if (!h.__trail) {
      const orig = h.replaceState.bind(h);
      h.replaceState = (...a: Parameters<History["replaceState"]>) => { orig(...a); try { touchCurrent(); } catch { /* fine */ } };
      h.__trail = true;
    }
    // leaving a page by a link or a full load: its name (the customer's, the order's) as it shows now
    const keep = () => { try { touchCurrent(); } catch { /* fine */ } };
    document.addEventListener("click", keep, true);
    window.addEventListener("pagehide", keep);
    return () => { document.removeEventListener("click", keep, true); window.removeEventListener("pagehide", keep); };
  }, []);
  const { realRole, role, viewAs, perms, staffName } = useRole();
  const [vaErr, setVaErr] = useState("");
  // screen printing or embroidery (Oct 24): the switch under Production, and which of its tools show
  const [side, setSide, sideLocked] = useProdSide();
  const crew = !perms.money;
  const router = useRouter();
  const [quick, setQuick] = useState("");
  const [unread, setUnread] = useState(0);
  const [incoming, setIncoming] = useState(0);
  const [clickup, setClickup] = useState(0); // new jobs on the customers' ClickUp boards (ClickUp Jobs)
  useEffect(() => {
    const h = (e: Event) => setClickup(Number((e as CustomEvent).detail) || 0);
    window.addEventListener("fbs:clickup-count", h);
    return () => window.removeEventListener("fbs:clickup-count", h);
  }, []);
  const [qbProblems, setQbProblems] = useState(0); // QuickBooks sync problems (the owner's QB tool)
  // reorders waiting on production details, counted per side (SP / EMB / HP): the dot is only for the side you're on
  const [detailsBySide, setDetailsBySide] = useState<Record<string, number>>({});
  const details = detailsBySide[side] || 0;
  const [mailNew, setMailNew] = useState(0); // unread email in my Inbox
  const slowAt = useRef(0); // when the slower badges (email, Printavo) were last counted
  const fastAt = useRef(0); // when the menu's counts were last read (Nov 1: not again on every page change)
  // the menu folds to a strip of icons (a label pops up beside the one you point at); the arrow at the top opens it
  // back up to the full menu and folds it again
  const [miniSet, setMini] = useSticky<boolean>("nav.mini", true);
  // my Admin Tools share the Shop Tools spot (Oct 24, Nick: "where it says shop tools… put ADM and then SHOP, and then
  // it'll toggle between all my admin tools and then my shop tools"); remembered like the other switches
  const [toolSide, setToolSide] = useSticky<"shop" | "adm">("nav.tools", "shop");
  // each section folds to its everyday pages; the arrow on its heading drops the rest down (Nov 11 2026, Nick)
  const [salesAll, setSalesAll] = useSticky<boolean>("nav.salesAll", false);
  const [prodAll, setProdAll] = useSticky<boolean>("nav.prodAll", false);
  // a tool panel open on the right (Create order): the menu folds to icons for the room, and comes back as it was when
  // the panel closes (Oct 23, Nick: "automatically minimize the toolbar on the left until we close the reorder")
  const [docked, setDocked] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setDocked(!!(e as CustomEvent<{ open: boolean }>).detail?.open);
    window.addEventListener("fbs:dock", on);
    return () => window.removeEventListener("fbs:dock", on);
  }, []);
  // a narrow window (half the screen): the menu folds to icons by itself so the page keeps its room (Oct 31, Nick: "when
  // you go to half screen mode… auto collapse the left toolbar"); the arrow still opens it for as long as the window stays
  // narrow, and it's back to the setting it had when the window is wide again
  const [narrow, setNarrow] = useState(false), [narrowOpen, setNarrowOpen] = useState(false);
  useEffect(() => {
    const on = () => { const n = window.innerWidth < 1400; setNarrow(n); if (!n) setNarrowOpen(false); };
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const mini = miniSet || docked || (narrow && !narrowOpen);
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);
  const [todo, setTodo] = useState({ all: 0, urgent: 0 });
  const [hello, setHello] = useState("Hello");
  // the owner: how many support reports are waiting (the Support link's badge)
  const [support, setSupport] = useState(0);
  useEffect(() => {
    if (realRole !== "owner") return;
    createClient().from("support_issues").select("id", { count: "exact", head: true }).eq("status", "open").then((r) => { if (!r.error) setSupport(r.count || 0); });
  }, [realRole, path]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false); // phones: the menu slides open from the top bar
  // Report an issue closes the menu before it takes the screenshot
  useEffect(() => { const c = () => setOpen(false); window.addEventListener("fbs:close-menu", c); return () => window.removeEventListener("fbs:close-menu", c); }, []);
  useEffect(() => { setOpen(false); }, [path]);
  const [mine, setMine] = useState<Shortcut[]>(shortcuts || []);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<Shortcut | null>(null);
  // the small "+ Add Shortcut" button opens the two ways to add one (a pop-up state, not remembered)
  const [addOpen, setAddOpen] = useState(false);
  // desktop: the whole menu always fits the window height. As My Shortcuts grows, the main menu above tightens up
  // step by step (less spacing, then no greeting, then two links a row) so the shortcuts keep their room; only if
  // that's still not enough does everything scale down
  const sideRef = useRef<HTMLElement>(null), inRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ z: number; h: number; l: number }>({ z: 1, h: 0, l: 0 });
  useLayoutEffect(() => {
    const run = () => {
      const side = sideRef.current, el = inRef.current;
      if (!side || !el) return;
      if (window.innerWidth <= 820) { setFit({ z: 1, h: 0, l: 0 }); return; }
      const cs = getComputedStyle(side);
      const avail = side.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const prevZ = el.style.zoom, prevH = el.style.minHeight, prevC = el.className;
      el.style.zoom = "1"; el.style.minHeight = "0";
      let l = 0, need = 0;
      for (; l <= 3; l++) { el.className = sdClass(l); need = el.scrollHeight; if (need <= avail) break; }
      l = Math.min(l, 3);
      el.style.zoom = prevZ; el.style.minHeight = prevH; el.className = prevC;
      const z = need > avail ? Math.max(0.6, avail / need) : 1;
      setFit((f) => (Math.abs(f.z - z) < 0.005 && Math.abs(f.h - avail) < 1 && f.l === l ? f : { z, h: avail, l }));
    };
    run();
    window.addEventListener("resize", run);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(run) : null;
    if (ro && inRef.current) Array.from(inRef.current.children).forEach((c) => ro.observe(c));
    return () => { window.removeEventListener("resize", run); ro?.disconnect(); };
  }, [mine.length, editing, adding]);
  async function store(next: Shortcut[]) { setMine(next); await saveShortcuts(next); }
  // "Pin this page": the page you're on, named by its heading
  function pinHere() {
    const h1 = (document.querySelector("main h1")?.textContent || document.title || "Page").trim().slice(0, 40);
    setAdding({ label: h1, href: window.location.pathname + window.location.search });
  }
  useEffect(() => { setHello(greet()); const t = setInterval(() => setHello(greet()), 10 * 60 * 1000); return () => clearInterval(t); }, []);

  // Assistant badge: follow-ups due now (refreshed every few minutes, not on every click)
  useEffect(() => {
    let live = true;
    const run = async () => {
      try {
        const sb = createClient();
        const [data, st, dec, sg] = await Promise.all([
          loadAssistantData(sb),
          sb.from("settings").select("data").eq("id", 1).maybeSingle(),
          loadDecisions(sb),
          sb.from("ai_suggestions").select("status,snoozed_until,priority").neq("source", "rules").in("status", ["open", "snoozed"]).limit(1000),
        ]);
        const rows = (sg.data || []) as { status: string; snoozed_until: string | null; priority: number }[];
        const { open } = applyDecisions(computeFollowUps(data, mergeSettings(st.data?.data)), dec);
        const now = Date.now();
        const extra = rows.filter((r) => r.status === "open" || (r.snoozed_until && new Date(r.snoozed_until).getTime() <= now));
        if (live) setTodo({ all: open.length + extra.length, urgent: open.filter((x) => x.priority === 1).length + extra.filter((x) => x.priority === 1).length });
      } catch { /* the badge is a nice-to-have */ }
    };
    // first count a few seconds in, so the page's own data loads first (it reads every customer)
    const first = setTimeout(run, 4000);
    const t = setInterval(run, 5 * 60 * 1000);
    return () => { live = false; clearTimeout(first); clearInterval(t); };
  }, []);

  useEffect(() => {
    const sb = createClient();
    // the menu's counts at most every 15 seconds: clicking through pages read them all again on each page (Nov 1, speed)
    if (Date.now() - fastAt.current > 15_000) {
    fastAt.current = Date.now();
    sb.from("messages").select("id", { count: "exact", head: true }).is("hidden_at", null).eq("author_type", "customer").is("read_at", null).or(NEEDS_REPLY_FILTER)
      .then(({ count }) => setUnread(count || 0));
    sb.from("orders").select("id", { count: "exact", head: true }).is("discarded_at", null).eq("status", "request").not("submitted_at", "is", null)
      .then(({ count }) => setIncoming(count || 0));
    sb.from("clickup_tasks").select("id", { count: "exact", head: true }).eq("waiting", true)
      .then(({ count }) => setClickup(count || 0), () => null);
    ordersNeedingDetails<{ id: string; groups: { imprints?: { method?: string; confirm?: { size?: boolean; ink?: boolean } }[] }[] | null }>(sb, "id, groups").then((r) => {
      const n: Record<string, number> = {};
      for (const o of r) {
        const sides = new Set<string>();
        for (const g of o.groups || []) for (const im of g.imprints || []) if (needsDetails(im as Parameters<typeof needsDetails>[0])) sides.add(sideOfMethod(im.method));
        for (const k of sides) n[k] = (n[k] || 0) + 1;
      }
      setDetailsBySide(n);
    }, () => null);
    }
    // the slower badges at most once a minute, and after the page's own loading has had its turn (Oct 16: speed)
    const now = Date.now();
    if (now - slowAt.current < 60_000) return;
    const later = setTimeout(() => {
    slowAt.current = Date.now();
    getInboxUnread().then((r) => { if (r.ok) setMailNew(r.unread); }, () => null);
    if (realRole === "owner") qboProblemCount().then((r) => setQbProblems(r.n), () => null);
    }, 1200);
    return () => clearTimeout(later);
  }, [path, realRole]);

  // time clock issues (counted by TimeBubble): a badge on Time Clock in Shop Tools; clicking it just opens the Time
  // Clock page, where they're listed (Oct 20, Nick: "it should just pull up the screen… don't do any pop-up")
  const [timeCount, setTimeCount] = useState(0);
  useEffect(() => {
    setTimeCount((window as unknown as { __timeCount?: number }).__timeCount || 0);
    const h = (e: Event) => setTimeCount(Number((e as CustomEvent).detail) || 0);
    window.addEventListener("fbs:time-count", h);
    return () => window.removeEventListener("fbs:time-count", h);
  }, []);
  // the menu, in groups — each group's items are kept in alphabetical order
  const GROUPS: { title: string; items: [string, string, string][] }[] = [
    { title: "Sales", items: [["/shop/customers", "customers", "Customers"], ["/shop/jobs", "proof", "Job Center"], ["/shop/stores", "stores", "Merch Stores"], ["/shop/orders", "orders", "Orders"], ["/shop/projects", "projects", "Projects"], ["/shop/receivables", "receivables", "Receivables"]] },
    { title: "Production", items: [["/shop/artwork", "artwork", "Artwork"], ["/shop/employees", "team", "Employees"], ["/shop/board", "board", "Schedule"], ["/shop/work-orders", "print", "Work Orders"], ["/shop/first-shirts", "shirtok", "First Shirts"], ["/shop/inks", "ink", "Ink Room"], ["/shop/details", "details", "Reorder Details"], ["/shop/separations", "seps", "Separations"], ["/shop/threads", "spool", "Thread Wall"], ["/shop/embroidery", "needle", "Embroidery Hub"], ["/shop/digitizing", "needle", "Digitizing"], ["/shop/dst-finder", "search", "DST Finder"], ["/shop/gang-sheet", "gang", "Gang Sheets"]] },
    { title: "Shop Tools", items: [["/shop/ai", "ai", "AI Workbench"], ["/shop/films", "film", "Films"], ["/shop/order-goods", "cart", "Order Goods"], ["/shop/time", "clock", "Time Clock"], ["/shop/gang-sheet/builder", "gang", "Gang Sheet Builder"], ["/shop/art-builder", "artbuild", "Customer Artwork Builder"], ["/shop/receive-payment", "takepay", "Receive a Payment"], ["/shop/box-label", "boxlabel", "Labels"]] },
  ].map((g) => ({ ...g, items: [...g.items].sort((a, b) => a[2].localeCompare(b[2])) as [string, string, string][] }));
  const active = (href: string) => (href === "/shop" ? path === "/shop" : href === "/shop/board" ? path.startsWith("/shop/board") || path.startsWith("/shop/calendar") : href === "/shop/settings" ? path.startsWith("/shop/settings") || path.startsWith("/shop/catalog") : path.startsWith(href));


  // a tool someone doesn't have isn't in their menu at all (Oct 22, Nick: Claudia "is not going to see… the time clock
  // tool… employees… separations")
  // pages used now and then: tucked under each section's arrow (Nov 11 2026, Nick: "the ink room, the employees, the
  // artwork, they're not going to use that very often… merch stores or projects")
  const OCCASIONAL = ["/shop/stores", "/shop/projects", "/shop/artwork", "/shop/employees", "/shop/inks"];
  const FLOOR: [string, string, string][] = [["/shop/receiving", "goods", "Receiving"], ["/shop/fulfillment", "fulfill", "Fulfillment"], ["/shop/outbound", "outbound", "Outbound"]];
  const link = ([href, icon, label]: [string, string, string]) => !canOpen(href, perms) ? null : (
    <NavLink key={href} href={href} className={active(href) ? "on" : ""} title={mini ? undefined : label} data-tip={href === "/shop/time" && timeCount > 0 ? `${label}: ${timeCount} to fix` : label} aria-label={label}
      >
      {ICONS[icon]}<span className="lbl-t">{label}</span>{SHORT[label] && <span className="lbl-s" aria-hidden>{SHORT[label]}</span>}<span className="lbl-k" aria-hidden>{TOOL_LBL[label] || label}</span>
      {href === "/shop/assistant" && todo.all > 0 && <span className={"badge" + (todo.urgent ? "" : " soft")} title={`${todo.all} follow-up${todo.all === 1 ? "" : "s"}${todo.urgent ? `, ${todo.urgent} urgent` : ""}`}>{todo.urgent || todo.all}</span>}
      {href === "/shop/clickup" && clickup > 0 && <span className="badge" title={`${clickup} new ClickUp job${clickup === 1 ? "" : "s"} to process`}>{clickup}</span>}
      {href === "/shop/time" && timeCount > 0 && <span className="badge" title={`${timeCount} time clock issue${timeCount === 1 ? "" : "s"} to fix`}>{timeCount}</span>}
      {href === "/shop/settings/quickbooks" && qbProblems > 0 && <span className="badge" title={`${qbProblems} QuickBooks sync problem${qbProblems === 1 ? "" : "s"}: open to see why`}>{qbProblems}</span>}
      {href === "/shop/inbox" && mailNew > 0 && <span className="badge soft" title={`${mailNew} unread`}>{mailNew}</span>}
      {href === "/shop/details" && details > 0 && <span className="badge" title={`${details} reorder${details === 1 ? "" : "s"} waiting on production details`}>{details}</span>}
      {href === "/shop/jobs" && incoming > 0 && <span className="badge" title={`${incoming} order request${incoming === 1 ? "" : "s"} to review`}>{incoming}</span>}
      {href === "/shop/support" && support > 0 && <span className="badge" title={`${support} open support report${support === 1 ? "" : "s"}`}>{support}</span>}
      {href === "/shop" && unread > 0 && <span className="badge" title={`${unread} unread customer message${unread === 1 ? "" : "s"}`}>{unread}</span>}
    </NavLink>
  );

  // View as: binoculars, the list opens from the icon (Oct 16, Nick). In my own view it's in Admin Tools; while viewing
  // as someone the menu is exactly theirs, with the binoculars beside Add a shortcut to come back
  async function pickViewAs(v: string) {
    setVaErr("");
    if (v.startsWith("phone:")) {
      const r = await fetch("/api/viewas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ view: v.slice(6) }) }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      if (!r?.ok) { setVaErr((j as { error?: string }).error || "Couldn't open that phone view."); return; }
      window.location.assign("/crew"); return;
    }
    await setViewAs(v);
    const st = stationOf(v);
    if (st) window.location.assign(st.home); else window.location.reload();
  }
  const viewAsEl = (
          <span className={"nav-viewas" + (viewAs ? " on" : "")} data-tip={viewAs ? "Viewing as someone else: pick My view to go back" : "View as"}>
            <svg viewBox="0 0 24 24" aria-hidden><circle cx="6.5" cy="16" r="3.5" /><circle cx="17.5" cy="16" r="3.5" /><path d="M3.3 14.6 5 7a2 2 0 0 1 2-1.6h1A2 2 0 0 1 10 7.4v6.4" /><path d="M20.7 14.6 19 7a2 2 0 0 0-2-1.6h-1a2 2 0 0 0-2 2v6.4" /><path d="M10 11.5h4" /></svg>
            <span className="lbl-t">{viewAs ? "Viewing as someone else" : "View as…"}</span>
            <select className={"side-viewas" + (viewAs ? " on" : "")} value={viewAs} title="View as: see the shop the way someone else does (you stay signed in as you)" aria-label="View as"
              onChange={(e) => void pickViewAs(e.target.value)} data-notranslate>
              <option value="">View as…</option>
              {people.filter((p) => p.email !== email && !isStationEmail(p.email)).length > 0 && <optgroup label="People">{people.filter((p) => p.email !== email && !isStationEmail(p.email)).map((p) => <option key={p.email} value={p.email}>{p.name || p.email} · {ROLES.find((r) => r.v === p.role)?.label || p.role}</option>)}</optgroup>}
              {/* the shop computers and the crew's phones (Nov 15, Nick: "view as press or view as receiving… so I can work on
                  those today"): a computer opens on its own page with its own menu; a phone opens the crew menu as the first
                  person with that view (look only, 2 hours) */}
              <optgroup label="Shop computers">{STATIONS.map((st) => <option key={st.key} value={stationEmail(st)}>{st.name} · {st.label}</option>)}</optgroup>
              <optgroup label="Phones">{CREW_VIEWS.map((v) => <option key={v.id} value={`phone:${v.id}`}>{v.label} phone</option>)}</optgroup>
              <optgroup label="Roles">{ROLES.filter((r) => r.v !== "owner").map((r) => <option key={r.v} value={r.v}>{r.label}</option>)}</optgroup>
              {viewAs && <option value="">← My view (Owner)</option>}
            </select>
            {vaErr && <span className="nav-viewas-err" role="alert">{vaErr}</span>}
          </span>
  );
  // my Admin Tools (shown in the Shop Tools spot when ADM is picked): the same size as the shop tools
  const adminTools = <>
    {/* QuickBooks: straight to its settings, with the sync button and the list of anything that didn't sync (Oct 24, Nick) */}
    {link(["/shop/settings/quickbooks", "qb", "QuickBooks"])}
    {/* the customers' ClickUp boards: Nick only now (Nov 3, Nick: "remove the ClickUp tool from everybody's view except mine") */}
    {link(["/shop/clickup", "clickup", "ClickUp Jobs"])}
    {/* Portal customers (the rollout: moving customers over) is off the menu (Nick, Dec 3 2026: "hide the portal
        customer rollout tool"); the page still opens at /shop/customers/contacts */}
    
    {/* payday: W-2 hours for QuickBooks Payroll, contractor checks, paycheck advances (Oct 30, Nick) */}
    {link(["/shop/payroll", "payroll", "Payroll Center"])}
    {/* where every drop is measured from, checked once per garment photo (Oct 20, Nick) */}
    {link(["/shop/necklines", "necks", "Necklines"])}
    {/* the owner: the Support page with everyone's reports (Report an issue is down by Sign out, for everyone) */}
    {link(["/shop/support", "support", "Support"])}
    {/* View as (binoculars): here in my own view; while viewing as someone it moves to the bottom row */}
    {realRole === "owner" && !viewAs && viewAsEl}
  </>;
  return (
    <>
    {/* the Home Screen app: straight to the page chosen for this phone (Oct 15, Nick: open right to my email) */}
    <AppLaunch />
    <aside className={"side" + (mini ? " mini" : "")} ref={sideRef}
      onMouseOver={(e) => {
        const el = (e.target as HTMLElement).closest?.("[data-tip]") as HTMLElement | null;
        // the folded menu, and the Shop Tools icons (always icons now): their name pops up beside them
        if (!el || (!mini && !el.closest(".nav-tools, .side-user"))) { setTip(null); return; }
        const r = el.getBoundingClientRect();
        setTip({ text: el.dataset.tip || "", top: r.top + r.height / 2, left: r.right + 10 });
      }}
      onMouseLeave={() => setTip(null)}>
      {/* the menu's right edge is the switch: click it to open the full menu or fold it to icons */}
      <button type="button" className="side-edge" onClick={() => { if (docked) setDocked(false); else if (narrow) { if (mini) { setNarrowOpen(true); setMini(false); } else setNarrowOpen(false); } else setMini(!miniSet); setTip(null); }}
        title={mini ? "Show the full menu" : "Fold the menu to icons"} aria-label={mini ? "Show the full menu" : "Fold the menu to icons"} aria-expanded={!mini}>
        <span className="side-edge-k" aria-hidden><svg viewBox="0 0 24 24">{mini ? <path d="M9 6l6 6-6 6" /> : <path d="M15 6l-6 6 6 6" />}</svg></span>
      </button>
      {/* drawn on the page itself (not inside the menu), so nothing on the page can cover it */}
      {tip && tip.text && typeof document !== "undefined" && createPortal(<div className="side-tip" role="tooltip" style={{ top: tip.top, left: tip.left }}>{tip.text}</div>, document.body)}
      <div className={sdClass(fit.l)} ref={inRef} style={fit.h ? { zoom: fit.z, minHeight: fit.h / fit.z } : undefined}>
      <NavLink href="/shop" className="brand brand-logo" title="Home">
        {brand.sideLogoUrl ? <img src={brand.sideLogoUrl} alt="FBS" style={{ width: brand.sideLogoWidth || 64 }} /> : <b>FBS</b>}
        {brand.sideTagline && <span className="tag-desk">{brand.sideTagline}</span>}
        {/* phones: "On the go", moving (Oct 15, Nick) */}
        <span className="tag-go" aria-hidden><span className="tag-k" data-notranslate>{[...(brand.sideTagline || "Shop Management")].map((ch, i) => <span key={i}>{ch === " " ? "\u00a0" : ch}</span>)}</span><i className="go-lines"><b /><b /><b /></i><em>On the go</em></span>
      </NavLink>
      <button type="button" className="side-menu-btn" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        {open ? <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg> : <svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg>}
      </button>
      <div className={"side-drawer" + (open ? " open" : "")}>
      <div className="side-hello">{hello}{firstName ? `, ${firstName}` : ""}</div>
      <form className="side-search" role="search" onSubmit={(e) => { e.preventDefault(); const t = q.trim(); if (t) router.push(`/shop/search?q=${encodeURIComponent(t)}`); }}>
        <svg className="side-ai" viewBox="0 0 24 24" aria-hidden><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 15.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z" /></svg>
        <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask or search" aria-label="Ask AI or search orders, customers, artwork, shipments"
          onDictated={(t) => { const x = t.trim(); if (x) router.push(`/shop/search?q=${encodeURIComponent(x)}`); }} />
      </form>
      <nav className="nav">
        {link(["/shop", "home", "My Day"])}
        {link(["/shop/inbox", "inbox", "Email"])}
        {link(["/shop/my-calendar", "cal", "Calendar"])}
        {(crew ? [GROUPS[1], GROUPS[0], GROUPS[2]] : GROUPS).filter((g) => [...g.items, ...(g.title === "Production" ? FLOOR : [])].some(([href]) => canOpen(href, perms))).map((g) => (
          <div key={g.title} className={"nav-g nav-g-" + g.title.toLowerCase().replace(/\s+/g, "") + (g.title === "Production" ? ` side-${side}` : "")}>
            <div className={"nav-h nav-h-" + g.title.toLowerCase().replace(/\s+/g, "")}>{g.title === "Shop Tools" && role === "owner" && toolSide === "adm" ? "Admin Tools" : g.title}
              {(g.title === "Sales" || g.title === "Production") && <button type="button" className={"nav-fold" + ((g.title === "Sales" ? salesAll : prodAll) ? " open" : "")} aria-expanded={g.title === "Sales" ? salesAll : prodAll} title={(g.title === "Sales" ? salesAll : prodAll) ? "Show only the everyday pages" : "Show every page"} onClick={() => (g.title === "Sales" ? setSalesAll(!salesAll) : setProdAll(!prodAll))}><svg viewBox="0 0 12 12"><path d="M3 4.5l3 3 3-3" /></svg></button>}
              {/* screen printing, embroidery or heat press: SP / EMB / HP on the right of the heading. The picked one shows in
                  its side's color (blue / salmon / orange), and so does the menu's picked item. */}
              {g.title === "Production" && !sideLocked && canOpen("/shop/threads", perms) && canOpen("/shop/inks", perms) && (
                <span className="prod-side" role="radiogroup" aria-label="Screen printing, embroidery or heat press" data-notranslate>
                  {([["screen", "SP", "Screen printing"], ["embroidery", "EMB", "Embroidery"], ["heat", "HP", "Heat press"]] as const).map(([k, l, t]) => (
                    <button key={k} type="button" role="radio" aria-checked={side === k} className={side === k ? "on" : ""} title={t} onClick={() => setSide(k)}>{l}</button>
                  ))}
                </span>
              )}
              {g.title === "Shop Tools" && role === "owner" && (
                <span className="prod-side" role="radiogroup" aria-label="Admin tools or shop tools" data-notranslate>
                  {([["adm", "ADM", "Admin tools"], ["shop", "SHOP", "Shop tools"]] as const).map(([k, l, t]) => (
                    <button key={k} type="button" role="radio" aria-checked={toolSide === k} className={toolSide === k ? "on" : ""} title={t} onClick={() => setToolSide(k)}>{l}</button>
                  ))}
                </span>
              )}
            </div>
            {g.title === "Shop Tools"
              ? <div className="nav-tools">{role === "owner" && toolSide === "adm" ? adminTools : g.items.map(link)}</div>
              : g.items.filter(([href]) => href !== "/shop/details" || details > 0 || path.startsWith("/shop/details"))
                  // each side's own tools: separations and inks for screen printing, digitizing and threads for embroidery, neither for heat press
                  // folded: only the everyday pages (and whichever page you're on)
                  .filter(([href]) => mini || !(((g.title === "Sales" && !salesAll) || (g.title === "Production" && !prodAll)) && OCCASIONAL.includes(href) && !path.startsWith(href)))
                  .filter(([href]) => g.title !== "Production" || !(side === "embroidery" ? ["/shop/separations", "/shop/inks", "/shop/gang-sheet"] : side === "heat" ? ["/shop/separations", "/shop/inks", "/shop/digitizing", "/shop/threads", "/shop/embroidery", "/shop/dst-finder"] : ["/shop/digitizing", "/shop/threads", "/shop/gang-sheet", "/shop/embroidery", "/shop/dst-finder"]).includes(href))
                  .map(link)}
            {/* the shop floor (Nov 11 2026, Nick): Receiving, Fulfillment and Outbound are the same whatever SP / EMB / HP is
                picked, so they sit together at the bottom of Production on a slightly lighter block */}
            {g.title === "Production" && FLOOR.some(([href]) => canOpen(href, perms)) && <div className="nav-floor" title="Same for screen print, embroidery and heat press">{FLOOR.map(link)}</div>}
          </div>
        ))}
      </nav>
      {/* my shortcuts: each admin's own quick links (customers, reports, dashboards, outside sites). Nothing shows until
          there's one: just a small "+ Add Shortcut" at the bottom. */}
      {(mine.length > 0 || adding || addOpen) && (
      <div className="nav-g nav-mine">
        <div className="nav-h">My Shortcuts</div>
        <nav className="nav">
          {mine.map((m, i) => (
            <div key={i} className="nav-mine-i">
              {/^https?:/i.test(m.href)
                ? <a href={m.href} target="_blank" rel="noreferrer" title={m.href}><svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" /></svg><span className="lbl-t">{m.label}</span></a>
                : <NavLink href={m.href} className={path === m.href.split("?")[0] ? "on" : ""} title={m.href}><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z" /></svg><span className="lbl-t">{m.label}</span></NavLink>}
              {editing && <span className="nav-mine-x">
                <button type="button" title="Move up" disabled={!i} onClick={() => { const n = [...mine]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; store(n); }}>↑</button>
                <button type="button" title="Rename" onClick={() => { const l = prompt("Name for this shortcut", m.label); if (l && l.trim()) store(mine.map((x, j) => (j === i ? { ...x, label: l.trim() } : x))); }}>✎</button>
                <button type="button" title="Remove" onClick={() => store(mine.filter((_, j) => j !== i))}>✕</button>
              </span>}
            </div>
          ))}
        </nav>
        {adding ? (
          <form className="nav-add" onSubmit={(e) => { e.preventDefault(); if (adding.label.trim() && adding.href.trim()) { store([...mine, { label: adding.label.trim(), href: adding.href.trim() }]); setAdding(null); setAddOpen(false); } }}>
            <input value={adding.label} onChange={(e) => setAdding({ ...adding, label: e.target.value })} placeholder="Name" aria-label="Shortcut name" autoFocus />
            <input value={adding.href} onChange={(e) => setAdding({ ...adding, href: e.target.value })} placeholder="/shop/customers/… or https://…" aria-label="Shortcut link" />
            <div className="row" style={{ gap: 6 }}><button type="submit" className="btn primary sm">Add</button><button type="button" className="btn ghost sm" style={{ color: "inherit" }} onClick={() => { setAdding(null); setAddOpen(false); }}>Cancel</button></div>
          </form>
        ) : addOpen ? (
          <div className="nav-add-btns"><button type="button" onClick={() => { pinHere(); setAddOpen(false); }}>+ Pin this page</button><button type="button" onClick={() => setAdding({ label: "", href: "" })}>+ Add a link</button><button type="button" onClick={() => setAddOpen(false)}>Cancel</button></div>
        ) : (
          <div className="nav-add-btns"><button type="button" onClick={() => setAddOpen(true)}>+ Add</button><button type="button" onClick={() => setEditing((x) => !x)}>{editing ? "Done" : "Edit"}</button></div>
        )}
      </div>
      )}
      <div className="side-user">
        {/* the version for everyone, just above Sign out (Oct 22, Nick: "on Jose's computer I can't see if you've
            updated… just above the log out button"); it takes no room, so the bottom bar stays where it was. The
            owner has it on the Admin Tools line. */}
        {/* everyone, me included (Oct 24, Nick: "move the version… to where it is for everybody else") */}
        {/* one row (Nov 1, Nick: the buttons "interact with the refresh weird"): +Q (salmon) and +C (orange) at the left,
            the version at the right; a new version shows as its number in blue */}
        <span className="nav-foot">
          {perms.quotes && <button type="button" className="nav-qk q" title="New quote" aria-label="New quote" disabled={!!quick} onClick={() => { setQuick("q"); newQuote((h) => router.push(h)).catch((e) => alert(e instanceof Error ? e.message : String(e))).finally(() => setQuick("")); }}>+ Q</button>}
          {canOpen("/shop/customers", perms) && perms.editCustomers && <button type="button" className="nav-qk c" title="New customer" aria-label="New customer" disabled={!!quick} onClick={() => { setQuick("c"); newCustomer((h) => router.push(h)).catch((e) => alert(e instanceof Error ? e.message : String(e))).finally(() => setQuick("")); }}>+ C</button>}
          <span className="nav-ver-all"><VersionTag /></span>
        </span>
        {/* you: your initials in a circle (Oct 16, Nick: "NM for Nick McCoy… don't put the email") */}
        {/* you: your initials, and Settings under them; clicking opens Settings (Oct 16, Nick) */}
        {(() => {
          const full = (fullName || people.find((p) => p.email === email)?.name || firstName || email.split("@")[0]).trim();
          const ini = full.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?";
          // option E (Oct 16, Nick): one small pill, your initials and a gear
          const inner = <><b className="side-who-c">{ini}</b><svg className="side-gear" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg></>;
          return canOpen("/shop/settings", perms)
            ? <NavLink href="/shop/settings" className={"side-who" + (active("/shop/settings") ? " on" : "")} title={`${full} · ${email}: Settings`} aria-label={`Settings (signed in as ${full})`}>{inner}</NavLink>
            : <span className="side-who solo" title={`${full} · ${email}`} aria-label={`Signed in as ${full}`}><b className="side-who-c">{ini}</b></span>;
        })()}
        <div className="side-user-r">
          {realRole === "owner" && viewAs && viewAsEl}
          {/* add a shortcut: everyone, left of Report an issue (Oct 16, Nick) */}
          <button type="button" className="nav-add-sc" onClick={() => { setAddOpen(true); setAdding(null); }} data-tip="Add a shortcut" aria-label="Add a shortcut: your own quick links"><svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z" /><path d="M12 7v6M9 10h6" /></svg><span className="lbl-t">Add a shortcut</span></button>
          {/* report a problem with a screenshot: everyone, beside Sign out (Oct 16, Nick) */}
          <SupportButton email={email} />
          {/* screen sharing for Support (Oct 26): the share bar, Nick's "Join" cards and the viewer */}
          <ScreenShareDock email={email} name={staffName || ""} owner={realRole === "owner"} />
          {/* the Add to customer box, opened from any email (Oct 26) */}
          <AddToCustomerHost />
          {/* set your own password for signing in (Oct 22, Nick) */}
          <PasswordButton />
          {/* sign out: a door with an arrow going out (Oct 16, Nick) */}
          <form action="/auth/signout" method="post"><button className="side-out" type="submit" data-tip="Sign out" aria-label="Sign out"><svg viewBox="0 0 24 24" aria-hidden><path d="M13 12v.01" /><path d="M3 21h18" /><path d="M5 21V5a2 2 0 0 1 2-2h7.5" /><path d="M17 13.5V21" /><path d="M14 7h7" /><path d="M18 4l3 3-3 3" /></svg></button></form>
        </div>
      </div>
      </div>
      </div>
    </aside>
    {/* time clock issues for the people who run it: a little bubble at the top right (Oct 20, Nick) */}
    <TimeBubble />
    </>
  );
}

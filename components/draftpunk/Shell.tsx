"use client";
import FermTasks from "./FermTasks";
import BrewBar from "./BrewBar";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Icon from "./icons";
import { APP_VERSION } from "@/lib/version";
import { fermentingNow, type FermBrew } from "@/lib/draftpunk/fermenting";

/**
 * DraftPunk's frame, laid out like BeerSmith: the "folders" down the left (a bottom tab bar on a phone), the work on the
 * right. Ctrl/Cmd+S (or F2) saves whatever screen is open; the screen listens for "dp-save".
 */
// the side menu in sections (Nick, Dec 3 2026: "recipes would be recipes, assistant, best ever… brewery and equipment
// and ingredients as one… organized by topic and has some more to it"): each item can carry a count or a live line
type Item = { href: string; label: string; icon: string; key?: string };
const GROUPS: { title: string; items: Item[] }[] = [
  { title: "Recipes", items: [
    { href: "/draftpunk?tab=mine", label: "My recipes", icon: "recipes", key: "recipes" },
    { href: "/draftpunk?tab=beersmith", label: "From BeerSmith", icon: "archive", key: "archive" },
    { href: "/draftpunk?tab=books", label: "Book recipes", icon: "archive", key: "books" },
    { href: "/draftpunk/workshop", label: "Workshop", icon: "spark" },
  ] },
  { title: "Brewing", items: [
    { href: "/draftpunk/brews", label: "Brew days", icon: "calendar" },
    { href: "/draftpunk/fermenting", label: "Fermenting", icon: "flask" },
    { href: "/draftpunk/competitions", label: "Competitions", icon: "medal" },
    { href: "/draftpunk/blog", label: "Blog", icon: "blog" },
  ] },
  { title: "Brewery", items: [
    { href: "/draftpunk/equipment", label: "Equipment", icon: "equip" },
    { href: "/draftpunk/inventory", label: "Ingredients", icon: "stock" },
  ] },
  { title: "More", items: [
    { href: "/draftpunk/tools", label: "Tools", icon: "tools" },
    { href: "/draftpunk/club", label: "Club", icon: "club" },
    { href: "/draftpunk/nutrition", label: "Nutrition", icon: "share" },
  ] },
];
const NAV = GROUPS.flatMap((g) => g.items);
type Status = Record<string, { x?: string; pill?: string; sub?: string }>;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayName = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" });

/** the menu's live lines: recipe counts, the next brew day, what's fermenting, what's out, the chambers (kept 5 minutes) */
function useSideStatus() {
  const [st, setSt] = useState<Status>({});
  useEffect(() => {
    try { const c = JSON.parse(sessionStorage.getItem("dp:side") || "null"); if (c && Date.now() - c.at < 300000) { setSt(c.st); return; } } catch { /* fine */ }
    (async () => {
      const sb = createClient();
      const { data: u } = await sb.auth.getUser();
      const me = u.user?.id;
      if (!me) return;
      const today = iso(new Date()), back = iso(new Date(Date.now() - 70 * 86400000));
      const [rc, ac, bk, nx, fb, out, cr, kg] = await Promise.all([
        sb.from("dp_recipes").select("id", { count: "exact", head: true }).eq("owner_id", me),
        sb.from("dp_archive").select("id", { count: "exact", head: true }).eq("owner_id", me),
        sb.from("dp_refs").select("id", { count: "exact", head: true }).neq("collection", "NHC"),
        sb.from("dp_brews").select("brewed_on, plan, recipe_snapshot->name").eq("owner_id", me).eq("status", "planned").gte("brewed_on", today).order("brewed_on").limit(1),
        sb.from("dp_brews").select("id, brewed_on, status, measured, recipe_snapshot->name, recipe_snapshot->ferment").eq("owner_id", me).eq("status", "brewed").or(`brewed_on.gte.${back},measured->>chamberId.not.is.null`).order("brewed_on", { ascending: false }),
        sb.from("dp_ingredients").select("id", { count: "exact", head: true }).eq("owner_id", me).not("in_stock", "is", null).lte("in_stock", 0),
        sb.from("dp_readings").select("temp_f, read_at").eq("owner_id", me).not("chamber_id", "is", null).order("read_at", { ascending: false }).limit(1),
        sb.from("dp_kegs").select("brew_id").eq("owner_id", me).not("brew_id", "is", null),
      ]);
      const s: Status = {};
      if (rc.count) s.recipes = { x: String(rc.count) };
      if (ac.count) s.archive = { x: String(ac.count) };
      if (bk.count) s.books = { x: String(bk.count) };
      const n = (nx.data || [])[0] as { brewed_on: string; plan: { label?: string }; name: string } | undefined;
      if (n) s.next = { pill: n.brewed_on === today ? "Today" : dayName(n.brewed_on), sub: `Next: ${n.name}${n.plan?.label ? ` ${n.plan.label}` : ""}` };
      // still in the fermenter: brewed within its own fermentation schedule
      const ferm = fermentingNow((fb.data || []) as (FermBrew & { id: string; name: string; ferment: { days?: number; tempF?: number }[] | null })[], ((kg.data || []) as { brew_id: string }[]).map((x) => x.brew_id));
      if (ferm.length) {
        const f = ferm[0], day = Math.max(1, Math.floor((Date.now() - new Date(f.brewed_on + "T12:00:00").getTime()) / 86400000) + 1);
        const { data: rd } = await sb.from("dp_readings").select("temp_f").eq("brew_id", f.id).order("read_at", { ascending: false }).limit(1);
        const t = (rd || [])[0]?.temp_f ?? f.ferment?.[0]?.tempF;
        s.ferm = { x: String(ferm.length), sub: `${f.name}${t ? ` · ${Math.round(Number(t))}°F` : ""} · day ${day}` };
      }
      if (out.count) s.low = { x: `${out.count} out` };
      const c = (cr.data || [])[0];
      if (c?.temp_f != null && Date.now() - new Date(c.read_at).getTime() < 6 * 3600000) s.chamber = { x: `${Math.round(Number(c.temp_f))}°F` };
      setSt(s);
      try { sessionStorage.setItem("dp:side", JSON.stringify({ at: Date.now(), st: s })); } catch { /* fine */ }
    })();
  }, []);
  return st;
}

export default function Shell({ name, children }: { name: string; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.key === "s" && (e.metaKey || e.ctrlKey)) || e.key === "F2") { e.preventDefault(); window.dispatchEvent(new Event("dp-save")); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  // the look: Brew Lab unless this brewer picked another on this device
  // Taproom with Figtree is the look now (Nick, Dec 3 2026); a device still on the old Brew Lab default moves to it once
  const [theme, setTheme] = useState("taproom");
  useEffect(() => { try { const t = localStorage.getItem("dp:theme"); const moved = localStorage.getItem("dp:theme-v2"); if (t && (moved || t !== "lab")) setTheme(t); localStorage.setItem("dp:theme-v2", "1"); } catch { /* default */ } }, []);
  // the phone's keyboard (Nick, Dec 6 2026: "the menu is not sticking to the bottom"): iPhone Safari leaves bars pinned
  // to the bottom where they sat with the keyboard up. While a keyboard is open the bottom menu and ✦ step aside; when it
  // closes they come back and the page is nudged so Safari puts them at the bottom again.
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(".dp-app");
    if (!el) return;
    // only a box being typed in brings the keyboard up (not scrolling, Safari's bars or a zoom, which also change the
    // visible height: Nick, Dec 6 2026, "I keep losing it")
    const typing = () => { const a = document.activeElement as HTMLElement | null; if (!a) return false; if (a.isContentEditable || a.tagName === "TEXTAREA") return true; if (a.tagName !== "INPUT") return false; return !["checkbox", "radio", "range", "file", "button", "submit", "color"].includes((a as HTMLInputElement).type); };
    const phone = () => window.matchMedia("(max-width: 760px)").matches;
    const on = () => { if (phone() && typing()) el.classList.add("dp-kb"); };
    const off = () => setTimeout(() => {
      if (typing()) return;
      if (el.classList.contains("dp-kb")) { el.classList.remove("dp-kb"); requestAnimationFrame(() => window.scrollTo(window.scrollX, window.scrollY)); }
    }, 300);
    // where the screen really ends (Nick, Dec 6 2026: "it should just stick to the bottom"): iPhone Safari moves the
    // bottom of a fixed bar when its own bars collapse or the page bounces, so the menu is placed from the top at the
    // visible screen's bottom edge, measured on every scroll and resize
    const vv = window.visualViewport;
    let raf = 0;
    const place = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const b = vv ? vv.offsetTop + vv.height : window.innerHeight; el.style.setProperty("--dp-vvb", `${Math.round(b)}px`); }); };
    place();
    vv?.addEventListener("resize", place); vv?.addEventListener("scroll", place); window.addEventListener("scroll", place, { passive: true }); window.addEventListener("resize", place);
    window.addEventListener("focusin", on); window.addEventListener("focusout", off);
    return () => { window.removeEventListener("focusin", on); window.removeEventListener("focusout", off); el.classList.remove("dp-kb"); vv?.removeEventListener("resize", place); vv?.removeEventListener("scroll", place); window.removeEventListener("scroll", place); window.removeEventListener("resize", place); cancelAnimationFrame(raf); };
  }, []);
  useEffect(() => { const el = document.querySelector<HTMLElement>(".dp-app"); if (el) el.dataset.theme = theme; try { localStorage.setItem("dp:theme", theme); } catch { /* fine */ } }, [theme]);
  // the club's top award (its picture as the club was given it, from the trophy case) under the name on every page
  const [award, setAward] = useState<{ title: string; year: number | null; image: string } | null>(null);
  useEffect(() => {
    try { const c = sessionStorage.getItem("dp:award"); if (c && c !== "null") { setAward(JSON.parse(c)); return; } } catch { /* fine */ }
    createClient().from("dp_awards").select("title, year, image, place").neq("image", "").order("year").then(({ data }) => {
      const a = (data || []).sort((x, y) => Number(y.place === "ninkasi") - Number(x.place === "ninkasi"))[0];
      const v = a ? { title: a.title as string, year: a.year as number | null, image: a.image as string } : null;
      setAward(v); try { sessionStorage.setItem("dp:award", JSON.stringify(v)); } catch { /* fine */ }
    });
  }, []);
  const side = useSideStatus();
  const [open, setOpen] = useState(false);
  const signOut = async () => { await createClient().auth.signOut({ scope: "local" }); router.push("/draftpunk"); router.refresh(); };
  // which recipe tab is showing (My recipes / From BeerSmith), read after load so the server and browser draw the same menu
  const [tab, setTab] = useState<string | null>(null);
  useEffect(() => { try { setTab(new URLSearchParams(window.location.search).get("tab") || localStorage.getItem("dp:recipes-src")); } catch { /* fine */ } }, [path]);
  const on = (href: string) => {
    const [p, q] = href.split(/[?#]/);
    if (p === "/draftpunk") return (path === "/draftpunk" && (q ? q === `tab=${tab || "mine"}` : true)) || (q === "tab=mine" && (path.startsWith("/draftpunk/r/") || path.startsWith("/draftpunk/import")));
    if (href.includes("#")) return false;
    return path.startsWith(p);
  };
  return (
    <div className="dp-shell">
      <header className="dp-phonebar dp-noprint"><Link href="/draftpunk/dashboard" className="dp-phonebar-name">Draft Punk<small>Homebrew Club</small></Link><Link href="/draftpunk/more" className="dp-phonebar-menu" aria-label="Menu"><Icon name="more" /></Link></header>
      <nav className="dp-side dp-noprint" aria-label="DraftPunk">
        {/* the club's name, big, with nothing beside it; the award is a faint silhouette rising from the bottom (Nick, Dec 3 2026, option B) */}
        {award && <span className="dp-side-award" role="img" aria-label={`${award.year ? `${award.year} ` : ""}${award.title} winners`} title={`${award.year ? `${award.year} ` : ""}${award.title} winners`} style={{ WebkitMaskImage: `url(${award.image})`, maskImage: `url(${award.image})` }} />}
        {/* the top block in the club's color: the name reversed out and the Dashboard button (Nick, Dec 3 2026) */}
        <div className="dp-side-top">
          <Link href="/draftpunk/dashboard" className="dp-brand dp-brand-big"><span>Draft Punk<small>Homebrew Club</small></span></Link>
          <Link href="/draftpunk/dashboard" className={`dp-side-dash ${path.startsWith("/draftpunk/dashboard") ? "on" : ""}`}><Icon name="dash" />Dashboard</Link>
        </div>
        {GROUPS.map((g) => (
          <div key={g.title} className="dp-navg">
            <div className="dp-navg-t">{g.title}</div>
            {g.items.map((n) => {
              const s = n.key ? side[n.key] : undefined;
              return (
                <div key={n.href}>
                  <Link href={n.href} onClick={() => { const q = n.href.match(/tab=(\w+)/); if (q) setTab(q[1]); }} className={`dp-nav ${on(n.href) ? "on" : ""}`}><Icon name={n.icon} />{n.label}{s?.pill ? <span className="dp-nav-pill">{s.pill}</span> : s?.x ? <span className="dp-nav-x">{s.x}</span> : null}</Link>
                  {s?.sub && <div className="dp-nav-sub">{s.sub}</div>}
                </div>
              );
            })}
          </div>
        ))}
        {/* like the rest of the FBS site (Nick, Dec 3 2026): initials, settings (the look), sign out and the version */}
        <div className="dp-me">
          <span className="dp-me-av" title={name}>{name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "?"}</span>
          <button type="button" className="dp-me-b" aria-label="Settings" title="Settings" onClick={() => setOpen((v) => !v)}><Icon name="gear" /></button>
          <button type="button" className="dp-me-b" aria-label="Sign out" title="Sign out" onClick={signOut}><Icon name="logout" /></button>
          <span className="dp-me-v" title="Version: it goes up with every update">v{APP_VERSION}</span>
          {open && (
            <div className="dp-me-pop" role="dialog" aria-label="Settings">
              <b>{name}</b>
              <label className="dp-dim" style={{ fontSize: 12, display: "grid", gap: 4 }}>Look
                <select value={theme} onChange={(e) => setTheme(e.target.value)}>
                  <option value="taproom">Taproom</option><option value="lab">Brew Lab</option><option value="hop">Hop Yard</option>
                </select>
              </label>
            </div>
          )}
        </div>
      </nav>
      <main className="dp-main"><BrewBar /><FermTasks />{children}</main>
      <nav className="dp-bottom dp-noprint" aria-label="DraftPunk">
        {/* a phone's bottom bar (Nick, Dec 3 2026: "the center to be the dashboard… brew day… ingredients… tools… that's
            when I need the tool section"): Recipes, Brew days, the Dashboard raised in the middle, Ingredients, Tools; the
            rest is under the menu button at the top */}
        <Link href="/draftpunk?tab=mine" className={on("/draftpunk?tab=mine") ? "on" : ""}><Icon name="recipes" />Recipes</Link>
        <Link href="/draftpunk/brews" className={path.startsWith("/draftpunk/brews") ? "on" : ""}><Icon name="calendar" />Brew days</Link>
        <Link href="/draftpunk/dashboard" className={`dp-bottom-dash ${path.startsWith("/draftpunk/dashboard") ? "on" : ""}`}><span><Icon name="dash" /></span>Dashboard</Link>
        <Link href="/draftpunk/inventory" className={path.startsWith("/draftpunk/inventory") ? "on" : ""}><Icon name="stock" />Inventory</Link>
        <Link href="/draftpunk/tools" className={path.startsWith("/draftpunk/tools") ? "on" : ""}><Icon name="tools" />Tools</Link>
      </nav>
    </div>
  );
}

/** a short "Saved" note in the corner */
export function useToast() {
  const [msg, setMsg] = useState("");
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(""), 2400); return () => clearTimeout(t); }, [msg]);
  return { toast: setMsg, node: msg ? <div className="dp-toast" role="status">{msg}</div> : null };
}

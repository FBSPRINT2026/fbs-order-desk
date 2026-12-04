import { SITE_URL, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  // the public website at fbsprint.com (app/site; Nov 5): its home page is /site; the portal's own pages go to the
  // portal's address; the old Wix pages (/orderform, /contact…) land on the new page's matching part
  const host = (request.headers.get("host") || "").toLowerCase().replace(/:\d+$/, "");
  if (host === "fbsprint.com" || host === "www.fbsprint.com") {
    const p = request.nextUrl.pathname;
    if (p === "/") { const u = request.nextUrl.clone(); u.pathname = "/site"; return NextResponse.rewrite(u); }
    const open = p.startsWith("/_next") || p.startsWith("/brand") || p === "/privacy" || p === "/terms" || p.startsWith("/site") || p === "/robots.txt" || p === "/sitemap.xml";
    if (!open) {
      const portal = /^\/(shop|portal|login|auth|proof|print|p|s|j|work|crew|api)(\/|$)/.test(p);
      const old: Record<string, string> = { "/orderform": "#request", "/order-form": "#request", "/contact": "#contact", "/contact-us": "#contact", "/about": "#about", "/about-us": "#about", "/services": "#services", "/our-work": "#work" };
      const to = portal ? `${SITE_URL}${p}${request.nextUrl.search}` : `https://${host}/${old[p.toLowerCase()] || ""}`;
      return NextResponse.redirect(to, portal ? 307 : 301);
    }
  }
  // draftpunk.beer (Nick, Dec 3 2026: "if I type that in it goes right to this… so you don't really see [the portal]"):
  // the same site and database, its own address. Its home page is the DraftPunk dashboard, a short address (/brews)
  // shows the DraftPunk page of that name, and a portal page goes to the portal's own address.
  let dpTo: URL | null = null;
  if (host === "draftpunk.beer" || host === "www.draftpunk.beer") {
    const p = request.nextUrl.pathname;
    const own = p.startsWith("/draftpunk") || p.startsWith("/_next") || p.startsWith("/api") || p.startsWith("/auth") || p === "/robots.txt";
    if (!own) {
      if (/^\/(shop|portal|login|proof|print|p|s|j|work|crew|site)(\/|$)/.test(p)) return NextResponse.redirect(`${SITE_URL}${p}${request.nextUrl.search}`, 307);
      dpTo = request.nextUrl.clone();
      dpTo.pathname = p === "/" ? "/draftpunk/dashboard" : `/draftpunk${p}`;
    }
  }
  const pass = () => (dpTo ? NextResponse.rewrite(dpTo, { request }) : NextResponse.next({ request }));
  // Sign-in links can land on any page (e.g. the home page) carrying ?code= or ?token_hash=.
  // Send them to the page that finishes signing in.
  const sp = request.nextUrl.searchParams;
  // (not API routes: Dropbox's sign-in also comes back with ?code=, to /api/dropbox/callback)
  if ((sp.get("code") || sp.get("token_hash")) && !request.nextUrl.pathname.startsWith("/auth/") && !request.nextUrl.pathname.startsWith("/api/")) {
    const url = request.nextUrl.clone();
    const target = request.nextUrl.pathname === "/login" ? sp.get("next") || "/" : request.nextUrl.pathname;
    url.pathname = "/auth/confirm";
    url.search = "";
    if (sp.get("code")) url.searchParams.set("code", sp.get("code")!);
    if (sp.get("token_hash")) url.searchParams.set("token_hash", sp.get("token_hash")!);
    if (sp.get("type")) url.searchParams.set("type", sp.get("type")!);
    url.searchParams.set("next", target);
    return NextResponse.redirect(url);
  }
  // View as (the owner seeing an employee's phone; lib/jobAccess.ts): look only, so the phone tools' changes are refused
  // while it's on (Stop, or 2 hours, ends it)
  if (request.cookies.get("fbs_viewas")?.value && !["GET", "HEAD", "OPTIONS"].includes(request.method)
    && /^\/(api\/(crew|jobs|work|inks\/batches|print)(\/|$)|crew(\/|$)|j\/|work(\/|$))/.test(request.nextUrl.pathname)) {
    return NextResponse.json({ error: "You're looking as someone else: nothing is saved. Tap Stop at the top to make changes." }, { status: 403 });
  }
  let response = pass();
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    // Settings missing in Vercel: let pages load so the problem is visible instead of a blank error.
    return response;
  }
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = pass();
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // The sign-in check waits on Supabase. When Supabase is slow (Oct 20: its disk ran out of speed and every check hung,
  // so the whole site showed 504s for minutes), give up after 6s: someone with a sign-in cookie goes on to the page,
  // which checks again itself; no cookie still goes to /login.
  type U = Awaited<ReturnType<typeof supabase.auth.getUser>>["data"]["user"];
  const SLOW = Symbol("slow");
  const got = await Promise.race([
    supabase.auth.getUser().then((r) => r.data.user as U).catch(() => null as U),
    new Promise<typeof SLOW>((res) => setTimeout(() => res(SLOW), 6000)),
  ]);
  const slow = got === SLOW;
  const user = slow ? null : (got as U);
  const hasCookie = request.cookies.getAll().some((c) => /^sb-.*-auth-token/.test(c.name));

  const path = request.nextUrl.pathname;
  // a customer's proof link opens its PDF with no sign-in (?link=…, checked on the page against lib/proofLinks.ts)
  const linkPdf = path.startsWith("/print/") && request.nextUrl.searchParams.has("link");
  // a crew phone (employee # and PIN) opening a job's work order from its phone menu: the page itself checks the PIN
  // sign-in and shows the work order only (Nick, Nov 16 2026: Miguel's Work order asked him to sign in again)
  const crewWo = /^\/print\/[0-9a-f-]{36}$/i.test(path) && request.nextUrl.searchParams.get("work") === "1" && !!request.cookies.get("fbs_emp")?.value;
  const needsLogin = path.startsWith("/shop") || path.startsWith("/portal") || (path.startsWith("/print") && !linkPdf && !crewWo) || path.startsWith("/call");
  if (slow && hasCookie) return response;
  if (!user && needsLogin) {
    const url = request.nextUrl.clone();
    // a crew phone (signed in with an employee number, not a portal account) that opened the portal, an old Home Screen
    // icon whose start page is /shop: their own main menu instead of the portal's sign-in (Nov 13)
    if (request.cookies.get("fbs_emp")?.value && (path === "/shop" || path === "/portal")) { url.pathname = "/crew"; url.search = ""; return NextResponse.redirect(url); }
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  // the Home Screen app opened (its start page, /shop, loaded fresh, not a click inside the portal): straight on to the
  // page chosen on this phone (fbs_app_start, set by "Open the app to Email"; components/AppStart.tsx), before
  // anything is drawn (Oct 15, Nick: "it still goes to the dashboard first, then a few seconds later")
  const start = request.cookies.get("fbs_app_start")?.value || "";
  if (user && path === "/shop" && /^\/shop\/[a-z-]+$/.test(start) && !request.headers.get("rsc") && !request.headers.get("next-router-prefetch") && (request.headers.get("sec-fetch-dest") || "document") === "document" && !request.headers.get("referer")) {
    const url = request.nextUrl.clone();
    url.pathname = start;
    url.search = "";
    // carry the session the sign-in check may have just renewed (Oct 15, Nick: "it keeps logging me out of my phone"):
    // a bare redirect dropped the new tokens, the phone kept the used refresh token, and the next renewal signed it out
    const go = NextResponse.redirect(url, 307);
    response.cookies.getAll().forEach((c) => go.cookies.set(c));
    return go;
  }
  // the crew's phone sign-in (employee # and PIN) stays signed in for good while it's used (Nov 13, Nick: "a person only
  // has to login once ever"): each visit to the crew pages sends the cookie again for the longest a browser keeps one
  // (400 days), so it only ends on a new phone, cleared browser data, or Sign out
  const emp = request.cookies.get("fbs_emp")?.value;
  if (emp && /^\/(crew|j|work)(\/|$)/.test(path)) response.cookies.set("fbs_emp", emp, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 400 * 86400 });
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sw.js|manifest.webmanifest|draftpunk.webmanifest|iclock|api/stripe|api/health|api/version|api/inbound|api/cron|api/cal/|clipart/|fonts.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};

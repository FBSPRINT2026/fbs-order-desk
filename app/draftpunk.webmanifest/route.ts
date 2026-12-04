/**
 * DraftPunk's own Home Screen app (Nick, Dec 3 2026: "add just this page to the home screen… so it looks like I've got
 * two different apps"). The DraftPunk pages link this manifest (app/draftpunk/layout.tsx) and their own Home Screen
 * icon (app/draftpunk/apple-icon.png: the club's bottle-cap emblem on orange), so saving any DraftPunk page opens
 * DraftPunk's dashboard as an app of its own, apart from the FBS portal.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify({
    name: "Draft Punk Homebrew Club",
    short_name: "Draft Punk",
    description: "Recipes, brew days, chambers and the club's medals",
    id: "/draftpunk",
    start_url: "/draftpunk/dashboard",
    scope: "/draftpunk",
    display: "standalone",
    background_color: "#c9690a",
    theme_color: "#c9690a",
    icons: [
      { src: "/draftpunk-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/draftpunk-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/draftpunk-icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }), { headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" } });
}

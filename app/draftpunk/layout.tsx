import type { Metadata } from "next";
import "./dp.css";
import PullRefresh from "@/components/draftpunk/PullRefresh";

// its own Home Screen app: name, icon (the club badge, /draftpunk-icon/180.png from the database) and start page apart from the portal's
export const metadata: Metadata = { title: "Draft Punk", description: "Homebrew recipes for the club", manifest: "/draftpunk.webmanifest", appleWebApp: { capable: true, title: "Draft Punk", statusBarStyle: "default" }, icons: { apple: [{ url: "/draftpunk-icon/180.png" }] } };

/**
 * DraftPunk (Nick, Nov 23 2026): a homebrew recipe app like BeerSmith, for Nick and his homebrew club, inside the portal
 * so it needs no new subscription. Its own tables (dp_*, migrations 337–338), its own look (BeerSmith's layout, modernized: light or
 * dark, tinted by the recipe's beer color; dp- classes, app/draftpunk/dp.css) and its own sign-in; nothing here touches the shop.
 */
export default function DraftPunkLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dp-app" data-theme="taproom" data-notranslate data-nosquish>
      {/* Figtree everywhere (Nick, Dec 3 2026: picked from four, "everything is a little hard to read") */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=Bricolage+Grotesque:opsz,wght@12..96,600..800&family=Inter:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600&family=Archivo:wdth,wght@100..125,600..900&family=DM+Sans:wght@400;500;700&display=swap" />
      <PullRefresh />
      {children}
    </div>
  );
}

import type { MetadataRoute } from "next";
import { headers } from "next/headers";

// Private business app: ask search engines not to list it (the setup check stays readable). The public website at
// fbsprint.com (app/site) is listed.
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = ((await headers()).get("host") || "").toLowerCase();
  if (/^(www\.)?fbsprint\.com/.test(host)) return { rules: [{ userAgent: "*", allow: "/", disallow: ["/shop", "/portal", "/api"] }] };
  // DraftPunk's private nutrition links (Dec 12 2026) are read by Nick's health chat, whose reader obeys robots.txt: let
  // readers in; the page itself says noindex, and only someone with the link's code can find one
  return { rules: [{ userAgent: "*", allow: ["/api/health", "/site", "/draftpunk/nutrition/", "/nutrition/"], disallow: "/" }] };
}

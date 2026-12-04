import type { NextRequest } from "next/server";
import { takeReading } from "@/lib/draftpunk/tiltLog";

export const dynamic = "force-dynamic";

/**
 * Tilt hydrometer readings for DraftPunk (migration 339). The Tilt app and TiltPi "Cloud URL" logging post each reading
 * (form fields Timepoint, SG, Temp, Color, Beer, Comment; TiltPi can send JSON) to this address with the brewer's own
 * key (?k=). A reading goes to the brewer's newest brew log set to that Tilt color; one with no match is still kept.
 */
export async function POST(req: NextRequest) {
  return takeReading(req, req.nextUrl.searchParams.get("k") || "");
}

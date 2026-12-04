import type { NextRequest } from "next/server";
import { takeReading } from "@/lib/draftpunk/tiltLog";

export const dynamic = "force-dynamic";

/**
 * The same Tilt logging address with the brewer's key as part of the path, no "?" (Nick, Dec 3 2026: the Tilt app said
 * "unsupported URL" to the ?k= form). Anything that logs a Tilt can use either.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  return takeReading(req, (await params).key);
}

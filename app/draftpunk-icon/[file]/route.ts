import { createAdminClient } from "@/lib/supabase/admin";

/**
 * DraftPunk's Home Screen icon (Nick, Dec 3 2026: the club's "Born in the Burbs" badge). The picture is the club's own
 * art, so it lives in the database (dp_assets "icon", 512px; phones scale it down), never in this public code. /draftpunk-icon/180.png etc.;
 * the .png keeps it out of the middleware, so it loads on portal.fbsprint.com and draftpunk.beer alike.
 */
export const revalidate = 3600;
const SIZES = new Set(["180", "192", "512"]);

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const size = (await params).file.replace(/\.png$/, "");
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  const { data } = await createAdminClient().from("dp_assets").select("mime, data").eq("key", "icon").maybeSingle();
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(data.data as string, "base64"), { headers: { "content-type": (data.mime as string) || "image/png", "cache-control": "public, max-age=3600" } });
}

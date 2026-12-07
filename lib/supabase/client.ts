"use client";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const c = createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  guardUploads(c);
  return c;
}

/**
 * Every upload from a browser sends what was really read off the computer, or says why not (Dec 7 2026, McKenna's
 * NFHS / NGHS / ETW .ai files and a phone's .HEIC came through as 0 bytes: the browser handed over a file it couldn't
 * read, most likely still open in Illustrator or a cloud copy not on the computer, and the upload "worked" with nothing
 * in it). Before any storage upload (upload / uploadToSignedUrl, every bucket, every page) the file is read whole: a
 * file that can't be read or reads empty is refused with a message the person can act on, and what's sent is exactly
 * the bytes read. Wraps the client once, so no page can forget it.
 */
type Bucket = { upload: (...a: unknown[]) => Promise<unknown>; uploadToSignedUrl: (...a: unknown[]) => Promise<unknown> };
const GUARD = Symbol.for("fbs.uploadGuard");
function guardUploads(c: ReturnType<typeof createBrowserClient>) {
  const st = c.storage as unknown as Record<symbol, boolean> & { from: (id: string) => Bucket };
  if (st[GUARD]) return;
  st[GUARD] = true;
  const from = st.from.bind(st);
  st.from = (id: string) => {
    const b = from(id);
    const up = b.upload.bind(b), signed = b.uploadToSignedUrl.bind(b);
    b.upload = async (path: unknown, body: unknown, ...rest: unknown[]) => {
      const r = await readWhole(body);
      return "error" in r ? { data: null, error: r.error } : up(path, r.body, ...rest);
    };
    b.uploadToSignedUrl = async (path: unknown, token: unknown, body: unknown, ...rest: unknown[]) => {
      const r = await readWhole(body);
      return "error" in r ? { data: null, error: r.error } : signed(path, token, r.body, ...rest);
    };
    return b;
  };
}

/** a file or blob read into memory: the same bytes, or an error saying what to do */
export async function readWhole(body: unknown): Promise<{ body: unknown } | { error: Error }> {
  if (typeof Blob === "undefined" || !(body instanceof Blob)) return { body };
  const name = typeof File !== "undefined" && body instanceof File && body.name ? body.name : "The file";
  let buf: ArrayBuffer;
  try { buf = await body.arrayBuffer(); }
  catch {
    return { error: new Error(`${name} couldn't be read. Close it in any program that has it open (like Illustrator), make sure it's saved on this computer (not only in OneDrive, Dropbox or iCloud), then add it again.`) };
  }
  if (!buf.byteLength) return { error: new Error(`${name} is empty (0 bytes), so nothing would be sent. Save it again, close it in the program that made it, and add it again.`) };
  return { body: new Blob([buf], { type: body.type }) };
}

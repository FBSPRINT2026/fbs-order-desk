import "server-only";
import { createHash, createHmac, randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Inkbird Wi-Fi temperature controllers through the Tuya cloud (Inkbird's app is built on Tuya). Needs a Tuya IoT
 * developer project linked to the Inkbird app account, with TUYA_CLIENT_ID, TUYA_CLIENT_SECRET and TUYA_REGION
 * ("us", "eu", "cn", "in"; default "us") in Vercel's settings (Nick adds them; never in code or chat).
 * The data point names differ by model, so each device's own specification is read to find its current-temperature
 * and setpoint codes and their scale; a model that names them differently is reported, not guessed at.
 *
 * Every call counts against the Tuya free plan's monthly quota, and once it's used the controllers go dark until the 1st
 * (Nick, Dec 21 2026: "IoT Core trial quota is exhausted" after a month of reading each controller's status and
 * specification every 5 minutes). So calls are spent carefully: the specification is read once per controller and kept,
 * the sign-in token is kept for its two hours, and all the controllers are read in one call (`inkbirdStatuses`).
 */
const BASE: Record<string, string> = { us: "https://openapi.tuyaus.com", eu: "https://openapi.tuyaeu.com", cn: "https://openapi.tuyacn.com", in: "https://openapi.tuyain.com" };
export const tuyaReady = () => !!(process.env.TUYA_CLIENT_ID && process.env.TUYA_CLIENT_SECRET);

let token: { v: string; until: number } | null = null;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

async function call(method: "GET" | "POST", path: string, body?: unknown, withToken = true): Promise<{ success: boolean; result?: unknown; msg?: string }> {
  const id = process.env.TUYA_CLIENT_ID!, secret = process.env.TUYA_CLIENT_SECRET!;
  const base = BASE[(process.env.TUYA_REGION || "us").toLowerCase()] || BASE.us;
  const t = String(Date.now()), nonce = randomUUID();
  const raw = body ? JSON.stringify(body) : "";
  const access = withToken ? await getToken() : "";
  const stringToSign = [method, sha(raw), "", path].join("\n");
  const sign = createHmac("sha256", secret).update(id + access + t + nonce + stringToSign).digest("hex").toUpperCase();
  const headers: Record<string, string> = { client_id: id, sign, t, nonce, sign_method: "HMAC-SHA256", "Content-Type": "application/json" };
  if (access) headers.access_token = access;
  const res = await fetch(base + path, { method, headers, body: raw || undefined, cache: "no-store" });
  const j = await res.json();
  // every call is counted for the month (dp_tuya_count), and a quota answer is kept until the month turns, so the cron stops
  // spending calls that can only fail (Jan 1 2027, after December's ran out on the 21st)
  await createAdminClient().rpc("dp_tuya_count", { p_month: month() }).then(() => undefined, () => undefined);
  if (!j?.success && /quota/i.test(String(j?.msg || ""))) await keep("quota", { msg: j.msg, at: new Date().toISOString() }, nextMonth());
  return j;
}
const month = () => new Date().toISOString().slice(0, 7);
const nextMonth = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); };
/** Tuya's free plan caps calls a month (about 26,000 on the trial; DraftPunk normally spends ~3,500). Past SLOW the
 *  controllers are read hourly instead of every 15 minutes; past STOP only chambers with a fermentation autopilot are
 *  read (hourly), so setpoint changes always have calls left. */
export const TUYA_SLOW = 12000, TUYA_STOP = 18000;
export async function tuyaUsage(): Promise<{ month: string; calls: number; quotaOut: string | null }> {
  const m = month();
  const [calls, quota] = await Promise.all([cached<number>(`calls:${m}`), cached<{ msg: string }>("quota")]);
  return { month: m, calls: Number(calls) || 0, quotaOut: quota?.msg || null };
}
/** a value kept in dp_tuya_cache (until its time runs out) */
async function cached<T>(key: string): Promise<T | null> {
  const { data } = await createAdminClient().from("dp_tuya_cache").select("value, until").eq("key", key).maybeSingle();
  if (!data || (data.until && new Date(data.until as string).getTime() < Date.now())) return null;
  return data.value as T;
}
async function keep(key: string, value: unknown, until?: number) {
  await createAdminClient().from("dp_tuya_cache").upsert({ key, value, until: until ? new Date(until).toISOString() : null, updated_at: new Date().toISOString() });
}
async function getToken(): Promise<string> {
  if (token && token.until > Date.now()) return token.v;
  const kept = await cached<{ v: string; until: number }>("token");
  if (kept && kept.until > Date.now()) { token = kept; return kept.v; }
  const j = await call("GET", "/v1.0/token?grant_type=1", undefined, false) as { success: boolean; result?: { access_token: string; expire_time: number }; msg?: string };
  if (!j.success || !j.result) throw new Error(`Tuya sign-in failed: ${j.msg || "unknown"}`);
  token = { v: j.result.access_token, until: Date.now() + (j.result.expire_time - 120) * 1000 };
  await keep("token", token, token.until);
  return token.v;
}

type Spec = { code: string; values: string };
const toF = (v: number, unit: string) => (unit === "c" ? v * 1.8 + 32 : v);
/** a controller's specification (its codes' scales), read from Tuya once and kept */
async function specOf(deviceId: string): Promise<Spec[]> {
  const kept = await cached<Spec[]>(`spec:${deviceId}`);
  if (kept) return kept;
  const spec = await call("GET", `/v1.0/devices/${deviceId}/specifications`);
  const specs = [...(((spec.result as { status?: Spec[] })?.status) || []), ...(((spec.result as { functions?: Spec[] })?.functions) || [])];
  if (spec.success && specs.length) await keep(`spec:${deviceId}`, specs);
  return specs;
}
type Reading = { tempF?: number; setF?: number; unit: string; curCode?: string; setCode?: string; setScale: number; codes: string[] };
/** a controller's status values turned into °F readings and the codes it uses */
function read(status: { code: string; value: unknown }[], specs: Spec[]): Reading {
  const scaleOf = (code: string) => { try { return JSON.parse(specs.find((s) => s.code === code)?.values || "{}").scale || 0; } catch { return 0; } };
  const unitRaw = String(status.find((s) => /unit/.test(s.code))?.value ?? "c").toLowerCase();
  const unit = unitRaw.startsWith("f") ? "f" : "c";
  // a controller can report a code in both units (temp_current and temp_current_f, Dec 3 2026: Chamber 2 read 19.7, its
  // Celsius twin, while its screen said 67.4°F): prefer the code in the controller's unit, and convert each code by its own
  // unit (a code ending _f is °F; one that has an _f twin is °C; otherwise the controller's unit)
  const codes = status.map((s) => s.code);
  const pick = (re: RegExp) => { const c = codes.filter((x) => re.test(x)); return c.find((x) => (unit === "f") === /_f$/.test(x)) || c[0]; };
  const unitOf = (code: string) => (/_f$/.test(code) ? "f" : codes.includes(`${code}_f`) ? "c" : unit);
  // any Tuya thermometer, not only controllers: a temperature-humidity sensor reports va_temperature (Nick, Dec 10 2026)
  const curCode = pick(/temp_current|cur_temp|temp_cur|va_temperature|^temperature$|temp_value/);
  const setCode = pick(/temp_set|set_temp|temp_target/);
  // a code with no scale in the device's spec comes back in tenths sometimes (Dec 7 2026: a setpoint of 63°F read as 630):
  // no fermentation controller holds anything past 250°F / 120°C, so a reading out there is tenths
  const val = (code?: string) => {
    const v = status.find((s) => s.code === code)?.value;
    if (typeof v !== "number") return undefined;
    let x = v / 10 ** scaleOf(code!);
    const max = unitOf(code!) === "f" ? 250 : 120;
    while (Math.abs(x) > max) x /= 10;
    return x;
  };
  const cur = val(curCode), set = val(setCode);
  return { tempF: cur != null ? toF(cur, unitOf(curCode!)) : undefined, setF: set != null ? toF(set, unitOf(setCode!)) : undefined, unit: setCode ? unitOf(setCode) : unit, curCode, setCode, setScale: setCode ? scaleOf(setCode) : 0, codes };
}
/** what one controller reads now: its temperature, setpoint (°F) and the codes it uses */
export async function inkbirdStatus(deviceId: string): Promise<Reading> {
  const [st, specs] = await Promise.all([call("GET", `/v1.0/devices/${deviceId}/status`), specOf(deviceId)]);
  if (!st.success) throw new Error(`Tuya status: ${st.msg}`);
  return read((st.result || []) as { code: string; value: unknown }[], specs);
}
/** every controller at once, in one call (up to 20 a call); a controller missing from the answer is reported as an error */
export async function inkbirdStatuses(ids: string[]): Promise<Map<string, Reading | Error>> {
  const out = new Map<string, Reading | Error>();
  for (let i = 0; i < ids.length; i += 20) {
    const part = ids.slice(i, i + 20);
    const j = await call("GET", `/v1.0/iot-03/devices/status?device_ids=${part.join(",")}`);
    if (!j.success) { for (const id of part) out.set(id, new Error(`Tuya status: ${j.msg}`)); continue; }
    const rows = (j.result || []) as { id: string; status: { code: string; value: unknown }[] }[];
    for (const id of part) {
      const r = rows.find((x) => x.id === id);
      out.set(id, r ? read(r.status || [], await specOf(id)) : new Error("Tuya didn't return this controller"));
    }
  }
  return out;
}
/** change the controller's setpoint (°F in; converted to the controller's own unit and scale) */
export async function inkbirdSet(deviceId: string, f: number) {
  const s = await inkbirdStatus(deviceId);
  if (!s.setCode) throw new Error(`This controller has no setpoint code we know (it reports: ${s.codes.join(", ")})`);
  const v = s.unit === "c" ? (f - 32) / 1.8 : f;
  const j = await call("POST", `/v1.0/devices/${deviceId}/commands`, { commands: [{ code: s.setCode, value: Math.round(v * 10 ** s.setScale) }] });
  if (!j.success) throw new Error(`Tuya command: ${j.msg}`);
  return true;
}

"use client";
import { orderShipped } from "@/app/shop/tracking-actions";
import { printLabelPdf } from "@/lib/labelPrint";
import { useRole } from "@/components/RoleContext";
import { shipmentShipped } from "@/app/shop/customer-email-actions";
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { money } from "@/lib/format";
import { SHIP_METHODS, matchShipMethod, type ShipAddress, type ShipSettings } from "@/lib/pricing";
import { accountOfMethod, onAccountMethod, ON_ACCOUNT } from "@/lib/thirdParty";
import { BILL_LABEL, trackingInName, addressReady, splitSuite, boxReady, carrierOf, estimateBoxes, newBoxes, type BillTo, type Box, type Rate, type Shipment } from "@/lib/shipping";

export type ShipTarget = {
  kind: "order" | "archived"; id: string; number: string; job: string; customerId: string | null; customer: string;
  pieces: number; due: string | null; to: ShipAddress; service: string;
  bill: BillTo; account: string; zip: string;
  /** the customer's own carrier account to ship on (EasyPost id, customers.ship_on); empty = FBS's */ shipOn?: string;
  /** labels the customer sent, uploaded on the order (ThirdParty.labels): the boxes to start from */ labels?: { path: string; name: string; page?: number; tracking?: string }[];
};

/** When a rate arrives: the carrier's date, else business days from today. */
export function arrival(r: Rate): Date | null {
  if (r.deliveryDate) { const d = new Date(r.deliveryDate.slice(0, 10) + "T12:00"); if (!isNaN(+d)) return d; } // a calendar day, not a time
  if (!r.days) return null;
  const d = new Date(); let n = r.days;
  while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; }
  return d;
}
/**
 * Roughly when in the day a service delivers (the carriers' usual commitments for business addresses), so a
 * pricier option that arrives the same day is only worth it when it arrives earlier in that day.
 */
export function deliveredBy(service: string): { rank: number; label: string } {
  const s = service.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (/early|firstovernight/.test(s)) return { rank: 1, label: "by 8:30 AM" };
  if (/priorityovernight|^nextdayair$|2nddayairam|2dayam|fedex2dayam/.test(s)) return { rank: 2, label: "by 10:30 AM" };
  if (/standardovernight|nextdayairsaver/.test(s)) return { rank: 3, label: "by 3 PM" };
  return { rank: 4, label: "by end of day" };
}
const dayKey = (d: Date | null) => (d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : "none");
const dayName = (d: Date) => d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
export const niceService = (s: string) => {
  let x = s.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Za-z])(\d)/g, "$1 $2").replace(/^(fedex|ups|usps)\s+/i, "").trim();
  if (x === x.toUpperCase()) x = x.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()); // FEDEX_2_DAY → 2 Day
  return x;
};
/** "the same day" / "sooner", comparing two options' arrival. */
const when2 = (a: { at: Date | null; by: { rank: number } }, b: { at: Date | null; by: { rank: number } }) =>
  dayKey(a.at) === dayKey(b.at) ? (a.by.rank < b.by.rank ? "earlier that day" : "the same day") : "sooner";
const num = (v: string): number | "" => (v.trim() === "" ? "" : Math.max(0, +v || 0));

/**
 * The ship window: boxes (estimated from the piece count), their size and weight, who pays, and rates.
 * Labels are bought in the next step; for now a shipment can be saved as a draft or marked shipped with tracking.
 */
export default function ShipWindow({ t, existing, settings, focusBox, onClose, onDone }: {
  t: ShipTarget; existing: Shipment | null; settings: ShipSettings; focusBox?: number | null;
  onClose: () => void; onDone: (msg: string) => void;
}) {
  const sb = createClient();
  const estimate = estimateBoxes(t.pieces, settings.perBox);
  // new boxes start at the default box (Large 21×16×13 unless changed in Settings), so it's straight to the weights
  const defaultSize = settings.boxes.find((b) => b.name === settings.defaultBox) || settings.boxes[0];
  const [boxes, setBoxes] = useState<Box[]>(() => {
    // labels uploaded on the order that this shipment doesn't have yet join it, one a box
    const have = new Set((existing?.boxes || []).map((b) => (b.file ? `${b.file.path}#${b.file.page || 0}` : "")).filter(Boolean));
    const fromOrder = (t.labels || []).filter((l) => !have.has(`${l.path}#${l.page || 0}`)).map((l): Box => ({ n: 0, length: "", width: "", height: "", weight: "", file: { path: l.path, name: l.name, ...(l.page ? { page: l.page } : {}) }, ...(l.tracking ? { tracking: l.tracking } : {}) }));
    const base = existing?.boxes?.length ? existing.boxes : fromOrder.length ? [] : newBoxes(estimate, defaultSize);
    return [...base.filter((b) => !fromOrder.length || b.file), ...fromOrder].map((b, i) => ({ ...b, n: i + 1 }));
  });
  const [askAll, setAskAll] = useState<{ length: number; width: number; height: number } | null>(null);
  const [multi, setMulti] = useState<{ step: "count" | "size"; count: number } | null>(null);
  const [to, setTo] = useState<ShipAddress>(splitSuite(existing?.ship_to?.street1 ? existing.ship_to : t.to));
  const [bill, setBill] = useState<BillTo>(existing?.bill_to || t.bill);
  const [account, setAccount] = useState(existing?.bill_account || t.account);
  const [zip, setZip] = useState(existing?.bill_zip || t.zip);
  const [remember, setRemember] = useState(false);
  // which carrier account it ships on (Oct 30, Nick: Nine18 ships on its own FedEx, "Nine18 FEDEX"): theirs, else FBS's
  const [shipOn, setShipOn] = useState(existing?.ship_on ?? t.shipOn ?? "");
  const [accts, setAccts] = useState<{ id: string; description: string; readable: string; account: string }[]>([]);
  useEffect(() => { fetch("/api/shipping/accounts").then((r) => r.json()).then((j) => setAccts(j.accounts || [])).catch(() => {}); }, []);
  const onAcct = accts.find((a) => a.id === shipOn) || null;
  const acctName = (a: { description: string; readable: string; account: string }) => `${a.description || a.readable}${a.account ? ` (${a.readable} ${a.account})` : ""}`;
  // the service the order asked for, without the account it's on ("FedEx Ground · Nine18 FEDEX" → "FedEx Ground")
  const asked = (t.service || "").split(ON_ACCOUNT)[0].trim();
  const [service, setService] = useState(existing?.service || matchShipMethod(asked) || asked);
  const [note, setNote] = useState(existing?.note || "");
  // blind shipping (Nick, Nov 23 2026: "it says from FBS Print 811 Alpha Dr, but it needs to say from Cedar Promos 811
  // Alpha Dr"): the label's from name is the customer's, our address. Each customer's choice is kept
  // (customers.ship_blind; never set = wholesale customers ship blind)
  const exFrom = existing?.from_name || "";
  const [blind, setBlind] = useState(!!exFrom), [fromName, setFromName] = useState(exFrom || t.customer || "");
  useEffect(() => {
    if (exFrom || !t.customerId) return;
    void sb.from("customers").select("company, name, ship_blind, price_type").eq("id", t.customerId).maybeSingle().then(({ data }) => {
      if (!data) return;
      setFromName(String(data.company || data.name || t.customer || ""));
      setBlind(data.ship_blind ?? data.price_type === "wholesale");
    });
  }, [t.customerId]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickBlind = (on: boolean) => { setBlind(on); if (t.customerId) void sb.from("customers").update({ ship_blind: on }).eq("id", t.customerId); };
  const [rates, setRates] = useState<Rate[] | null>(existing?.rates || null);
  const [pick, setPick] = useState<string>(existing?.service ? `${existing.carrier}|${existing.service}` : "");
  // why it isn't going Ground (Nick, Nov 19 2026: "you should have to override it to go out of ground")
  const [why, setWhy] = useState("");
  const savedId = useRef("");
  const [tracking, setTracking] = useState(false);
  const [busy, setBusy] = useState(""), [err, setErr] = useState("");
  const [scan, setScan] = useState("");
  const refs = useRef<Record<string, HTMLInputElement | null>>({});

  // start in Box 1's length (or the scanned box): type, Tab, type, Tab… Enter after a weight goes to the next box
  // start where the typing is: a box whose size is already filled in starts at its weight, otherwise at its length
  const sized = (b?: Box) => !!b && [b.length, b.width, b.height].every((x) => typeof x === "number" && x > 0);
  const focusBoxAt = (n: number, list = boxes) => { const b = list[n - 1]; setTimeout(() => refs.current[`${sized(b) ? "w" : "l"}${n}`]?.focus(), 40); };
  useEffect(() => { focusBoxAt(focusBox && boxes[focusBox - 1] ? focusBox : 1); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [busy, onClose]);

  const setBox = (i: number, patch: Partial<Box>) => { setBoxes((bs) => bs.map((b, j) => (j === i ? { ...b, ...patch } : b))); setRates(null); };
  const renumber = (bs: Box[]) => bs.map((b, i) => ({ ...b, n: i + 1 }));
  const addBox = () => { setBoxes((bs) => { const last = bs[bs.length - 1]; return renumber([...bs, { n: bs.length + 1, length: last?.length ?? "", width: last?.width ?? "", height: last?.height ?? "", weight: "" }]); }); setRates(null); const last = boxes[boxes.length - 1]; setTimeout(() => refs.current[`${sized(last) ? "w" : "l"}${boxes.length + 1}`]?.focus(), 30); };
  const removeBox = (i: number) => { setBoxes((bs) => renumber(bs.filter((_, j) => j !== i))); setRates(null); };
  /** Box 1's size changed to something the other boxes don't have: ask whether to use it for every box. */
  const offerAll = () => {
    const b1 = boxes[0];
    if (!sized(b1) || boxes.length < 2) return;
    const d = { length: +b1.length, width: +b1.width, height: +b1.height };
    if (boxes.slice(1).some((b) => +b.length !== d.length || +b.width !== d.width || +b.height !== d.height)) setAskAll(d);
  };
  /** Add several boxes at once (e.g. 40), all at one size or with the sizes left blank. */
  const addMany = (count: number, size: { length: number; width: number; height: number } | null) => {
    const start = boxes.length;
    setBoxes((bs) => renumber([...bs, ...Array.from({ length: count }, (_, j) => ({ n: start + j + 1, length: size?.length ?? "", width: size?.width ?? "", height: size?.height ?? "", weight: "" } as Box))]));
    setRates(null); setMulti(null);
    setTimeout(() => refs.current[`${size ? "w" : "l"}${start + 1}`]?.focus(), 40);
  };
  const sizeAll = (s: { length: number; width: number; height: number }) => {
    const next = boxes.map((b) => ({ ...b, length: s.length, width: s.width, height: s.height }));
    setBoxes(next); setRates(null);
    const firstEmpty = next.findIndex((b) => !b.weight);
    setTimeout(() => refs.current[`w${firstEmpty >= 0 ? firstEmpty + 1 : 1}`]?.focus(), 40); // straight to the weights
  };

  const totalWeight = boxes.reduce((a, b) => a + (+b.weight || 0), 0);
  const ready = boxes.length > 0 && boxes.every(boxReady);
  const perBox = t.pieces ? Math.ceil(t.pieces / Math.max(1, boxes.length)) : 0;
  const chosen = useMemo(() => rates?.find((r) => `${r.carrier}|${r.service}` === pick) || null, [rates, pick]);
  const canRate = bill !== "supplied" && ready && !!(to.zip && to.city && to.state && to.street1) && (bill === "fbs" || !!shipOn || !!(account.trim() && zip.trim()));
  // customer supplied labels (Nick, Dec 1 2026: resellers send their own; "for Andrew, I'm going to have 3 labels to
  // upload for Illusive"): each label file uploaded is a box, nothing is rated or bought, and it's marked shipped
  const supplied = bill === "supplied" && !shipOn;
  const labeled = boxes.filter((b) => b.file);
  async function addLabels(files: FileList | null) {
    if (!files?.length) return;
    setBusy("upload"); setErr("");
    const add: Box[] = [];
    for (const f of Array.from(files)) {
      const path = `shipping/${t.id}/${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
      const r = await sb.storage.from("proofs").upload(path, f, { upsert: true, contentType: f.type || "application/octet-stream" });
      if (r.error) { setErr(`Couldn't add ${f.name}: ${r.error.message}`); continue; }
      // each page of a PDF is a box's label, its tracking read off it (app/api/shipping/label-read)
      const j = await fetch("/api/shipping/label-read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path }) }).then((r) => r.json()).catch(() => null) as { pages?: { tracking: string }[] } | null;
      const pages = j?.pages?.length ? j.pages : [{ tracking: "" }];
      pages.forEach((p, k) => add.push({ n: 0, length: "", width: "", height: "", weight: "", file: { path, name: f.name, ...(pages.length > 1 ? { page: k + 1 } : {}) }, tracking: p.tracking || trackingInName(f.name) || undefined }));
    }
    setBoxes((bs) => renumber([...bs.filter((b) => b.file), ...add]));
    setBusy("");
  }
  async function openLabel(path: string) {
    const { data } = await sb.storage.from("proofs").createSignedUrl(path, 3600);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }

  /**
   * The options, arranged: Cheapest and Fastest up top, then every useful option by arrival day. An option is grayed out
   * ("no gain") when another one costs the same or less and arrives the same day at the same time of day or sooner, e.g.
   * overnight vs ground that both arrive Thursday afternoon. Same day but earlier in the day (overnight by 10:30 AM) stays.
   */
  const priced = (rates || []).some((r) => (bill === "fbs" && !shipOn ? r.price : r.cost) > 0);
  const plan = useMemo(() => {
    const need = t.due ? new Date(t.due.slice(0, 10) + "T23:59") : null;
    const cost = (r: Rate) => (bill === "fbs" ? r.price : r.cost);
    type Opt = { k: string; r: Rate; at: Date | null; by: { rank: number; label: string }; late: boolean; beatenBy: Opt | null };
    const all: Opt[] = (rates || []).map((r) => { const at = arrival(r); return { k: `${r.carrier}|${r.service}`, r, at, by: deliveredBy(r.service), late: !!(need && at && at > need), beatenBy: null }; });
    const when = (o: Opt) => (o.at ? +new Date(o.at.getFullYear(), o.at.getMonth(), o.at.getDate()) : 9e15) + o.by.rank; // day, then time of day
    // Ground is never hidden as "no gain" (Nick, Nov 19 2026: on a customer's own account there's no price, so overnight
    // "beat" ground and got picked)
    const isGround = (o: Opt) => /ground|home delivery|ground advantage|parcel select/i.test(o.r.service);
    for (const o of all) {
      if (isGround(o)) continue;
      o.beatenBy = all.filter((x) => x !== o && cost(x.r) <= cost(o.r) && when(x) <= when(o) && (cost(x.r) < cost(o.r) || when(x) < when(o)))
        .sort((x, y) => cost(x.r) - cost(y.r))[0] || null;
    }
    const good = all.filter((o) => !o.beatenBy).sort((x, y) => when(x) - when(y) || cost(x.r) - cost(y.r));
    const beaten = all.filter((o) => o.beatenBy).sort((x, y) => cost(x.r) - cost(y.r));
    if (!good.length) return null;
    const cheapest = good.reduce((m, o) => (cost(o.r) < cost(m.r) ? o : m));
    // fastest: the soonest day, and the cheapest way to get there that day (earlier-in-the-day options are listed under it)
    const fastest = good.filter((o) => dayKey(o.at) === dayKey(good[0].at)).reduce((m, o) => (cost(o.r) < cost(m.r) ? o : m));
    const onTime = need ? good.filter((o) => !o.late) : good;
    const cheapestOnTime = onTime.length ? onTime.reduce((m, o) => (cost(o.r) < cost(m.r) ? o : m)) : null;
    const days: { key: string; at: Date | null; late: boolean; opts: Opt[] }[] = [];
    for (const o of good) { const k = dayKey(o.at); let d = days.find((x) => x.key === k); if (!d) days.push(d = { key: k, at: o.at, late: o.late, opts: [] }); d.opts.push(o); }
    // always Ground to start (Nick, Nov 19 2026: "it should always, always, always default to ground… 1 out of 100 boxes
    // we send anything other than ground"); anything faster is picked by hand
    const ground = good.filter(isGround).sort((x, y) => cost(x.r) - cost(y.r) || when(x) - when(y))[0] || null;
    return { cost, need, cheapest, fastest, cheapestOnTime, days, beaten, ground, pickDefault: ground || (need ? cheapestOnTime : null) || cheapest };
  }, [rates, bill, t.due]);

  // rates pop up by themselves once every box and the address are filled in (and again after a change)
  const rateKey = JSON.stringify([boxes.map((b) => [b.length, b.width, b.height, b.weight]), to.street1, to.city, to.state, to.zip, bill, account, zip]);
  const tried = useRef("");
  useEffect(() => {
    if (!canRate || rates || busy || tried.current === rateKey) return;
    const h = setTimeout(() => { tried.current = rateKey; getRates(); }, 900);
    return () => clearTimeout(h);
  }, [rateKey, canRate, rates, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  // start on the best choice (a saved pick stays unless it's one of the "no gain" options)
  // the order's own service first (it's what the customer asked for: #50036 FedEx Ground), else the recommendation
  useEffect(() => {
    if (!plan || (pick && plan.days.some((d) => d.opts.some((o) => o.k === pick)))) return;
    const want = matchShipMethod(asked);
    const theirs = want ? plan.days.flatMap((d) => d.opts).find((o) => matchShipMethod(`${o.r.carrier} ${o.r.service}`) === want) : null;
    // the order's own service only when it's Ground too; a faster one is always a choice made here
    setPick((theirs && /ground/i.test(theirs.r.service) ? theirs : plan.pickDefault).k);
  }, [plan]); // eslint-disable-line react-hooks/exhaustive-deps

  /** A scanned box label ("34317-2") jumps to that box; the order number alone jumps to the next box without a weight. */
  function onScan(v: string) {
    const m = v.trim().match(/\/j\/#?(\d+)(?:-(\d+))?/) || v.trim().match(/^#?(\d+)(?:-(\d+))?$/);
    if (!m) return;
    let n = m[2] ? +m[2] : (boxes.findIndex((b) => !b.weight) + 1 || boxes.length);
    if (n > boxes.length) { addBox(); n = boxes.length + 1; }
    setTimeout(() => refs.current[`l${n}`]?.focus(), 40);
    setScan("");
  }

  const row = (): Partial<Shipment> & Record<string, unknown> => ({
    order_id: t.kind === "order" ? t.id : null, archived_order_id: t.kind === "archived" ? t.id : null, customer_id: t.customerId,
    ship_to: to, bill_to: shipOn ? "fbs" : bill, bill_account: bill === "fbs" || bill === "supplied" || shipOn ? "" : account.trim(), bill_zip: bill === "fbs" || bill === "supplied" || shipOn ? "" : zip.trim(), ship_on: shipOn,
    carrier: chosen?.carrier || existing?.carrier || (service.split(" ")[0] || ""), service: chosen?.service || service,
    boxes: supplied ? labeled : boxes, rates: supplied ? null : rates, cost: chosen && bill === "fbs" ? chosen.cost : existing?.cost ?? null, price: chosen ? chosen.price : existing?.price ?? null, note,
    from_name: blind ? fromName.trim() : "",
    updated_at: new Date().toISOString(),
  });

  async function saveCustomer() {
    if (!remember || !t.customerId) return;
    await sb.from("customers").update(shipOn ? { ship_on: shipOn } : bill === "fbs" ? { ship_bill: "fbs", ship_on: "" } : { ship_on: "", ship_bill: bill, ship_bill_zip: zip.trim(), ...(bill === "ups" ? { ship_ups_account: account.trim() } : { ship_fedex_account: account.trim() }) }).eq("id", t.customerId);
  }

  async function save(status: Shipment["status"] = "draft") {
    setBusy("save"); setErr("");
    const r = { ...row(), status, ...(status === "shipped" ? { shipped_at: new Date().toISOString() } : {}) };
    // the one this window saved already, so a second try never makes a second shipment (#50026 had a leftover draft)
    const sid0 = existing?.id || savedId.current;
    const q = sid0 ? sb.from("shipments").update(r).eq("id", sid0).select("id").maybeSingle() : sb.from("shipments").insert(r).select("id").maybeSingle();
    const { data: saved, error } = await q;
    if ((saved as { id?: string } | null)?.id) savedId.current = (saved as { id: string }).id;
    if (error) { setBusy(""); setErr(error.message); return false; }
    await saveCustomer();
    // supplied labels: the order's Delivery shows the same files
    if (supplied && t.kind === "order") {
      const { data: od } = await sb.from("orders").select("third_party").eq("id", t.id).maybeSingle();
      await sb.from("orders").update({ third_party: { ...((od?.third_party as object) || { carrier: "", account: "" }), supplied: true, labels: labeled.map((b) => ({ path: b.file!.path, name: b.file!.name, ...(b.file!.page ? { page: b.file!.page } : {}), ...(b.tracking ? { tracking: b.tracking } : {}) })) } }).eq("id", t.id);
    }
    if (status === "shipped" && t.kind === "order") {
      const nums = boxes.map((b) => (b.tracking || "").trim()).filter(Boolean);
      await sb.from("orders").update({ tracking: nums.join(", "), ship_method: shippedMethod() }).eq("id", t.id);
      // the customer's Shipped email with tracking, if they get it (lib/customerEmailServer.ts)
      const sid = (saved as { id?: string } | null)?.id || existing?.id;
      if (sid) void shipmentShipped(sid).catch(() => null);
      // part of it shipped, the rest still printing (components/ShipCheck.tsx): the order stays In Production, partly
      // shipped, and this shipment is the part (the rest ships as its own when it's printed)
      if (sid) {
        const { data: od } = await sb.from("orders").select("status, flags").eq("id", t.id).maybeSingle();
        const fl = (Array.isArray(od?.flags) ? od!.flags : []) as { key: string; note?: string }[];
        const pf = fl.find((f) => f.key === "partial");
        if (pf && od?.status !== "ready" && !(pf.note || "").startsWith("shipped:")) await sb.from("orders").update({ flags: fl.map((f) => (f === pf ? { ...f, note: `shipped:${sid}` } : f)) }).eq("id", t.id);
      }
      // shipped is done: Ready (Shipping) → Completed (Nick, Nov 19 2026), the same as + Tracking (app/shop/tracking-actions.ts)
      if (sid) await orderShipped(t.id, sid).catch(() => null);
    }
    setBusy("");
    return (saved as { id?: string } | null)?.id || sid0 || true;
  }

  /**
   * Create labels (Nick, Nov 19 2026): saved first, then bought on the service picked (app/api/shipping/buy), printed on
   * this computer's Zebra, the tracking on the order, and the order done, the same as Mark shipped.
   */
  const [confirmBuy, setConfirmBuy] = useState(false);
  const [done, setDone] = useState<{ sid: string; tracking: string[]; printed: string; warn: string; what: string; when: string } | null>(null);
  // only Nick buys labels until he's watched the first one go through (Nov 19 2026: "test it on one of your orders with
  // you watching before anyone else uses it"); everyone else ships another way and enters the tracking
  // on for every staff login, the shipping computer included (Nick, Nov 19 2026, testing #50026 on FBS-SHIP); it still
  // asks before it buys, and anything but Ground needs its reason
  useRole();
  const canBuy = true;
  async function buyLabels() {
    if (!chosen) return;
    setConfirmBuy(false);
    const sid = await save("draft");
    if (typeof sid !== "string") { if (sid) setErr("Couldn't save the shipment first."); return; }
    setBusy("buy"); setErr("");
    try {
      const r = await fetch("/api/shipping/buy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shipmentId: sid, carrier: chosen.carrier, service: chosen.service, why }) });
      const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
      if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
      if (t.kind === "order") {
        await sb.from("orders").update({ ship_method: shippedMethod() }).eq("id", t.id);
        await orderShipped(t.id, sid).catch(() => null);
        void shipmentShipped(sid).catch(() => null);
      }
      setBusy("");
      // the labels pop-up (Nick, Nov 19 2026: "a little pop-up in the middle screen… here's the labels… print")
      // the labels straight to this computer's print window (lib/labelPrint.ts; Dec 3 2026: no relay)
      let printed = "";
      try { const k = await printLabelPdf(`/api/shipping/label?s=${sid}&b=0`, `#${t.number} shipping labels`); printed = `${k} label${k === 1 ? "" : "s"} in the print window.`; } catch { printed = ""; }
      setDone({ sid, tracking: j.tracking || [], printed, warn: j.warn || (printed ? "" : "The labels are bought; press Print all to print them."), what: `${chosen.carrier} ${niceService(chosen.service)}`, when: chosen.deliveryDate || "" });
    } catch (e) { setBusy(""); setErr(e instanceof Error ? e.message : String(e)); }
  }

  /** what the order's ship method becomes: the service shipped, still on the customer's own account when it was */
  function shippedMethod() {
    const svc = chosen?.service ? matchShipMethod(`${chosen.carrier} ${chosen.service}`) || `${chosen.carrier} ${chosen.service}` : service;
    const acct = accountOfMethod(t.service);
    return shipOn && acct ? onAccountMethod(svc, acct) : svc;
  }

  async function getRates() {
    tried.current = rateKey;
    setBusy("rates"); setErr(""); setRates(null);
    try {
      const r = await fetch("/api/shipping/rates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to, boxes, bill: shipOn ? "fbs" : bill, account, zip, reference: `#${t.number}`, customerId: t.customerId, shipOn: shipOn || "fbs" }) });
      const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
      if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
      setPick(""); // the recommendation is picked when the rates arrive
      setRates(j.rates);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy("");
  }

  // the address and who pays fold to one line each when they're filled in (they're almost always right), so boxes, rates
  // and Create labels fit on one screen; Edit / Change opens the fields (Nick, Nov 23 2026: "you have to scroll down to
  // hit ship")
  const [editTo, setEditTo] = useState(false), [editPay, setEditPay] = useState(false);
  const toOpen = editTo || !addressReady(to);
  const addrField = (k: keyof ShipAddress, label: string, cls = "") => (
    <label className={cls}>{label}<input type="text" value={to[k]} onChange={(e) => { setTo({ ...to, [k]: e.target.value }); setRates(null); }} /></label>
  );

  if (done) return <LabelsReady n={t.number} who={[t.customer, t.job].filter(Boolean).join(" · ")} d={done} onClose={() => onDone(`#${t.number} shipped · ${done.what} · ${done.tracking.join(", ")}`)} />;
  return (
    <div className="pp-modal" role="dialog" aria-modal="true" aria-label={`Ship #${t.number}`} onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="pp-sheet sw">
        <div className="pp-sheet-h">
          <div><b>Ship #{t.number}</b> <span className="faint" style={{ fontSize: 14 }}>· {t.customer}{t.job ? ` · ${t.job}` : ""}</span></div>
          <div className="row" style={{ gap: 8 }}>
            <input className="sw-scan" type="text" placeholder="Scan a box label" value={scan} onChange={(e) => setScan(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onScan(scan); } }} aria-label="Scan a box label" />
            <button type="button" className="btn icon ghost" aria-label="Close" disabled={!!busy} onClick={onClose}>✕</button>
          </div>
        </div>

        <div className="sw-cols">
          {/* boxes */}
          <section className="sw-main">
            {supplied ? (
              <div className="sw-sup">
                <div className="sw-h">Their labels</div>
                <p className="faint">Upload each label they sent (PDF or a picture), one per box. A tracking number in the file&apos;s name fills in by itself.</p>
                <label className="btn"><input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,application/pdf,image/*" hidden onChange={(e) => { void addLabels(e.target.files); e.target.value = ""; }} />{busy === "upload" ? "Uploading…" : labeled.length ? "+ Add labels" : "Upload labels"}</label>
                {labeled.length > 0 && <div className="fit-wrap"><table className="sw-boxes sw-suplist">
                  <thead><tr><th>Box</th><th>Label</th><th>Tracking #</th><th /></tr></thead>
                  <tbody>{labeled.map((b) => { const i = boxes.indexOf(b); return (
                    <tr key={`${b.file!.path}#${b.file!.page || 0}`} className="ok">
                      <td className="sw-n">Box {labeled.indexOf(b) + 1}</td>
                      <td><button type="button" className="linkbtn" onClick={() => void openLabel(b.file!.path)} title="Open it to print">{b.file!.name}{b.file!.page ? ` · page ${b.file!.page}` : ""}</button></td>
                      <td><input type="text" className="sw-trk" value={b.tracking || ""} placeholder="1Z… / 7…" onChange={(e) => setBox(i, { tracking: e.target.value.trim() })} aria-label={`Box ${labeled.indexOf(b) + 1} tracking`} /></td>
                      <td><button type="button" className="btn icon ghost sm" aria-label="Remove this label" onClick={() => removeBox(i)}>✕</button></td>
                    </tr>); })}</tbody>
                </table></div>}
                {labeled.length > 0 && <div className="faint">{labeled.length} label{labeled.length === 1 ? "" : "s"} · open each to print it on the label printer.</div>}
              </div>
            ) : <>
            <div className="sw-est">
              <div><b>{t.pieces.toLocaleString()}</b> pieces · estimated <b>{estimate} box{estimate === 1 ? "" : "es"}</b> at {settings.perBox} per box{boxes.length !== estimate ? <span className="faint"> · using {boxes.length}</span> : null}</div>
              <div className="sw-presets"><span className="faint">All boxes:</span>{settings.boxes.map((s) => {
                const on = boxes.length > 0 && boxes.every((b) => +b.length === s.length && +b.width === s.width && +b.height === s.height);
                return <button key={s.name} type="button" tabIndex={-1} className={"chip" + (on ? " on" : "")} onClick={() => sizeAll(s)}>{s.name} {s.length}×{s.width}×{s.height}{s.name === settings.defaultBox ? " · default" : ""}</button>;
              })}</div>
            </div>
            <div className="fit-wrap"><table className="sw-boxes">
              <thead><tr><th>Box</th><th>Length</th><th>Width</th><th>Height</th><th>Weight</th>{tracking && <th>Tracking #</th>}<th /></tr></thead>
              <tbody>
                {boxes.map((b, i) => (
                  <tr key={i} className={boxReady(b) ? "ok" : ""}>
                    <td className="sw-n">Box {b.n}<small>{perBox ? `~${Math.min(perBox, Math.max(0, t.pieces - perBox * i))} pcs` : ""}</small></td>
                    {(["length", "width", "height"] as const).map((k) => (
                      <td key={k}><div className="sw-in"><input ref={k === "length" ? (el) => { refs.current[`l${b.n}`] = el; } : undefined} type="number" inputMode="decimal" min={0} step="0.5" value={b[k]}
                        onFocus={(e) => e.target.select()} onChange={(e) => setBox(i, { [k]: num(e.target.value) })}
                        data-dims={b.n}
                        onBlur={(e) => { if (i === 0 && (e.relatedTarget as HTMLElement | null)?.dataset?.dims !== "1") offerAll(); }}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.currentTarget.closest("td")?.nextElementSibling?.querySelector("input") as HTMLInputElement | null)?.focus(); } }} aria-label={`Box ${b.n} ${k}`} /><span>in</span></div></td>
                    ))}
                    <td><div className="sw-in w"><input ref={(el) => { refs.current[`w${b.n}`] = el; }} type="number" inputMode="decimal" min={0} step="0.1" value={b.weight}
                      onFocus={(e) => e.target.select()} onChange={(e) => setBox(i, { weight: num(e.target.value) })}
                                            onKeyDown={(e) => {
                        // Tab or Enter after a weight goes to the next box: its weight when its size is filled in (22 Tab 23 Tab 24…), else its length
                        if ((e.key === "Tab" && !e.shiftKey) || e.key === "Enter") {
                          const nb = boxes[b.n];
                          if (nb) { e.preventDefault(); refs.current[`${sized(nb) ? "w" : "l"}${b.n + 1}`]?.focus(); }
                          else if (e.key === "Enter") { e.preventDefault(); (e.currentTarget as HTMLInputElement).blur(); }
                        }
                      }} aria-label={`Box ${b.n} weight`} /><span>lb</span></div></td>
                    {tracking && <td><input type="text" className="sw-trk" value={b.tracking || ""} placeholder="1Z… / 7…" onChange={(e) => setBox(i, { tracking: e.target.value.trim() })} aria-label={`Box ${b.n} tracking`} />{b.tracking && carrierOf(b.tracking) && <small className="faint"> {carrierOf(b.tracking)}</small>}</td>}
                    <td className="sw-act">
                      {i > 0 && <button type="button" tabIndex={-1} className="btn sm ghost" title="Same size as the box above" onClick={() => setBox(i, { length: boxes[i - 1].length, width: boxes[i - 1].width, height: boxes[i - 1].height })}>Same ↑</button>}
                      {boxes.length > 1 && <button type="button" tabIndex={-1} className="btn icon ghost sm" aria-label={`Remove box ${b.n}`} onClick={() => removeBox(i)}>✕</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            {askAll && (
              <div className="sw-ask">
                <span>Box 1 is now <b>{askAll.length}×{askAll.width}×{askAll.height}</b>. Use that size for all {boxes.length} boxes?</span>
                <button type="button" className="btn primary sm" onClick={() => { sizeAll(askAll); setAskAll(null); }}>Yes, all boxes</button>
                <button type="button" className="btn sm" onClick={() => { setAskAll(null); setTimeout(() => refs.current.w1?.focus(), 30); }}>No, just box 1</button>
              </div>
            )}
            {multi && (
              <div className="sw-ask">
                {multi.step === "count" ? (
                  <>
                    <span>How many boxes to add?</span>
                    <input type="number" min={1} max={200} autoFocus className="sw-many" value={multi.count || ""} onChange={(e) => setMulti({ ...multi, count: Math.max(0, Math.min(200, Math.round(+e.target.value || 0))) })}
                      onKeyDown={(e) => { if (e.key === "Enter" && multi.count > 0) { e.preventDefault(); setMulti({ ...multi, step: "size" }); } }} aria-label="How many boxes" />
                    <button type="button" className="btn primary sm" disabled={!multi.count} onClick={() => setMulti({ ...multi, step: "size" })}>Next</button>
                    <button type="button" className="btn sm ghost" onClick={() => setMulti(null)}>Cancel</button>
                  </>
                ) : (() => {
                  const sz = sized(boxes[0]) ? { length: +boxes[0].length, width: +boxes[0].width, height: +boxes[0].height } : defaultSize;
                  return (
                    <>
                      <span>Add <b>{multi.count}</b> box{multi.count === 1 ? "" : "es"}. Make them all <b>{sz.length}×{sz.width}×{sz.height}</b>?</span>
                      <button type="button" className="btn primary sm" autoFocus onClick={() => addMany(multi.count, sz)}>Yes, same size</button>
                      <button type="button" className="btn sm" onClick={() => addMany(multi.count, null)}>No, I&apos;ll enter sizes</button>
                    </>
                  );
                })()}
              </div>
            )}
            <div className="sw-foot">
              <button type="button" className="btn" onClick={addBox}>+ Add a box</button>
              <button type="button" className="btn" onClick={() => { setAskAll(null); setMulti({ step: "count", count: 10 }); }}>+ Add several boxes</button>
              <span className="faint">{boxes.length} box{boxes.length === 1 ? "" : "es"} · {Math.round(totalWeight * 10) / 10} lb total{ready ? "" : " · fill in every size and weight"}</span>
            </div>

            <div className="sw-rates">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <b>How would you like to ship it?</b>
                <button type="button" className="btn sm" tabIndex={-1} disabled={!canRate || busy !== ""} onClick={getRates}>{busy === "rates" ? "Checking UPS, FedEx, USPS…" : rates ? "Check again" : "Compare rates"}</button>
              </div>
              {busy === "rates" && !rates && <div className="faint" style={{ fontSize: 13 }}>Comparing UPS, FedEx and USPS from {settings.from.zip || "our ZIP"}…</div>}
              {rates ? (plan ? (
                <>
                  {/* Default shipping: Ground, always picked to start, with when it gets there against the in-hands date
                      (Nick, Nov 19 2026: "by default it should just say default shipping FedEx ground") */}
                  {plan.ground && (() => { const g = plan.ground, on = pick === g.k; return <>
                    <button type="button" tabIndex={-1} className={"sw-def" + (on ? " on" : "") + (g.late ? " late" : "")} onClick={() => { setPick(g.k); setWhy(""); }}>
                      <input type="radio" readOnly checked={on} tabIndex={-1} aria-label={`${g.r.carrier} ${niceService(g.r.service)}`} />
                      <span className="sw-def-n"><small>Default shipping</small><b>{g.r.carrier} {niceService(g.r.service)}</b><span>Arrives {g.at ? dayName(g.at) : "(no estimate)"}{bill === "fbs" ? ` · ${money(g.r.price)}` : " · their account"}</span></span>
                      {plan.need && <em className={g.late ? "late" : "ok"}>{g.late ? `${Math.max(1, Math.round(((g.at ? +g.at : 0) - +plan.need) / 86400000))} day${Math.round(((g.at ? +g.at : 0) - +plan.need) / 86400000) > 1 ? "s" : ""} late` : "Arrives on time"}</em>}
                    </button>
                    {g.late && plan.need && <div className="sw-warn">Ground won&apos;t arrive before the in-hands date ({dayName(plan.need)}). Pick one below to get it there on time, or keep Ground.</div>}
                    {asked && !/ground/i.test(asked) && <div className="faint" style={{ fontSize: 12.5 }}>The order says {asked}.</div>}
                    {!on && pick && (() => { const o = plan.days.flatMap((d) => d.opts).concat(plan.beaten).find((x) => x.k === pick); return o ? (
                      <div className="sw-over">
                        <b>Not Ground: {o.r.carrier} {niceService(o.r.service)}</b>
                        <span>Only about 1 in 100 boxes ships faster than Ground. Why this one?</span>
                        <div>{["Customer asked for it", "Ground is too late"].map((w) => <button key={w} type="button" className={"btn sm" + (why === w ? " on" : "")} onClick={() => setWhy(w)}>{w}{why === w ? " ✓" : ""}</button>)}<button type="button" className="btn sm" onClick={() => { setPick(g.k); setWhy(""); }}>Back to Ground</button></div>
                      </div>
                    ) : null; })()}
                  </>; })()}
                  {/* the quick picks, always shown */}
                  <div className="sw-picks">
                    {[
                      // on a customer's own account there are no prices, so "cheapest" means nothing (it showed First Overnight)
                      ...(priced && plan.need && plan.cheapestOnTime ? [{ o: plan.cheapestOnTime, t: "Cheapest on time" }] : []),
                      ...(priced ? [{ o: plan.cheapest, t: "Cheapest" }] : []),
                      { o: plan.fastest, t: "Fastest" },
                    ].map(({ o, t: title }) => (
                      <button key={title} type="button" tabIndex={-1} className={"sw-pick" + (pick === o.k ? " on" : "") + (o.late ? " late" : "")} onClick={() => setPick(o.k)}>
                        <span className="sw-pick-t">{title}{o.late ? " · late" : ""}</span>
                        <b>{o.at ? o.at.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) : "No estimate"}</b>
                        <span className="sw-pick-s">{o.r.carrier} {niceService(o.r.service)}{o.by.rank < 4 ? ` · ${o.by.label}` : ""}</span>
                        <span className="sw-pick-p">{bill === "fbs" ? money(o.r.price) : "Their account"}</span>
                      </button>
                    ))}
                  </div>
                  {plan.need && !plan.cheapestOnTime && <div className="sw-warn">Nothing arrives by the in-hands date ({dayName(plan.need)}). Consider calling the customer.</div>}

                  {/* every useful option, by arrival day */}
                  <div className="sw-rate-list">
                    {plan.days.map((d) => (
                      <div key={d.key} className="sw-day">
                        <div className={"sw-day-h" + (d.late ? " late" : "")}>Arrives {d.at ? dayName(d.at) : "(no estimate)"}{d.late ? " · after the in-hands date" : ""}</div>
                        {d.opts.map((o, i) => (
                          <label key={o.k} className={"sw-rate" + (pick === o.k ? " on" : "") + (o.late ? " late" : "")}>
                            <input type="radio" name="rate" checked={pick === o.k} onChange={() => setPick(o.k)} />
                            <span className="sw-rate-n">
                              <b>{o.r.carrier} {niceService(o.r.service)}</b>
                              <small>{o.by.label}{o.r.deliveryDate ? "" : " (estimate)"}{i === d.opts.length - 1 && d.opts.length > 1 ? " · cheapest that day" : i < d.opts.length - 1 ? ` · earlier in the day for ${money(plan.cost(o.r) - plan.cost(d.opts[d.opts.length - 1].r))} more` : ""}</small>
                            </span>
                            <span className="sw-tags">
                              {o === plan.cheapest && <span className="sw-tag cheapest">Cheapest</span>}
                              {o === plan.fastest && <span className="sw-tag fastest">Fastest</span>}
                            </span>
                            {bill === "fbs"
                              ? <span className="sw-rate-p"><b>{money(o.r.price)}</b><small>we pay {money(o.r.cost)}</small></span>
                              : <span className="sw-rate-p"><b>Their account</b><small>about {money(o.r.cost)} list</small></span>}
                          </label>
                        ))}
                      </div>
                    ))}
                    {plan.beaten.length > 0 && (
                      <details className="sw-beaten">
                        <summary>{plan.beaten.length} more option{plan.beaten.length === 1 ? "" : "s"} that cost more and don&apos;t get there any sooner</summary>
                        {plan.beaten.map((o) => (
                          <label key={o.k} className={"sw-rate dim" + (pick === o.k ? " on" : "")}>
                            <input type="radio" name="rate" checked={pick === o.k} onChange={() => setPick(o.k)} />
                            <span className="sw-rate-n">
                              <b>{o.r.carrier} {niceService(o.r.service)}</b>
                              <small>{o.at ? o.at.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) : "?"} {o.by.label} · {o.beatenBy ? `${o.beatenBy.r.carrier} ${niceService(o.beatenBy.r.service)} gets there ${when2(o.beatenBy, o)} for ${money(plan.cost(o.r) - plan.cost(o.beatenBy.r))} less` : ""}</small>
                            </span>
                            <span />
                            <span className="sw-rate-p"><b>{bill === "fbs" ? money(o.r.price) : "Their account"}</b></span>
                          </label>
                        ))}
                      </details>
                    )}
                  </div>
                </>
              ) : <div className="faint">No rates came back for this shipment. Check the address and box sizes.</div>)
                : busy !== "rates" && <div className="faint" style={{ fontSize: 13 }}>{canRate ? "Getting rates…" : `Fill in every box and the ship-to address; rates from UPS, FedEx and USPS pop up here with arrival days${bill === "fbs" ? ` and what the customer pays (${settings.markupPct}% + ${money(settings.perBoxFee)}/box)` : ""}.`}</div>}
            </div>
            </>}
          </section>

          {/* where and who pays */}
          <aside className="sw-side">
            <div className="sw-h">Ship from</div>
            <div className="sw-sum sw-from">
              <span><b data-notranslate>{blind ? fromName || t.customer : settings.from.company || settings.from.name || "FBS Print"}</b>
                <small data-notranslate>{[settings.from.street1, settings.from.city, settings.from.state].filter(Boolean).join(", ")}</small></span>
              <label className="check sw-blind"><input type="checkbox" checked={blind} onChange={(e) => pickBlind(e.target.checked)} /> Blind ship</label>
            </div>
            {blind && <label className="sw-fromname"><span>From name on the label</span><input value={fromName} onChange={(e) => setFromName(e.target.value)} placeholder={t.customer} /></label>}
            <div className="sw-h">Ship to</div>
            {!toOpen ? (
              <div className="sw-sum">
                <span><b data-notranslate>{to.company || to.name}</b>{to.company && to.name ? <> · Attn <span data-notranslate>{to.name}</span></> : null}
                  <small data-notranslate>{[to.street1, to.street2].filter(Boolean).join(", ")}<br />{to.city}, {to.state} {to.zip}</small></span>
                <button type="button" className="linkbtn" onClick={() => setEditTo(true)}>Edit</button>
              </div>
            ) : <>
            <div className="sw-addr">
              {addrField("company", "Company", "wide")}
              {addrField("name", "Attention", "wide")}
              {addrField("street1", "Street", "wide")}
              {addrField("street2", "Suite / unit", "wide")}
              {addrField("city", "City")}
              <div className="sw-st">{addrField("state", "State")}{addrField("zip", "ZIP")}</div>
              {addrField("phone", "Phone")}
              {addrField("email", "Email")}
            </div>
            {!addressReady(to) && <div className="sw-warn">The address needs a street, city, state and ZIP.</div>}
            {editTo && addressReady(to) && <button type="button" className="linkbtn" onClick={() => setEditTo(false)}>Done</button>}
            </>}
            {!editPay ? (
              <div className="sw-sum">
                <span><b>Paid by</b> {shipOn && onAcct ? acctName(onAcct) : BILL_LABEL[bill as BillTo]}{service ? <> · {service}</> : null}{note ? <small>{note}</small> : null}</span>
                <button type="button" className="linkbtn" onClick={() => setEditPay(true)}>Change</button>
              </div>
            ) : <>

            {accts.length > 0 && (shipOn || accts.some((a) => a.id !== shipOn && /fedex|ups/i.test(a.readable))) && (
              <>
                <div className="sw-h">Ship on</div>
                <select value={shipOn} onChange={(e) => { setShipOn(e.target.value); setRates(null); }} aria-label="Carrier account it ships on">
                  <option value="">FBS&apos;s accounts</option>
                  {accts.filter((a) => /fedex|ups/i.test(a.readable)).map((a) => <option key={a.id} value={a.id}>{acctName(a)}</option>)}
                </select>
                {onAcct && <div className="faint" style={{ fontSize: 12.5 }}>Rated and shipped on {acctName(onAcct)}: they pay the carrier, so no shipping is charged through us.</div>}
              </>
            )}
            {!shipOn && <><div className="sw-h">Shipping paid by</div>
            <div className="sw-bill">
              {(["fbs", "ups", "fedex", "supplied"] as BillTo[]).map((k) => (
                <label key={k} className={"sw-billopt" + (bill === k ? " on" : "")}><input type="radio" name="bill" checked={bill === k} onChange={() => { setBill(k); setRates(null); if (k !== "fbs") setAccount(k === t.bill ? t.account : ""); }} /> {BILL_LABEL[k]}</label>
              ))}
            </div>
            </>}
            {bill !== "fbs" && bill !== "supplied" && !shipOn && (
              <div className="sw-acct">
                <label>{bill === "ups" ? "UPS" : "FedEx"} account #<input type="text" value={account} onChange={(e) => { setAccount(e.target.value); setRates(null); }} /></label>
                <label>Billing ZIP<input type="text" value={zip} onChange={(e) => { setZip(e.target.value); setRates(null); }} /></label>
              </div>
            )}
            {t.customerId && <label className="check" style={{ fontSize: 13 }}><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Use this for {t.customer} from now on</label>}

            <div className="sw-h">Service</div>
            <select value={service} onChange={(e) => setService(e.target.value)}><option value="">Choose…</option>{SHIP_METHODS.map((m) => <option key={m}>{m}</option>)}</select>
            <label className="sw-note">Note<textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything for the shipper" /></label>
            <button type="button" className="linkbtn" onClick={() => setEditPay(false)}>Done</button>
            </>}
            {t.due && <div className="faint" style={{ fontSize: 12.5 }}>In-hands date: <b>{new Date(t.due + "T12:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</b></div>}
          </aside>
        </div>

        {err && <div className="pv-err" style={{ margin: "0 22px 12px" }}>{err}</div>}
        <div className="sw-bar">
          {!supplied && <button type="button" className="btn ghost" onClick={() => setTracking((x) => !x)}>{tracking ? "Hide tracking" : "Shipped another way? Enter tracking"}</button>}
          <span className="spacer" />
          <button type="button" className="btn" disabled={!!busy} onClick={async () => { if (await save("draft")) onDone(`Saved #${t.number}.`); }}>{busy === "save" ? "Saving…" : "Save for later"}</button>
          {supplied
            ? <button type="button" className="btn primary" disabled={!!busy || !labeled.length} title={!labeled.length ? "Upload their labels first" : ""} onClick={async () => { if (await save("shipped")) onDone(`#${t.number} shipped on their labels.`); }}>Mark shipped</button>
            : tracking
            ? <button type="button" className="btn primary" disabled={!!busy || !boxes.some((b) => b.tracking)} onClick={async () => { if (await save("shipped")) onDone(`#${t.number} marked shipped.`); }}>Mark shipped</button>
            : (() => { const notGround = !!(chosen && plan?.ground && pick !== plan.ground.k), needWhy = notGround && !why;
              return confirmBuy && chosen
                ? <span className="sw-buy"><span>Buy {boxes.length} label{boxes.length === 1 ? "" : "s"} · {chosen.carrier} {niceService(chosen.service)} · {shipOn ? "on their account" : bill === "fbs" ? `${money(chosen.cost)} on our account` : `billed to their ${bill === "ups" ? "UPS" : "FedEx"}`}?</span>
                    <button type="button" className="btn" onClick={() => setConfirmBuy(false)}>Cancel</button>
                    <button type="button" className={"btn primary" + (notGround ? " danger" : "")} onClick={() => void buyLabels()}>Yes, buy {boxes.length === 1 ? "it" : "them"}</button></span>
                : <button type="button" className={"btn primary" + (notGround ? " danger" : "")} disabled={!chosen || !!busy || needWhy || !ready || !canBuy} title={!canBuy ? "Not turned on yet: ship it another way and enter the tracking" : !ready ? "Fill in every box's size and weight first" : !chosen ? "Pick how it ships first" : needWhy ? "Say why it isn't going Ground first" : undefined} onClick={() => setConfirmBuy(true)}>{busy === "buy" ? "Buying labels…" : chosen ? `Create labels · ${chosen.carrier} ${niceService(chosen.service)}` : "Create labels"}</button>; })()}
        </div>
      </div>
    </div>
  );
}

/**
 * After Create labels (Nick, Nov 19 2026): the labels, one small 4×6 picture a box with its tracking, whether they went to
 * the Zebra, Print this one / Print again (app/api/shipping/reprint), the 4×6 PDF (app/api/shipping/label), and Done.
 */
function LabelsReady({ n, who, d, onClose }: { n: string; who: string; d: { sid: string; tracking: string[]; printed: string; warn: string; what: string; when: string }; onClose: () => void }) {
  const [msg, setMsg] = useState<{ ok: boolean; t: string }>(d.warn ? { ok: false, t: d.warn } : { ok: true, t: d.printed || "In the print window." });
  const [busy, setBusy] = useState(0);
  const print = async (box: number) => {
    setBusy(box || -1);
    try { const k = await printLabelPdf(`/api/shipping/label?s=${d.sid}&b=${box}`, `#${n} shipping labels`); setMsg({ ok: true, t: `${k} label${k === 1 ? "" : "s"} in the print window.` }); }
    catch (e) { setMsg({ ok: false, t: e instanceof Error ? e.message : "Couldn't print." }); }
    setBusy(0);
  };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return (
    <div className="pp-modal" role="dialog" aria-modal="true" aria-label={`#${n} labels`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pp-sheet lbr">
        <div className="lbr-h">
          <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M8 12.5l3 3 5-6" /></svg>
          <div><b>#{n} shipped · {d.tracking.length} label{d.tracking.length === 1 ? "" : "s"}</b><span>{who} · {d.what}{d.when ? ` · arrives ${new Date(d.when).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}` : ""}</span></div>
          <button type="button" className="btn primary" disabled={!!busy} onClick={() => void print(0)}>{busy === -1 ? "Sending…" : `Print all${d.tracking.length > 1 ? ` ${d.tracking.length}` : ""}`}</button>
          <button type="button" className="btn icon ghost" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <div className="lbr-g">
          {d.tracking.map((tr, i) => (
            <div key={tr} className="lbr-c">
              <a href={`/api/shipping/label?s=${d.sid}&b=${i + 1}`} target="_blank" rel="noreferrer" className="lbr-p" title="Open this label as a 4×6 PDF">
                <img src={`/api/shipping/label?s=${d.sid}&b=${i + 1}&f=png`} alt={`Box ${i + 1} label`} onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                <span>Box {i + 1}</span>
              </a>
              <span className="lbr-t" data-notranslate>Box {i + 1} · {tr}</span>
              <button type="button" className="btn sm" disabled={!!busy} onClick={() => void print(i + 1)}>{busy === i + 1 ? "Sending…" : "Print this one"}</button>
            </div>
          ))}
        </div>
        <div className={"lbr-m" + (msg.ok ? "" : " bad")}>{msg.t}</div>
        <div className="lbr-a">
          <a className="btn" href={`/api/shipping/label?s=${d.sid}&b=0`} target="_blank" rel="noreferrer">Open 4×6 PDF</a>
          <button type="button" className="btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}

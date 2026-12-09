"use client";
import { bySupplierStyle } from "@/lib/garmentSup";
import BackLink from "@/components/BackLink";
import { useEffect, useMemo, useRef, useState } from "react";
import { dropUnsaved, keepUnsaved, readUnsaved, savedUnsaved, watchPerson } from "@/lib/unsavedCopy";
import { useRouter } from "next/navigation";
import GroupEditor from "@/components/GroupEditor";
import type { NeckLabelSet } from "@/lib/neckLabels";
import { createClient } from "@/lib/supabase/client";
import { money } from "@/lib/format";
import { calcOrder, newGroup, priceList, requestHints, requestProblems, uid, PREVIEWABLE_TYPES, type Design, type Garment, type Group, type Message, type Order, type Settings } from "@/lib/pricing";
import { OldReorderForm } from "@/components/PortalOldReorder";
import { bringOldJobFile, bringOrderArtwork, myOrderArtwork, searchMyOldJobs, type MyOldJob, type MyOrderArt, attachMockupToRequest, describeMyOrder, discardRequest, myReorderables, ownMockupUploadUrl, readMyPo, reorderInto, startOldReorder, type OldReorderStart, requestFileUrl, keepRequestArt, myRequestArt, saveOwnMockup, saveRequest, sendSimpleOrder, submitRequest, type PoRead, type Reorderable, type RqFile } from "@/app/portal/request-actions";
import { unzip } from "@/lib/unzip";
import { uploadMyLogo } from "@/lib/customerUpload";
import { customerMessage } from "@/app/portal/actions";
import { addTracking, saveGoodsInfo } from "@/app/portal/goods-actions";
import GoodsInfoFields, { cleanGoodsInfo, type GoodsInfoValue } from "@/components/GoodsInfoFields";

function imageSize(f: File): Promise<{ w: number; h: number } | null> {
  return new Promise((res) => {
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => { res({ w: img.naturalWidth || 0, h: img.naturalHeight || 0 }); URL.revokeObjectURL(url); };
    img.onerror = () => { res(null); URL.revokeObjectURL(url); };
    img.src = url;
  });
}

/** The customer's order builder: garments, sizes, print locations and logos, no prices. */
/** a group's numbers with every amount at $0 (counts kept): shown until the group is all there */
const KEEP_N = /^(qty|pieces|n|count|colors|screens|stitches|number)$/i;
function zeroMoney<T>(x: T): T {
  if (Array.isArray(x)) return x.map(zeroMoney) as unknown as T;
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([k, v]) => [k, typeof v === "number" && !KEEP_N.test(k) ? 0 : zeroMoney(v)])) as T;
  return x;
}

export default function RequestEditor({ look = false, orderTypes = [], orderTypeLabel = "", neckSets = [], initial, settings, catalog: cat0, designs: d0, designUrls: u0, messages: m0, savedMockups, pickMockups = [], mockupUrls: mu0, mockupHref, preview, backHref, aiAssist, goodsInfo: gi0 }: {
  /** their order types (customers.order_types, Cedar: Bulk / Cart): which one this order is */ orderTypes?: string[];
  /** what those are called (customers.order_type_label, Nine18: Entered by); empty: Order type */ orderTypeLabel?: string;
  /** staff looking at a customer's forms (Nov 2, Nick: "see what these two clients look like without logging into their
   *  account"): everything can be clicked and filled in, nothing is saved or sent */ look?: boolean;
  /** their tag label sets on file (Tag Print) */ neckSets?: NeckLabelSet[];
  initial: Order; settings: Settings; catalog: Garment[]; designs: Design[]; designUrls: Record<string, string>; messages: Message[];
  /** wholesale: where their goods are coming from (null on retail orders) */ goodsInfo?: GoodsInfoValue | null;
  savedMockups: { path: string; name: string }[];
  /** their saved mockups (one per set) to choose for a group */ pickMockups?: { id: string; number: number | null; name: string; colors: number; when: string; thumb: string }[];
  mockupUrls: Record<string, string>; mockupHref: string; preview: boolean; backHref: string; aiAssist?: boolean;
}) {
  const [mUrls, setMUrls] = useState(mu0);
  void savedMockups;
  const [goods, setGoods] = useState<GoodsInfoValue | null>(gi0 || null);
  const [upBusy, setUpBusy] = useState("");
  const router = useRouter();
  const [o, setO] = useState<Order>(initial);
  // the saved version on screen (its updated_at): an unsaved copy belongs to it
  const baseAt = useRef(String((initial as Order & { updated_at?: string }).updated_at || ""));
  const [catalog, setCatalog] = useState(cat0);
  const [designs, setDesigns] = useState(d0);
  const [urls, setUrls] = useState(u0);
  const [msgs, setMsgs] = useState(m0);
  const [armed, setArmed] = useState("");
  const [lookingUp, setLookingUp] = useState("");
  const [state, setState] = useState("");
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(o);
  const calc = useMemo(() => calcOrder(o, settings, []), [o, settings]);
  // no prices until a group is all there: garments with sizes and every print with its art (Oct 24, Nick: "you should
  // never fill in pricing until all the stuff is there. So just have it say $0")
  const groupDone = (g: Group) => g.lines.some((l) => Object.values(l.sizes || {}).some((v) => +v > 0)) && g.imprints.length > 0
    && (g.imprints.every((d) => !!d.design_id) || (g.customerMockups || []).length > 0);
  const allDone = o.groups.length > 0 && o.groups.every(groupDone);
  const prices = priceList(settings, o.price_type, o.customer_id);
  // an approved wholesale account sees its prices, like our order screen, and sends it to us to confirm (Oct 24, Nick:
  // "if the customer is an approved wholesale client, then they should be able to submit and see pricing… send to FBS for
  // confirmation"); retail looks the same with the prices left off, and we price it
  const ws = o.price_type === "wholesale";
  const sendLabel = ws ? "Send to FBS for confirmation" : "Send to FBS for pricing";
  const arm = (k: string) => { setArmed(k); setTimeout(() => setArmed((a) => (a === k ? "" : a)), 3500); };

  async function flush() {
    if (preview || look) return;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const x = latest.current;
    setState("Saving…");
    const startedAt = Date.now();
    const r = await saveRequest(x.id, { groups: x.groups, nickname: x.nickname, due_date: x.due_date, notes: x.notes, po_number: x.po_number || "", delivery_method: x.delivery_method || "pickup", ship_to: x.ship_to || "", order_lane: x.order_lane || "" });
    setState(r.ok ? "Saved" : "");
    if (r.ok) { if (r.updated_at) baseAt.current = r.updated_at; savedUnsaved(x.id, startedAt, r.updated_at); }
    if (!r.ok) setErr(r.error || "Couldn't save.");
  }
  function patch(fn: (d: Order) => void) {
    setO((prev) => {
      const n = structuredClone(prev); fn(n); latest.current = n;
      // a copy in this browser until the server has it (Oct 24, Nick: a dropped connection shouldn't lose their order):
      // only what the customer did, on the version they're looking at (lib/unsavedCopy)
      if (!look) keepUnsaved(n, baseAt.current);
      return n;
    });
    setState("Editing…");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 800);
  }
  useEffect(() => () => { if (timer.current) flush(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // changes that never reached us (the connection dropped): offered back on the next open
  const [recover, setRecover] = useState<{ at: number; o: Order } | null>(null);
  useEffect(() => {
    watchPerson();
    const keep = readUnsaved<Order>(initial.id, baseAt.current, (k) => JSON.stringify(k.groups) + (k.nickname || "") === JSON.stringify(initial.groups) + (initial.nickname || ""));
    if (keep) setRecover(keep);
  }, [initial.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function lookupStyle(style: string, styleID?: number, supplier?: string, brand?: string): Promise<Garment | null> {
    const key = style.trim().toUpperCase();
    if (!key || lookingUp === key) return null;
    setLookingUp(key);
    try {
      const r = await fetch(`/api/ss/lookup?${styleID ? `styleid=${styleID}` : `style=${encodeURIComponent(key)}`}${bySupplierStyle(supplier) ? `&supplier=${supplier}` : ""}${brand?.trim() ? `&brand=${encodeURIComponent(brand.trim())}` : ""}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.garment) { setErr(j.error || "Couldn't find that style."); return null; }
      const g = j.garment as Garment;
      setCatalog((c) => [...c.filter((x) => x.id !== g.id), g].sort((a, b) => a.style.localeCompare(b.style)));
      return g;
    } finally { setLookingUp(""); }
  }

  async function uploadLogo(f: File, name: string): Promise<Design | null> {
    if (preview) return null;
    setErr("");
    try {
      const r = await uploadMyLogo(createClient(), f, name, { draft: true });
      setDesigns((x) => [r.design, ...x.filter((d) => d.id !== r.design.id)]);
      if (r.url) setUrls((x) => ({ ...x, [r.design.id]: r.url }));
      return r.design;
    } catch (e) { setErr(e instanceof Error ? e.message : "Upload failed."); return null; }
  }


  /** Tag Print with no tag on file: their tag art, kept with the group (Oct 24, Nick: "let them upload there") */
  async function uploadTag(f: File): Promise<{ path: string; name: string } | null> {
    if (preview) return null;
    try {
      const t = await requestFileUrl(o.id, f.name);
      if (!t.ok || !t.path || !t.token) throw new Error(t.error || "Upload isn't available right now.");
      const up = await createClient().storage.from("proofs").uploadToSignedUrl(t.path, t.token, f, { contentType: f.type || undefined });
      if (up.error) throw new Error(up.error.message);
      if (/^image\//.test(f.type)) setMUrls((u) => ({ ...u, [t.path!]: URL.createObjectURL(f) }));
      return { path: t.path, name: f.name };
    } catch (e) { setErr(e instanceof Error ? e.message : "Upload failed."); return null; }
  }
  /** A mockup the customer made in their own software (picture or PDF). */
  // their art and sew files (DST, EMB, AI…), kept on the order's files as they're added (Nov 20 2026, #50171)
  const [artFiles, setArtFiles] = useState<{ name: string; path: string }[]>([]);
  useEffect(() => { if (!preview) void myRequestArt(o.id).then((r) => { if (r.ok && "files" in r) setArtFiles(r.files); }); }, [o.id]); // eslint-disable-line react-hooks/exhaustive-deps
  /** files picked beside the mockup: a picture or PDF is their mockup, anything else is an art or sew file for us */
  async function uploadMockupOrArt(gi: number, fs: File[]) {
    const pics = fs.filter((f) => /^image\/(png|jpe?g|webp)$/.test(f.type) || /\.pdf$/i.test(f.name) || f.type === "application/pdf");
    const rest = fs.filter((f) => !pics.includes(f));
    for (const f of pics) await uploadOwnMockup(gi, f);
    if (!rest.length || preview) return;
    setErr(""); setUpBusy(o.groups[gi].id);
    try {
      const done: RqFile[] = [];
      for (const f of rest) {
        const t = await requestFileUrl(o.id, f.name);
        if (!t.ok || !t.path || !t.token) throw new Error(t.error || "Upload failed.");
        const up = await createClient().storage.from("proofs").uploadToSignedUrl(t.path, t.token, f, { contentType: f.type || "application/octet-stream" });
        if (up.error) throw new Error(up.error.message);
        done.push({ path: t.path, name: f.name, type: f.type || "", size: f.size, kind: "art" });
      }
      const r = await keepRequestArt(o.id, done);
      if (!r.ok) throw new Error(r.error);
      if ("files" in r) setArtFiles(r.files);
    } catch (e) { setErr(e instanceof Error ? e.message : "Upload failed."); }
    setUpBusy("");
  }
  async function uploadOwnMockup(gi: number, f: File) {
    if (preview) return;
    setErr(""); setUpBusy(o.groups[gi].id);
    try {
      const t = await ownMockupUploadUrl(f.name);
      if (!t.ok) throw new Error(t.error);
      const up = await createClient().storage.from("proofs").uploadToSignedUrl(t.path, t.token, f, { contentType: f.type || undefined });
      if (up.error) throw new Error(up.error.message);
      const r = await saveOwnMockup({ path: t.path, name: f.name.replace(/\.[^.]+$/, ""), isImage: /^image\//.test(f.type) });
      if (!r.ok) throw new Error(r.error);
      if (r.url) setMUrls((u) => ({ ...u, [t.path]: r.url }));
      // the same file sent again (it looked like the first didn't take, #50094) replaces that one, never a second copy
      patch((d) => { const g = d.groups[gi]; g.customerMockups = [...(g.customerMockups || []).filter((m) => m.name !== f.name), { path: t.path, name: f.name }]; });
    } catch (e) { setErr(e instanceof Error ? e.message : "Upload failed."); }
    setUpBusy("");
  }
  // "describe your order" (AI, when the shop turned it on)
  const [desc, setDesc] = useState("");
  const [descBusy, setDescBusy] = useState(false);
  const [descNote, setDescNote] = useState("");
  async function describe() {
    setDescBusy(true); setErr(""); setDescNote("");
    await flush();
    const r = await describeMyOrder(o.id, desc);
    setDescBusy(false);
    if (!r.ok || !r.groups) return setErr(r.error || "We couldn't read that.");
    patch((d) => { d.groups = r.groups!; if (r.nickname && !d.nickname) d.nickname = r.nickname; if (r.due_date && !d.due_date) d.due_date = r.due_date; });
    setDesc("");
    setDescNote(`We filled in ${r.added} group${r.added === 1 ? "" : "s"} below. Please check the styles, colors and sizes, and upload your logo on each print location.${r.questions?.length ? ` We'll also need: ${r.questions.join("; ")}.` : ""}`);
  }
  // their order type is required (Nov 2, Nick: Cedar's Bulk / Cart, Nine18's Sam / Mike: "make sure that those are
  // required fields when you send to FBS")
  const problems = [...(orderTypes.length && !orderTypes.includes(o.order_lane || "") ? [`Pick ${orderTypes.join(" or ")}${orderTypeLabel ? ` under ${orderTypeLabel}` : ""}`] : []), ...requestProblems(o.groups), ...(o.delivery_method && o.delivery_method !== "pickup" && !(o.ship_to || "").trim() ? [`Add the address to ${o.delivery_method === "ship" ? "ship" : "deliver"} to`] : [])];
  const hints = problems.length ? [] : requestHints(o.groups);

  // the mockup, beside the prints (Oct 24, Nick: "start out by saying create mockup or upload your own existing mockup… in the
  // imprint screen"): made in our Mockup Creator for this group, or their own file
  const mkLink = (q: string) => `${mockupHref}${mockupHref.includes("?") ? "&" : "?"}${q}`;
  // the order's changes are saved before going to the Mockup Creator
  const goMock = async (q: string) => { await flush(); window.location.href = mkLink(q); };
  const mockupBtns = (g: Group, gi: number) => {
    const own = (g.customerMockups || []).length > 0;
    return (
      <div className="rq-mk-acts">
        {g.reprintOf && <span className="faint rq-reo">Same prints as {g.reprintOf}</span>}
        {g.reprintOf && <button type="button" className="btn sm" title="Change the prints: location, size, colors or art" onClick={() => patch((d) => { delete d.groups[gi].reprintOf; })}>Change the prints</button>}
        {g.fromMockup
          ? <button type="button" className="btn sm" onClick={() => goMock(`mockup=${g.fromMockup!.id}&request=${o.id}&group=${g.id}`)}>Edit mockup</button>
          : <button type="button" className={"btn sm" + (own ? "" : " primary")} onClick={() => goMock(`request=${o.id}&group=${g.id}`)}>Create mockup</button>}
        {/* My files (Oct 24): their saved mockups and the mockups on their past orders, to bring onto this group */}
        {!g.fromMockup && <button type="button" className="btn sm" onClick={() => openMyFiles(g.id)}>My files</button>}
        {!g.fromMockup && (
          <label className="btn sm" style={{ cursor: "pointer" }} title="Your mockup (a picture or PDF), and any art or digitized files: DST, EMB, AI, EPS, SVG, zip">{upBusy === g.id ? "Uploading…" : "Upload your mockup or files"}
            <input type="file" hidden multiple onChange={(e) => { const l = Array.from(e.target.files || []) as File[]; e.target.value = ""; if (l.length) void uploadMockupOrArt(gi, l); }} />
          </label>
        )}
        {gi === 0 && artFiles.length > 0 && <span className="faint rq-artf" title="On your order for our art team">Files sent: {artFiles.map((f) => f.name).join(", ")}</span>}
        {own && !g.fromMockup && <button type="button" className="btn sm ghost" onClick={() => patch((d) => { d.groups[gi].customerMockups = []; })}>Remove mockup</button>}
      </div>
    );
  };

  // Choose a saved mockup: it goes into the group like one made for it (garments, colors, prints)
  const [pickFor, setPickFor] = useState("");
  // My files: the saved ones, or a past order's mockup (its prints, then the picture as it is or remade on these garments)
  const [filesTab, setFilesTab] = useState<"saved" | "orders">("saved");
  const [orderArt, setOrderArt] = useState<MyOrderArt[] | null>(null), [artPick, setArtPick] = useState<MyOrderArt | null>(null);
  const openMyFiles = (gid: string) => {
    setPickFor(gid); setArtPick(null); setFilesTab(pickMockups.length ? "saved" : "orders");
    if (orderArt === null) void myOrderArtwork().then((r) => setOrderArt(r.ok ? r.list : []));
  };
  const artDiff = (a: MyOrderArt) => { const g = o.groups.find((x) => x.id === pickFor); const here = (g?.lines || []).filter((l) => (l.style || "").trim()).map((l) => [l.style, l.color].filter(Boolean).join(" ").toLowerCase()); return here.length > 0 && here.some((h) => !a.garments.map((x) => x.toLowerCase()).includes(h)); };
  // My files → search older orders (Printavo) by name or invoice number: a file from one as this group's mockup
  const [oq, setOq] = useState(""), [oldJobs, setOldJobs] = useState<MyOldJob[] | null>(null);
  useEffect(() => {
    const t = oq.trim();
    if (t.length < 2) { setOldJobs(null); return; }
    let live = true;
    const h = setTimeout(() => { void searchMyOldJobs(t).then((r) => { if (live) setOldJobs(r.ok ? r.list : []); }); }, 400);
    return () => { live = false; clearTimeout(h); };
  }, [oq]);
  async function bringOld(j: MyOldJob, f: MyOldJob["files"][number]) {
    if (preview || !pickFor) return;
    setPicking(f.path); setErr("");
    await flush();
    const r = await bringOldJobFile(o.id, pickFor, j.id, f.path);
    if (!r.ok) { setPicking(""); return setErr(r.error || "Couldn't bring it in."); }
    window.location.reload();
  }
  async function bringArt(a: MyOrderArt, keep: boolean) {
    if (preview || !pickFor) return;
    setPicking(a.key); setErr("");
    await flush();
    const gid = pickFor;
    const r = await bringOrderArtwork(o.id, gid, a.orderId, a.groupId, keep);
    if (!r.ok) { setPicking(""); return setErr(r.error || "Couldn't bring it in."); }
    if (keep) window.location.reload(); else window.location.href = mkLink(`request=${o.id}&group=${gid}`);
  }
  const [picking, setPicking] = useState("");
  async function pickMockup(id: string) {
    if (preview || !pickFor) return;
    setPicking(id); setErr("");
    await flush();
    const r = await attachMockupToRequest(o.id, pickFor, id);
    if (!r.ok) { setPicking(""); return setErr(r.error || "Couldn't add the mockup."); }
    window.location.reload();
  }

  // leaving a draft asks first (Oct 24, Nick: "if you're in draft mode… do you want to save this or not? And then if they
  // click not, then it exits, nothing happens to it"); a refresh keeps it, every change is saved as you go
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  useEffect(() => {
    if (!o.draft || preview) return;
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || u.pathname === location.pathname || u.pathname.startsWith("/portal/mockup")) return;
      e.preventDefault(); e.stopPropagation();
      setLeaveTo(u.pathname + u.search);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [o.draft, preview]);

  // Have a PO, or just want to send the details? (Oct 24, Nick: "they upload the PO and it fills out the form and they can
  // confirm all the details… And there's just upload a simple order… when's it due, where's it going, about how many
  // units, upload art, upload PO. If you have it, tell us about the goods")
  const [poBusy, setPoBusy] = useState("");
  const [poAsk, setPoAsk] = useState(false);
  const [poRead, setPoRead] = useState<{ read: PoRead; files: RqFile[] } | null>(null);
  const [simple, setSimple] = useState<{ name: string; about: string; due: string; po: string; method: "" | "screen" | "embroidery" | "transfer" | "mixed"; qty: string; goodsOn: boolean; garments: string; files: RqFile[]; note: string; otype?: string } | null>(null);
  const [simpleBusy, setSimpleBusy] = useState("");
  async function upFiles(list: File[], kind: RqFile["kind"]): Promise<RqFile[]> {
    const out: RqFile[] = [];
    for (const f0 of list) {
      // a .zip is opened here and each file sent on its own, so we can read them
      let fs: File[] = [f0];
      if (/\.zip$/i.test(f0.name)) { try { const x = await unzip(f0); if (x.length) fs = x.slice(0, 20); } catch { /* sent as the zip */ } }
      for (const f of fs) {
        if (f.size > 50 * 1024 * 1024) throw new Error(`${f.name} is too big (50 MB at most). Send a smaller copy, or a link in Questions for us.`);
        const t = await requestFileUrl(o.id, f.name);
        if (!t.ok || !t.path || !t.token) throw new Error(t.error || "Upload isn't available right now.");
        const up = await createClient().storage.from("proofs").uploadToSignedUrl(t.path, t.token, f, { contentType: f.type || undefined });
        if (up.error) throw new Error(up.error.message);
        out.push({ path: t.path, name: f.name, type: f.type || "", size: f.size, kind });
      }
    }
    return out;
  }
  const openSimple = (files: RqFile[] = [], note = "") => setSimple({ name: o.nickname || "", about: "", due: o.due_date || "", po: o.po_number || "", method: "", qty: "", goodsOn: false, garments: "", files, note });
  // on a phone, a new order opens on the simple form first: a few answers and your files (Nov 2, Nick: "when you click it
  // from your phone, it should do simple order form so that you can just fill it out real quick"); close it for the full form
  useEffect(() => {
    try {
      const blank = !o.nickname && !o.groups.some((g) => g.lines.some((l) => l.style || Object.values(l.sizes || {}).some((v) => +v > 0)) || g.customerMockups?.length);
      if (blank && !preview && window.matchMedia("(max-width:760px)").matches) openSimple();
    } catch { /* */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Place a reorder (Oct 24, Nick: "search and click… update the quantities… pull it into the form… or they can just copy
  // and paste like, hey, let's reorder")
  const asQ = (backHref.match(/[?&]as=([^&]+)/) || [])[1] || "";
  const [re, setRe] = useState<{ q: string; list: Reorderable[] | null; pick: string; busy: string; text: string } | null>(null);
  useEffect(() => {
    if (!re) return;
    const t = setTimeout(() => { void myReorderables(re.q).then((list) => setRe((x) => (x ? { ...x, list } : x))); }, re.list ? 250 : 0);
    return () => clearTimeout(t);
  }, [re?.q, !!re]); // eslint-disable-line react-hooks/exhaustive-deps
  // an order from the old system (Printavo): the simple reorder form, the same one its own page opens (Nov 5, Nick:
  // "if it's an old order… created in Printavo, shouldn't it detect that and do the simple reorder that we created in
  // other places?")
  const [oldRe, setOldRe] = useState<OldReorderStart | null>(null);
  const pickedOld = !!re?.pick && re.pick.startsWith("a:");
  async function startOld() {
    if (!re?.pick) return;
    setRe({ ...re, busy: "Opening the reorder form…" });
    const r = await startOldReorder(re.pick.slice(2), asQ || undefined).catch(() => null);
    if (!r?.ok || !r.start) { setRe((x) => (x ? { ...x, busy: "" } : x)); return setErr(r?.error || "Couldn't start the reorder."); }
    setRe(null); setOldRe(r.start);
  }
  async function pullReorder() {
    if (!re?.pick) return;
    if (pickedOld) return startOld();
    setRe({ ...re, busy: "Pulling it in…" });
    await flush();
    const r = await reorderInto(o.id, re.pick);
    if (!r.ok || !r.groups) { setRe((x) => (x ? { ...x, busy: "" } : x)); return setErr(r.error || "Couldn't pull that order in."); }
    patch((d) => { d.groups = r.groups!; if (r.nickname && !d.nickname) d.nickname = r.nickname; });
    setRe(null);
    setDescNote(`We filled in the form from ${r.label}. Change the sizes and quantities, then send it to us.`);
  }
  async function sendReorderText() {
    if (!re?.text.trim()) return;
    setRe({ ...re, busy: "Sending…" });
    await flush();
    const r = await sendSimpleOrder(o.id, { name: o.nickname || "Reorder", about: re.text, files: [], delivery: o.delivery_method || "pickup", ship_to: o.ship_to || "", type: latest.current.order_lane || "" });
    if (!r.ok) { setRe((x) => (x ? { ...x, busy: "" } : x)); return setErr(r.error || "Couldn't send it."); }
    dropUnsaved(o.id);
    router.push(`/portal/orders/${o.id}?sent=1`);
  }
  async function uploadPo(list: File[]) {
    if (preview || !list.length) return;
    setErr(""); setPoBusy("Uploading…");
    let files: RqFile[] = [];
    try { files = await upFiles(list, "po"); } catch (e) { setPoBusy(""); return setErr(e instanceof Error ? e.message : "Upload failed."); }
    setPoBusy("Reading your PO… this can take a minute");
    await flush();
    const r = await readMyPo(o.id, files);
    setPoBusy("");
    if (!r.ok || !r.read) return openSimple(files, r.error || "We couldn't read that PO. Send it to us as is and we'll fill it in.");
    setPoRead({ read: r.read, files });
  }
  function applyPo() {
    const r = poRead?.read; setPoRead(null);
    if (!r) return;
    patch((d) => {
      d.groups = r.groups;
      if (r.nickname && !d.nickname) d.nickname = r.nickname;
      if (r.due_date && !d.due_date) d.due_date = r.due_date;
      if (r.po_number && !d.po_number) d.po_number = r.po_number;
      if (r.delivery && !(d.ship_to || "").trim()) { d.delivery_method = r.delivery as Order["delivery_method"]; if (r.ship_to) d.ship_to = r.ship_to; }
    });
    setDescNote(`We filled in the form from your PO. Check the styles, colors and sizes, add a mockup for each group, then send it to us.${r.questions.length ? ` We'll also need: ${r.questions.join("; ")}.` : ""}`);
  }
  const [simpleDrag, setSimpleDrag] = useState(false);
  async function addSimpleFiles(list: File[], kind: RqFile["kind"]) {
    if (!simple || !list.length) return;
    setSimpleBusy("Uploading…"); setErr("");
    try { const got = await upFiles(list, kind); setSimple((x) => (x ? { ...x, files: [...x.files, ...got].slice(0, 20) } : x)); }
    catch (e) { setErr(e instanceof Error ? e.message : "Upload failed."); }
    setSimpleBusy("");
  }
  async function sendSimple() {
    if (look) return setErr("This is a look at their form: nothing is sent.");
    if (!simple) return;
    setSimpleBusy("Sending…"); setErr("");
    await flush();
    if (goods && simple.goodsOn) { const g = await saveGoodsInfo(o.id, cleanGoodsInfo(goods)); if (!g.ok) { setSimpleBusy(""); return setErr(g.error || "Couldn't save the goods info."); } }
    // their tracking: one shipment each, on this order's Goods (live tracking starts right away)
    if (goods && simple.goodsOn) for (const t of goods.tracking || []) await addTracking(o.id, { carrier: "", tracking: t, boxes: null, eta: goods.ship_date, note: cleanGoodsInfo(goods).supplier ? `From ${cleanGoodsInfo(goods).supplier}${goods.supplier_po ? `, order ${goods.supplier_po}` : ""}` : "", files: [] }).catch(() => null);
    const r = await sendSimpleOrder(o.id, { name: simple.name, about: simple.about, due: simple.due || null, po: simple.po, method: simple.method, qty: +simple.qty || null, delivery: o.delivery_method || "pickup", ship_to: o.ship_to || "", garments: simple.garments, files: simple.files, type: simple.otype || "" });
    if (!r.ok) { setSimpleBusy(""); return setErr(r.error || "Couldn't send it."); }
    dropUnsaved(o.id);
    router.push(`/portal/orders/${o.id}?sent=1`);
  }

  // what's missing shows when they try to send (Oct 24, Nick: "get rid of that yellow before you send it in. That can pop
  // up if they don't do something right")
  const [missing, setMissing] = useState<string[] | null>(null);
  function trySend() { if (problems.length) { setMissing(problems); return; } void send(); }
  async function send() {
    if (look) return setErr("This is a look at their form: nothing is sent.");
    setBusy(true); setErr("");
    await flush();
    // wholesale: where the goods come from (optional) goes into the order's goods conversation
    if (goods) { const g = await saveGoodsInfo(o.id, cleanGoodsInfo(goods)); if (!g.ok) { setBusy(false); return setErr(g.error || "Couldn't save the goods info."); } }
    const r = await submitRequest(o.id);
    setBusy(false);
    if (!r.ok) return setErr(r.error || "Couldn't send it in.");
    router.push(`/portal/orders/${o.id}?sent=1`);
  }
  async function ask() {
    if (!q.trim()) return;
    const r = await customerMessage(o.id, q);
    if (!r.ok) return setErr(r.error || "Couldn't send your question.");
    setMsgs((m) => [...m, { id: uid(), order_id: o.id, author_type: "customer", author_email: "", author_name: "You", body: q.trim(), read_at: null, created_at: new Date().toISOString() } as Message]);
    setQ("");
  }

  return (
    <main className="p-main rq">
      {leaveTo && (
        <div className="dla-bg" role="dialog" aria-modal="true" aria-label="Keep this draft?" onClick={() => setLeaveTo(null)}>
          <div className="dla" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <h3>Keep this as a draft?</h3>
            <p className="dla-sub">It hasn&apos;t been sent to us. Keep it to finish later (under Orders → Drafts), or discard it and nothing is kept.</p>
            <div className="dla-acts">
              <button type="button" className="btn ghost" onClick={() => setLeaveTo(null)}>Keep editing</button>
              <button type="button" className="btn ghost danger" onClick={async () => { const to = leaveTo; setLeaveTo(null); const r = await discardRequest(o.id); if (r.ok) router.push(to); else setErr(r.error || ""); }}>Discard</button>
              <button type="button" className="btn primary" autoFocus onClick={async () => { const to = leaveTo; setLeaveTo(null); await flush(); router.push(to); }}>Keep draft</button>
            </div>
          </div>
        </div>
      )}
      <div className="row rq-head" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <BackLink href={backHref} label="Dashboard" trail={false} />
          <h1 style={{ margin: "6px 0 0" }}>Build Your Order</h1>
        </div>
        <div className="row rq-head-acts">{state ? <span className="save-state">{state}</span> : null}
          {/* Draft beside Discard (Oct 24, Nick: "put the word draft… right next to discard") */}
          {o.draft ? <span className="pill" style={{ ["--sc" as string]: "var(--ink-3)" }} title="Not sent to us yet"><span className="pill-t">Draft</span></span> : o.number ? <span className="faint" style={{ fontSize: 12.5 }}>#{o.number}</span> : null}
          <button type="button" className={"btn ghost danger" + (armed === "discard" ? " armed" : "")} disabled={preview} onClick={async () => { if (armed !== "discard") return arm("discard"); const r = await discardRequest(o.id); if (r.ok) router.push(backHref); else setErr(r.error || ""); }}>{armed === "discard" ? (o.draft ? "Discard this draft?" : "Delete this order?") : o.draft ? "Discard" : "Delete"}</button>
          <button type="button" className="btn primary rq-head-send" disabled={preview || busy} onClick={trySend}>{busy ? "Sending…" : sendLabel}</button>
        </div>
      </div>
      <div className="rq-note">{ws
        ? <>Add your garments, sizes and where each logo goes. <b>Your wholesale prices are shown.</b> Send it to us to confirm: we&apos;ll check everything and put it through.</>
        : <>Add your garments, sizes and where each logo goes. <b>You won&apos;t see prices yet:</b> we&apos;ll check everything, price it and send it back for your final OK.</>}</div>
      {err && <div className="banner" role="alert">{err}</div>}
      {recover && !preview && (
        <div className="draft-bar" role="alert">
          <span><b>We found changes that didn&apos;t save.</b> From {new Date(recover.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}; the connection may have dropped. Bring them back?</span>
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={() => { dropUnsaved(o.id); setRecover(null); }}>Throw them away</button>
          <button type="button" className="btn primary" onClick={() => { const r = recover; setRecover(null); patch((d) => { d.groups = r.o.groups; d.nickname = r.o.nickname; d.due_date = r.o.due_date; d.notes = r.o.notes; d.po_number = r.o.po_number; d.delivery_method = r.o.delivery_method; d.ship_to = r.o.ship_to; }); }}>Bring them back</button>
        </div>
      )}

      {/* the order on the left; their goods and questions for us beside it, like our order screen (Oct 24, Nick) */}
      <div className="rq-cols">
      <div className="rq-main stack">
      {aiAssist && (
        <section className="ai-box">
          <h3>✦ Describe your order and we&apos;ll fill in the form</h3>
          <textarea rows={3} aria-label="Describe your order" placeholder={'e.g. "50 black Gildan 5000 tees, 10 S, 20 M, 15 L, 5 XL, white logo on the front and our website on the back, need them by Oct 20"'} value={desc} disabled={preview} onChange={(e) => setDesc(e.target.value)} />
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn sm primary" disabled={preview || descBusy || desc.trim().length < 10} onClick={describe}>{descBusy ? "Filling in…" : "Fill in the form"}</button>
            <span className="faint" style={{ fontSize: 12 }}>You can check and change everything before you send it.</span>
          </div>
          {descNote && <div className="okmsg">{descNote}</div>}
        </section>
      )}

      <section className="panel"><div className="panel-b stack" style={{ gap: 12 }}>
        <div className="grid g3">
          <div className="field"><label htmlFor="rq-name">Order name</label><input id="rq-name" type="text" placeholder="e.g. Team shirts" value={o.nickname || ""} disabled={preview} onChange={(e) => patch((d) => { d.nickname = e.target.value; })} /></div>
          <div className="field"><label htmlFor="rq-date">Need it by (in-hands date)</label><input id="rq-date" type="date" value={o.due_date || ""} disabled={preview} onChange={(e) => patch((d) => { d.due_date = e.target.value || null; })} /></div>
          <div className="field"><label htmlFor="rq-po">Your PO # (optional)</label><input id="rq-po" type="text" value={o.po_number || ""} disabled={preview} onChange={(e) => patch((d) => { d.po_number = e.target.value; })} /></div>
        </div>
        <div className="grid g3">
          <div className="field"><label htmlFor="rq-del">How you&apos;ll get it</label>
            <select id="rq-del" value={o.delivery_method || "pickup"} disabled={preview} onChange={(e) => patch((d) => { d.delivery_method = e.target.value as Order["delivery_method"]; })}>
              <option value="pickup">I&apos;ll pick it up</option><option value="ship">Ship it to me</option><option value="deliver">Local delivery</option>
            </select></div>
          {/* their order type, in the open spot beside How you'll get it (Nov 2, Nick: Cedar's Bulk / Cart) */}
          {orderTypes.length > 0 && <div className="field"><label>{orderTypeLabel || "Order type"}</label>
            <div className="so-seg rq-otype" role="radiogroup" aria-label={orderTypeLabel || "Order type"} style={{ gridTemplateColumns: `repeat(${orderTypes.length},minmax(0,1fr))` }}>
              {orderTypes.map((k) => <button key={k} type="button" role="radio" aria-checked={o.order_lane === k} className={o.order_lane === k ? "on" : ""} disabled={preview} onClick={() => patch((d) => { d.order_lane = k; })}>{k}</button>)}
            </div></div>}
          {(o.delivery_method || "pickup") !== "pickup" && <div className="field" style={{ gridColumn: orderTypes.length ? "1 / -1" : "span 2" }}><label htmlFor="rq-ship">{o.delivery_method === "ship" ? "Ship to" : "Deliver to"}</label><textarea id="rq-ship" rows={2} placeholder="Name, street, city, state, ZIP" value={o.ship_to || ""} disabled={preview} onChange={(e) => patch((d) => { d.ship_to = e.target.value; })} /></div>}
        </div>
        <div className="field"><label htmlFor="rq-notes">Order notes <span className="faint" style={{ fontWeight: 400, textTransform: "none", letterSpacing: 0 }}>for production: shipping, packing, who it&apos;s for</span></label><textarea id="rq-notes" rows={2} placeholder="e.g. Ship to our Tulsa store · fold and bag each shirt · these are for our fall event" value={o.notes || ""} disabled={preview} onChange={(e) => patch((d) => { d.notes = e.target.value; })} /></div>
        {/\?/.test(o.notes || "") && <div className="rq-q-hint">Is that a question? Ask it in <b>Questions for us</b> on the right so we can answer it. Order notes are for production details.</div>}
      </div></section>

      <fieldset disabled={preview || descBusy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }} className={"stack ord rq-ord" + (ws ? " ws" : " np-ord")}>
        {o.groups.map((g, gi) => (
          // the mockup they made shows with the prints (Oct 24, Nick: ordered from a mockup, "it doesn't bring in the mock-up")
          <GroupEditor customerId={o.customer_id || undefined} key={g.id} gi={gi} g={g.mockupThumbs?.length ? g : { ...g, mockupThumbs: (g.customerMockups || []).filter((m) => !/\.pdf$/i.test(m.path)).map((m) => m.path) }} thumbUrls={mUrls} fixed={!!g.fromMockup} printsFixed={!!g.reprintOf} gc={groupDone(g) ? calc.groups[gi] : zeroMoney(calc.groups[gi])}
            mockupExtra={mockupBtns(g, gi)} sizesBelow onUploadTag={uploadTag} neckSets={neckSets}
            needMockup={pickMockups.length ? "Start with a mockup: create one, upload your own, or choose one you've already made. Your prints fill in from it." : "Start with a mockup: create one or upload your own. Your prints fill in from it."} settings={settings} prices={prices} catalog={catalog} canRemove={o.groups.length > 1}
            armed={armed} arm={arm} hidePrices={!ws} update={(fn) => patch((d) => fn(d.groups[gi]))}
            onSaveToCatalog={() => {}} onLookup={lookupStyle} lookingUp={lookingUp}
            designs={designs} designUrls={urls} onUploadDesign={uploadLogo}
            onDuplicate={() => patch((d) => { const s = d.groups[gi]; d.groups.splice(gi + 1, 0, { ...structuredClone(s), id: uid(), lines: s.lines.map((l) => ({ ...l, id: uid() })), imprints: s.imprints.map((x) => ({ ...x, id: uid() })) } as Group); })}
            onRemove={() => patch((d) => { d.groups.splice(gi, 1); })} />
        ))}
        <button type="button" className="btn" style={{ alignSelf: "flex-start" }} onClick={() => patch((d) => { d.groups.push(newGroup()); })}>+ Add another group</button>
      </fieldset>
      </div>
      <aside className="rq-side stack">
      {/* the side cards: a short title, one line under it (Oct 24, Nick: "these side panels look really bad… just says have PO or simple order") */}
      <section className="rq-card">
        <h3>Skip the form</h3>
        {/* Simple order on top and highlighted, Upload PO and Place a reorder smaller under it (Nov 3, Nick) */}
        <div className="rqf">
          <button type="button" className="rqf-main" disabled={preview || !!poBusy} onClick={() => openSimple()} title="A few questions and your files; we build it for you">
            <span className="ic"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" /></svg></span>
            <span className="rqf-t"><b>Simple order / quote</b><small>Tell us the basics, we build it</small></span>
          </button>
          <div className="rqf-two">
            <button type="button" className="rqf-sm" disabled={preview || !!poBusy} onClick={() => setPoAsk(true)} title="I read your PO and fill in the form; you check it before it's sent">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M12 17v-6M9 14l3-3 3 3" /></svg>
              {poBusy ? "Reading…" : "Upload PO"}
            </button>
            <button type="button" className="rqf-sm" disabled={preview || !!poBusy} onClick={() => setRe({ q: "", list: null, pick: "", busy: "", text: "" })} title="Pick a past order; it fills in the form and you change the quantities">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5" /></svg>
              Place a reorder
            </button>
          </div>
        </div>
        {/* Upload PO asks first, in the AI's own words (Nov 3, Nick: "just have it read like an AI") */}
        {poAsk && (
          <div className="dla-bg" role="dialog" aria-modal="true" aria-label="Upload a PO" onClick={() => setPoAsk(false)}>
            <div className="dla" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
              <h3>Upload a PO</h3>
              <p className="dla-sub">Upload your PO and I&apos;ll try to fill in the order form for you. I&apos;m trained to read POs and invoices from systems like CommonSKU and QuickBooks.</p>
              <label className="rqf-drop">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>
                <span><b>Choose your PO</b><small>PDF, picture or spreadsheet</small></span>
                <input type="file" hidden multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xlsm,.csv,.tsv,.txt,.docx,.zip,application/pdf,image/*" onChange={(e) => { const l = Array.from(e.target.files || []) as File[]; e.target.value = ""; if (!l.length) return; setPoAsk(false); void uploadPo(l); }} />
              </label>
              <p className="rqf-note">Please check every detail before you send the request. If anything&apos;s wrong, send a Simple order instead, like always.</p>
              <div className="dla-acts"><button type="button" className="btn ghost" onClick={() => setPoAsk(false)}>Cancel</button></div>
            </div>
          </div>
        )}
        {poBusy && <p className="rq-card-busy">{poBusy}</p>}
      </section>
      {goods && (
        <section className="rq-card">
          <h3>Your goods</h3>
          <p>Where your garments are coming from. Tracking can be added later.</p>
          <GoodsInfoFields v={goods} onChange={setGoods} disabled={preview} />
        </section>
      )}

      <section className="rq-card">
        <h3>Questions for us</h3>
        <p>We reply right here.</p>
        {msgs.map((m) => <div key={m.id} className={"aa-msg " + (m.author_type === "staff" ? "shop" : "cust")}><div className="aa-msg-h"><b>{m.author_name}</b><span className="faint">{new Date(m.created_at).toLocaleString()}</span></div><div className="aa-msg-b">{m.body}</div></div>)}
        <textarea rows={2} placeholder="How soon can you have it? Will this art print well?" value={q} disabled={preview} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="btn sm" style={{ alignSelf: "flex-end" }} disabled={preview || !q.trim()} onClick={ask}>Send question</button>
      </section>
      </aside>
      </div>

      {re && (
        <div className="dla-bg" role="dialog" aria-modal="true" aria-label="Place a reorder" onClick={() => !re.busy && setRe(null)}>
          <div className="dla rq-re" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="dla-x" aria-label="Close" disabled={!!re.busy} onClick={() => setRe(null)}>×</button>
            <h3>Place a reorder</h3>
            <p className="dla-sub">Pick the order: it fills in the form with the same garments and prints, and you change the quantities.</p>
            <input type="search" autoFocus placeholder="Search by order # or name" value={re.q} onChange={(e) => setRe({ ...re, q: e.target.value, pick: "" })} aria-label="Search your past orders" />
            <div className="rq-re-list" role="listbox" aria-label="Your past orders">
              {re.list === null ? <div className="faint">Loading…</div> : re.list.length ? re.list.map((x) => (
                <div key={x.ref} role="option" tabIndex={0} aria-selected={re.pick === x.ref} className={"rq-re-row" + (re.pick === x.ref ? " on" : "")} onClick={() => setRe({ ...re, pick: x.ref })} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setRe({ ...re, pick: x.ref }); } }}>
                  <span className="rq-re-pic">{x.pic ? <img src={x.pic} alt="" loading="lazy" /> : <span>#{x.number}</span>}</span>
                  <span className="rq-re-t"><b>#{x.number}</b> <span className="nm">{x.name || "Order"}</span><small className="faint">{x.when ? new Date(x.when + "T12:00").toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }) : ""}{x.qty ? ` · ${x.qty} pcs` : ""}</small></span>
                  {x.href && <a className="btn sm" href={`${x.href}${asQ ? `?as=${asQ}` : ""}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>View</a>}
                </div>
              )) : <div className="faint">{re.q ? "No orders match that." : "No past orders yet."}</div>}
            </div>
            <div className="field"><label htmlFor="rq-re-t">Or just tell us</label><textarea id="rq-re-t" rows={2} placeholder="e.g. Reorder #1234, same as last time but 50 more in black" value={re.text} onChange={(e) => setRe({ ...re, text: e.target.value })} /></div>
            <div className="dla-acts">
              <span className="faint" style={{ fontSize: 12, marginRight: "auto" }}>{re.busy}</span>
              {re.text.trim() && !re.pick
                ? <button type="button" className="btn primary" disabled={!!re.busy || preview} onClick={() => void sendReorderText()}>Send it to FBS</button>
                : <button type="button" className="btn primary" disabled={!!re.busy || !re.pick || preview} onClick={() => void pullReorder()}>{pickedOld ? "Reorder this" : "Pull it into the form"}</button>}
            </div>
          </div>
        </div>
      )}
      {oldRe && <OldReorderForm s={oldRe} onClose={() => { if (oldRe.id) void discardRequest(oldRe.id); setOldRe(null); }} />}
      {poRead && (
        <div className="dla-bg" role="dialog" aria-modal="true" aria-label="Does this look right?" onClick={() => setPoRead(null)}>
          <div className="dla rq-po" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="dla-x" aria-label="Close" onClick={() => setPoRead(null)}>×</button>
            <h3>Does this look right?</h3>
            <p className="dla-sub">Here&apos;s what we read on your PO: {poRead.read.pieces} pieces.{poRead.read.po_number ? ` PO # ${poRead.read.po_number}.` : ""}{poRead.read.due_date ? ` Needed by ${new Date(poRead.read.due_date + "T12:00").toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })}.` : ""}</p>
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Garment</th><th>Color</th><th>Sizes</th><th style={{ textAlign: "right" }}>Qty</th></tr></thead>
              <tbody>{poRead.read.lines.map((l, i) => <tr key={i}><td>{l.garment}{l.group ? <div className="sub">{l.group}</div> : null}</td><td>{l.color || "—"}</td><td>{l.sizes || "—"}</td><td style={{ textAlign: "right" }}>{l.qty}</td></tr>)}</tbody>
            </table></div>
            {poRead.read.ship_to && <p className="dla-sub">{poRead.read.delivery === "deliver" ? "Deliver" : "Ship"} to: {poRead.read.ship_to}</p>}
            {poRead.read.questions.length > 0 && <p className="dla-sub">We&apos;ll also need: {poRead.read.questions.join("; ")}.</p>}
            <div className="dla-acts">
              <button type="button" className="btn ghost" onClick={() => { const f = poRead.files; setPoRead(null); openSimple(f, "Tell us what we got wrong, and we'll fill it in from your PO."); }}>Not quite: send it to us as is</button>
              <button type="button" className="btn primary" autoFocus onClick={applyPo}>Yes, fill in the form</button>
            </div>
          </div>
        </div>
      )}

      {simple && (
        <div className="dla-bg" role="dialog" aria-modal="true" aria-label="Send a simple order / quote" onClick={() => !simpleBusy && setSimple(null)}>
          <div className="dla rq-simple" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="dla-x" aria-label="Close" disabled={!!simpleBusy} onClick={() => setSimple(null)}>×</button>
            <h3>Send a simple order / quote</h3>
            <p className="dla-sub">{simple.note || "Tell us the basics and upload what you have. We'll build it and send you a confirmation."}</p>
            {err && <div className="banner" role="alert">{err}</div>}
            <div className="stack" style={{ gap: 12 }}>
              {/* Nick, Oct 24: "order name, need it by, PO… then screen printing, embroidery, transfer, or mixed, and how many
                  pieces… basic description… toggle… information about your goods… upload PO, upload art, files or a zip" */}
              <div className="grid g3">
                <div className="field"><label htmlFor="so-name">Order name</label><input id="so-name" type="text" placeholder="e.g. Fall 5K" value={simple.name} onChange={(e) => setSimple({ ...simple, name: e.target.value })} /></div>
                <div className="field"><label htmlFor="so-due">Need it by</label><input id="so-due" type="date" value={simple.due} onChange={(e) => setSimple({ ...simple, due: e.target.value })} /></div>
                <div className="field"><label htmlFor="so-po">PO # (optional)</label><input id="so-po" type="text" value={simple.po} onChange={(e) => setSimple({ ...simple, po: e.target.value })} /></div>
              </div>
              <div className="so-row2">
                <div className="field"><label>Decoration</label>
                  <div className="so-seg" role="radiogroup" aria-label="Decoration">
                    {([["screen", "Screen printing"], ["embroidery", "Embroidery"], ["transfer", "Transfers"], ["mixed", "Mixed"]] as const).map(([k, t]) => (
                      <button key={k} type="button" role="radio" aria-checked={simple.method === k} className={simple.method === k ? "on" : ""} onClick={() => setSimple({ ...simple, method: simple.method === k ? "" : k })}>{t}</button>
                    ))}
                  </div>
                </div>
                <div className="field"><label htmlFor="so-qty">How many pieces</label><input id="so-qty" type="number" min={1} inputMode="numeric" placeholder="e.g. 150" value={simple.qty} onChange={(e) => setSimple({ ...simple, qty: e.target.value })} /></div>
              </div>
              <div className="field"><label htmlFor="so-about">Description</label><textarea id="so-about" rows={3} placeholder="e.g. Black tees, our logo on the front, sponsors on the back" value={simple.about} onChange={(e) => setSimple({ ...simple, about: e.target.value })} /></div>
<div className="so-typerow">
                            <label className="so-toggle"><input type="checkbox" checked={simple.goodsOn} onChange={(e) => setSimple({ ...simple, goodsOn: e.target.checked })} /><span className="so-sw" aria-hidden /><span>Tell us about the garments{goods ? " you're sending" : ""}</span></label>
              {/* their order type, to the right of the toggle (Nov 2, Nick: "he needs to be able to mark it as bulk or cart") */}
              {orderTypes.length > 0 && <div className="field so-otype"><label>{orderTypeLabel || "Order type"}</label>
                <div className="so-seg" role="radiogroup" aria-label={orderTypeLabel || "Order type"} style={{ gridTemplateColumns: `repeat(${orderTypes.length},minmax(0,1fr))` }}>
                  {orderTypes.map((k) => <button key={k} type="button" role="radio" aria-checked={simple.otype === k} className={simple.otype === k ? "on" : ""} onClick={() => setSimple({ ...simple, otype: k })}>{k}</button>)}
                </div></div>}
              </div>
              {simple.goodsOn && (
                <div className="so-goods stack" style={{ gap: 10 }}>
                  <div className="field"><label htmlFor="so-g">Style and colors</label><input id="so-g" type="text" placeholder={goods ? "e.g. Next Level 6210, Banana Cream" : "e.g. Gildan 5000 in black, or “help me pick”"} value={simple.garments} onChange={(e) => setSimple({ ...simple, garments: e.target.value })} /></div>
                  {goods && <GoodsInfoFields v={goods} onChange={setGoods} withTracking />}
                </div>
              )}
              <div className="field"><label>Files</label>
                {/* one drop zone for everything (Nov 2, Nick: "that whole bottom section should be just like a drag and drop…
                    click a button to upload PO or… browse"); a dropped file is sorted by its name: a PO, art, or anything else */}
                <div className={"rq-so-drop" + (simpleDrag ? " over" : "")}
                  onDragOver={(e) => { e.preventDefault(); if (!simpleDrag) setSimpleDrag(true); }} onDragLeave={() => setSimpleDrag(false)}
                  onDrop={(e) => { e.preventDefault(); setSimpleDrag(false); const l = Array.from(e.dataTransfer.files || []) as File[]; if (!l.length || simpleBusy) return;
                    const kindOf = (f: File): RqFile["kind"] => /\b(po|p\.o|purchase|order ?form)\b/i.test(f.name) ? "po" : /\.(ai|eps|svg|png|jpe?g|psd|tiff?|cdr|dst|emb)$/i.test(f.name) ? "art" : "other";
                    for (const k of ["po", "art", "other"] as const) { const part = l.filter((f) => kindOf(f) === k); if (part.length) void addSimpleFiles(part, k); } }}>
                  <span className="rq-so-drop-t"><b>Drop your files here</b><small>Your PO, art, photos, anything. No need to zip them.</small></span>
                  <span className="rq-so-drop-b">
                    {([["po", "Upload PO"], ["other", "Browse files"]] as const).map(([k, label]) => (
                      <label key={k} className={"btn sm" + (simpleBusy ? " disabled" : "")} style={{ cursor: "pointer" }}>{label}
                        <input type="file" hidden multiple disabled={!!simpleBusy} onChange={(e) => { const l = Array.from(e.target.files || []) as File[]; e.target.value = ""; void addSimpleFiles(l, k); }} />
                      </label>
                    ))}
                  </span>
                </div>
                {simple.files.length > 0 && <ul className="rq-so-files">{simple.files.map((f, i) => (
                  <li key={f.path}><span className="pill">{f.kind === "po" ? "PO" : f.kind === "art" ? "Art" : "File"}</span><span className="nm">{f.name}</span>
                    <button type="button" className="btn sm ghost" aria-label={`Remove ${f.name}`} onClick={() => setSimple({ ...simple, files: simple.files.filter((_, j) => j !== i) })}>Remove</button></li>
                ))}</ul>}
              </div>
            </div>
            <div className="dla-acts">
              <span className="faint" style={{ fontSize: 12, marginRight: "auto" }}>{simpleBusy}</span>
              <button type="button" className="btn ghost" disabled={!!simpleBusy} onClick={() => setSimple(null)}>Cancel</button>
              <button type="button" className="btn primary" disabled={!!simpleBusy || preview || (orderTypes.length > 0 && !simple.otype) || (simple.about.trim().length < 5 && !simple.files.length && !simple.name.trim())} title={orderTypes.length > 0 && !simple.otype ? `Pick ${orderTypes.join(" or ")}` : undefined} onClick={() => void sendSimple()}>Send to FBS</button>
            </div>
          </div>
        </div>
      )}

      {pickFor && (
        <div className="dla-bg" role="dialog" aria-modal="true" aria-label="My files" onClick={() => !picking && setPickFor("")}>
          <div className="dla rq-pick" onClick={(e) => e.stopPropagation()}>
            <h3>My files</h3>
            <p className="dla-sub">Bring a mockup you&apos;ve made, or one from a past order, into this group. Then add your sizes.</p>
            <div className="toolbar"><div className="chips">
              <button type="button" className={"chip" + (filesTab === "saved" ? " on" : "")} onClick={() => setFilesTab("saved")}>Saved mockups</button>
              <button type="button" className={"chip" + (filesTab === "orders" ? " on" : "")} onClick={() => setFilesTab("orders")}>From past orders</button>
            </div></div>
            {filesTab === "orders" ? (orderArt === null ? <p className="faint">Loading your past orders&apos; mockups…</p> : !orderArt.length ? <p className="faint">No mockups on your past orders yet.</p> : <>
              <div className="rq-pick-grid">
                {orderArt.map((a) => (
                  <button key={a.key} type="button" className={"rq-pick-c" + (artPick?.key === a.key ? " on" : "")} disabled={!!picking || preview} onClick={() => setArtPick(a)}>
                    <span className="rq-pick-img">{a.thumb ? <img src={a.thumb} alt="" /> : null}</span>
                    <b>{a.name}</b>
                    <small>#{a.number}{a.garments.length ? ` · ${a.garments.slice(0, 2).join(", ")}` : ""}</small>
                  </button>
                ))}
              </div>
              {artPick && (
                <div className="ca-use">
                  <b>Bring in {artPick.name} from #{artPick.number}</b>
                  <span className="faint">{artPick.prints.join("  |  ") || "Its prints"}. They replace this group&apos;s prints.</span>
                  {artDiff(artPick) && <span className="ca-warn">That mockup is on {artPick.garments.join(", ")}. Remake it on the garments in this order.</span>}
                  <div className="cba-acts">
                    {!artDiff(artPick) && <button type="button" className="btn primary" disabled={!!picking || preview} onClick={() => void bringArt(artPick, true)}>{picking === artPick.key ? "Bringing it in…" : "Use this mockup"}</button>}
                    <button type="button" className={"btn" + (artDiff(artPick) ? " primary" : "")} disabled={!!picking || preview} onClick={() => void bringArt(artPick, false)}>{artDiff(artPick) ? (picking === artPick.key ? "Bringing it in…" : "Remake on these garments") : "Change it in the Mockup Creator"}</button>
                  </div>
                </div>
              )}
              <div className="ca-old">
                <b>Don&apos;t see it? Search older orders</b>
                <span className="faint">By name or invoice number.</span>
                <input type="search" className="ca-q" placeholder="31782, or the design's name" value={oq} onChange={(e) => setOq(e.target.value)} aria-label="Search your older orders" />
                {oldJobs && !oldJobs.length && <span className="faint">No order matches.</span>}
                {(oldJobs || []).map((j) => (
                  <div key={j.id} className="ca-oldjob">
                    <b>#{j.number}{j.name ? ` ${j.name}` : ""}</b>
                    {!j.files.length ? <span className="faint">No mockup on that order.</span> : (
                      <div className="ca-jobs">{j.files.map((f) => (
                        <button key={f.path} type="button" className="ca-job" disabled={!!picking || preview} onClick={() => void bringOld(j, f)} title="Use this as the mockup for this group">
                          <span className="ca-jpic">{!f.pdf && f.url ? <img src={f.url} alt="" /> : <span className="faint">PDF</span>}</span>
                          <span><b>{picking === f.path ? "Bringing it in…" : f.pdf ? "PDF" : "Picture"}</b>{f.url && <><br /><a href={f.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Look at it</a></>}</span>
                        </button>
                      ))}</div>
                    )}
                  </div>
                ))}
              </div>
            </>) : !pickMockups.length ? <p className="faint">No saved mockups yet.</p> : (
            <div className="rq-pick-grid">
              {pickMockups.map((m) => (
                <button key={m.id} type="button" className="rq-pick-c" disabled={!!picking || preview} onClick={() => pickMockup(m.id)}>
                  <span className="rq-pick-img">{m.thumb ? <img src={m.thumb} alt="" /> : null}</span>
                  <b>{m.number ? `M-${m.number}` : m.name}</b>
                  <small>{[m.number ? m.name : "", m.colors > 1 ? `${m.colors} colors` : ""].filter(Boolean).join(" · ")}</small>
                  {picking === m.id && <small>Adding…</small>}
                </button>
              ))}
            </div>)}
            {err && pickFor && <p className="err">{err}</p>}
            <div className="dla-acts"><button type="button" className="btn ghost" disabled={!!picking} onClick={() => setPickFor("")}>Cancel</button></div>
          </div>
        </div>
      )}


      {missing && (
        <div className="dla-bg" role="dialog" aria-modal="true" aria-label="Almost there" onClick={() => setMissing(null)}>
          <div className="dla" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <button type="button" className="dla-x" aria-label="Close" onClick={() => setMissing(null)}>×</button>
            <h3>Almost there</h3>
            <p className="dla-sub">Before we can take it:</p>
            <ul className="rq-missing">{(problems.length ? problems : missing).map((p) => <li key={p}>{p}</li>)}</ul>
            <div className="dla-acts"><button type="button" className="btn primary" autoFocus onClick={() => setMissing(null)}>OK</button></div>
          </div>
        </div>
      )}
      {hints.length > 0 && (
        <div className="rq-hint">
          <b>Helpful if you know them</b> <span className="faint">(optional, we can figure these out with you):</span>
          <ul>{hints.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
      <div className="rq-foot">
        <span><b>{calc.qty}</b> pieces</span>{ws && calc.qty > 0 && <span>Total <b className="num">{money(allDone ? calc.total - calc.tax : 0)}</b> <span className="faint">{allDone ? "before tax" : "once every group has its prints and art"}</span></span>}<span className="spacer" />
        <button type="button" className="btn primary" disabled={preview || busy} onClick={trySend}>{busy ? "Sending…" : sendLabel}</button>
      </div>
    </main>
  );
}

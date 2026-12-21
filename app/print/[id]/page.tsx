import { addShopThreads, type ShopThread } from "@/lib/threadData";
import { notFound, redirect } from "next/navigation";
import { groupPictures } from "@/lib/mockupFresh";
import { linePic } from "@/lib/simpleOrders";
import { getViewer } from "@/lib/supabase/server";
import { jobActor } from "@/lib/jobAccess";
import { createAdminClient } from "@/lib/supabase/admin";
import { trainingSaid } from "@/lib/orderTrainings";
import { calcOrder, effectsOn, withoutShopPieces, mergeSettings, orderGroups, type Customer, type Order, type Payment } from "@/lib/pricing";
import { loadGroupLook } from "@/lib/groupLook";
import { addStockInks } from "@/lib/inkColors";
import PrintButton from "./PrintButton";
import StampSlot from "./StampSlot";
import { DOC_CSS } from "./docCss";
import { openLink } from "@/lib/proofLinks";
import { InvoiceDoc, ProofDoc, SewoutDoc, WorkOrderDoc, type DocData, type SewoutRow } from "./Docs";

export const dynamic = "force-dynamic";

// Quote/invoice for customers, or (?work=1, shop only) a work order for the press with no prices.
const EMBED_JS = "(function(){var R=document.documentElement;R.classList.add('fbs-embed');function H(){try{var d=document.querySelector('.pdoc');parent.postMessage({fbsFrameH:Math.ceil(d?d.getBoundingClientRect().height:R.scrollHeight)},location.origin)}catch(e){}}addEventListener('load',H);addEventListener('resize',H);if(window.ResizeObserver)new ResizeObserver(H).observe(document.body);setTimeout(H,600);addEventListener('message',function(e){if(e.origin===location.origin&&e.data&&'fbsFull' in e.data){R.classList.toggle('fbs-full',!!e.data.fbsFull);setTimeout(H,50)}});var u=1,s0=0,u0=1;function sh(){return document.querySelectorAll('.pdoc .sheet')}function apply(){sh().forEach(function(el){var b=parseFloat(el.dataset.fit||el.style.zoom||'1')||1;if(!el.dataset.fit)el.dataset.fit=String(b);el.style.zoom=String(b*u)});H()}function dist(t){var x=t[0].clientX-t[1].clientX,y=t[0].clientY-t[1].clientY;return Math.sqrt(x*x+y*y)}addEventListener('touchstart',function(e){if(e.touches.length===2){s0=dist(e.touches);u0=u}},{passive:true});addEventListener('touchmove',function(e){if(e.touches.length===2&&s0){e.preventDefault();u=Math.min(4,Math.max(1,u0*dist(e.touches)/s0));apply()}},{passive:false});addEventListener('touchend',function(e){if(e.touches.length<2)s0=0});addEventListener('gesturestart',function(e){e.preventDefault()});})()";
const EMBED_CSS = 'html.fbs-embed .pdoc{min-height:0}html.fbs-embed{touch-action:pan-x pan-y;overflow-x:auto}@media (max-width:840px){html.fbs-embed:not(.fbs-full) .pdoc .print-bar>.btn{display:none}html.fbs-embed:not(.fbs-full) .pdoc .print-bar{padding:0}}';

export default async function PrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ work?: string; proof?: string; sewout?: string; link?: string; embed?: string }> }) {
  const { id } = await params;
  const { work, proof, sewout, link, embed } = await searchParams;
  const viewer = await getViewer();
  // the customer's proof link (lib/proofLinks.ts) opens its own proof or sew-out PDF with no sign-in, and nothing else
  const lk = link ? await openLink(createAdminClient(), link) : null;
  // an order's page link (lib/customerSend.ts) opens that order's proof, its sew-outs and its quote or invoice
  const swOk = lk?.kind === "order" && !!sewout ? !!(await createAdminClient().from("sewouts").select("id").eq("id", sewout).eq("order_id", id).maybeSingle()).data : false;
  const byLink = !!lk && lk.order_id === id && !work && ((lk.kind === "sewout" && !!sewout && sewout === lk.sewout_id) || (lk.kind === "art" && !!proof && !sewout) || (lk.kind === "order" && (!sewout || swOk)));
  // the crew signed in on their phone (employee # and PIN, on the shop's Wi-Fi) open a job's work order from its phone
  // menu (Nov 13, the crew phone views): the work order only
  const crew = !viewer.isStaff && !byLink && !!work ? await jobActor() : null;
  if (!viewer.user && !byLink && !crew) redirect(`/login?next=/print/${id}`);
  const isStaff = byLink ? false : viewer.isStaff || !!crew;
  const db = isStaff || byLink ? createAdminClient() : viewer.supabase; // customers read through row security
  // inside the proof page: no buttons, and the pages fit the frame's width
  // framed in the customer's page: the approval stamp on the top row (StampSlot), right side
  // inside the customer's approve page: the sheets are fitted once, by PrintButton (Nov 2: a second zoom on the page
  // made them a quarter size on a phone), and the page tells the frame its height so it grows to show every page
  // inside the customer's approve page (Nov 6, Nick on a phone: "a long, long grey space after the last page… when you
  // pinch… just pinch in on the PDF"): the paper is as tall as its pages (no full-screen minimum, which grew with the
  // frame), a pinch zooms the pages and not the page around them, and Save PDF / Print show in View full size
  const bar = (n: string) => embed ? <><style dangerouslySetInnerHTML={{ __html: EMBED_CSS }} /><script dangerouslySetInnerHTML={{ __html: EMBED_JS }} /><div className="print-bar"><PrintButton fileName={n} framed /><StampSlot /></div></> : <div className="print-bar">{link && /^[\w-]{8,80}$/.test(link) && <a className="btn primary prt-back" href={`/proof/${link}`}>← Back to approve</a>}<PrintButton fileName={n} /></div>;
  const { data: od } = await db.from("orders").select("*").eq("id", id).maybeSingle();
  if (!od) notFound();
  // the customer's documents (invoice, quote, proof, sew-out) never show the shop's own pieces; the work order does
  const o = !!work && isStaff ? (od as Order) : withoutShopPieces(od as Order);
  const admin = createAdminClient();
  const [{ data: cu }, { data: s }, { data: pays }] = await Promise.all([
    admin.from("customers").select("*").eq("id", o.customer_id).maybeSingle(),
    admin.from("settings").select("data").eq("id", 1).maybeSingle(),
    db.from("payments").select("*").eq("order_id", id),
  ]);
  const settings = mergeSettings(s?.data);
  // the Ink Room's stock inks (Dark Brown, Bora Bora Sand…) so their swatches show their color, not gray (Oct 28, Nick:
  // #40200's proof showed Dark Brown as a gray dot)
  const { data: stockInks } = await admin.from("stock_inks").select("name, hex, line").eq("stocked", true).is("archived_at", null);
  addStockInks((stockInks || []) as { name: string; hex: string; line: string }[]);
  // the shop's own threads (not on a maker chart: Robison-Anton 5545 Copen…) so a work order names and colors them
  const { data: shopThreads } = await admin.from("stock_threads").select("brand, line, code, name, hex, pms").is("archived_at", null).not("line", "in", '("Polyneon 40","Classic Rayon 40","Isacord 40")');
  addShopThreads((shopThreads || []) as ShopThread[]);
  const groups = orderGroups(o);
  const c = calcOrder(o, settings, (pays || []) as Payment[]);
  const cust = (cu || {}) as Partial<Customer>;

  // designs (proportions for the print sizes; previews for the work order), mockup pictures, the shirt colors
  const { designs, hexes, maxes, colorHexes } = await loadGroupLook(admin, groups);
  const work0 = !!work && isStaff;
  // the art proof (?proof=1): every mockup big and each print's art up close, for the customer to approve (Oct 20)
  const proof0 = !!proof && !work0;
  const mkPaths = groups.map((g) => {
    // a signage / promo / paper item: its own picture (a PDF's first-page preview), one per line
    if (g.lines.some((l) => l.spec)) return g.lines.map((l) => linePic(l.spec) || "");
    // ours first; the customer's own mockup only when we haven't made one
    // customer supplied transfers: their placement reference is the mockup (Oct 27, Nick: "that's what they should see on
    // top of the work order")
    // (a picture only: a customer's PDF cart or .ai file can't be drawn on a page, Oct 31, #40334 showed two broken boxes)
    const all = groupPictures(g);
    // the quote / invoice: each garment line's own picture (Oct 30, Nick: a thumbnail on every garment)
    return proof0 ? all.slice(0, 12) : work0 ? all.slice(0, 5) : all.slice(0, Math.max(1, g.lines.length));
  });
  // the logos' pictures: the work order, the proof, and the sew-out's "compared to the original file"
  // (the quote / invoice too: a garment color with no mockup of its own shows its print's logo on that color, Oct 30)
  const dPaths = Object.values(designs).filter((d) => d.preview_path);
  // a print switched to a colorway: that colorway's own picture (lib/designs.ts printArtUrl's "<id>:cw:<name>")
  const cwKey = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  // …and each colorway a colorway change puts on some of its garments (Imprint.colorwayBy)
  const cwPics = [...new Map(groups.flatMap((g) => g.imprints).filter((d) => d.design_id && designs[d.design_id]).flatMap((d) => [d.colorway, ...Object.values(d.colorwayBy || {})].filter((n): n is string => !!n).map((name) => {
    const cw = (((designs[d.design_id!].specs || {}) as { colorways?: { name: string; preview?: string }[] }).colorways || []).find((c) => cwKey(c.name) === cwKey(name));
    return cw?.preview ? [`${d.design_id}:cw:${cwKey(cw.name)}`, cw.preview] as [string, string] : null;
  })).filter((x): x is [string, string] => !!x)).entries()];
  const toSign = [...mkPaths.flat().filter(Boolean), ...dPaths.map((d) => d.preview_path), ...cwPics.map(([, path]) => path)];
  const signed = toSign.length ? (await admin.storage.from("proofs").createSignedUrls(toSign, 3600)).data || [] : [];
  const urlOf = new Map<string, string>();
  toSign.forEach((x, i) => { if (signed[i]?.signedUrl) urlOf.set(x, signed[i].signedUrl!); });
  const mockups = mkPaths.map((ps) => ps.map((x) => urlOf.get(x) || "").filter(Boolean));
  const byLine = mkPaths.map((ps) => ps.map((x) => urlOf.get(x) || ""));
  const designUrls: Record<string, string> = {};
  dPaths.forEach((d) => { const u = urlOf.get(d.preview_path); if (u) designUrls[d.id] = u; });
  cwPics.forEach(([k, path]) => { const u = urlOf.get(path); if (u) designUrls[k] = u; });
  // vector art's own file, so the saved PDF can draw it sharp at any size (Oct 20, Nick: "really high-resolution")
  const designFiles: Record<string, string> = {};
  if (work0 || proof0) {
    const vec = Object.values(designs).filter((d) => d.file_path && (/postscript|pdf|svg|illustrator/i.test(d.file_type || "") || /\.(eps|ai|pdf|svg)$/i.test(d.file_name || d.file_path)));
    if (vec.length) {
      const { data: vs } = await admin.storage.from("proofs").createSignedUrls(vec.map((d) => d.file_path), 3600);
      (vs || []).forEach((r, i) => { if (r.signedUrl) designFiles[vec[i].id] = r.signedUrl; });
    }
  }
  // each effect ink's view (a "Blacklight view" / "In the dark view" production file), beside the daylight mockup on the
  // proof (Nov 24 2026, #50225; glow Nov 25)
  const effectViews: Record<string, string[]> = {};
  const effKeys = [...new Set(groups.flatMap((g) => g.imprints.flatMap((d) => effectsOn(d).map((e) => e.key))))];
  if (proof0 && effKeys.length) {
    const { data: bf } = await admin.from("art_files").select("file_path, file_type, name, category").eq("order_id", id).in("category", effKeys).order("created_at");
    const pics = ((bf || []) as { file_path: string; file_type: string | null; name: string | null; category: string }[]).filter((f) => /^image\//.test(f.file_type || "") || /\.(png|jpe?g|webp|gif)$/i.test(f.name || f.file_path));
    if (pics.length) { const { data: bs } = await admin.storage.from("proofs").createSignedUrls(pics.map((f) => f.file_path), 3600); (bs || []).forEach((r, i) => { if (r.signedUrl) (effectViews[pics[i].category] ||= []).push(r.signedUrl); }); }
  }
  const blacklight = effectViews.blacklight || [];
  // paper printing items: each one's front and back pictures, for the paper proof (Nov 25 2026, #50226)
  const paper: Record<string, { front?: string; back?: string }> = {};
  {
    const { linePic, backPic } = await import("@/lib/simpleOrders");
    const want = groups.flatMap((g) => g.lines).filter((l) => (l.spec as { kind?: string } | undefined)?.kind === "paper").flatMap((l) => [[l.id, "front", linePic(l.spec as never)], [l.id, "back", backPic(l.spec as never)]] as [string, "front" | "back", string][]).filter((x) => x[2]);
    if (want.length) {
      const { data: ps } = await admin.storage.from("proofs").createSignedUrls(want.map((x) => x[2]), 3600);
      want.forEach(([id, side], i) => { const u = ps?.[i]?.signedUrl; if (u) (paper[id] ||= {})[side] = u; });
    }
  }
  const data: DocData = { o, cust, groups, c, settings, pays: (pays || []) as Payment[], designs, designUrls, designFiles, mockups, byLine, hexes, colorHexes, maxes, blacklight, effectViews, paper, printavo: !!(od as { printavo_id?: string | null }).printavo_id };

  // one tidy file name for every PDF (Oct 20, Nick): "40072 - Methodist Dallas - 2026 Donor Shirts - Proof v1"
  const short = (t: string, n: number) => { const x = (t || "").replace(/\s+/g, " ").trim(); return x.length <= n ? x : (x.slice(0, n).replace(/\s+\S*$/, "") || x.slice(0, n)); };
  const nameOf = (kind: string) => [String(o.number), short(cust.company || cust.name || "", 24), short(o.nickname || "", 30), kind]
    .filter(Boolean).join(" - ").replace(/[\\/:*?"<>|#]+/g, "").replace(/\s+/g, " ").trim();

  // the sew-out approval (?sewout=<id>): the photo of the sewn logo and the approval box (lib/sewouts.ts)
  if (sewout) {
    const { data: swr } = await db.from("sewouts").select("*").eq("id", sewout).eq("order_id", id).maybeSingle();
    if (!swr) notFound();
    const { data: ph } = await admin.storage.from("proofs").createSignedUrl((swr as { photo_path: string }).photo_path, 3600);
    const pp = (swr as { placement_path?: string | null }).placement_path;
    const { data: pl } = pp ? await admin.storage.from("proofs").createSignedUrl(pp, 3600) : { data: null };
    const printed = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
    const sw = swr as SewoutRow;
    return (
      <div className="pdoc">
        <title>{nameOf(`Sew-out v${sw.version}`)}</title>
        <style dangerouslySetInnerHTML={{ __html: DOC_CSS }} />
        {bar(nameOf(`Sew-out v${sw.version}`))}
        <SewoutDoc {...data} printed={printed} sw={sw} photo={ph?.signedUrl || ""} placement={pl?.signedUrl || undefined} />
      </div>
    );
  }

  if (proof0) {
    // the proof's version: the one out with the customer when these mockups were sent, else the next one
    const [{ data: pf }, { data: cm }] = await Promise.all([
      admin.from("proofs").select("version, archived_at, mockup_id").eq("order_id", id).not("version", "is", null),
      admin.from("mockups").select("id, proof_id").eq("order_id", id).is("archived_at", null),
    ]);
    const rows = (pf || []) as { version: number; archived_at: string | null; mockup_id: string | null }[];
    const cur = (cm || []) as { id: string; proof_id: string | null }[];
    const live = rows.filter((r) => !r.archived_at);
    const liveV = live.length ? Math.max(...live.map((r) => r.version)) : 0;
    const sentNow = liveV > 0 && cur.length > 0 && cur.every((m) => live.some((r) => r.mockup_id === m.id));
    const version = byLink && lk?.version ? lk.version : sentNow ? liveV : (rows.length ? Math.max(...rows.map((r) => r.version)) : 0) + 1;
    const printed = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
    return (
      <div className="pdoc">
        <title>{nameOf(`Proof v${version}`)}</title>
        <style dangerouslySetInnerHTML={{ __html: DOC_CSS }} />
        {bar(nameOf(`Proof v${version}`))}
        <ProofDoc {...data} printed={printed} version={version} />
      </div>
    );
  }

  if (work0) {
    const [{ data: inn }, { data: apc }, { data: jn }, { data: trs }] = await Promise.all([
      admin.from("order_internal").select("production_notes").eq("order_id", id).maybeSingle(),
      // the customer approved with changes: the press needs to see what they asked for
      admin.from("proofs").select("customer_comment, decided_name, decided_at").eq("order_id", id).eq("status", "approved").neq("customer_comment", "").is("archived_at", null),
      admin.from("job_files").select("tag, body, by_name, created_at").eq("order_id", id).eq("kind", "note").eq("archived", false).order("created_at", { ascending: false }).limit(8),
      // a program's simple order (its customer's order training names it): the cart work order (Nick, Nov 17 2026)
      admin.from("order_trainings").select("when_words, defaults").eq("customer_id", o.customer_id),
    ]);
    // the simple work order only for the kinds of order set to it (Settings → Order training → Work order: Cedar's store
    // carts and All My Sons, Nick, Nov 17 2026); every other order keeps the full one
    const simple = ((trs || []) as { when_words: string; defaults?: { simple_wo?: boolean } | null }[]).some((t) => !!t.defaults?.simple_wo && trainingSaid(t, [o.nickname, o.po_number].filter(Boolean).join(" ")));
    const printed = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
    return (
      <div className="pdoc">
        <style dangerouslySetInnerHTML={{ __html: DOC_CSS }} />
        <title>{nameOf("Work Order")}</title>
        <div className="print-bar"><PrintButton fileName={nameOf("Work Order")} /></div>
        <WorkOrderDoc {...data} notes={[...((apc || []) as { customer_comment: string; decided_name: string | null; decided_at: string | null }[]).map((x) => `APPROVED WITH CHANGES${x.decided_name ? ` (${x.decided_name})` : ""}: ${x.customer_comment}`), woNotes(inn?.production_notes || "")].filter(Boolean).join("\n\n")} shopNotes={(jn || []) as { tag: string; body: string; by_name: string; created_at: string }[]} printed={printed} simple={simple} />
      </div>
    );
  }

  return (
    <div className="pdoc">
      <style dangerouslySetInnerHTML={{ __html: DOC_CSS }} />
      <title>{nameOf(o.type === "quote" ? "Quote" : "Invoice")}</title>
      {embed ? bar(nameOf(o.type === "quote" ? "Quote" : "Invoice")) : <div className="print-bar"><PrintButton fileName={nameOf(o.type === "quote" ? "Quote" : "Invoice")} /></div>}
      <InvoiceDoc {...data} />
    </div>
  );
}

/**
 * The production notes as the work order prints them (Oct 27, Nick: "you don't need… there's too much"): Create order's
 * working notes are left off (what staff told the AI, who made the ClickUp task and when, its name, "Made with Create
 * order"), and "From reading the email:" loses its preamble. The order page keeps the full notes.
 */
function woNotes(t: string) {
  const drop = /^(clickup task made by|task made by|task name:|from .{0,40}clickup board|staff (instructed|want|flagged)|made with create order|this is a new order|this is a reorder)|printavo field|at (the )?time of writing|backlog of|clickup submissions|^new order \(not a reorder\)/i;
  return t.split(/\n{2,}/).filter((p) => !/^what we told the ai:/i.test(p.trim()))
    .map((p) => p.replace(/^from reading the email:\s*/i, "").split("\n").map((ln) => ln.split(/(?<=[.!?])\s+(?=[A-Z"])/).filter((x) => !drop.test(x.trim())).join(" ")).filter((ln) => ln.trim()).join("\n"))
    .filter((p) => p.trim()).join("\n\n").trim();
}

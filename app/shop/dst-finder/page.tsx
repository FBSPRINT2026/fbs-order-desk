"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSticky } from "@/lib/useSticky";
import StitchPictures from "@/components/StitchPictures";
import { finderLoad, finderLogo, finderPicture, type FinderCounts, type FinderFile, type FinderLogo } from "./actions";
import type { FinderHit, LogoAi } from "@/lib/stitchFinder";

/**
 * DST Finder (Nick, Dec 3 2026: "we have a McKenna job for Garland ISD and we've done that logo before… we don't know
 * where the files are… I need to be able to look in there"). Every stitch file we have (Dropbox's FBS Embroidery Folder,
 * the Printavo jobs, the portal's logos, email), grouped into logos by customer, each with its EMB, its DST versions and
 * its PDF; searched by words, or by a picture (crop it to the logo): the AI reads the picture's words and shapes, never
 * its colors, and picks the matching logos.
 */
const SRC: Record<string, string> = { dropbox: "Dropbox", printavo: "Printavo", portal: "Portal logo", email: "Email" };
const fmtDay = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");

export default function DstFinder() {
  const [data, setData] = useState<{ logos: FinderLogo[]; counts: FinderCounts; customers: string[] } | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [cust, setCust] = useSticky<string>("dstf.customer", "");
  const [src, setSrc] = useSticky<string>("dstf.source", "");
  const [sort, setSort] = useSticky<string>("dstf.sort", "latest");
  const [open, setOpen] = useState<FinderLogo | null>(null);
  const [pic, setPic] = useState(false);
  const [drawn, setDrawn] = useState(0);
  const load = useCallback(async () => { const r = await finderLoad(); if (r.ok) { setData(r); setErr(""); } else setErr(r.error); }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (drawn && drawn % 12 === 0) void load(); }, [drawn, load]);

  const list = useMemo(() => {
    if (!data) return [];
    const t = q.trim().toLowerCase();
    return data.logos.filter((l) => (!cust || l.customer === cust) && (!src || l.sources.includes(src)) && (!t || `${l.name} ${l.customer} ${l.ai}`.toLowerCase().includes(t)))
      .sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "customer" ? a.customer.localeCompare(b.customer) || a.name.localeCompare(b.name) : (b.latest || "").localeCompare(a.latest || ""));
  }, [data, q, cust, src, sort]);

  const c = data?.counts;
  return <div className="dstf">
    <StitchPictures fast onDrawn={setDrawn} />
    <div className="page-head"><div><h1>DST Finder</h1><div className="eyebrow">Every stitch file we have, from Dropbox, Printavo, email and the portal, in one place</div></div>
      <div className="dstf-hb"><button type="button" className="btn" onClick={() => void load()}>Refresh</button><button type="button" className="btn primary" onClick={() => setPic(true)}>Search by picture</button></div></div>
    {err && <p className="dstf-err">{err}</p>}
    {c && <div className="stats">
      <button type="button" className="stat" onClick={() => { setCust(""); setSrc(""); }}><div className="k">Logos</div><div className="v">{c.logos.toLocaleString()}</div></button>
      <button type="button" className="stat"><div className="k">DST files</div><div className="v">{c.dst.toLocaleString()}</div></button>
      <button type="button" className="stat"><div className="k">EMB files</div><div className="v">{c.emb.toLocaleString()}</div></button>
      <button type="button" className="stat"><div className="k">PDF visuals</div><div className="v">{c.pdf.toLocaleString()}</div></button>
      <button type="button" className="stat"><div className="k">Known customer</div><div className="v">{c.known.toLocaleString()}</div></button>
      <button type="button" className="stat"><div className="k">Copies skipped</div><div className="v">{c.copies.toLocaleString()}</div></button>
      <button type="button" className="stat"><div className="k">Still reading</div><div className={"v" + (c.waiting ? " alert" : "")}>{c.waiting.toLocaleString()}</div></button>
    </div>}
    {c && (c.waiting > 0 || c.pictured < c.logos || c.described < c.pictured) && <p className="dstf-note">Building the catalog: {c.waiting.toLocaleString()} files still to read, {(c.logos - c.pictured).toLocaleString()} logos still need a picture{drawn ? ` (${drawn} drawn on this page)` : ""}, {(c.pictured - c.described).toLocaleString()} still to be read by the AI. Keep this page open to draw pictures faster; the rest runs every 10 minutes by itself.</p>}
    <div className="toolbar dstf-tb" data-toolbar>
      <input className="dstf-q" type="search" placeholder="Search a name, customer, word in the logo or job #" value={q} onChange={(e) => setQ(e.target.value)} />
      <select value={cust} onChange={(e) => setCust(e.target.value)} aria-label="Customer"><option value="">All customers</option>{(data?.customers || []).map((x) => <option key={x} value={x}>{x}</option>)}</select>
      <select value={src} onChange={(e) => setSrc(e.target.value)} aria-label="Where"><option value="">Every place</option>{Object.entries(SRC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="latest">Newest first</option><option value="customer">By customer</option><option value="name">By name</option></select>
    </div>
    {!data ? <p className="faint">Loading the catalog…</p> : !list.length ? <p className="faint">{data.logos.length ? "Nothing matches." : "The catalog is being built. The first files show here within 10 minutes."}</p>
      : <div className="dstf-grid">{list.slice(0, 300).map((l) => <button key={l.id} type="button" className="dstf-card" onClick={() => setOpen(l)}>
        <span className="dstf-pic">{l.pic ? <img src={l.pic} alt="" loading="lazy" /> : <i>Picture coming</i>}{l.dst + l.emb > 1 && <em>{l.dst} DST{l.emb ? ` · ${l.emb} EMB` : ""}</em>}</span>
        <b data-notranslate>{l.name}</b><small className={l.known ? "" : "guess"} data-notranslate>{l.customer}</small>
        <span className="dstf-fx">{l.dst > 0 && <i className="dst">DST{l.dst > 1 ? ` ×${l.dst}` : ""}</i>}{l.emb > 0 && <i className="emb">EMB</i>}{l.pdf > 0 && <i className="pdf">PDF</i>}{l.sewn && <i className="sewn">Sewn on a job</i>}</span>
        <small className="dstf-src">{l.sources.map((s) => SRC[s] || s).join(" · ")}{l.latest ? ` · ${fmtDay(l.latest)}` : ""}</small>
      </button>)}</div>}
    {list.length > 300 && <p className="faint">Showing 300 of {list.length.toLocaleString()}: search or pick a customer to narrow it.</p>}
    {open && <LogoPanel logo={open} onClose={() => setOpen(null)} />}
    {pic && <PictureSearch onClose={() => setPic(false)} onOpen={(id) => { const l = data?.logos.find((x) => x.id === id); if (l) setOpen(l); }} />}
  </div>;
}

function LogoPanel({ logo, onClose }: { logo: FinderLogo; onClose: () => void }) {
  const [files, setFiles] = useState<FinderFile[] | null>(null), [err, setErr] = useState("");
  useEffect(() => { void finderLogo(logo.id).then((r) => (r.ok ? setFiles(r.files) : setErr(r.error))); }, [logo.id]);
  const pdf = files?.find((f) => f.ext === "pdf");
  return <div className="dla-bg" onClick={onClose}><aside className="dstf-side" onClick={(e) => e.stopPropagation()}>
    <div className="dstf-sh"><div><h2 data-notranslate>{logo.name}</h2><span className="faint" data-notranslate>{logo.customer}{logo.known ? "" : " (a guess from its folder)"}</span></div><button type="button" className="btn" onClick={onClose}>✕ Close</button></div>
    <div className="dstf-big">{logo.pic ? <img src={logo.pic} alt="" /> : <i>Picture coming</i>}</div>
    {pdf?.url && <a className="btn" href={pdf.url} target="_blank" rel="noreferrer">Open the PDF visual</a>}
    {err && <p className="dstf-err">{err}</p>}
    {!files ? <p className="faint">Opening…</p> : <table className="tbl dstf-files"><thead><tr><th></th><th>File · where it was found</th><th>Size</th><th>Stitches</th><th>Colors</th><th></th></tr></thead><tbody>
      {files.map((f) => <tr key={f.id} className={f.ext === "emb" ? "emb" : ""}>
        <td>{f.pic ? <img className="dstf-th" src={f.pic} alt="" /> : <span className={"dstf-ext " + f.ext}>{f.ext.toUpperCase()}</span>}</td>
        <td><b data-notranslate>{f.name}</b><div className="sub" data-notranslate>{SRC[f.source] || f.source}{f.job ? ` ${f.job}` : ""} · {fmtDay(f.modified)}{f.source === "dropbox" ? ` · ${f.path.split("/").slice(-3, -1).join(" / ")}` : ""}{f.places.length ? ` · also in ${f.places.length} other place${f.places.length === 1 ? "" : "s"}` : ""}</div></td>
        <td className="nowrap">{f.info?.wIn ? `${f.info.wIn}" × ${f.info.hIn}"` : ""}</td>
        <td className="nowrap">{f.info?.stitches ? f.info.stitches.toLocaleString() : ""}</td>
        <td>{f.info?.colors || ""}</td>
        <td className="nowrap">{f.ext === "emb" ? <span className="dstf-tag emb">Edit file</span> : f.source === "printavo" ? <span className="dstf-tag sewn">Sewn {f.job}</span> : null}{f.url && <a className="btn sm" href={f.url} target="_blank" rel="noreferrer" download>Download</a>}</td>
      </tr>)}</tbody></table>}
  </aside></div>;
}

/** a picture to search with: pick or paste it, drag a box around the logo, search */
function PictureSearch({ onClose, onOpen }: { onClose: () => void; onOpen: (id: string) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const [res, setRes] = useState<{ seen: LogoAi; hits: FinderHit[] } | null>(null);
  const wrap = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; y: number } | null>(null);
  const take = (f: File | Blob | null | undefined) => { if (!f) return; const u = URL.createObjectURL(f); const i = new Image(); i.onload = () => { setImg(i); setBox(null); setRes(null); }; i.src = u; };
  useEffect(() => {
    const p = (e: ClipboardEvent) => { const it = [...(e.clipboardData?.items || [])].find((x) => x.type.startsWith("image/")); if (it) take(it.getAsFile()); };
    window.addEventListener("paste", p); return () => window.removeEventListener("paste", p);
  }, []);
  const at = (e: React.PointerEvent) => { const r = wrap.current!.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) }; };
  const search = async () => {
    if (!img) return;
    setBusy(true); setErr("");
    const b = box && box.w > 0.03 && box.h > 0.03 ? box : { x: 0, y: 0, w: 1, h: 1 };
    const sw = img.naturalWidth * b.w, sh = img.naturalHeight * b.h, k = Math.min(1, 1200 / Math.max(sw, sh));
    const cv = document.createElement("canvas"); cv.width = Math.round(sw * k); cv.height = Math.round(sh * k);
    cv.getContext("2d")!.drawImage(img, img.naturalWidth * b.x, img.naturalHeight * b.y, sw, sh, 0, 0, cv.width, cv.height);
    const r = await finderPicture(cv.toDataURL("image/jpeg", 0.88).split(",")[1], "image/jpeg");
    setBusy(false);
    if (r.ok) setRes({ seen: r.seen, hits: r.hits }); else setErr(r.error);
  };
  return <div className="dla-bg" onClick={onClose}><aside className="dstf-side wide" onClick={(e) => e.stopPropagation()}>
    <div className="dstf-sh"><div><h2>Search by picture</h2><span className="faint">A photo of the garment, a mockup or a screenshot. Drag a box around the logo; colors don't matter.</span></div><button type="button" className="btn" onClick={onClose}>✕ Close</button></div>
    {!img ? <label className="dstf-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); take(e.dataTransfer.files?.[0]); }}>
      <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => take(e.target.files?.[0])} />
      <b>📷 Take a photo, pick a picture, or paste one</b><span className="faint">Drop it here too</span></label>
      : <>
        <div className="dstf-crop" ref={wrap}
          onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); const p = at(e); drag.current = p; setBox({ x: p.x, y: p.y, w: 0, h: 0 }); }}
          onPointerMove={(e) => { if (!drag.current) return; const p = at(e), s = drag.current; setBox({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) }); }}
          onPointerUp={() => { drag.current = null; }}>
          <img src={img.src} alt="" draggable={false} />
          {box && box.w > 0 && <span className="dstf-box" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />}
        </div>
        <div className="dstf-row"><button type="button" className="btn primary" disabled={busy} onClick={() => void search()}>{busy ? "Looking…" : box && box.w > 0.03 ? "Search the boxed part" : "Search the whole picture"}</button>
          <button type="button" className="btn" onClick={() => { setImg(null); setBox(null); setRes(null); }}>Another picture</button>{box && <button type="button" className="btn" onClick={() => setBox(null)}>Clear the box</button>}</div>
      </>}
    {err && <p className="dstf-err">{err}</p>}
    {res && <div className="dstf-res">
      <p className="faint">The AI sees: <b data-notranslate>{[res.seen.words.join(" "), res.seen.symbols.join(", ")].filter(Boolean).join(" · ") || res.seen.summary}</b>{res.seen.org ? ` (likely ${res.seen.org})` : ""}</p>
      {!res.hits.length ? <p>No logo in the catalog shares its words or shapes{" "}yet. If the catalog is still being built, try again later.</p>
        : res.hits.filter((h) => h.sure !== "no").length === 0 ? <p>Nothing in the catalog is this logo. The closest ones are below.</p> : null}
      {res.hits.slice(0, 12).map((h) => <button key={h.id} type="button" className={"dstf-hit " + h.sure} onClick={() => onOpen(h.id)}>
        <span className="dstf-hp">{h.pic ? <img src={h.pic} alt="" /> : null}</span>
        <span><b data-notranslate>{h.name}</b><small data-notranslate>{h.customer}</small>{h.why && <small>{h.why}</small>}</span>
        <em>{h.sure === "yes" ? "Same logo" : h.sure === "maybe" ? "Close" : "Not it"}</em>
      </button>)}
    </div>}
  </aside></div>;
}

"use client";
import { useEffect, useRef, useState } from "react";
import { finderPicture } from "@/app/shop/dst-finder/actions";
import type { FinderHit, LogoAi } from "@/lib/stitchFinder";

/**
 * THE DST Finder's search by picture (lib/stitchFinder.ts pictureSearch), one tool in two places: the DST Finder page's
 * "Search by picture", and the order's "Already digitized?" finder (components/DigitizedFinder.tsx, Nick, Dec 3 2026:
 * "a third option, which is DST Finder… it should look at a mock up or look at an image or look at a customer mock up…
 * and try to find it… tied into the order"). A photo, mockup or screenshot; a box dragged around the logo; colors never
 * count. `pictures`: what the order already has (the print's logo, their visual mockup, their mockups, ours), the first one
 * searched as soon as it opens.
 */
export type SearchPic = { url: string; label: string };
type Box = { x: number; y: number; w: number; h: number };

export default function DstPictureSearch({ pictures = [], onPick, pickWord }: {
  pictures?: SearchPic[];
  onPick: (hit: FinderHit) => void;
  /** what picking a hit does ("Open", "Use this one") */ pickWord?: string;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [from, setFrom] = useState("");
  const [box, setBox] = useState<Box | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const [res, setRes] = useState<{ seen: LogoAi; hits: FinderHit[] } | null>(null);
  const wrap = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; y: number } | null>(null);

  const load = (src: string, key: string, then?: (i: HTMLImageElement) => void) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => { setImg(i); setFrom(key); setBox(null); setRes(null); setErr(""); then?.(i); };
    i.onerror = () => setErr("Couldn't open that picture. Try another, or drop one in.");
    i.src = src;
  };
  const take = (f: File | Blob | null | undefined) => { if (f) load(URL.createObjectURL(f), "own"); };
  useEffect(() => {
    const p = (e: ClipboardEvent) => { const it = [...(e.clipboardData?.items || [])].find((x) => x.type.startsWith("image/")); if (it) take(it.getAsFile()); };
    window.addEventListener("paste", p); return () => window.removeEventListener("paste", p);
  }, []);
  // the order's first picture is searched as soon as it opens
  const first = pictures[0]?.url || "";
  useEffect(() => { if (first) load(first, first, (i) => void search(i, null)); }, [first]); // eslint-disable-line react-hooks/exhaustive-deps

  const at = (e: React.PointerEvent) => { const r = wrap.current!.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) }; };
  async function search(i = img, bx = box) {
    if (!i) return;
    setBusy(true); setErr("");
    try {
      const b = bx && bx.w > 0.03 && bx.h > 0.03 ? bx : { x: 0, y: 0, w: 1, h: 1 };
      const sw = i.naturalWidth * b.w, sh = i.naturalHeight * b.h, k = Math.min(1, 1200 / Math.max(sw, sh));
      const cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(sw * k)); cv.height = Math.max(1, Math.round(sh * k));
      const cx = cv.getContext("2d")!;
      cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); // a see-through logo reads on white
      cx.drawImage(i, i.naturalWidth * b.x, i.naturalHeight * b.y, sw, sh, 0, 0, cv.width, cv.height);
      const r = await finderPicture(cv.toDataURL("image/jpeg", 0.88).split(",")[1], "image/jpeg");
      if (r.ok) setRes({ seen: r.seen, hits: r.hits }); else setErr(r.error);
    } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't read that picture."); }
    setBusy(false);
  }

  return <div className="dps">
    {pictures.length > 0 && <div className="dps-pics" role="list" aria-label="Pictures on this order">
      {pictures.map((p) => <button key={p.url} type="button" role="listitem" className={"dps-pic" + (from === p.url ? " on" : "")} disabled={busy} onClick={() => load(p.url, p.url, (i) => void search(i, null))}>
        <img src={p.url} alt="" /><small>{p.label}</small>
      </button>)}
      <label className={"dps-pic dps-own" + (from === "own" ? " on" : "")}>
        <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
        <span>＋</span><small>Another picture</small>
      </label>
    </div>}
    {!img ? (pictures.length ? <p className="faint">Opening the picture…</p> : <label className="dstf-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); take(e.dataTransfer.files?.[0]); }}>
      <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => take(e.target.files?.[0])} />
      <b>📷 Take a photo, pick a picture, or paste one</b><span className="faint">Drop it here too</span></label>)
      : <>
        <div className="dstf-crop" ref={wrap}
          onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); const p = at(e); drag.current = p; setBox({ x: p.x, y: p.y, w: 0, h: 0 }); }}
          onPointerMove={(e) => { if (!drag.current) return; const p = at(e), s = drag.current; setBox({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) }); }}
          onPointerUp={() => { drag.current = null; }}>
          <img src={img.src} alt="" draggable={false} />
          {box && box.w > 0 && <span className="dstf-box" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />}
        </div>
        <p className="faint dps-tip">Drag a box around the one logo you want, then search again. Colors don&apos;t matter.</p>
        <div className="dstf-row"><button type="button" className="btn primary" disabled={busy} onClick={() => void search()}>{busy ? "Looking…" : box && box.w > 0.03 ? "Search the boxed part" : "Search the whole picture"}</button>
          {!pictures.length && <button type="button" className="btn" onClick={() => { setImg(null); setBox(null); setRes(null); }}>Another picture</button>}
          {box && <button type="button" className="btn" onClick={() => setBox(null)}>Clear the box</button>}</div>
      </>}
    {err && <p className="dstf-err">{err}</p>}
    {busy && !res && <p className="faint">The AI is reading the logo and looking through the catalog…</p>}
    {res && <div className="dstf-res">
      <p className="faint">The AI sees: <b data-notranslate>{[res.seen.words.join(" "), res.seen.symbols.join(", ")].filter(Boolean).join(" · ") || res.seen.summary}</b>{res.seen.org ? ` (likely ${res.seen.org})` : ""}</p>
      {!res.hits.length ? <p>No logo in the catalog shares its words or shapes yet. Box just the logo and search again, or try Email or Dropbox.</p>
        : res.hits.filter((h) => h.sure !== "no").length === 0 ? <p>Nothing in the catalog is this logo. The closest ones are below.</p> : null}
      {res.hits.slice(0, 12).map((h) => <button key={h.id} type="button" className={"dstf-hit " + h.sure} onClick={() => onPick(h)}>
        <span className="dstf-hp">{h.pic ? <img src={h.pic} alt="" /> : null}</span>
        <span><b data-notranslate>{h.name}</b><small data-notranslate>{h.customer}</small>{h.why && <small>{h.why}</small>}</span>
        <em>{h.sure === "yes" ? "Same logo" : h.sure === "maybe" ? "Close" : "Not it"}{pickWord ? <i className="dps-go">{pickWord}</i> : null}</em>
      </button>)}
    </div>}
  </div>;
}

"use client";
import { useEffect } from "react";
import { makePreview } from "@/lib/artPrep";
import { picSave, picsNeeded } from "@/app/shop/dst-finder/actions";

/**
 * The DST Finder's pictures, drawn in the browser (a server can't draw): each cataloged DST thread by thread and each PDF
 * visual's first page (lib/artPrep.ts makePreview, the same picture a logo gets when its DST is uploaded), a few at a time,
 * out of sight, in one open shop tab, like the mockup redraws (components/MockupFreshener.tsx). The AI then reads them
 * (lib/stitchFinder.ts). `fast` on the DST Finder page itself keeps going until there are none left.
 */
export default function StitchPictures({ fast = false, onDrawn }: { fast?: boolean; onDrawn?: (n: number) => void }) {
  useEffect(() => {
    if (window.self !== window.top) return;
    let stop = false, busy = false, drawn = 0;
    const run = async () => {
      if (stop || busy || (!fast && document.hidden)) return;
      if (!fast) { try { const t = +(localStorage.getItem("fbs:stitchpics") || 0); if (Date.now() - t < 4 * 60_000) return; localStorage.setItem("fbs:stitchpics", String(Date.now())); } catch { /* */ } }
      busy = true;
      try {
        for (let round = 0; round < (fast ? 200 : 3) && !stop; round++) {
          const r = await picsNeeded(6);
          if (!r.ok || !r.files.length) break;
          for (const f of r.files) {
            if (stop) break;
            let b64: string | null = null;
            try {
              const res = await fetch(f.url);
              const blob = await res.blob();
              const pic = await makePreview(new File([blob], f.name, { type: f.ext === "pdf" ? "application/pdf" : "application/octet-stream" }), 700);
              if (pic) b64 = await new Promise<string>((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(",")[1] || ""); fr.readAsDataURL(pic); });
            } catch { /* tried; it's counted */ }
            await picSave(f.id, b64 || null);
            if (b64) { drawn++; onDrawn?.(drawn); }
          }
        }
      } finally { busy = false; }
    };
    const t = setInterval(run, fast ? 4000 : 90_000);
    void run();
    return () => { stop = true; clearInterval(t); };
  }, [fast, onDrawn]);
  return null;
}

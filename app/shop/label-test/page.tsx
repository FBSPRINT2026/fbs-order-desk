"use client";
import { useState } from "react";
import { boxLabelPages, printLabelPages } from "@/lib/labelPrint";

/**
 * Label print test (Nick, Dec 8 2026: "our label quality went way down… surely there's a way to fix this without installing
 * Browser Print on every machine"). The same box label printed through the print window two ways, to see which the
 * computer's Zebra prints best: A as drawn (sharp text; the Zebra driver makes the dots, the way Printavo's PDFs printed),
 * B as a 203-dpi black and white picture (what the site does today), C as drawn in a font made narrow (Windows' own
 * Bahnschrift Condensed) instead of Arial squeezed.
 */
export default function LabelTest() {
  const [job, setJob] = useState(""), [msg, setMsg] = useState("");
  async function go(mode: "vector" | "dots", narrow = false) {
    setMsg(""); const L = narrow ? "C" : mode === "vector" ? "A" : "B";
    try {
      const pages = await boxLabelPages({ job: job.trim().replace(/^#/, ""), boxes: 1, known: true, ...(narrow ? { font: "narrow" as const } : {}) });
      await printLabelPages(pages, `Label test ${L}`, { w: "4in", h: "6in" }, mode);
      setMsg(`Sent ${L}. Write ${L} on it.`);
    } catch (e) { setMsg(e instanceof Error ? e.message : "Couldn't print."); }
  }
  return (
    <div style={{ maxWidth: 640 }}>
      <div className="page-head"><div><h1>Label print test</h1><div className="eyebrow">The same 4×6 box label two ways through the print window</div></div></div>
      <section className="panel"><div className="panel-b" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <label className="lbl">Job #<input className="input" value={job} onChange={(e) => setJob(e.target.value)} placeholder="50283" inputMode="numeric" /></label>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" className="btn primary" disabled={!job.trim()} onClick={() => void go("vector")}>Print A · sharp text</button>
          <button type="button" className="btn" disabled={!job.trim()} onClick={() => void go("dots")}>Print B · dots (today&apos;s way)</button>
          <button type="button" className="btn" disabled={!job.trim()} onClick={() => void go("vector", true)}>Print C · narrow font, sharp text</button>
        </div>
        <p className="faint" style={{ margin: 0 }}>In the print window pick the Zebra, Margins: None, Scale: 100 (Default). Before printing, check the Zebra&apos;s Printing Preferences: paper 4.00 × 6.00 in, and under Options or Advanced, Dithering: None.</p>
        {msg && <p style={{ margin: 0, fontWeight: 600 }}>{msg}</p>}
      </div></section>
    </div>
  );
}

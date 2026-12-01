"use client";
import { useState } from "react";
import type React from "react";
import { createClient } from "@/lib/supabase/client";
import { filesFromDrop } from "@/lib/dropFiles";
import { trackingInName } from "@/lib/shipping";
import type { SuppliedLabel } from "@/lib/thirdParty";

/**
 * Customer supplied labels on the order's Delivery (Nick, Dec 1 2026: "make this area drag and droppable… right from
 * outlook… by default, just read… the tracking off the labels… I need like a confirmation that it's done"). Drop the
 * files (or an Outlook email, opened into its attachments) or choose them; each is read (each page of a PDF a box, the
 * tracking off the label, AI when it's only a picture: app/api/shipping/label-read); Done folds it to one line.
 */
export default function SuppliedLabelsBox({ orderId, labels, onChange }: { orderId: string; labels: SuppliedLabel[]; onChange: (ls: SuppliedLabel[]) => void }) {
  const sb = createClient();
  const [open, setOpen] = useState(labels.length === 0);
  const [over, setOver] = useState(false), [busy, setBusy] = useState(""), [err, setErr] = useState("");
  const read = async (path: string, name: string): Promise<SuppliedLabel[]> => {
    const j = await fetch("/api/shipping/label-read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path }) }).then((r) => r.json()).catch(() => null) as { pages?: { tracking: string; carrier: string }[] } | null;
    const pages = j?.pages?.length ? j.pages : [{ tracking: "", carrier: "" }];
    return pages.map((p, i) => ({ path, name, ...(pages.length > 1 ? { page: i + 1 } : {}), ...(p.tracking || trackingInName(name) ? { tracking: p.tracking || trackingInName(name) } : {}), ...(p.carrier ? { carrier: p.carrier } : {}) }));
  };
  async function add(files: File[]) {
    const fs = files.filter((f) => /\.(pdf|png|jpe?g|gif|webp)$/i.test(f.name) || /pdf|image\//i.test(f.type));
    if (!fs.length) { setErr("Drop the label files (PDF or pictures), or an email with them attached."); return; }
    setErr(""); setOpen(true);
    const out: SuppliedLabel[] = [];
    for (const [i, f] of fs.entries()) {
      setBusy(`Reading ${i + 1} of ${fs.length}…`);
      const path = `shipping/${orderId}/${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
      const r = await sb.storage.from("proofs").upload(path, f, { upsert: true, contentType: f.type || "application/octet-stream" });
      if (r.error) { setErr(`Couldn't add ${f.name}: ${r.error.message}`); continue; }
      out.push(...(await read(path, f.name)));
    }
    if (out.length) onChange([...labels, ...out]);
    setBusy("");
  }
  async function reread() {
    setBusy("Reading the labels…");
    const out: SuppliedLabel[] = [];
    const done = new Set<string>();
    for (const l of labels) {
      if (l.tracking) { out.push(l); continue; }
      if (done.has(l.path)) continue;
      done.add(l.path);
      const got = await read(l.path, l.name);
      const same = labels.filter((x) => x.path === l.path);
      // a file already split into pages keeps its pages; one not split yet becomes its pages
      out.push(...(same.length > 1 ? same.map((x) => ({ ...x, ...(x.tracking ? {} : got[(x.page || 1) - 1] || {}) })) : got));
    }
    onChange(out); setBusy("");
  }
  const openFile = async (path: string) => { const { data } = await sb.storage.from("proofs").createSignedUrl(path, 3600); if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener"); };
  const n = labels.length, missing = labels.filter((l) => !l.tracking).length;
  const dropProps = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); },
    onDragLeave: () => setOver(false),
    onDrop: async (e: React.DragEvent) => { e.preventDefault(); setOver(false); const r = await filesFromDrop(e.dataTransfer, { openEmails: true }); if (r.error && !r.files.length) setErr(r.error); else void add(r.files); },
  };
  const choose = <input type="file" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.msg,application/pdf,image/*" onChange={(e) => { const fs = [...(e.target.files || [])]; e.target.value = ""; void add(fs); }} />;

  if (!open && n) return (
    <div className={"slb-done" + (over ? " over" : "")} {...dropProps}>
      <span><b className={missing ? "slb-warn" : "slb-ok"}>{missing ? `${n} label${n === 1 ? "" : "s"} · ${missing} need${missing === 1 ? "s" : ""} tracking` : `✓ ${n} label${n === 1 ? "" : "s"} added`}</b>{missing ? "" : " · tracking read · ready to print on Outbound"}</span>
      <button type="button" className="btn sm ghost" onClick={() => setOpen(true)}>Edit</button>
    </div>
  );
  return (
    <div className="slb">
      {!n ? (
        <label className={"slb-drop" + (over ? " over" : "")} {...dropProps}>
          {choose}
          <b>{busy || "Drop their labels here"}</b>
          <span>or <u>choose files</u> · PDF or pictures, or the email from Outlook · tracking is read off each one</span>
        </label>
      ) : <>
        <div className={"slb-list" + (over ? " over" : "")} {...dropProps}>
          {labels.map((l, i) => (
            <div key={`${l.path}#${l.page || 0}`} className="slb-row">
              <b>Box {i + 1}</b>
              {l.tracking ? <span className="slb-trk" data-notranslate>{l.tracking}</span>
                : <input type="text" className="slb-miss" placeholder="Type the tracking" aria-label={`Box ${i + 1} tracking`} onBlur={(e) => { const v = e.target.value.replace(/\s+/g, "").toUpperCase(); if (v) onChange(labels.map((x, j) => (j === i ? { ...x, tracking: v } : x))); }} />}
              <button type="button" className="btn icon ghost sm" aria-label={`Remove box ${i + 1}`} onClick={() => onChange(labels.filter((_, j) => j !== i))}>✕</button>
              <button type="button" className="linkbtn slb-file" title="Open it" onClick={() => void openFile(l.path)}>{l.name}{l.page ? ` · page ${l.page}` : ""}</button>
            </div>
          ))}
        </div>
        {busy && <div className="faint">{busy}</div>}
        <div className="slb-acts">
          <label className="btn sm">{choose}+ Add More Labels</label>
          {missing > 0 && !busy && <button type="button" className="btn sm" onClick={() => void reread()}>Read tracking again</button>}
          <button type="button" className="btn sm primary" disabled={!!busy} onClick={() => setOpen(false)}>Done · {n} Label{n === 1 ? "" : "s"}</button>
        </div>
      </>}
      {err && <div className="pv-err">{err}</div>}
    </div>
  );
}

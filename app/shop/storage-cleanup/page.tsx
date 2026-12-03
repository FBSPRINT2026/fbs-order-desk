"use client";
import { useEffect, useRef, useState } from "react";

/** Clear the old mockup pictures (app/api/storage-cleanup/route.ts): owner only, one press, runs until none are left */
const gb = (b: number) => `${(b / 1e9).toFixed(1)} GB`;
export default function StorageCleanup() {
  const [left, setLeft] = useState<{ files: number; bytes: number } | null>(null);
  const [done, setDone] = useState({ files: 0, bytes: 0 }), [on, setOn] = useState(false), [err, setErr] = useState("");
  const going = useRef(false);
  const count = async () => { const r = await fetch("/api/storage-cleanup", { cache: "no-store" }); const j = await r.json(); if (j.ok) setLeft({ files: j.files, bytes: j.bytes }); else setErr(j.error || "Couldn't count."); };
  useEffect(() => { void count(); }, []);
  async function run() {
    if (going.current) { going.current = false; return; }
    going.current = true; setOn(true); setErr("");
    while (going.current) {
      const r = await fetch("/api/storage-cleanup", { method: "POST" }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : { error: "Lost the connection; press it again." };
      if (j.files) setDone((d) => ({ files: d.files + j.files, bytes: d.bytes + j.bytes }));
      if (j.error) { setErr(j.error); break; }
      if (!j.files) break;
    }
    going.current = false; setOn(false); void count();
  }
  return <div>
    <div className="page-head"><div><h1>Storage cleanup</h1><div className="eyebrow">Old copies of mockup pictures that nothing on the site uses any more</div></div></div>
    <div className="panel"><div className="panel-b">
      <p>{left ? <>Left to clear: <b>{left.files.toLocaleString()} files · {gb(left.bytes)}</b></> : "Counting…"}</p>
      <p className="faint">Kept: every group&apos;s current mockup, every mockup sent as a proof or starred, every proof, the Printavo archive and customers&apos; files. Deleting can&apos;t be undone.</p>
      <button type="button" className="btn primary" disabled={!left?.files && !on} onClick={() => void run()}>{on ? "Clearing… press to stop" : "Clear the old copies"}</button>
      {done.files > 0 && <p>Cleared {done.files.toLocaleString()} files · {gb(done.bytes)}.</p>}
      {err && <p className="pv-err">{err}</p>}
    </div></div>
  </div>;
}

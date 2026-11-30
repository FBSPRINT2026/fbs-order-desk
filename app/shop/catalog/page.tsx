"use client";
import MoneyField from "@/components/MoneyField";
import { bySupplierStyle, garmentSupName, inCatalogHit, lookupQuery } from "@/lib/garmentSup";
import SettingsTabs, { SettingsFrame, SettingsHead } from "@/components/SettingsTabs";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { SIZES, type Garment } from "@/lib/pricing";
import { money } from "@/lib/format";
import SearchInput from "@/components/SearchInput";
import { useUrlSearch } from "@/lib/useUrlSearch";

type Draft = { style: string; brand: string; description: string; colors: string; cost: string; sizes: string };
const empty: Draft = { style: "", brand: "", description: "", colors: "", cost: "", sizes: "" };
const ALL = SIZES as readonly string[];
/** "S-5XL", "YXS-YXL", "S, M, L" or "OS" (one size) -> ordered list of sizes */
function parseSizes(v: string): string[] {
  const out = new Set<string>();
  for (const tok of v.toUpperCase().replace(/ONE ?SIZE/g, "OS").split(/[,\s|;]+/).filter(Boolean)) {
    const m = tok.match(/^([A-Z0-9]+)-([A-Z0-9]+)$/);
    if (m && ALL.includes(m[1]) && ALL.includes(m[2])) { const a = ALL.indexOf(m[1]), b = ALL.indexOf(m[2]); ALL.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((z) => out.add(z)); }
    else if (ALL.includes(tok)) out.add(tok);
  }
  return ALL.filter((z) => out.has(z));
}
/** ["S","M","L","XL"] -> "S-XL" when the run is unbroken */
function showSizes(list: string[] = []): string {
  if (!list.length) return "";
  if (list.length === 1) return list[0] === "OS" ? "One size" : list[0];
  const ix = list.map((z) => ALL.indexOf(z));
  return ix.every((v, i) => i === 0 || v === ix[i - 1] + 1) ? `${list[0]}-${list[list.length - 1]}` : list.join(", ");
}
const toRow = (d: Draft) => ({ style: d.style.trim(), brand: d.brand.trim(), description: d.description.trim(), colors: d.colors.split(/[|;]/).map((c) => c.trim()).filter(Boolean), cost: +d.cost || 0, sizes: parseSizes(d.sizes) });

export default function CatalogPage() {
  const sb = useMemo(() => createClient(), []);
  const [items, setItems] = useState<Garment[]>([]);
  const [q, setQ] = useUrlSearch("q");
  const [draft, setDraft] = useState<Draft>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [edit, setEdit] = useState<Draft>(empty);
  const [bulk, setBulk] = useState("");
  const [showBulk, setShowBulk] = useState(false);
  const [msg, setMsg] = useState("");
  const [armed, setArmed] = useState("");
  const [ssq, setSsq] = useState("");
  const [ssBusy, setSsBusy] = useState("");
  type Hit = { styleID: number; brand: string; style: string; title: string; supplier?: "ss" | "sanmar" };
  const [ssHits, setSsHits] = useState<Hit[]>([]);
  const have = (h: Hit) => inCatalogHit(items, h);
  async function searchSS() {
    const q = ssq.trim();
    if (q.length < 2) return;
    setSsBusy("search");
    const r = await fetch(`/api/ss/search?q=${encodeURIComponent(q)}`);
    const j = await r.json().catch(() => ({}));
    setSsBusy("");
    if (!r.ok) return setMsg(j.error || "Search failed");
    setSsHits(j.results || []);
    if (!(j.results || []).length) setMsg(`Neither S&S nor SanMar has anything matching "${q}".`);
  }
  async function addOne(h: Hit) {
    const label = `${h.brand} ${h.style}`;
    setSsBusy(label);
    const r = await fetch(`/api/ss/lookup?${lookupQuery(h)}`);
    const j = await r.json().catch(() => ({}));
    setSsBusy("");
    setMsg(r.ok ? `Added ${label} from ${garmentSupName(h.supplier)}.` : j.error || "Couldn't add it");
    load();
  }

  // Pull styles from S&S Activewear (colors, sizes, your price, 2XL+ prices) into the catalog
  async function addFromSS(list: (string | Garment)[]) {
    // a garment in the catalog is refreshed by itself (two makers can share a style number: Gildan and Bayside 5000)
    const styles = list.map((x) => (typeof x === "string" ? x.trim() : x)).filter(Boolean);
    if (!styles.length) return;
    const bad: string[] = [];
    let ok = 0;
    for (const it of styles) {
      const st = typeof it === "string" ? it : it.style;
      setSsBusy(st);
      const g = typeof it === "string" ? items.find((x) => x.style === st && (x.ss_style_id || bySupplierStyle(x.supplier))) : it;
      const r = await fetch(g?.ss_style_id ? `/api/ss/lookup?styleid=${g.ss_style_id}` : bySupplierStyle(g?.supplier) ? `/api/ss/lookup?supplier=${g!.supplier}&style=${encodeURIComponent(g!.supplier_style || st)}` : `/api/ss/lookup?style=${encodeURIComponent(st)}`);
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.garment) ok++; else bad.push(`${st}: ${j.error || r.status}`);
    }
    setSsBusy("");
    setMsg(`Refreshed ${ok} of ${styles.length} from S&S / SanMar.${bad.length ? " " + bad.join("; ") : ""}`);
    setSsq("");
    load();
  }

  const load = async () => {
    const { data } = await sb.from("garments").select("*").order("style");
    setItems((data || []) as Garment[]);
  };
  useEffect(() => { load(); }, []);

  async function add() {
    if (!draft.style.trim()) return setMsg("Enter a style number.");
    const { error } = await sb.from("garments").insert(toRow(draft));
    if (error) return setMsg(error.message.includes("duplicate") ? "That style is already in your catalog." : error.message);
    setDraft(empty); setMsg(""); load();
  }
  async function saveEdit(id: string) {
    const { error } = await sb.from("garments").update(toRow(edit)).eq("id", id);
    if (error) return setMsg(error.message);
    setEditing(null); load();
  }
  async function del(id: string) {
    if (armed !== id) { setArmed(id); setTimeout(() => setArmed(""), 3500); return; }
    await sb.from("garments").delete().eq("id", id); load();
  }
  async function importBulk() {
    const rows = bulk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => l.split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((x) => x.replace(/^"|"$/g, "").trim()));
    const data = rows.filter((r) => r[0] && r[0].toLowerCase() !== "style").map((r) => toRow({ style: r[0], brand: r[1] || "", description: r[2] || "", cost: r[3] || "", colors: r[4] || "", sizes: r[5] || "" }));
    if (!data.length) return setMsg("Nothing to import. Paste one garment per line.");
    const { error } = await sb.from("garments").upsert(data, { onConflict: "style" });
    if (error) {
      // fall back to one at a time (the unique index is on lower(style))
      let ok = 0;
      for (const d of data) { const r = await sb.from("garments").insert(d); if (!r.error) ok++; }
      setMsg(`Imported ${ok} of ${data.length}. Styles already in the catalog were skipped.`);
    } else setMsg(`Imported ${data.length} garments.`);
    setBulk(""); setShowBulk(false); load();
  }

  const list = items.filter((g) => !q.trim() || [g.style, g.brand, g.description, g.colors.join(" ")].join(" ").toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <SettingsFrame>
      <SettingsHead title="Garments" note={`The garment catalog: ${items.length} styles`}>
        <button className="btn" type="button" onClick={() => setShowBulk(!showBulk)}>{showBulk ? "Close import" : "Paste a list"}</button>
      </SettingsHead>
      <SettingsTabs />
      <p className="muted" style={{ marginTop: -8, maxWidth: 720 }}>Type a style number on an order and the description, brand and your cost fill in from here. Colors show up as suggestions.</p>
      {msg && <div className="banner" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{msg}</div>}
      {showBulk && (
        <section className="panel" style={{ marginBottom: 14 }}>
          <div className="panel-h"><h2>Paste from a spreadsheet</h2></div>
          <div className="panel-b stack">
            <div className="sub">One garment per line: <b>Style, Brand, Description, Cost, Colors, Sizes</b>. Separate colors with <b>|</b>, for example <span className="mono">G5000, Gildan, Heavy Cotton Tee, 2.85, Black|White|Sport Grey, S-5XL</span> (use <b>OS</b> for one-size items like hats). You can copy columns straight out of Excel or Google Sheets.</div>
            <textarea rows={8} value={bulk} onChange={(e) => setBulk(e.target.value)} aria-label="Garments to import" />
            <button className="btn primary" type="button" style={{ alignSelf: "flex-start" }} onClick={importBulk}>Import</button>
          </div>
        </section>
      )}
      <section className="panel" style={{ marginBottom: 14 }}>
        <div className="panel-h"><h2>Add from S&amp;S Activewear or SanMar</h2><span className="faint" style={{ fontSize: 12 }}>Styles typed on an order are pulled in automatically too</span></div>
        <div className="panel-b row">
          <input type="text" placeholder="Style number or name, e.g. 5000, 18500, K500, ST350" value={ssq} onChange={(e) => setSsq(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") searchSS(); }} style={{ maxWidth: 420 }} aria-label="Supplier style search" />
          <button className="btn primary" type="button" disabled={!!ssBusy} onClick={searchSS}>{ssBusy === "search" ? "Searching…" : ssBusy ? `Adding ${ssBusy}…` : "Search"}</button>
          {items.some((g) => g.ss_style_id || g.supplier === "sanmar") && <button className="btn" type="button" disabled={!!ssBusy} onClick={() => addFromSS(items.filter((g) => g.ss_style_id || g.supplier === "sanmar"))}>Refresh prices from suppliers</button>}
        </div>
        {ssHits.length > 0 && (
          <div className="panel-b" style={{ paddingTop: 0 }}>
            <div className="ss-hits">
              {ssHits.map((h) => {
                return (
                  <div key={(h.supplier || "ss") + (h.styleID || h.style)} className="ss-hit">
                    <b>{h.brand} {h.style}</b><span>{h.title} <em className="ss-sup">{h.supplier === "sanmar" ? "SanMar" : "S&S"}</em></span>
                    {have(h) ? <span className="faint">In catalog</span> : <button className="btn sm" type="button" disabled={!!ssBusy} onClick={() => addOne(h)}>Add</button>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
      <div className="toolbar"><SearchInput placeholder="Search styles" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="tbl-wrap">
        <table className="tbl" style={{ minWidth: 860 }}>
          <thead><tr><th>Style #</th><th>Brand</th><th>Description</th><th>Colors</th><th>Sizes</th><th className="r">Your cost</th><th /></tr></thead>
          <tbody>
            <tr style={{ cursor: "default" }}>
              <td><input type="text" placeholder="G5000" value={draft.style} onChange={(e) => setDraft({ ...draft, style: e.target.value })} aria-label="New style number" /></td>
              <td><input type="text" placeholder="Gildan" value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} aria-label="New brand" /></td>
              <td><input type="text" placeholder="Heavy Cotton Tee" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} aria-label="New description" /></td>
              <td><input type="text" placeholder="Black | White | Navy" value={draft.colors} onChange={(e) => setDraft({ ...draft, colors: e.target.value })} aria-label="New colors" /></td>
              <td><input type="text" placeholder="S-5XL or OS" value={draft.sizes} onChange={(e) => setDraft({ ...draft, sizes: e.target.value })} style={{ width: 110 }} aria-label="New sizes" /></td>
              <td className="r"><MoneyField placeholder="0.00" value={draft.cost} onChange={(e) => setDraft({ ...draft, cost: e.target.value })} style={{ width: 90 }} aria-label="New cost" /></td>
              <td><button className="btn primary sm" type="button" onClick={add}>Add</button></td>
            </tr>
            {list.map((g) => editing === g.id ? (
              <tr key={g.id} style={{ cursor: "default" }}>
                <td><input type="text" value={edit.style} onChange={(e) => setEdit({ ...edit, style: e.target.value })} aria-label="Style number" /></td>
                <td><input type="text" value={edit.brand} onChange={(e) => setEdit({ ...edit, brand: e.target.value })} aria-label="Brand" /></td>
                <td><input type="text" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} aria-label="Description" /></td>
                <td><input type="text" value={edit.colors} onChange={(e) => setEdit({ ...edit, colors: e.target.value })} aria-label="Colors" /></td>
                <td><input type="text" value={edit.sizes} onChange={(e) => setEdit({ ...edit, sizes: e.target.value })} style={{ width: 110 }} aria-label="Sizes" /></td>
                <td className="r"><MoneyField value={edit.cost} onChange={(e) => setEdit({ ...edit, cost: e.target.value })} style={{ width: 90 }} aria-label="Cost" /></td>
                <td className="row" style={{ flexWrap: "nowrap" }}><button className="btn primary sm" type="button" onClick={() => saveEdit(g.id)}>Save</button><button className="btn ghost sm" type="button" onClick={() => setEditing(null)}>Cancel</button></td>
              </tr>
            ) : (
              <tr key={g.id} onClick={() => { setEditing(g.id); setEdit({ style: g.style, brand: g.brand, description: g.description, colors: g.colors.join(" | "), cost: String(g.cost), sizes: showSizes(g.sizes) }); }}>
                <td><span className="ordno">{g.style}</span></td><td>{g.brand}</td><td>{g.description}</td>
                <td className="sub">{g.colors.join(", ")}</td><td className="sub" style={{ whiteSpace: "nowrap" }}>{showSizes(g.sizes) || "—"}</td><td className="r">{money(g.cost)}</td>
                <td><button className={"btn sm ghost danger" + (armed === g.id ? " armed" : "")} type="button" onClick={(e) => { e.stopPropagation(); del(g.id); }}>{armed === g.id ? "Confirm" : "Delete"}</button></td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={7}><div className="empty">{items.length ? "No garments match." : "Your catalog is empty. Add styles above, or save them from an order."}</div></td></tr>}
          </tbody>
        </table>
      </div>
    </SettingsFrame>
  );
}

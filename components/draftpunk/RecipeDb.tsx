"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { readAll } from "@/lib/readAll";
import { useSticky } from "@/lib/useSticky";
import { isAid, r1, sgFmt } from "@/lib/draftpunk/calc";
import { spread, type RefRecipe } from "@/lib/draftpunk/refScale";
import { refRecipe } from "@/lib/draftpunk/bookSpec";
import { styleById } from "@/lib/draftpunk/styles";

type Row = { id: string; collection: string; year: number | null; name: string; style_id: string | null; medal: string | null; data: RefRecipe };
const YEARS = Array.from({ length: 2026 - 2012 + 1 }, (_, i) => 2026 - i);

/**
 * Recipe database (Nick, Dec 8 2026: "when you click into the workshop the card on the right should be a recipe
 * database… NHC award-winning recipes sorted by year… back to 2012… I want to be able to look at data from this"):
 * other brewers' recipes, never in My recipes. By year, or by style with the winners' numbers side by side. Tapping one
 * opens it on the Workshop's left, scaled to your gear.
 */
export default function RecipeDb({ userId, onOpen }: { userId: string; onOpen: (r: RefRecipe, from: string) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [mode, setMode] = useSticky<"year" | "style">("dp.ws.refmode", "year");
  const [year, setYear] = useSticky<number>("dp.ws.refyear", 2026);
  const [style, setStyle] = useSticky<string>("dp.ws.refstyle", "");
  useEffect(() => {
    readAll<Row>((a, b) => createClient().from("dp_refs").select("id, collection, year, name, style_id, medal, data").eq("owner_id", userId).order("id").range(a, b)).then(setRows, () => setRows([]));
  }, [userId]);
  const have = useMemo(() => new Set((rows || []).map((r) => r.year)), [rows]);
  const byYear = useMemo(() => (rows || []).filter((r) => r.year === year).sort((a, b) => (parseInt(a.data.award?.category || "99") - parseInt(b.data.award?.category || "99"))), [rows, year]);
  const styles = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows || []) { const k = r.style_id || "?"; m.set(k, [...(m.get(k) || []), r]); }
    return [...m].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  }, [rows]);
  // a book recipe is kept as the book printed it and built into a full recipe here, only for the style being looked at
  const picked = useMemo(() => (styles.find(([k]) => k === style)?.[1] || []).map((r) => ({ ...r, data: refRecipe(r.data, r.collection) })), [styles, style]);
  const label = (r: Row) => [r.data.award?.entered || [r.style_id, styleById(r.style_id || "")?.name].filter(Boolean).join(" "), r.data.award?.category ? `Cat. ${r.data.award.category.split(" ")[0]}` : ""].filter(Boolean).join(" · ");
  const open = (r: Row) => onOpen(refRecipe(r.data, r.collection), r.medal ? `${r.medal} · ${r.collection} ${r.year ?? ""}`.trim() : [r.collection, r.data.award?.source].filter(Boolean).join(", "));
  const item = (r: Row) => (
    <button key={r.id} type="button" className="dp-rdb-row" onClick={() => open(r)}>
      <span><i className={`dp-rdb-m ${(r.medal || "").toLowerCase()}`} aria-hidden />{r.name}<small>{label(r)}{style && mode === "style" && r.year ? ` · ${r.year}` : ""}</small></span>
      <span className="dp-dim">{r.data.award?.og ? sgFmt(r.data.award.og) : ""}{r.data.award?.ibu ? ` · ${r.data.award.ibu}` : ""}</span>
    </button>
  );

  // the winners' numbers for one style, side by side
  const stats = useMemo(() => {
    if (!picked.length) return null;
    const aw = picked.map((r) => r.data.award || ({} as NonNullable<RefRecipe["award"]>));
    const base = picked.map((r) => { const fs = r.data.ferms.filter((f) => !isAid(f)); const tot = fs.reduce((s, f) => s + f.lb, 0) || 1; const b = [...fs].sort((x, y) => y.lb - x.lb)[0]; return b ? { name: b.name, pct: (b.lb / tot) * 100 } : null; });
    const yeasts = new Map<string, number>();
    for (const r of picked) for (const y of r.data.yeasts) { const k = [y.lab, y.code, y.name].filter(Boolean).join(" "); yeasts.set(k, (yeasts.get(k) || 0) + 1); }
    return {
      og: spread(aw.map((a) => a.og)), fg: spread(aw.map((a) => a.fg)), ibu: spread(aw.map((a) => a.ibu)), srm: spread(aw.map((a) => a.srm)), abv: spread(aw.map((a) => a.abv)),
      mash: spread(picked.map((r) => r.data.mash.steps[0]?.tempF)), ferm: spread(picked.map((r) => r.data.ferment[0]?.tempF)),
      base: spread(base.map((b) => b?.pct)), baseNames: [...new Set(base.map((b) => b?.name).filter(Boolean))].slice(0, 3),
      yeasts: [...yeasts].sort((a, b) => b[1] - a[1]).slice(0, 3),
    };
  }, [picked]);
  const sp = (s: ReturnType<typeof spread>, f: (n: number) => string) => (s ? <><b>{f(s.mid)}</b><small>{s.n > 1 ? `${f(s.lo)}–${f(s.hi)}` : "one winner"}</small></> : <small>–</small>);

  return (
    <section className="dp-rs-card dp-rdb">
      <h2 className="dp-rw-h"><span>Recipe database</span><small>NHC winners · books by style</small></h2>
      <div className="dp-rs-seg" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))", margin: "0 0 8px" }}>
        <button type="button" className={mode === "year" ? "on" : ""} onClick={() => setMode("year")}>By year</button>
        <button type="button" className={mode === "style" ? "on" : ""} onClick={() => setMode("style")}>By style</button>
      </div>
      {!rows ? <p className="dp-dim">Loading…</p> : mode === "year" ? (
        <>
          <div className="dp-rdb-yrs">{YEARS.map((y) => <button key={y} type="button" className={`${y === year ? "on" : ""} ${have.has(y) ? "" : "em"}`} onClick={() => setYear(y)}>{y === year ? y : String(y).slice(2)}</button>)}</div>
          {byYear.length ? byYear.map(item) : <p className="dp-dim" style={{ margin: "6px 0" }}>No {year} winners in yet. Send me that year&apos;s Zymurgy winners pages and I&apos;ll add them.</p>}
        </>
      ) : (
        <>
          <select className="dp-rdb-pick" value={style} onChange={(e) => setStyle(e.target.value)} aria-label="Style">
            <option value="">Pick a style ({styles.length})</option>
            {styles.map(([k, rs]) => <option key={k} value={k}>{[k, styleById(k)?.name].filter(Boolean).join(" ")} ({rs.length})</option>)}
          </select>
          {stats && (
            <div className="dp-rdb-stats">
              <div><span>OG</span>{sp(stats.og, (n) => sgFmt(n))}</div>
              <div><span>FG</span>{sp(stats.fg, (n) => sgFmt(n))}</div>
              <div><span>IBU</span>{sp(stats.ibu, (n) => String(Math.round(n)))}</div>
              <div><span>SRM</span>{sp(stats.srm, (n) => String(Math.round(n)))}</div>
              <div><span>ABV</span>{sp(stats.abv, (n) => `${r1(n, 1)}%`)}</div>
              <div><span>Mash</span>{sp(stats.mash, (n) => `${Math.round(n)}°F`)}</div>
              <div><span>Ferment</span>{sp(stats.ferm, (n) => `${Math.round(n)}°F`)}</div>
              <div><span>Base malt</span>{sp(stats.base, (n) => `${Math.round(n)}%`)}</div>
              {!!stats.baseNames.length && <p className="dp-dim">{stats.baseNames.join(" · ")}</p>}
              {!!stats.yeasts.length && <p className="dp-dim">Yeast: {stats.yeasts.map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(" · ")}</p>}
            </div>
          )}
          {picked.map(item)}
        </>
      )}
      <p className="dp-dim" style={{ margin: "8px 0 0", fontSize: 12 }}>Tap one to open it on the left, scaled to your system. Send winners pages in chat to add more.</p>
    </section>
  );
}

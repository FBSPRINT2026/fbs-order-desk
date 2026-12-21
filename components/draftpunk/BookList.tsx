"use client";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useSticky } from "@/lib/useSticky";
import { createClient } from "@/lib/supabase/client";
import { readAll } from "@/lib/readAll";
import { sgFmt } from "@/lib/draftpunk/calc";
import { styleById } from "@/lib/draftpunk/styles";
import type { RefRecipe } from "@/lib/draftpunk/refScale";

type Row = { id: string; collection: string; year: number | null; name: string; style_id: string | null; data: RefRecipe; book: string };
/** the NHC gold medal recipes and Zymurgy articles all came out of Zymurgy: one book, by year (Nick, Dec 11 2026) */
const bookOf = (collection: string) => (collection === "NHC" ? "Zymurgy" : collection);
const yearOf = (r: Row) => r.year || Number(r.data.award?.year) || 0;
type SortBy = "name" | "style" | "og" | "ibu" | "srm" | "abv";

/**
 * Book recipes (Nick, Dec 10 2026: "a book recipe section on the recipes page… all the recipes we've gotten from…
 * Brewing Classic Styles… that was the point of me scanning"): every recipe from the brewing books and articles in the
 * Recipe database (dp_refs), by book and by style, with the book's own numbers. The NHC gold medal recipes are the book
 * "Zymurgy" with the Zymurgy articles, picked and headed by year (Nick, Dec 11 2026: "these are 2026s, these are 2025").
 */
export default function BookList({ userId }: { userId: string }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [book, setBook] = useSticky("dp.book", "");
  const [style, setStyle] = useSticky("dp.bookStyle", "");
  const [year, setYear] = useSticky("dp.bookYear", "");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ by: SortBy; desc: boolean }>({ by: "style", desc: false });
  useEffect(() => {
    readAll<Omit<Row, "book">>((a, b) => createClient().from("dp_refs").select("id, collection, year, name, style_id, data").eq("owner_id", userId).order("id").range(a, b))
      .then((rs) => setRows(rs.map((r) => ({ ...r, book: bookOf(r.collection) }))), () => setRows([]));
  }, [userId]);
  const books = useMemo(() => { const m = new Map<string, number>(); for (const r of rows || []) m.set(r.book, (m.get(r.book) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); }, [rows]);
  // a book whose recipes carry years (Zymurgy) gets a Year pick and is listed newest year first, under a heading per year
  const byYear = !!book && (rows || []).some((r) => r.book === book && yearOf(r));
  const years = useMemo(() => { const m = new Map<number, number>(); for (const r of rows || []) if (r.book === book && yearOf(r)) m.set(yearOf(r), (m.get(yearOf(r)) || 0) + 1); return [...m].sort((a, b) => b[0] - a[0]); }, [rows, book]);
  const inBook = useMemo(() => (rows || []).filter((r) => (!book || r.book === book) && (!byYear || !year || String(yearOf(r)) === year)), [rows, book, byYear, year]);
  const styles = useMemo(() => { const m = new Map<string, number>(); for (const r of inBook) { const k = r.style_id || ""; m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })); }, [inBook]);
  const num = (r: Row, k: "og" | "fg" | "ibu" | "srm" | "abv") => Number(r.data.award?.[k]) || 0;
  const shown = useMemo(() => {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = inBook.filter((r) => (!style || (r.style_id || "") === style) && w.every((x) => `${r.name} ${r.style_id || ""} ${styleById(r.style_id || "")?.name || ""} ${r.book} ${yearOf(r) || ""} ${r.data.award?.brewer || ""}`.toLowerCase().includes(x)));
    const val = (r: Row): string | number => sort.by === "name" ? r.name.toLowerCase() : sort.by === "style" ? `${(r.style_id || "~").padStart(4, "0")} ${r.name}`.toLowerCase() : num(r, sort.by);
    return [...list].sort((a, b) => { if (byYear && yearOf(a) !== yearOf(b)) return yearOf(b) - yearOf(a); const x = val(a), y = val(b); const c = x < y ? -1 : x > y ? 1 : 0; return sort.desc ? -c : c; });
  }, [inBook, style, q, sort, byYear]);
  const sortBy = (by: SortBy) => setSort((s) => ({ by, desc: s.by === by ? !s.desc : by !== "name" && by !== "style" }));
  const th = (by: SortBy, label: string, n = false) => <th className={n ? "dp-num" : undefined} aria-sort={sort.by === by ? (sort.desc ? "descending" : "ascending") : "none"}><button type="button" className="dp-sortbtn" onClick={() => sortBy(by)}>{label}{sort.by === by ? (sort.desc ? " ↓" : " ↑") : ""}</button></th>;

  if (!rows) return <p className="dp-dim">Loading…</p>;
  if (!rows.length) return <section className="dp-card dp-empty"><h2 className="dp-card-t">No book recipes yet</h2><p className="dp-dim">Send pages from a brewing book in chat and its recipes show up here.</p></section>;
  return (
    <>
      <div className="dp-row" style={{ alignItems: "flex-end", marginBottom: 14 }}>
        <label className="dp-f" style={{ flex: "1 1 220px" }}><span>Book</span>
          <select value={book} onChange={(e) => { setBook(e.target.value); setStyle(""); setYear(""); }}>
            <option value="">All books ({rows.length})</option>
            {books.map(([b, n]) => <option key={b} value={b}>{b} ({n})</option>)}
          </select>
        </label>
        {byYear && <label className="dp-f" style={{ flex: "0 1 150px" }}><span>Year</span>
          <select value={year} onChange={(e) => { setYear(e.target.value); setStyle(""); }}>
            <option value="">All years</option>
            {years.map(([y, n]) => <option key={y} value={String(y)}>{y} ({n})</option>)}
          </select>
        </label>}
        <label className="dp-f" style={{ flex: "1 1 220px" }}><span>Style</span>
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="">All styles</option>
            {styles.map(([k, n]) => <option key={k} value={k}>{k ? `${k} ${styleById(k)?.name || ""}` : "No style"} ({n})</option>)}
          </select>
        </label>
        <label className="dp-f" style={{ flex: "2 1 240px" }}><span>Search</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, style or book" /></label>
        <span className="dp-dim" style={{ fontSize: 13 }}>{shown.length} of {rows.length}</span>
      </div>
      <div className="dp-card">
        <table className="dp-tbl" data-nofit>
          <thead><tr>{th("name", "Recipe")}{th("style", "Style")}{th("og", "OG", true)}<th className="dp-num">FG</th>{th("ibu", "IBU", true)}{th("srm", "SRM", true)}{th("abv", "ABV", true)}</tr></thead>
          <tbody>
            {shown.map((r, i) => {
              const a = r.data.award;
              const y = yearOf(r);
              const head = byYear && y !== yearOf(shown[i - 1] || ({} as Row)) ? y : 0;
              const nhc = r.collection === "NHC";
              const sub = nhc ? [book ? "" : "Zymurgy", `NHC ${y} ${a?.medal || "Gold"}`, a?.brewer].filter(Boolean).join(" · ") : [book ? "" : r.book, a?.source].filter(Boolean).join(" · ");
              return (
                <Fragment key={r.id}>
                {!!head && <tr className="dp-group"><td colSpan={7}>{head} · {shown.filter((x) => yearOf(x) === head).length}</td></tr>}
                <tr className="dp-pick" onClick={() => router.push(`/draftpunk/book/${r.id}`)}>
                  <td><div className="dp-namecell"><b>{r.name}</b><span className="dp-sub">{sub}</span></div></td>
                  <td>{r.style_id ? `${r.style_id} ${styleById(r.style_id)?.name || ""}` : <span className="dp-dim">–</span>}</td>
                  <td className="dp-num" data-l="OG">{a?.og ? sgFmt(a.og) : "–"}</td>
                  <td className="dp-num" data-l="FG">{a?.fg ? sgFmt(a.fg) : "–"}</td>
                  <td className="dp-num" data-l="IBU">{a?.ibu ?? "–"}</td>
                  <td className="dp-num" data-l="SRM">{a?.srm ?? "–"}</td>
                  <td className="dp-num" data-l="ABV">{a?.abv != null ? `${a.abv}%` : "–"}</td>
                </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="dp-dim" style={{ fontSize: 12, marginTop: 8 }}>Tap one to open it on the Workshop, scaled to your system; save it there to make it yours.</p>
    </>
  );
}

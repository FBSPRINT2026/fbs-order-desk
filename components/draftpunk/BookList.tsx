"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { readAll } from "@/lib/readAll";
import { sgFmt } from "@/lib/draftpunk/calc";
import { styleById } from "@/lib/draftpunk/styles";
import type { RefRecipe } from "@/lib/draftpunk/refScale";

type Row = { id: string; collection: string; name: string; style_id: string | null; data: RefRecipe };
type SortBy = "name" | "style" | "og" | "ibu" | "srm" | "abv";

/**
 * Book recipes (Nick, Dec 10 2026: "a book recipe section on the recipes page… all the recipes we've gotten from…
 * Brewing Classic Styles… that was the point of me scanning"): every recipe from the brewing books and articles in the
 * Recipe database (dp_refs, everything but the NHC winners, which stay on the Workshop), by book and by style, with the
 * book's own numbers. Open one and it lands on the Workshop scaled to your system, ready to save as your own.
 */
export default function BookList({ userId }: { userId: string }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [book, setBook] = useState("");
  const [style, setStyle] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ by: SortBy; desc: boolean }>({ by: "style", desc: false });
  useEffect(() => {
    try { setBook(localStorage.getItem("dp:book") || ""); setStyle(localStorage.getItem("dp:book-style") || ""); } catch { /* fine */ }
    readAll<Row>((a, b) => createClient().from("dp_refs").select("id, collection, name, style_id, data").eq("owner_id", userId).neq("collection", "NHC").order("id").range(a, b)).then(setRows, () => setRows([]));
  }, [userId]);
  const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* fine */ } };
  const books = useMemo(() => { const m = new Map<string, number>(); for (const r of rows || []) m.set(r.collection, (m.get(r.collection) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); }, [rows]);
  const inBook = useMemo(() => (rows || []).filter((r) => !book || r.collection === book), [rows, book]);
  const styles = useMemo(() => { const m = new Map<string, number>(); for (const r of inBook) { const k = r.style_id || ""; m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })); }, [inBook]);
  const num = (r: Row, k: "og" | "fg" | "ibu" | "srm" | "abv") => Number(r.data.award?.[k]) || 0;
  const shown = useMemo(() => {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = inBook.filter((r) => (!style || (r.style_id || "") === style) && w.every((x) => `${r.name} ${r.style_id || ""} ${styleById(r.style_id || "")?.name || ""} ${r.collection}`.toLowerCase().includes(x)));
    const val = (r: Row): string | number => sort.by === "name" ? r.name.toLowerCase() : sort.by === "style" ? `${(r.style_id || "~").padStart(4, "0")} ${r.name}`.toLowerCase() : num(r, sort.by);
    return [...list].sort((a, b) => { const x = val(a), y = val(b); const c = x < y ? -1 : x > y ? 1 : 0; return sort.desc ? -c : c; });
  }, [inBook, style, q, sort]);
  const sortBy = (by: SortBy) => setSort((s) => ({ by, desc: s.by === by ? !s.desc : by !== "name" && by !== "style" }));
  const th = (by: SortBy, label: string, n = false) => <th className={n ? "dp-num" : undefined} aria-sort={sort.by === by ? (sort.desc ? "descending" : "ascending") : "none"}><button type="button" className="dp-sortbtn" onClick={() => sortBy(by)}>{label}{sort.by === by ? (sort.desc ? " ↓" : " ↑") : ""}</button></th>;

  if (!rows) return <p className="dp-dim">Loading…</p>;
  if (!rows.length) return <section className="dp-card dp-empty"><h2 className="dp-card-t">No book recipes yet</h2><p className="dp-dim">Send pages from a brewing book in chat and its recipes show up here.</p></section>;
  return (
    <>
      <div className="dp-row" style={{ alignItems: "flex-end", marginBottom: 14 }}>
        <label className="dp-f" style={{ flex: "1 1 220px" }}><span>Book</span>
          <select value={book} onChange={(e) => { setBook(e.target.value); setStyle(""); keep("dp:book", e.target.value); keep("dp:book-style", ""); }}>
            <option value="">All books ({rows.length})</option>
            {books.map(([b, n]) => <option key={b} value={b}>{b} ({n})</option>)}
          </select>
        </label>
        <label className="dp-f" style={{ flex: "1 1 220px" }}><span>Style</span>
          <select value={style} onChange={(e) => { setStyle(e.target.value); keep("dp:book-style", e.target.value); }}>
            <option value="">All styles</option>
            {styles.map(([k, n]) => <option key={k} value={k}>{k ? `${k} ${styleById(k)?.name || ""}` : "No style"} ({n})</option>)}
          </select>
        </label>
        <label className="dp-f" style={{ flex: "2 1 240px" }}><span>Search</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, style or book" /></label>
        <span className="dp-dim" style={{ fontSize: 13 }}>{shown.length} of {rows.length}</span>
      </div>
      <div className="dp-card">
        <table className="dp-tbl">
          <thead><tr>{th("name", "Recipe")}{th("style", "Style")}{th("og", "OG", true)}<th className="dp-num">FG</th>{th("ibu", "IBU", true)}{th("srm", "SRM", true)}{th("abv", "ABV", true)}</tr></thead>
          <tbody>
            {shown.map((r) => {
              const a = r.data.award;
              return (
                <tr key={r.id} className="dp-pick" onClick={() => router.push(`/draftpunk/workshop?ref=${r.id}`)}>
                  <td><div className="dp-namecell"><b>{r.name}</b><span className="dp-sub">{[book ? "" : r.collection, a?.source].filter(Boolean).join(" · ")}</span></div></td>
                  <td>{r.style_id ? `${r.style_id} ${styleById(r.style_id)?.name || ""}` : <span className="dp-dim">–</span>}</td>
                  <td className="dp-num">{a?.og ? sgFmt(a.og) : "–"}</td>
                  <td className="dp-num">{a?.fg ? sgFmt(a.fg) : "–"}</td>
                  <td className="dp-num">{a?.ibu ?? "–"}</td>
                  <td className="dp-num">{a?.srm ?? "–"}</td>
                  <td className="dp-num">{a?.abv != null ? `${a.abv}%` : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="dp-dim" style={{ fontSize: 12, marginTop: 8 }}>Tap one to open it on the Workshop, scaled to your system; save it there to make it yours.</p>
    </>
  );
}

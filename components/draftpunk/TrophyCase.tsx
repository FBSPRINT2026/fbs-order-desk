"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { addAward, removeAward, setAwardMajor } from "@/app/draftpunk/actions";
import { PLACES } from "@/lib/draftpunk/judging";
import { F, Win } from "./ui";

export type Award = { id: string; title: string; year: number | null; place: string; image: string; notes: string; major?: boolean; brewers?: string[] };

/** the club's awards, each with the picture it was given to use; club admins add them */
/**
 * `mine`: the names this brewer goes by (Nick); with the club switch off only awards they brewed (alone or with someone)
 * show. Edit (club admins) marks an award major or takes it out; nothing is removed by a stray click.
 */
export default function TrophyCase({ admin, onAwards, mine, club = true }: { admin: boolean; onAwards?: (a: Award[]) => void; mine?: string[]; club?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [awards, setAwards] = useState<Award[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState("");
  const load = async () => {
    const { data } = await createClient().from("dp_awards").select("id, title, year, place, image, notes, major, brewers").order("year", { ascending: false });
    const a = (data || []) as Award[];
    setAwards(a); onAwards?.(a);
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  if (!awards || (!awards.length && !admin)) return null;
  return (
    <Win title="Trophy case" note={admin ? <span className="dp-tc-tools"><button className="dp-linkbtn" onClick={() => setAdding((v) => !v)} title="Add an award">{adding ? "Close" : "+ Add"}</button><button className={`dp-linkbtn ${editing ? "on" : ""}`} onClick={() => setEditing((v) => !v)} title="Edit the trophy case">✎ {editing ? "Done" : "Edit"}</button></span> : undefined}>
      {!awards.length && !adding && <p className="dp-dim" style={{ margin: 0 }}>Add an award the club won, with the picture you were given to use.</p>}
      {/* the major awards on the left (the Ninkasi biggest), every other trophy in a grid beside them (Nick, Dec 3 2026) */}
      <div className="dp-tc">
        {(() => {
          const theirs = (a: Award) => club || !mine?.length || !a.brewers?.length || a.brewers.some((b) => mine.includes(b.trim().toLowerCase()));
          const shown = awards.filter(theirs);
          // what each award is comes from its title, for any club's case: "Gold · <competition>" is a medal (counted per
          // competition), "<competition> stein · <beer>" sits on that competition's shelf, a major award gets a card,
          // the Ninkasi the big one (Nick, Dec 6 2026)
          const short = (s: string) => s.replace(/^.+? stein \u00b7 /i, "");
          const remove = (a: Award) => admin && editing ? <span className="dp-tc-ed"><label><input type="checkbox" checked={!!a.major} onChange={async (e) => { const r = await setAwardMajor(a.id, e.target.checked); if (r.ok) load(); else setMsg(r.msg || ""); }} /> Major</label><button className="dp-linkbtn dp-dim" onClick={async () => { if (!confirm(`Take "${a.title}" out of the trophy case?`)) return; const r = await removeAward(a.id); if (r.ok) { try { sessionStorage.removeItem("dp:award"); } catch { /* fine */ } window.location.reload(); } else setMsg(r.msg || ""); }}>Remove</button></span> : null;
          // an award won more than once comes first, its years in order (Team of the Year 2019, 2021, then Best of Show)
          const times = (a: Award) => shown.filter((b) => b.title === a.title).length;
          const medalOf = (a: Award) => /^(gold|silver|bronze)\s\u00b7\s/i.exec(a.title)?.[1].toLowerCase() as "gold" | "silver" | "bronze" | undefined;
          const medals = shown.filter((a) => medalOf(a));
          const top = shown.find((a) => a.place === "ninkasi" && !medalOf(a));
          const major = shown.filter((a) => a.major && a !== top && !medalOf(a)).sort((x, y) => times(y) - times(x) || x.title.localeCompare(y.title) || (x.year || 0) - (y.year || 0));
          const rest = shown.filter((a) => !a.major && !medalOf(a) && a !== top);
          const shelfOf = (a: Award) => /^(.+?) stein \u00b7 /i.exec(a.title)?.[1] || "";
          const shelves = new Map<string, Award[]>();
          // only the steins go on a shelf: a placing that isn't a major award, a medal or a stein (Homebrewer of the Year, third
          // place) stays in the club's list but not in the case (Nick, Dec 6 2026: "that doesn't really go up there")
          for (const a of rest) { const k = shelfOf(a); if (k) shelves.set(k, [...(shelves.get(k) || []), a]); }
          const comps = new Map<string, Award[]>();
          for (const a of medals) { const k = a.title.split(" · ").slice(1).join(" · ") || "Medals"; comps.set(k, [...(comps.get(k) || []), a]); }
          const beerOf = (a: Award) => a.notes.split(" · ")[0];
          const COL = { gold: "#d4a72c", silver: "#a9b1b8", bronze: "#b07040" };
          const medalPic = (c: string) => <svg viewBox="0 0 40 56" width="40" height="56" aria-hidden="true"><path d="M9 0h9l5 22h-9z" fill="#2f5fb3" /><path d="M31 0h-9l-5 22h9z" fill="#244a8e" /><circle cx="20" cy="37" r="16" fill={c} /><circle cx="20" cy="37" r="11" fill="none" stroke="#fff9" strokeWidth="2" /><text x="20" y="42" fontSize="13" textAnchor="middle" fill="#fff">★</text></svg>;
          const pic = (a: Award) => a.image ? <img src={a.image} alt={a.title} /> : <div className="dp-trophy-blank" aria-hidden="true" />;
          return (
            <>
              {(top || !!major.length) && (
                <div className="dp-tc-major">
                  <div className="dp-tc-h">Major awards<span>{major.length + (top ? 1 : 0)}</span></div>
                  {top && (
                    <figure className="dp-tc-top">
                      {pic(top)}
                      <figcaption><small>{top.notes || "National Homebrew Competition"}</small><b>{top.title}</b><em>{top.year}</em><span>{(top.brewers || []).join(" & ")}</span>{remove(top)}</figcaption>
                    </figure>
                  )}
                  {!!major.length && <div className="dp-tc-cards">{major.map((a) => { const [name, ...where] = a.title.split(" · "); return (
                    <figure key={a.id} className="dp-tc-card">
                      {pic(a)}
                      <figcaption><b>{name}</b><span>{where.join(" · ")}</span><em>{a.year}</em><span>{a.notes.split(" · ").filter((x) => !/^season/i.test(x))[0]}</span>{remove(a)}</figcaption>
                    </figure>
                  ); })}</div>}
                </div>
              )}
              {(!!comps.size || !!shelves.size) && (
                <div className="dp-tc-rest">
                  {[...comps].map(([comp, list]) => { const n = (k: "gold" | "silver" | "bronze") => list.filter((a) => medalOf(a) === k).length; return (
                    <div key={comp} className="dp-tc-sec">
                      <div className="dp-tc-h">{comp}{/national homebrew/i.test(comp) ? " · final round" : ""}<span>{list.length} medal{list.length === 1 ? "" : "s"}</span></div>
                      <div className="dp-tc-medals">
                        <div className="dp-tc-cnt">{(["gold", "silver", "bronze"] as const).map((k) => <div key={k}>{medalPic(COL[k])}<span><b>{n(k)}</b>{k}</span></div>)}</div>
                        <div className="dp-tc-ml">{[...list].sort((x, y) => (x.year || 0) - (y.year || 0)).map((a) => <span key={a.id} title={a.notes}><i style={{ background: COL[medalOf(a)!] }} /><b>{beerOf(a)}</b> {a.year}{remove(a)}</span>)}</div>
                      </div>
                    </div>
                  ); })}
                  {[...shelves].map(([name, list]) => (
                    <div key={name} className="dp-tc-sec">
                      <div className="dp-tc-h">{name === "Other trophies" ? name : `${name} steins`}<span>{list.length}{name === "Other trophies" ? "" : " first places"}</span></div>
                      <div className="dp-tc-grid">
                        {list.map((a) => (
                          <figure key={a.id} title={[a.title, a.year, a.notes].filter(Boolean).join(" · ")}>
                            {pic(a)}
                            <figcaption><b>{short(a.title)}</b><span>{a.year}</span>{remove(a)}</figcaption>
                          </figure>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          );
        })()}
      </div>
      {adding && admin && (
        <form className="dp-row" style={{ marginTop: 12 }} onSubmit={async (e) => { e.preventDefault(); setMsg(""); const r = await addAward(new FormData(e.currentTarget)); if (r.ok) { setAdding(false); try { sessionStorage.removeItem("dp:award"); } catch { /* fine */ } window.location.reload(); } else setMsg(r.msg || "Not saved"); }}>
          <F label="Award" grow="2 1 220px"><input name="title" required defaultValue="Ninkasi Award" /></F>
          <F label="Year"><input name="year" type="number" defaultValue={2017} style={{ width: 90 }} /></F>
          <F label="Shown on entries that won"><select name="place" defaultValue="ninkasi">{PLACES.map(([v, l]) => <option key={v} value={v}>{v ? l : "(none)"}</option>)}</select></F>
          <F label="Picture (PNG, JPEG or WebP)" grow="2 1 220px"><input name="image" type="file" accept="image/png,image/jpeg,image/webp" /></F>
          <F label="Note" grow="2 1 220px"><input name="notes" placeholder="e.g. National Homebrew Competition · used with the AHA's permission" /></F>
          <button className="dp-btn dp-go">Add</button>
        </form>
      )}
      {msg && <p className="dp-red">{msg}</p>}
    </Win>
  );
}

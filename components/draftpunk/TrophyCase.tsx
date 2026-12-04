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
          const major = shown.filter((a) => a.major).sort((x, y) => Number(y.place === "ninkasi") - Number(x.place === "ninkasi") || (x.year || 0) - (y.year || 0));
          const rest = shown.filter((a) => !a.major);
          const short = (s: string) => s.replace(/^Bluebonnet Brew-off stein · /, "");
          const remove = (a: Award) => admin && editing ? <span className="dp-tc-ed"><label><input type="checkbox" checked={!!a.major} onChange={async (e) => { const r = await setAwardMajor(a.id, e.target.checked); if (r.ok) load(); else setMsg(r.msg || ""); }} /> Major</label>{ <button className="dp-linkbtn dp-dim" onClick={async () => { if (!confirm(`Take "${a.title}" out of the trophy case?`)) return; const r = await removeAward(a.id); if (r.ok) { try { sessionStorage.removeItem("dp:award"); } catch { /* fine */ } window.location.reload(); } else setMsg(r.msg || ""); }}>Remove</button> }</span> : null;
          return (
            <>
              {!!major.length && (
                <div className="dp-tc-major">
                  <div className="dp-tc-h">Major awards<span>{major.length}</span></div>
                  {major.map((a, i) => i === 0 && a.place === "ninkasi" ? (
                    <figure key={a.id} className="dp-tc-top">
                      {a.image ? <img src={a.image} alt={a.title} /> : <div className="dp-trophy-blank" aria-hidden="true" />}
                      <figcaption><b>{a.title}</b><span>{[a.year, a.notes].filter(Boolean).join(" · ")}</span>{remove(a)}</figcaption>
                    </figure>
                  ) : (
                    <figure key={a.id} className="dp-tc-row">
                      {a.image ? <img src={a.image} alt={a.title} /> : <div className="dp-trophy-blank" aria-hidden="true" />}
                      <figcaption><b>{a.title}</b><span>{[a.year, a.notes].filter(Boolean).join(" · ")}</span>{remove(a)}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
              {!!rest.length && (
                <div className="dp-tc-rest">
                  <div className="dp-tc-h">Trophies<span>{rest.length}</span></div>
                  <div className="dp-tc-grid">
                    {rest.map((a) => (
                      <figure key={a.id} title={[a.title, a.year, a.notes].filter(Boolean).join(" · ")}>
                        {a.image ? <img src={a.image} alt={a.title} /> : <div className="dp-trophy-blank" aria-hidden="true" />}
                        <figcaption><b>{short(a.title)}</b>{remove(a)}</figcaption>
                      </figure>
                    ))}
                  </div>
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

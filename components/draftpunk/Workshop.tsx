"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { calcRecipe, isAid, r1, sgFmt } from "@/lib/draftpunk/calc";
import { buildRecipe, type Proposal } from "@/lib/draftpunk/proposal";
import { createRecipe, myEquipment } from "@/lib/draftpunk/recipeStore";
import { STYLE_GROUPS, styleById, styleLabel } from "@/lib/draftpunk/styles";
import type { Equipment, Recipe } from "@/lib/draftpunk/types";
import Assistant from "./Assistant";
import { useToast } from "./Shell";

type Bfe = { answer: string; proposal: Proposal };

/**
 * Workshop (Nick, Dec 6 2026: "what would you like to brew next… the left is what it becomes… on the right the
 * assistant… as soon as you select one… here's 2 of my best-ever recipes"): the recipe takes shape on the left; on the
 * right the assistant to talk it through and the club's two best-ever recipes for the style. Save puts it in My recipes.
 */
export default function Workshop({ userId, brewerName }: { userId: string; brewerName: string }) {
  const router = useRouter();
  const { toast, node } = useToast();
  const [eq, setEq] = useState<Equipment | null>(null);
  const [styleId, setStyleId] = useState("");
  const [goal, setGoal] = useState<"house" | "competition">("competition");
  const [draft, setDraft] = useState<{ p: Proposal; from: string } | null>(null);
  const [bfe, setBfe] = useState<Partial<Record<string, Bfe>>>({});
  const [busy, setBusy] = useState("");
  useEffect(() => { myEquipment(userId).then(setEq); }, [userId]);
  const sid = draft?.p.styleId || styleId;
  useEffect(() => {
    if (!sid) { setBfe({}); return; }
    createClient().from("dp_bfe").select("kind, data").eq("style_id", sid).then(({ data }) => setBfe(Object.fromEntries((data || []).map((d) => [d.kind as string, d.data as Bfe]))));
  }, [sid]);
  const r: Recipe | null = useMemo(() => (draft && eq ? buildRecipe({ ...draft.p, styleId: draft.p.styleId || styleId || undefined }, eq, {}, brewerName) : null), [draft, eq, styleId, brewerName]);
  const c = useMemo(() => (r ? calcRecipe(r) : null), [r]);
  const style = styleById(sid);

  const write = async (kind: "competition" | "house") => {
    setBusy(kind);
    const res = await fetch("/api/draftpunk/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: "bfe", styleId: sid, kind }) });
    const j = await res.json();
    setBusy("");
    if (!res.ok) { toast(j.error || "Couldn't write it"); return; }
    setBfe((d) => ({ ...d, [kind]: j }));
  };
  const save = async () => {
    if (!r) return;
    setBusy("save");
    const res = await createRecipe(userId, [{ data: r, note: draft?.from || "From the Workshop" }], { goal });
    setBusy("");
    if (res.id) router.push(`/draftpunk/r/${res.id}`); else toast(res.error || "Not saved");
  };

  return (
    <div className="dp-ws">
      <h1 className="dp-h1">Workshop</h1>
      <p className="dp-dim" style={{ margin: "-6px 0 16px" }}>Work out your next beer: the recipe takes shape on the left as you talk it through on the right.</p>
      <div className="dp-ws-lay">
        <div className="dp-ws-l">
          {r && c ? (
            <section className="dp-rs-card dp-rs-list">
              <h2>Your new recipe<b className="dp-rs-tot">{[style?.name, `${r1(r.equipment.batchGal, 1)} gal`].filter(Boolean).join(" · ")}</b></h2>
              <div className="dp-rd-big" style={{ margin: "8px 0 4px" }}>
                {[[sgFmt(c.og), "OG"], [sgFmt(c.fg), "FG"], [`${r1(c.abv, 1)}%`, "ABV"], [String(r1(c.ibu, 0)), "IBU"], [String(r1(c.srm, 0)), "SRM"]].map(([v, k]) => <div key={k}><b>{v}</b><small>{k}</small></div>)}
              </div>
              <h2>Grain<b className="dp-rs-tot">{r1(c.totalGrainLb, 2)} lb</b></h2>
              {r.ferms.filter((f) => !isAid(f)).map((f) => <div key={f.lid} className="dp-rs-row"><span>{f.name}<small className="dp-rs-lov">{r1(f.color || 0, f.color < 10 ? 1 : 0)}°L</small>{f.late ? ` · last ${f.lateMin ?? 15} min` : ""}</span><span>{r1(c.fermPct[f.lid] || 0, 0)}%</span></div>)}
              <h2>Hops<b className="dp-rs-tot">{r1(c.ibu, 0)} IBU</b></h2>
              {r.hops.map((h) => <div key={h.lid} className="dp-rs-row"><span>{h.name} · {h.use === "dry_hop" ? "dry hop" : h.use === "whirlpool" ? "whirlpool" : `${h.min} min`}</span><span>{h.use === "dry_hop" ? `${r1(h.oz, 2)} oz` : `${r1(c.hopIbus[h.lid] || 0, 0)} IBU`}</span></div>)}
              <h2>Yeast</h2>
              {r.yeasts.map((y) => <div key={y.lid} className="dp-rs-row"><span>{[y.code, y.name].filter(Boolean).join(" ")}</span><span>{r.ferment[0]?.tempF ? `${r.ferment[0].tempF}°` : ""}</span></div>)}
              <p className="dp-dim" style={{ margin: "10px 0 0" }}>{draft?.from}</p>
              <div className="dp-ws-acts">
                <button type="button" className="dp-btn dp-go" disabled={busy === "save"} onClick={save}>{busy === "save" ? "Saving…" : "Save to My recipes"}</button>
                <button type="button" className="dp-btn" onClick={() => setDraft(null)}>Start over</button>
              </div>
            </section>
          ) : (
            <section className="dp-rs-card dp-ws-empty">
              <b>Start a recipe</b>
              <span className="dp-dim">Tell the assistant what you want to brew, pick one of the best-ever recipes, or add it by hand.</span>
              <div className="dp-ws-acts"><Link className="dp-btn" href="/draftpunk/r/new">+ Add by hand</Link><Link className="dp-btn" href="/draftpunk/import">Import</Link></div>
            </section>
          )}
        </div>
        <aside className="dp-ws-r">
          <section className="dp-rs-card">
            <h2 className="dp-rw-h"><span>✦ Assistant</span><small>what are we making?</small></h2>
            <div className="dp-ws-pick">
              <select value={styleId} onChange={(e) => setStyleId(e.target.value)} aria-label="Style">
                <option value="">Any style (say it below)</option>
                {STYLE_GROUPS.map((g) => <optgroup key={g.key} label={g.label}>{g.styles.map((s) => <option key={s.id} value={s.id}>{styleLabel(s)}</option>)}</optgroup>)}
              </select>
              <div className="dp-rs-seg" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))", margin: 0 }}>
                <button type="button" className={goal === "competition" ? "on" : ""} onClick={() => setGoal("competition")}>Competition</button>
                <button type="button" className={goal === "house" ? "on" : ""} onClick={() => setGoal("house")}>House</button>
              </div>
            </div>
            <Assistant styleId={styleId || undefined} goal={goal} onApply={(p) => setDraft({ p, from: "From the assistant" })} applyLabel="Put it on the left"
              prompts={["An Irish red, malty, a little roasty", "A West Coast IPA that scores 40+", "Something with what's on my shelf"]} />
          </section>
          <section className="dp-rs-card">
              <h2 className="dp-rw-h"><span>Best ever{style ? ` · ${style.name}` : ""}</span><small>the club&apos;s two best for the style</small></h2>
              {!sid && <p className="dp-rw-note" style={{ margin: 0 }}>Pick a style above, or ask the assistant, and the club&apos;s best-ever competition and house recipes for it show here.</p>}
              {!!sid && (["competition", "house"] as const).map((k) => {
                const b = bfe[k];
                return (
                  <div key={k} className="dp-ws-bfe">
                    <b>{k === "competition" ? "Competition" : "House"}</b>
                    {b ? <span className="dp-dim">{[b.proposal.name, `OG ${b.proposal.og.toFixed(3)}`, `${Math.round(b.proposal.ibu)} IBU`].filter(Boolean).join(" · ")}</span> : <span className="dp-dim">Not written yet</span>}
                    {b ? <button type="button" className="dp-btn" onClick={() => setDraft({ p: { ...b.proposal, styleId: b.proposal.styleId || sid }, from: `From the club's best-ever ${k} recipe` })}>Use this one</button>
                      : <button type="button" className="dp-btn" disabled={!!busy} onClick={() => write(k)}>{busy === k ? "Writing…" : "Write it"}</button>}
                  </div>
                );
              })}
          </section>
        </aside>
      </div>
      {node}
    </div>
  );
}

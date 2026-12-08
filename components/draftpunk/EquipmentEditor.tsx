"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { atSize, r1, volumes } from "@/lib/draftpunk/calc";
import { vesselArt } from "@/lib/draftpunk/fermArt";
import { useSticky } from "@/lib/useSticky";
import { panelBg, useDock, useWide } from "./RecipeSheet";
import Brewery from "./Brewery";
import { fmtDate } from "@/lib/draftpunk/defaults";
import { DEFAULT_EQUIPMENT } from "@/lib/draftpunk/library";
import type { BatchSize, SizeGear, Equipment } from "@/lib/draftpunk/types";
import { useToast } from "./Shell";
import { F, Num, Win } from "./ui";

type Row = { id: string | null; e: Equipment };
const FIELDS: [keyof Equipment, string][] = [
  ["batchGal", "Into fermenter gal"], ["boilMin", "Boil min"], ["boilOffGal", "Boil-off gal/hr (calm 70°F)"], ["mashEff", "Mash efficiency %"],
  ["trubGal", "Left in kettle gal"], ["fermLossGal", "Fermenter loss gal"], ["tunDeadGal", "Mash tun dead space gal"], ["transferGal", "Lost moving strike water to the mash gal"], ["absorbGalPerLb", "Grain absorbs gal/lb"],
  ["mashEvapGalPerHr", "Mash evaporation gal/hr"], ["shrinkPct", "Cooling shrink %"], ["hopUtilPct", "Hop utilization %"], ["elevationFt", "Elevation ft"],
  ["kettleGal", "Kettle size gal"], ["fermenterGal", "Fermenter size gal"], ["fermenterMaxPsi", "Fermenter max PSI"], ["valveMaxPsi", "Spunding valve max PSI"],
];

/** a brew system drawn at its batch size: mash tun, kettle and fermenter, bigger for a bigger batch */
function SystemArt({ k, fermenter }: { k: number; fermenter: "fermzilla" | "conical" }) {
  const pot = (x: number, w: number, h: number, c: string, lab: string) => (
    <g transform={`translate(${x} ${120 - h})`}>
      <rect x="0" y="0" width={w} height={h} rx="6" fill="url(#dpSteel)" stroke="#9aa3ab" strokeWidth="2" />
      <rect x="-4" y="-5" width={w + 8} height="7" rx="3" fill="#7d858c" />
      <rect x={w * 0.15} y={h * 0.35} width={w * 0.7} height={h * 0.55} rx="3" fill={c} opacity=".85" />
      <text x={w / 2} y={h + 16} fontSize="10" textAnchor="middle" fill="var(--dp-mute)">{lab}</text>
    </g>
  );
  const f = 84 * k;
  return (
    <svg viewBox="0 0 260 140" width="100%" aria-hidden="true">
      <defs><linearGradient id="dpSteel" x1="0" x2="1"><stop offset="0" stopColor="#d8dde1" /><stop offset=".5" stopColor="#f6f8f9" /><stop offset="1" stopColor="#c3c9ce" /></linearGradient></defs>
      {pot(14, 62 * k, 70 * k, "#d9a441", "Mash tun")}{pot(100, 58 * k, 62 * k, "#c98a2a", "Kettle")}
      <g transform={`translate(178 ${120 - f}) scale(${f / 200})`} dangerouslySetInnerHTML={{ __html: vesselArt(fermenter, "#e8b04a", 0.7) }} />
      <text x={178 + f / 2} y="136" fontSize="10" textAnchor="middle" fill="var(--dp-mute)">Fermenter</text>
    </svg>
  );
}

/**
 * Equipment (Nick, Dec 6 2026: "your setups, my 2.5, my 5 gallon, my 10 gallon, like very graphical… when you click on
 * each… the specs, like… Beersmith… an edit button, but it shouldn't be changeable like it is right now"): each batch
 * size of each system is a setup card, drawn; the picked one's specs read on the right; Edit opens the profile in a
 * panel. The chambers, keezer and Tilts are on this page too (the Chambers & sensors page folded into it).
 */
export default function EquipmentEditor({ userId }: { userId: string }) {
  const { toast, node } = useToast();
  const wide = useWide();
  const [rows, setRows] = useState<Row[]>([]);
  const [pickKey, setPickKey] = useSticky("dp.equip.setup", "");
  const [draft, setDraft] = useState<Equipment | null>(null);
  const [editIdx, setEditIdx] = useState<number | null>(null);
  useDock(wide && draft != null);
  const load = async () => {
    const { data } = await createClient().from("dp_equipment").select("id, name, data").eq("owner_id", userId).order("name");
    const mine = (data || []).map((x) => ({ id: x.id as string, e: { ...(x.data as Equipment), name: x.name as string } }));
    // the starter profiles only until the brewer has one of their own
    const all = mine.length ? mine : DEFAULT_EQUIPMENT.map((e) => ({ id: null, e }));
    setRows(all);
    return all;
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  // every size of every system is a setup; a size brewed on other gear is drawn and named as that gear
  const setups = useMemo(() => rows.flatMap((r, i) => {
    const sizes = r.e.sizes?.length ? r.e.sizes : [{ label: `${r.e.batchGal} gal`, batchGal: r.e.batchGal }];
    return sizes.map((s) => ({ key: `${r.e.name}|${s.label}`, row: i, label: s.label.replace(/\s*gal$/, ""), batchGal: s.batchGal, name: s.gear?.name || r.e.name, e: atSize(r.e, s.batchGal), lodo: s.gear?.lodo ?? r.e.lodo, sparge: s.gear?.sparge }));
  }).sort((a, b) => a.batchGal - b.batchGal), [rows]);
  const pick = setups.find((x) => x.key === pickKey) || setups.find((x) => Math.abs(x.batchGal - (rows[0]?.e.batchGal || 0)) < 0.05) || setups[0];
  const maxGal = Math.max(1, ...setups.map((x) => x.batchGal));
  const v = useMemo(() => (pick ? volumes(pick.e) : null), [pick]);
  const save = async (asNew = false) => {
    if (!draft || editIdx == null) return;
    const sb = createClient();
    const cur = rows[editIdx];
    const { error } = !asNew && cur?.id && cur.e.name === draft.name
      ? await sb.from("dp_equipment").update({ name: draft.name, data: draft, updated_at: new Date().toISOString() }).eq("id", cur.id)
      : await sb.from("dp_equipment").insert({ owner_id: userId, name: draft.name, data: draft });
    toast(error ? `Not saved: ${error.message}` : "Saved");
    if (!error) { setDraft(null); setEditIdx(null); load(); }
  };
  const openEdit = (i: number, copy = false) => { const e = structuredClone(rows[i].e); setEditIdx(i); setDraft(copy ? { ...e, name: `${e.name} (copy)`, boilLog: [] } : e); };
  if (!rows.length) return <p>Loading...</p>;
  const sp = (a: string, b: string | number | undefined | null) => (b == null || b === "" ? null : <div className="dp-eq-sp"><span>{a}</span><b>{b}</b></div>);
  const e = pick?.e;
  return (
    <>
      <div className="dp-eq-top"><h1 className="dp-h1">Equipment</h1><button className="dp-btn" onClick={() => openEdit(pick?.row ?? 0, true)}>+ Add a setup</button></div>
      <div className="dp-eq-lay">
        <div className="dp-eq-main">
          <section className="dp-card dp-eq-sec">
            <div className="dp-eq-h"><h2>My setups</h2><span className="dp-dim">pick one to see its specs</span></div>
            <div className="dp-eq-setups">
              {setups.map((x) => (
                <button key={x.key} className={`dp-eq-setup${x.key === pick?.key ? " on" : ""}`} onClick={() => setPickKey(x.key)}>
                  <SystemArt k={0.55 + 0.45 * (x.batchGal / maxGal)} fermenter={(x.e.fermenterGal || 0) > 10 ? "conical" : "fermzilla"} />
                  <span className="dp-eq-sz">{x.label} <small>gal</small></span>
                  <b>{x.name}</b>
                  <span className="dp-dim">{[x.sparge === "batch" ? "Batch sparge" : x.sparge === "fly" ? "Fly sparge" : x.e.gear ? null : "No-sparge", x.lodo ? "LODO" : null].filter(Boolean).join(" · ")}</span>
                </button>
              ))}
            </div>
          </section>
          <Brewery userId={userId} />
        </div>
        {e && v && (
          <section className="dp-card dp-eq-spec">
            <div className="dp-eq-h"><h2>{pick.label} gal · {pick.name}</h2><button className="dp-btn" onClick={() => openEdit(pick.row)}>✎ Edit</button></div>
            {e.notes && <p className="dp-dim" style={{ marginTop: 0 }}>{e.notes}</p>}
            <div className="dp-eq-g">Where the volume goes</div>
            <div className="dp-eq-flow">{([["Pre-boil", v.preBoil], ["End of boil", v.postBoilHot], ["Cooled", v.postBoilCold], ["Fermenter", v.intoFerm], ["Packaged", v.bottled]] as const).map(([l, n], i) => <span key={l}>{i > 0 && <i>›</i>}<span><b>{r1(n, 2)}</b>{l}</span></span>)}</div>
            <div className="dp-eq-g">Mash</div>
            {sp("Mash efficiency", `${e.mashEff}%`)}{sp("Mash tun dead space", `${e.tunDeadGal} gal`)}{sp("Grain absorbs", `${e.absorbGalPerLb} gal/lb`)}{sp("Mash evaporation", e.mashEvapGalPerHr ? `${e.mashEvapGalPerHr} gal/hr` : null)}{sp("Lost on the way to the mash", e.transferGal ? `${e.transferGal} gal` : null)}
            <div className="dp-eq-g">Boil</div>
            {sp("Kettle", e.kettleGal ? `${e.kettleGal} gal` : null)}{sp("Boil time", `${e.boilMin} min`)}{sp("Boil-off", `${e.boilOffGal} gal/hr`)}{sp("Left in kettle", `${e.trubGal} gal`)}{sp("Cooling shrink", `${e.shrinkPct}%`)}{sp("Hop utilization", `${e.hopUtilPct}%`)}
            <div className="dp-eq-g">Fermenter</div>
            {sp("Fermenter", e.fermenterGal ? `${e.fermenterGal} gal${e.fermenterMaxPsi ? ` · ${e.fermenterMaxPsi} psi` : ""}` : null)}{sp("Into the fermenter", `${r1(e.batchGal, 2)} gal`)}{sp("Fermenter loss", `${e.fermLossGal} gal`)}
            <div className="dp-eq-g">Where</div>
            {sp("Brewing place", [e.place?.name, e.elevationFt ? `${e.elevationFt} ft` : null].filter(Boolean).join(" · ") || null)}{sp("LODO", pick.lodo ? "On for new recipes" : "Off")}
            {e.kettleGal && v.preBoil > e.kettleGal ? <p className="dp-note">Pre-boil is more than the kettle holds.</p> : null}
            {!!rows[pick.row].e.boilLog?.length && <>
              <div className="dp-eq-g">What your brew days showed</div>
              {rows[pick.row].e.boilLog!.slice(-5).map((b) => sp(fmtDate(b.date), `${b.galHr} gal/hr boil-off`))}
            </>}
          </section>
        )}
      </div>
      {draft && editIdx != null && (
        <div className={panelBg(wide)} onClick={() => setDraft(null)}>
          <div className="dp-rs-sheet dp-ep" onClick={(ev) => ev.stopPropagation()}>
            <div className="dp-rs-sheet-h"><b>{rows[editIdx]?.id && rows[editIdx].e.name === draft.name ? `Edit ${draft.name}` : "New setup"}</b><button className="dp-linkbtn" onClick={() => setDraft(null)}>Close</button></div>
            <div className="dp-ep-body">
              <F label="Name"><input value={draft.name} onChange={(ev) => setDraft({ ...draft, name: ev.target.value })} /></F>
              <div className="dp-eq-form">
                {FIELDS.map(([k, l]) => <F key={k} label={l}><Num value={draft[k] as number} onChange={(n) => setDraft({ ...draft, [k]: n })} /></F>)}
              </div>
              <SizesField sizes={draft.sizes} batchGal={draft.batchGal} onChange={(sizes) => setDraft({ ...draft, sizes })} />
              <label className="dp-row" style={{ marginTop: 8 }}><input type="checkbox" checked={!!draft.lodo} onChange={(ev) => setDraft({ ...draft, lodo: ev.target.checked })} /> I brew LODO (new recipes start with it on)</label>
              <F label="Brewing place (for weather)"><input value={draft.place?.name || ""} onChange={(ev) => setDraft({ ...draft, place: { lat: draft.place?.lat ?? 0, lon: draft.place?.lon ?? 0, name: ev.target.value } })} /></F>
              <div className="dp-eq-form">
                <F label="Lat"><Num value={draft.place?.lat} onChange={(n) => setDraft({ ...draft, place: { name: draft.place?.name || "", lon: draft.place?.lon ?? 0, lat: n } })} /></F>
                <F label="Lon"><Num value={draft.place?.lon} onChange={(n) => setDraft({ ...draft, place: { name: draft.place?.name || "", lat: draft.place?.lat ?? 0, lon: n } })} /></F>
              </div>
              <F label="Notes"><textarea value={draft.notes || ""} onChange={(ev) => setDraft({ ...draft, notes: ev.target.value })} /></F>
            </div>
            <div className="dp-ep-foot"><button className="dp-btn" onClick={() => setDraft(null)}>Cancel</button>{rows[editIdx]?.id && <button className="dp-btn" onClick={() => save(true)}>Save as new</button>}<button className="dp-btn dp-go" onClick={() => save()}>Save</button></div>
          </div>
        </div>
      )}
      {node}
    </>
  );
}

/**
 * The batch sizes this system brews (2.5, 5, 10 gal), each a choice under the system in a recipe, and the gear each one
 * is brewed on when it isn't the system's own (Nick, Dec 1 2026: "each size is brewed on different gear").
 */
function SizesField({ sizes, onChange }: { sizes?: BatchSize[]; batchGal?: number; onChange: (s: BatchSize[] | undefined) => void }) {
  const [text, setText] = useState((sizes || []).map((s) => s.label.replace(/\s*gal$/, "")).join(", "));
  const [open, setOpen] = useState("");
  const commit = () => {
    // "2.5, 5, 10" are packaged gallons; into the fermenter is 10% more (5 gal → 5.5); a size's gear stays with it
    const list = text.split(/[,\s]+/).map(Number).filter((n) => n > 0).map((n) => {
      const was = sizes?.find((s) => s.label === `${n} gal`);
      return { label: `${n} gal`, batchGal: was?.batchGal ?? Math.round(n * 1.1 * 100) / 100, aidLb: was?.aidLb ?? Math.round(n * 0.15 * 2) / 2, ...(was?.gear ? { gear: was.gear } : {}) };
    });
    onChange(list.length ? list : undefined);
  };
  const setGear = (label: string, g: SizeGear | undefined) => onChange((sizes || []).map((s) => (s.label === label ? { ...s, gear: g } : s)));
  const num = (v: string) => (v.trim() === "" ? undefined : Number(v));
  const FIELDS: [keyof SizeGear, string, string][] = [["mashTunGal", "Mash tun", "gal"], ["mashRatio", "Mash thickness", "qt/lb"], ["absorbGalPerLb", "Grain keeps (tun 0.125 · bag 0.07)", "gal/lb"], ["kettleGal", "Kettle", "gal"], ["boilMin", "Boil", "min"], ["boilOffGal", "Boil-off", "gal/hr"], ["tunDeadGal", "Tun dead space", "gal"], ["transferGal", "Lost on the way to the mash (hoses, pump, RIMS)", "gal"], ["trubGal", "Kettle loss", "gal"], ["fermLossGal", "Fermenter loss", "gal"], ["mashEff", "Mash efficiency", "%"], ["shrinkPct", "Cooling shrink", "%"], ["fermenterGal", "Fermenter holds", "gal"]];
  return (
    <div style={{ marginTop: 8 }}>
      <div className="dp-row">
        <F label="Batch sizes I brew (gal)" grow="1 1 220px"><input value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} placeholder="e.g. 2.5, 5, 10" /></F>
      </div>
      {(sizes || []).map((s) => (
        <div key={s.label} className="dp-size">
          <div className="dp-row" style={{ gap: 8 }}>
            <b>{s.label}</b><span className="dp-dim">{s.batchGal} gal into the fermenter · {s.gear ? `on ${s.gear.name}` : "on this system"}</span>
            <button type="button" className="dp-btn" onClick={() => setOpen(open === s.label ? "" : s.label)}>{s.gear ? "Its gear" : "Brewed on other gear"}</button>
            {s.gear && <button type="button" className="dp-linkbtn" onClick={() => setGear(s.label, undefined)}>Use this system</button>}
          </div>
          {open === s.label && (
            <div className="dp-row" style={{ gap: 8, marginTop: 6 }}>
              <F label="Gear" grow="1 1 220px"><input value={s.gear?.name || ""} placeholder="Small cooler + Speidel 12 L" onChange={(e) => setGear(s.label, { ...(s.gear || {}), name: e.target.value })} /></F>
              <label className="dp-row" style={{ alignSelf: "flex-end", paddingBottom: 8 }}><input type="checkbox" checked={!!s.gear?.indoors} onChange={(e) => setGear(s.label, { name: s.gear?.name || "Its own gear", ...(s.gear || {}), indoors: e.target.checked || undefined })} /> Brewed indoors</label>
              <F label="LODO"><select value={s.gear?.lodo == null ? "" : s.gear.lodo ? "on" : "off"} onChange={(e) => setGear(s.label, { name: s.gear?.name || "Its own gear", ...(s.gear || {}), lodo: e.target.value === "" ? undefined : e.target.value === "on" })}><option value="">System&apos;s</option><option value="on">On</option><option value="off">Off</option></select></F>
              <F label="Water heated in"><input value={s.gear?.heatPot || ""} placeholder="Blichmann kettle" onChange={(e) => setGear(s.label, { name: s.gear?.name || "Its own gear", ...(s.gear || {}), heatPot: e.target.value || undefined })} /></F>
              <F label="LODO water"><select value={s.gear?.deox || ""} onChange={(e) => setGear(s.label, { name: s.gear?.name || "Its own gear", ...(s.gear || {}), deox: (e.target.value || undefined) as SizeGear["deox"] })}><option value="">Boil it</option><option value="yeast">Yeast scavenge</option></select></F>
              <F label="Sparge"><select value={s.gear?.sparge || ""} onChange={(e) => setGear(s.label, { name: s.gear?.name || "Its own gear", ...(s.gear || {}), sparge: (e.target.value || undefined) as SizeGear["sparge"] })}><option value="">System&apos;s</option><option value="batch">Batch sparge</option><option value="fly">Fly sparge</option><option value="none">No sparge</option></select></F>
              <F label="Heats the water with" grow="1 1 180px"><input value={s.gear?.heats || ""} placeholder="Sous vide" onChange={(e) => setGear(s.label, { name: s.gear?.name || "Its own gear", ...(s.gear || {}), heats: e.target.value || undefined })} /></F>
              <F label="Fermenter"><input value={s.gear?.fermenterName || ""} onChange={(e) => setGear(s.label, { name: s.gear?.name || "Its own gear", ...(s.gear || {}), fermenterName: e.target.value || undefined })} /></F>
              {FIELDS.map(([k, l, u]) => (
                <F key={k} label={`${l} (${u})`}><input className="dp-nw" inputMode="decimal" value={(s.gear?.[k] as number | undefined) ?? ""} placeholder="system's" onChange={(e) => setGear(s.label, { name: s.gear?.name || "Its own gear", ...(s.gear || {}), [k]: num(e.target.value) })} /></F>
              ))}
              <F label="Into the fermenter (gal)"><input className="dp-nw" inputMode="decimal" value={s.batchGal} onChange={(e) => onChange((sizes || []).map((x) => (x.label === s.label ? { ...x, batchGal: Number(e.target.value) || x.batchGal } : x)))} /></F>
              <F label="Rice hulls (lb)"><input className="dp-nw" inputMode="decimal" value={s.aidLb ?? ""} onChange={(e) => onChange((sizes || []).map((x) => (x.label === s.label ? { ...x, aidLb: num(e.target.value) } : x)))} /></F>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

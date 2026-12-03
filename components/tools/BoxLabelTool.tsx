"use client";
import { useEffect, useMemo, useState } from "react";
import { useSticky } from "@/lib/useSticky";
import { customLabelSvg, type CustomLabel } from "@/lib/zpl";
import { printLabelPages } from "@/lib/labelPrint";
import { createPortal } from "react-dom";
import { deleteLabelTemplate, duplicateLabelTemplate, favoriteLabelTemplate, labelTemplates, recordLabelPrint, renameLabelTemplate, saveLabelTemplate, usedLabelTemplate, type LabelTemplate } from "@/app/shop/box-label/actions";

/**
 * THE Box Label tool, one tool in two places: Shop Tools → Box Label (the page) and Outbound's "+ New box label" (a
 * pop-up). Box Label (Shop Tools; Nick, Dec 3 2026: "an all-around good box label builder… uniform… every time I give someone a
 * label they're always different"). Any 4×6 label by hand, in one frame (lib/zpl.ts customLabelSvg): the kind picks
 * the middle (Sizes, List, Write-in, Simple), the rest is the same every time. Saved templates ("The Bar") are shared by
 * the shop and load with one tap. Prints through this computer's print window (lib/labelPrint.ts).
 */
type Kind = CustomLabel["kind"];
const KINDS: [Kind, string, string][] = [
  ["sizes", "Sizes", "a size grid: numbers, check boxes or blanks"],
  ["list", "List", "what's in it, one thing per line"],
  ["simple", "Simple", "big words: SAMPLES, a name"],
];
const SETS: [string, string, string[]][] = [
  ["infant", "Infant", ["6M", "12M", "18M", "24M"]],
  ["toddler", "Toddler", ["2T", "3T", "4T", "5T"]],
  ["youth", "Youth", ["YXS", "YS", "YM", "YL", "YXL"]],
  ["adult", "Adult", ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"]],
  ["ladies", "Ladies", ["LS", "LM", "LL", "LXL", "L2XL"]],
  ["one", "One size", ["OS"]],
];
const TAGS: [CustomLabel["tag"], string][] = [["", "None"], ["PICKUP", "Pickup"], ["SHIP", "Ship"], ["DELIVERY", "Deliver"]];
const CELLS: [NonNullable<CustomLabel["cell"]>, string][] = [["check", "Number + check box"], ["number", "Just the number"], ["blank", "Blank to write in"]];
type Row = { item: string; detail: string; qty: Record<string, string> };
/** examples at the bottom (Nick, Dec 3 2026: "show some sample labels and then click it… it fills it in automatically"):
 *  fixed starting points, separate from the shop's saved templates */
const EXAMPLES: [string, CustomLabel][] = [
  ["Samples for a customer", { kind: "simple", title: "Gateway Church", logo: true, tag: "DELIVERY", big: "Samples", small: "Attn Perri", scale: 0.8 }],
  ["Team order by size", { kind: "sizes", title: "Lake Highlands Volleyball", sub: "Varsity · warmups", logo: true, tag: "PICKUP", sizes: ["YM", "YL", "S", "M", "L", "XL"], cell: "check", rows: [{ item: "G5000", detail: "Royal", qty: { YM: 4, YL: 6, S: 8, M: 10, L: 6, XL: 2 } }] }],
  ["Blind ship for a reseller", { kind: "sizes", title: "Nine18 Printing", sub: "AMS Hartford · PO 7731", logo: false, tag: "SHIP", sizes: ["S", "M", "L", "XL", "2XL"], cell: "number", rows: [{ item: "PC54", detail: "Navy", qty: { S: 12, M: 24, L: 24, XL: 12, "2XL": 6 } }] }],
  ["Event kit", { kind: "list", title: "Cedar Promos", sub: "Trade show · Booth 212", logo: true, tag: "SHIP", lines: ["Staff polos (mixed sizes)", "Table cover", "Banner + stand", "Order forms"], checks: true }],
  ["One person's box", { kind: "simple", title: "The Bar", logo: true, tag: "PICKUP", big: "Karen Smith", small: "Front office · 3 polos" }],
  ["Misprints / returns", { kind: "list", title: "Misprints", sub: "Do not ship", logo: false, tag: "", lines: ["Reprint #50277 · 4 pcs", "Back to vendor: 2 damaged"], checks: true, note: "Hold for Jose" }],
];
const blankRow = (): Row => ({ item: "", detail: "", qty: {} });

export default function BoxLabelTool({ popup = false, onClose, onPrinted }: { popup?: boolean; onClose?: () => void; onPrinted?: () => void } = {}) {
  const [kind, setKind] = useSticky<Kind>("boxlabel.kind", "sizes");
  const [title, setTitle] = useState(""), [sub, setSub] = useState(""), [note, setNote] = useState("");
  const [logo, setLogo] = useState(true), [tag, setTag] = useState<CustomLabel["tag"]>("");
  const [sets, setSets] = useState<string[]>(["adult"]), [extra, setExtra] = useState<string[]>([]), [addSize, setAddSize] = useState("");
  const [cell, setCell] = useState<NonNullable<CustomLabel["cell"]>>("check");
  const [rows, setRows] = useState<Row[]>([blankRow()]);
  const [list, setList] = useState(""), [checks, setChecks] = useState(true);
  const [big, setBig] = useState(""), [small, setSmall] = useState("");
  const [count, setCount] = useState(1), [numbered, setNumbered] = useState(false);
  // text size, bigger or smaller (Nick, Dec 3 2026); the frame stays the same
  const [scale, setScale] = useState(1);
  const [tpls, setTpls] = useState<LabelTemplate[]>([]), [tplName, setTplName] = useState(""), [cur, setCur] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null), [busy, setBusy] = useState(false);

  // Write-in is gone (Nick, Dec 3 2026: "that doesn't do much"): a browser still set to it opens on Sizes
  useEffect(() => { if (kind === "writein") setKind("sizes"); }, [kind, setKind]);
  const load = () => void labelTemplates().then((r) => { if (r.ok) setTpls(r.list); });
  useEffect(load, []);

  const sizes = useMemo(() => [...SETS.filter(([k]) => sets.includes(k)).flatMap(([, , s]) => s), ...extra], [sets, extra]);
  const spec: CustomLabel = useMemo(() => ({
    kind, title, sub, note, logo, tag,
    sizes, cell, rows: rows.map((r) => ({ item: r.item, detail: r.detail, qty: Object.fromEntries(sizes.map((s) => [s, r.qty[s] === undefined || r.qty[s] === "" ? "" : +r.qty[s] || 0])) })),
    lines: list.split("\n"), checks, big, small, scale,
  }), [kind, title, sub, note, logo, tag, sizes, cell, rows, list, checks, big, small, scale]);
  const n = Math.max(1, Math.min(50, count || 1));
  const exSvgs = useMemo(() => EXAMPLES.map(([, c]) => customLabelSvg(c, 0, 0)), []);
  const preview = useMemo(() => customLabelSvg(spec, numbered ? 1 : 0, numbered ? n : 0), [spec, numbered, n]);

  /** a template saves everything on the label (not how many to print) */
  const [managing, setManaging] = useState(false);
  // favorites first, then the most recently used, then by name (the dropdown and Manage templates)
  const sorted = useMemo(() => [...tpls].sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || (b.last_used || "").localeCompare(a.last_used || "") || a.name.localeCompare(b.name)), [tpls]);
  function apply(t: LabelTemplate, example = false) {
    if (!example) void usedLabelTemplate(t.id);
    const c = t.spec; setCur(example ? "" : t.id); setTplName(example ? "" : t.name);
    setKind(c.kind); setTitle(c.title || ""); setSub(c.sub || ""); setNote(c.note || ""); setLogo(c.logo !== false); setTag(c.tag || "");
    const ss = c.sizes || [];
    const on = SETS.filter(([, , s]) => s.some((x) => ss.includes(x))).map(([k]) => k);
    setSets(on); setExtra(ss.filter((x) => !SETS.some(([k, , s]) => on.includes(k) && s.includes(x))));
    setCell(c.cell || "check");
    setRows((c.rows || []).length ? c.rows!.map((r) => ({ item: r.item || "", detail: r.detail || "", qty: Object.fromEntries(Object.entries(r.qty || {}).map(([k, v]) => [k, v === "" || v == null ? "" : String(v)])) })) : [blankRow()]);
    setList((c.lines || []).join("\n")); setChecks(c.checks !== false); setBig(c.big || ""); setSmall(c.small || ""); setScale(c.scale || 1);
    setMsg({ ok: true, t: example ? `Started from the "${t.name}" example: change the words and print.` : `Loaded "${t.name}".` });
    if (example) window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function save() {
    const name = tplName.trim() || title.trim();
    if (!name) return setMsg({ ok: false, t: "Name the template first." });
    setBusy(true);
    const r = await saveLabelTemplate(name, spec);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, t: r.error });
    setCur(r.id); setTplName(name); load(); setMsg({ ok: true, t: `Saved as "${name}". It's under Templates for everyone.` });
  }
  async function remove(t: LabelTemplate) {
    if (!confirm(`Delete the "${t.name}" template?`)) return;
    await deleteLabelTemplate(t.id); if (cur === t.id) setCur(""); load();
  }
  async function print() {
    setBusy(true); setMsg(null);
    try {
      const pages = Array.from({ length: n }, (_, i) => ({ svg: customLabelSvg(spec, numbered ? i + 1 : 0, numbered ? n : 0) }));
      await printLabelPages(pages, title || "Box label");
      void recordLabelPrint(spec, n, numbered).then(() => onPrinted?.());
      setMsg({ ok: true, t: `${n} label${n === 1 ? "" : "s"} in the print window.` });
    } catch (e) { setMsg({ ok: false, t: e instanceof Error ? e.message : "Couldn't print." }); }
    setBusy(false);
  }
  function clearAll() {
    setCur(""); setTplName(""); setTitle(""); setSub(""); setNote(""); setLogo(true); setTag(""); setSets(["adult"]); setExtra([]);
    setCell("check"); setRows([blankRow()]); setList(""); setChecks(true); setBig(""); setSmall(""); setCount(1); setNumbered(false); setScale(1); setMsg(null);
  }
  const setQty = (ri: number, s: string, v: string) => setRows((rs) => rs.map((r, i) => (i === ri ? { ...r, qty: { ...r.qty, [s]: v.replace(/[^0-9]/g, "").slice(0, 4) } } : r)));

  return (
    <div className={"blb" + (popup ? " blb-pop" : "")}>
      <div className="page-head">{popup ? <h2 className="blb-ph">New box label</h2> : <div><h1>Box Label</h1><div className="eyebrow">Any 4×6 box label, the same layout every time: pick the kind, type what it says, print</div></div>}
        <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={clearAll}>Start over</button><button type="button" className="btn primary" disabled={busy} onClick={() => void print()}>Print {n} label{n === 1 ? "" : "s"}</button>{onClose && <button type="button" className="btn" onClick={onClose}>✕ Close</button>}</div></div>


      <div className="blb-wrap">
        <section className="panel"><div className="panel-h"><h2>What&apos;s on the label</h2></div><div className="panel-b blb-form">
          {/* one template dropdown, favorites first, and Manage templates beside it (Nick, Dec 3 2026) */}
          <div className="field">Start from a template<div className="blb-tplrow">
            <select value={cur} onChange={(e) => { const t = tpls.find((x) => x.id === e.target.value); if (t) apply(t); }} aria-label="Template" disabled={!tpls.length}>
              <option value="">{tpls.length ? "Pick a template…" : "No templates saved yet"}</option>
              {sorted.some((t) => t.favorite) && <optgroup label="★ Favorites">{sorted.filter((t) => t.favorite).map((t) => <option key={t.id} value={t.id}>★ {t.name} · {KINDS.find(([k]) => k === t.spec.kind)?.[1] || "Label"}</option>)}</optgroup>}
              <optgroup label={sorted.some((t) => t.favorite) ? "All templates" : "Templates"}>{sorted.filter((t) => !t.favorite).map((t) => <option key={t.id} value={t.id}>{t.name} · {KINDS.find(([k]) => k === t.spec.kind)?.[1] || "Label"}</option>)}</optgroup>
            </select>
            <button type="button" className="btn" onClick={() => setManaging(true)}>Manage templates</button></div></div>
          <div className="blb-seg blb-kinds" role="radiogroup" aria-label="Kind of label">{KINDS.map(([k, l, d]) => <button key={k} type="button" className={kind === k ? "on" : ""} onClick={() => setKind(k)} title={d}>{l}</button>)}</div>

          <div className="blb-row">
            <label className="field">{kind === "writein" ? "Top line (BOX FOR…)" : "Name / title"}<input type="text" value={title} placeholder={kind === "writein" ? "Box for" : "The Bar · Fall Fest · Samples"} onChange={(e) => setTitle(e.target.value)} /></label>
            <label className="field">Second line (optional)<input type="text" value={sub} placeholder="Event, department, PO…" onChange={(e) => setSub(e.target.value)} /></label>
          </div>

          {kind === "sizes" && <>
            <div className="blb-sets"><span className="blb-k">Sizes</span>
              <div className="chips">{SETS.map(([k, l]) => <button key={k} type="button" className={"chip" + (sets.includes(k) ? " on" : "")} onClick={() => setSets((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]))}>{l}</button>)}
                {extra.map((s) => <button key={s} type="button" className="chip on" title="Take it off" onClick={() => setExtra((v) => v.filter((x) => x !== s))}>{s} ✕</button>)}
                <form className="blb-add" onSubmit={(e) => { e.preventDefault(); const s = addSize.trim().toUpperCase().slice(0, 8); if (s && !sizes.includes(s)) setExtra((v) => [...v, s]); setAddSize(""); }}><input type="text" value={addSize} placeholder="+ Other size" aria-label="Add a size" onChange={(e) => setAddSize(e.target.value)} /></form>
              </div></div>
            <div className="blb-seg" role="radiogroup" aria-label="Each size shows">{CELLS.map(([k, l]) => <button key={k} type="button" className={cell === k ? "on" : ""} onClick={() => setCell(k)}>{l}</button>)}</div>
            <div className="blb-grid" style={{ ["--n" as string]: sizes.length }}>
              <div className="blb-gh"><span>Item</span>{sizes.map((s) => <span key={s}>{s}</span>)}<span /></div>
              {rows.map((r, ri) => <div key={ri} className="blb-gr">
                <span className="blb-it"><input type="text" value={r.item} placeholder="Gildan 5000" aria-label="Item" onChange={(e) => setRows((rs) => rs.map((x, i) => (i === ri ? { ...x, item: e.target.value } : x)))} />
                  <input type="text" value={r.detail} placeholder="Color (optional)" aria-label="Color" onChange={(e) => setRows((rs) => rs.map((x, i) => (i === ri ? { ...x, detail: e.target.value } : x)))} /></span>
                {sizes.map((s) => <input key={s} type="text" inputMode="numeric" className="blb-q" value={r.qty[s] || ""} placeholder="–" disabled={cell === "blank"} aria-label={`${s} for ${r.item || "this line"}`} onChange={(e) => setQty(ri, s, e.target.value)} />)}
                <button type="button" className="blb-x" aria-label="Remove this line" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((_, i) => i !== ri) : [blankRow()]))}>✕</button>
              </div>)}
              <button type="button" className="linkbtn blb-addl" onClick={() => setRows((rs) => [...rs, blankRow()])}>+ Add a line</button>
            </div>
            <span className="faint blb-hint">{cell === "blank" ? "Every size gets a line to write the count on." : "Leave a size empty and it prints a dash."}</span>
          </>}

          {kind === "list" && <>
            <label className="field">What&apos;s in it (one thing per line)<textarea rows={6} value={list} placeholder={"Staff polos (mixed sizes)\nTable cover\nBanner + stand"} onChange={(e) => setList(e.target.value)} /></label>
            <label className="blb-tog"><input type="checkbox" checked={checks} onChange={(e) => setChecks(e.target.checked)} /> A check box on each line</label>
          </>}

          {kind === "writein" && <span className="faint">Blank lines fill the label under WHAT&apos;S IN IT, to write on by hand.</span>}

          {kind === "simple" && <div className="blb-row">
            <label className="field">Big words<input type="text" value={big} placeholder="SAMPLES · KAREN SMITH · CUSTOM" onChange={(e) => setBig(e.target.value)} /></label>
            <label className="field">Small line under it (optional)<input type="text" value={small} placeholder="For the customer · Front office" onChange={(e) => setSmall(e.target.value)} /></label>
          </div>}

          <label className="field">Note at the bottom (optional)<input type="text" value={note} placeholder="Deliver to the side door…" onChange={(e) => setNote(e.target.value)} /></label>
          <div className="blb-row">
            <div className="field">Our logo<div className="blb-seg">{([[true, "FBS logo"], [false, "No logo (blind)"]] as const).map(([v, l]) => <button key={l} type="button" className={logo === v ? "on" : ""} onClick={() => setLogo(v)}>{l}</button>)}</div></div>
            <div className="field">Tag<div className="blb-seg">{TAGS.map(([v, l]) => <button key={l} type="button" className={tag === v ? "on" : ""} onClick={() => setTag(v)}>{l}</button>)}</div></div>
          </div>
          <div className="field">Text size<div className="blb-seg" role="radiogroup" aria-label="Text size">{([[0.8, "Small"], [1, "Normal"], [1.25, "Large"], [1.5, "Extra large"]] as const).map(([v, l]) => <button key={l} type="button" className={scale === v ? "on" : ""} onClick={() => setScale(v)}>{l}</button>)}</div></div>
          <div className="blb-row">
            <label className="field">How many labels<input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, +e.target.value || 1)))} /></label>
            <div className="field">Box count<div className="blb-seg">{([[false, "BOX __ OF __ to write in"], [true, `Number them 1 of ${n}…`]] as const).map(([v, l]) => <button key={String(v)} type="button" className={numbered === v ? "on" : ""} onClick={() => setNumbered(v)}>{l}</button>)}</div></div>
          </div>
          <div className="blb-save"><input type="text" value={tplName} placeholder={title.trim() ? `Template name (${title.trim()})` : "Template name, like The Bar"} aria-label="Template name" onChange={(e) => setTplName(e.target.value)} />
            <button type="button" className="btn" disabled={busy} onClick={() => void save()}>{tpls.some((t) => t.name.toLowerCase() === (tplName.trim() || title.trim()).toLowerCase()) ? "Update template" : "Save as a template"}</button></div>
          {msg && <div className={msg.ok ? "banner" : "pv-err"}>{msg.t}</div>}
        </div></section>

        <div className="blb-prev"><div className="blb-lab" dangerouslySetInnerHTML={{ __html: preview }} /><span className="faint">Prints 4×6 in the print window (Scale 100%)</span></div>
      </div>

      {managing && createPortal(<TemplateManager list={sorted} onClose={() => setManaging(false)} onChanged={load} onUse={(t) => { apply(t); setManaging(false); }} onDelete={(t) => { if (cur === t.id) { setCur(""); setTplName(""); } }} />, document.body)}

      <section className="panel blb-ex"><div className="panel-h"><h2>Examples</h2><span className="faint">Tap one to start from it, then change the words</span></div>
        <div className="panel-b blb-exs">{EXAMPLES.map(([name, spec], i) => (
          <button key={name} type="button" className="blb-exb" onClick={() => apply({ id: `ex${i}`, name, spec, updated_at: "", created_by: "" }, true)}>
            <span className="blb-exl" dangerouslySetInnerHTML={{ __html: exSvgs[i] }} /><b>{name}</b><small>Tap to use</small>
          </button>))}</div>
      </section>
    </div>
  );
}


/** Manage templates (Nick, Dec 3 2026): find, favorite (★, the shop's, first in the dropdown), use, rename, duplicate,
 *  delete; each with a small picture of the label */
function TemplateManager({ list, onClose, onChanged, onUse, onDelete }: { list: LabelTemplate[]; onClose: () => void; onChanged: () => void; onUse: (t: LabelTemplate) => void; onDelete: (t: LabelTemplate) => void }) {
  const [q, setQ] = useState(""), [edit, setEdit] = useState(""), [name, setName] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState("");
  const shown = list.filter((t) => !q.trim() || t.name.toLowerCase().includes(q.trim().toLowerCase()));
  const pics = useMemo(() => Object.fromEntries(list.map((t) => [t.id, customLabelSvg(t.spec, 0, 0)])), [list]);
  const run = async (id: string, f: () => Promise<{ ok: boolean; error?: string }>) => { setBusy(id); setErr(""); const r = await f(); setBusy(""); if (!r.ok) setErr(r.error || "Couldn't save."); onChanged(); return r.ok; };
  const when = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "never";
  return (
    <div className="dla-bg" onClick={onClose}><div className="blb-mgr" role="dialog" aria-label="Manage templates" onClick={(e) => e.stopPropagation()}>
      <div className="panel-h"><h2>Manage templates</h2><span className="faint">Favorites show first in the dropdown, for everyone</span><span className="spacer" /><button type="button" className="btn" onClick={onClose}>✕ Close</button></div>
      <div className="blb-mgrb">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a template…" aria-label="Find a template" className="blb-mgrq" />
        {err && <div className="pv-err">{err}</div>}
        {!list.length ? <div className="faint">No templates yet. Make a label and press Save as a template.</div> : (
          <table className="tbl" data-nofit><thead><tr><th>★</th><th /><th>Template</th><th>Last used</th><th /></tr></thead><tbody>{shown.map((t) => (
            <tr key={t.id}>
              <td><button type="button" className={"blb-star" + (t.favorite ? " on" : "")} aria-label={t.favorite ? `Unfavorite ${t.name}` : `Favorite ${t.name}`} title={t.favorite ? "Favorite (tap to take off)" : "Make it a favorite"} disabled={busy === t.id} onClick={() => void run(t.id, () => favoriteLabelTemplate(t.id, !t.favorite))}>{t.favorite ? "★" : "☆"}</button></td>
              <td><span className="blb-mini" dangerouslySetInnerHTML={{ __html: pics[t.id] }} /></td>
              <td>{edit === t.id
                ? <form className="blb-ren" onSubmit={(e) => { e.preventDefault(); void run(t.id, () => renameLabelTemplate(t.id, name)).then((ok) => { if (ok) setEdit(""); }); }}><input autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="New name" /><button type="submit" className="btn primary">Save</button><button type="button" className="btn" onClick={() => setEdit("")}>Cancel</button></form>
                : <><b>{t.name}</b><div className="sub">{KINDS.find(([k]) => k === t.spec.kind)?.[1] || "Label"} · {t.spec.logo === false ? "no logo" : "FBS logo"}{t.spec.tag ? ` · ${t.spec.tag.toLowerCase()}` : ""}{t.created_by ? ` · made by ${t.created_by.split("@")[0]}` : ""}</div></>}</td>
              <td>{when(t.last_used)}</td>
              <td><div className="blb-acts">
                <button type="button" className="btn primary" onClick={() => onUse(t)}>Use</button>
                <button type="button" className="btn" onClick={() => { setEdit(t.id); setName(t.name); }}>Rename</button>
                <button type="button" className="btn" disabled={busy === t.id} onClick={() => void run(t.id, () => duplicateLabelTemplate(t.id))}>Duplicate</button>
                <button type="button" className="btn danger" disabled={busy === t.id} onClick={() => { if (confirm(`Delete the "${t.name}" template?`)) { onDelete(t); void run(t.id, () => deleteLabelTemplate(t.id)); } }}>Delete</button>
              </div></td>
            </tr>))}</tbody></table>)}
      </div>
    </div></div>
  );
}

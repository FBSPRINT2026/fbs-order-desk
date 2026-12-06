"use client";
import { useEffect, useMemo, useState } from "react";
import { groupShelf } from "@/lib/draftpunk/shelfGroups";
import { createClient } from "@/lib/supabase/client";
import { r1 } from "@/lib/draftpunk/calc";
import { FERMENTABLES, HOPS, MISCS, YEASTS } from "@/lib/draftpunk/library";
import type { Recipe } from "@/lib/draftpunk/types";
import { shoppingList } from "@/lib/draftpunk/brewPlan";
import { useToast } from "./Shell";
import { F, Num, Picker, Win } from "./ui";
import LibraryBrowser from "./LibraryBrowser";
import { useSticky } from "@/lib/useSticky";

type Item = { id: string; kind: "fermentable" | "hop" | "yeast" | "misc"; name: string; data: Record<string, unknown>; in_stock: number | null };
const UNIT = { fermentable: "lb", hop: "oz", yeast: "pk", misc: "" } as const;
const LIB = { fermentable: FERMENTABLES, hop: HOPS, yeast: YEASTS, misc: MISCS } as const;

/**
 * What's on the shelf, and the shopping list for a recipe: what it calls for minus what's in stock. Brewing a recipe
 * can take its amounts out of stock.
 */
export default function Inventory({ userId }: { userId: string }) {
  const { toast, node } = useToast();
  const [items, setItems] = useState<Item[]>([]);
  const [pick, setPick] = useState<"" | Item["kind"]>("");
  const [recipes, setRecipes] = useState<{ id: string; name: string; data: Recipe }[]>([]);
  const [rid, setRid] = useState("");
  const [tab, setTab] = useSticky<Item["kind"]>("dp.inv.tab", "fermentable");
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  // grain kept in bins is counted by weighing the bin (Nick, Dec 6 2026: "these bins… if you weigh them empty, weigh
  // exactly 4.01 pounds"): the bin's weight is typed, the empty bin's comes off; the empty weight is kept on this device
  const [tare, setTare] = useSticky<number>("dp.inv.binTare", 4.01, 365 * 86400000);
  const [binFor, setBinFor] = useState("");
  const [binLb, setBinLb] = useState("");
  const load = async () => {
    const sb = createClient();
    const [{ data: inv }, { data: rec }] = await Promise.all([
      sb.from("dp_ingredients").select("id, kind, name, data, in_stock").eq("owner_id", userId).order("kind").order("name"),
      sb.from("dp_recipes").select("id, name, data").eq("owner_id", userId).order("updated_at", { ascending: false }),
    ]);
    setItems(((inv || []) as Item[]).filter((i) => i.kind !== ("water" as string)));
    setRecipes((rec || []) as { id: string; name: string; data: Recipe }[]);
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const setStock = async (it: Item, n: number) => {
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, in_stock: n } : x)));
    await createClient().from("dp_ingredients").update({ in_stock: n }).eq("id", it.id);
  };
  // the alpha on the package of hops on the shelf: brew day's "Adjust for my hops" fills it in
  const setLot = async (it: Item, n: number) => {
    const data = { ...it.data, lotAlpha: n || undefined };
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, data } : x)));
    await createClient().from("dp_ingredients").update({ data }).eq("id", it.id);
  };
  // hops are kept by crop year (Nick, Dec 3 2026: "catalog by year"): one row a lot, oldest first, used up first
  const setYear = async (it: Item, n: number) => {
    const data = { ...it.data, year: n ? Math.round(n) : undefined };
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, data } : x)));
    await createClient().from("dp_ingredients").update({ data }).eq("id", it.id);
  };
  // grouped like a recipe reads: grains (base, specialty, crystal…), hops (bittering, noble…), yeast, misc
  const groups = useMemo(() => (["fermentable", "hop", "yeast", "misc"] as const).flatMap((k) => groupShelf(items.filter((i) => i.kind === k))), [items]);
  const shelf = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const add = async (kind: Item["kind"], key: string, custom?: string) => {
    const lib = (LIB[kind] as unknown as { id: string; name: string }[]).find((x) => x.id === key);
    const name = custom || lib?.name || "Item";
    if (kind !== "hop" && items.some((i) => i.kind === kind && i.name.toLowerCase() === name.toLowerCase())) { toast("Already on the shelf"); setPick(""); return; }
    const { id: _id, ...data } = (lib || { name }) as { id?: string; name: string };
    await createClient().from("dp_ingredients").insert({ owner_id: userId, kind, name, data: { ...data, ref: lib?.id }, in_stock: 0 });
    setPick(""); load();
  };
  // from the club's library: the item as its maker lists it
  const addFrom = async (kind: Item["kind"], name: string, data: Record<string, unknown>) => {
    if (kind !== "hop" && items.some((i) => i.kind === kind && i.name.toLowerCase() === name.toLowerCase())) { toast("Already on the shelf"); return; }
    await createClient().from("dp_ingredients").insert({ owner_id: userId, kind, name, data, in_stock: 0 });
    toast(`${name} is on the shelf`); load();
  };
  const remove = async (it: Item) => { await createClient().from("dp_ingredients").delete().eq("id", it.id); load(); };

  // the shopping list for the chosen recipe
  const recipe = recipes.find((x) => x.id === rid)?.data;
  // the one shopping list (lib/draftpunk/brewPlan.ts), the same as the Brew it planner's
  const need = useMemo(() => (recipe ? shoppingList(recipe, items) : []), [recipe, items]);
  const useUp = async () => {
    const sb = createClient();
    for (const l of need) {
      // oldest lot first
      let left = l.want;
      for (const it of shelf.filter((i) => i.kind === l.kind && i.name.toLowerCase() === l.name.toLowerCase())) {
        if (left <= 0) break;
        const take = Math.min(left, it.in_stock || 0);
        left -= take;
        await sb.from("dp_ingredients").update({ in_stock: Math.max(0, r1((it.in_stock || 0) - take, 3)) }).eq("id", it.id);
      }
    }
    toast("Taken out of stock"); load();
  };
  const pickItems = pick ? (LIB[pick] as unknown as { id: string; name: string; origin?: string; lab?: string }[]).map((x) => ({ key: x.id, name: x.name, sub: x.origin || x.lab })) : [];

  // the shelf reads as a list (Nick, Dec 6 2026: "there's no reason to have it be fillable. Just have an edit button");
  // Edit opens the amounts, crop years and lot alphas, + Add puts something new on the shelf
  const TABS: [Item["kind"], string][] = [["fermentable", "Grains"], ["hop", "Hops"], ["yeast", "Yeast"], ["misc", "Misc"]];
  const shown = groups.map((g) => ({ ...g, items: g.items.filter((i) => i.kind === tab && (!q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase()))) })).filter((g) => g.items.length);
  const here = items.filter((i) => i.kind === tab);
  const total = here.reduce((a, i) => a + Number(i.in_stock || 0), 0);
  const fmt = (n: number) => String(Math.round(n * 100) / 100);
  return (
    <>
      <div className="dp-eq-top"><h1 className="dp-h1"><span className="dp-rl-pci">Ingredients</span><span className="dp-rl-phi">Inventory</span></h1>
        <span className="dp-in-acts"><button className={`dp-btn${editing ? " on" : ""}`} onClick={() => setEditing((v) => !v)}>{editing ? "Done" : "✎ Edit"}</button><button className="dp-btn dp-go" onClick={() => setAdding((v) => !v)}>+ Add</button></span></div>
      {adding && (
        <div className="dp-in-add">
          <span className="dp-dim">Add to the shelf:</span>
          {TABS.map(([k, l]) => <button key={k} className="dp-btn" onClick={() => { setPick(k); setAdding(false); }}>{l}</button>)}
          <button className="dp-linkbtn" onClick={() => setAdding(false)}>Cancel</button>
        </div>
      )}
      <div className="dp-in-lay">
        <section className="dp-card dp-eq-sec">
          <div className="dp-in-bar">
            <div className="dp-dash-tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
            <input className="dp-in-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the shelf" />
            <span className="dp-dim dp-in-tot">{tab === "misc" ? `${here.length} items` : `${fmt(total)} ${UNIT[tab]} · ${here.length} ${here.length === 1 ? "item" : "items"}`}</span>
          </div>
          {editing && tab === "fermentable" && <p className="dp-in-tare">Empty bin weighs <Num value={tare} digits={2} onChange={(n) => setTare(n || 0)} /> lb. Weigh the bin and its empty weight comes off.</p>}
          {!shown.length && <p className="dp-dim">{q ? "Nothing on the shelf matches." : "Nothing on the shelf here yet. Press + Add."}</p>}
          <div className={`dp-in-list${editing ? " editing" : ""}`}>
            {shown.map(({ group, items: gi }) => (
              <div key={group} className="dp-in-g">
                <div className="dp-dash-grp">{group}</div>
                {gi.map((i) => { const d = i.data as { year?: number; lotAlpha?: number; alpha?: number; aa?: number; supplier?: string; lab?: string; origin?: string }; const from = d.supplier || d.lab || d.origin; return (
                  <div key={i.id} className="dp-in-it">
                    <span className="dp-in-n"><b>{i.name}</b>{from ? <span className="dp-dim"> · {String(from)}</span> : null}</span>
                    {editing ? (
                      <span className="dp-in-ed">
                        {i.kind === "hop" && <label>Year <Num value={d.year} onChange={(n) => setYear(i, n)} /></label>}
                        {i.kind === "hop" && <label>AA% <Num value={d.lotAlpha} onChange={(n) => setLot(i, n)} /></label>}
                        {i.kind === "fermentable" && (binFor === i.id
                          ? <span className="dp-in-bin"><input autoFocus inputMode="decimal" value={binLb} onChange={(e) => setBinLb(e.target.value)} placeholder="bin lb" aria-label="Bin weighs" /><button type="button" className="dp-btn" disabled={!Number(binLb)} onClick={() => { setStock(i, Math.max(0, Math.round((Number(binLb) - tare) * 100) / 100)); setBinFor(""); setBinLb(""); }}>= {Number(binLb) ? Math.max(0, Math.round((Number(binLb) - tare) * 100) / 100) : "–"} lb</button></span>
                          : <button type="button" className="dp-linkbtn" onClick={() => { setBinFor(i.id); setBinLb(""); }}>Weigh the bin</button>)}
                        <label><Num value={i.in_stock ?? 0} onChange={(n) => setStock(i, n)} /> {UNIT[i.kind]}</label>
                        <button className="dp-btn dp-x" aria-label={`Remove ${i.name}`} onClick={() => { if (confirm(`Take ${i.name} off the shelf?`)) remove(i); }}>✕</button>
                      </span>
                    ) : (
                      <span className="dp-in-v">
                        {i.kind === "hop" && <span className="dp-dim">{d.year || ""}</span>}
                        {i.kind === "hop" && <span className="dp-dim">{d.lotAlpha ?? d.alpha ?? d.aa ? `${d.lotAlpha ?? d.alpha ?? d.aa}%` : ""}</span>}
                        <b>{fmt(Number(i.in_stock || 0))} {i.kind === "misc" ? String((i.data as { unit?: string }).unit || "") : UNIT[i.kind]}</b>
                      </span>
                    )}
                  </div>
                ); })}
              </div>
            ))}
          </div>
        </section>
        <section className="dp-card dp-eq-sec dp-rl-pc">
          <div className="dp-eq-h"><h2>Shopping list</h2><span className="dp-dim">for a recipe</span></div>
          <select value={rid} onChange={(e) => setRid(e.target.value)}>
            <option value="">Pick a recipe</option>
            {recipes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          {recipe && (
            <>
              <div style={{ marginTop: 10 }}>
                {need.map((l) => (
                  <div key={l.kind + l.name} className="dp-eq-sp"><span>{l.name}</span>{l.want > l.have ? <b>{r1(l.want - l.have, 2)} {UNIT[l.kind]}</b> : <span className="dp-eq-ok">Have it</span>}</div>
                ))}
              </div>
              <p className="dp-row"><button className="dp-btn" onClick={useUp}>I brewed it: take it out of stock</button></p>
            </>
          )}
        </section>
      </div>
      {editing && <LibraryBrowser onAdd={addFrom} />}
      {pick && <Picker title={`Add ${pick === "fermentable" ? "grain" : pick} to the shelf`} items={pickItems} onPick={(k) => add(pick, k)} onCustom={(n) => add(pick, "", n)} onClose={() => setPick("")} />}
      {node}
    </>
  );
}

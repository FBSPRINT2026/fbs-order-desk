"use client";
import { useEffect, useMemo, useState } from "react";
import { billView, sendBillNow, type BillView } from "@/app/shop/bill-actions";
import { saveBillTo } from "@/app/shop/receivables-actions";
import { money } from "@/lib/format";

/**
 * Send a bill (Nick, Nov 16 2026: "when we finalize an invoice… send them a bill… individual bills or grouped… not
 * everybody's going into the portal every day"). ONE tool, a panel on the right: from the customer's page (Send a bill,
 * and the Payments area in place of Email statement) and the order page's Send (that invoice picked). Everything owed /
 * Ready to pay / Pick invoices, who it goes to, an optional note, and one reminder 7 days on. The email's Pay button opens
 * their portal with exactly those invoices picked (lib/bills.ts).
 * Receivables (Nick, Dec 14 2026) sends from here too: everything owed as a statement, or each invoice in an email of its
 * own (remembered per customer); old (Printavo) invoices are on it like the rest. Sent to people other than the ones set
 * to get their bills, it asks once whether they're the customer's billing contacts from now on.
 */
type Pick = "all" | "ready" | "pick";

export default function SendBillTool({ customerId, orderIds, start, how, onClose, onSent }: { customerId: string; /** start with just these invoices (the order page) */ orderIds?: string[]; /** "all": a statement, everything owed (Messages ▾ → Send a statement); "ready": everything finished (Receivables) */ start?: "all" | "ready";
  /** one email for all, or each invoice on its own (Receivables' Send as); else how they were billed last */ how?: "statement" | "each"; onClose: () => void; onSent?: () => void }) {
  const [v, setV] = useState<BillView | null>(null);
  const [err, setErr] = useState("");
  const [mode, setMode] = useState<Pick>(orderIds?.length ? "pick" : "ready");
  const [sel, setSel] = useState<string[]>(orderIds || []);
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [remind, setRemind] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  /** some picked invoices aren't done yet: ask before the bill opens them to be paid now */
  const [ask, setAsk] = useState(false);
  /** each invoice in its own email */
  const [each, setEach] = useState(how === "each");
  /** everything picked on one statement (Receivables' Send as: a statement of what's ready), not a bill */
  const stmt = how === "statement" || start === "all";
  /** sent to other people than the ones saved: make them the billing contacts? (null: not asked) */
  const [keep, setKeep] = useState<null | { to: string[]; saving?: boolean; saved?: boolean; err?: string }>(null);

  useEffect(() => {
    let live = true;
    billView(customerId).then((r) => {
      if (!live) return;
      if (!r.ok) { setErr(r.error); return; }
      setV(r.v); setTo(r.v.to.join(", "));
      // nothing given: start on what's ready to pay (everything owed when nothing is ready yet)
      if (!how) setEach(r.v.billAs === "each");
      if (start === "all") { setMode("all"); setSel(r.v.invoices.map((o) => o.id)); }
      else if (start === "ready") { const ids = r.v.invoices.filter((o) => o.ready).map((o) => o.id); setMode(ids.length ? "ready" : "all"); setSel(ids.length ? ids : r.v.invoices.map((o) => o.id)); }
      // nothing ticked to start: staff tick the invoices this bill is for (Nick, Dec 1 2026)
      else if (!orderIds?.length) { setMode("pick"); setSel([]); }
    }, (e) => live && setErr(e instanceof Error ? e.message : String(e)));
    return () => { live = false; };
  }, [customerId]); // eslint-disable-line react-hooks/exhaustive-deps

  const inv = v?.invoices || [];
  const sum = (ids: string[]) => inv.filter((o) => ids.includes(o.id)).reduce((a, o) => a + o.balance, 0);
  const allIds = inv.map((o) => o.id), readyIds = inv.filter((o) => o.ready).map((o) => o.id);
  const choose = (m: Pick) => { setMode(m); if (m === "all") setSel(allIds); else if (m === "ready") setSel(readyIds); };
  const toggle = (id: string) => { setMode("pick"); setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])); };
  const picked = useMemo(() => inv.filter((o) => sel.includes(o.id)), [inv, sel]);
  const total = picked.reduce((a, o) => a + o.balance, 0);

  const early = picked.filter((o) => !o.ready);
  async function send() {
    setAsk(false); setBusy(true); setErr("");
    const statement = (mode === "all" || stmt) && !each;
    const r = await sendBillNow(customerId, { orderIds: sel, to: to.split(/[,;\s]+/).filter(Boolean), note, remind, each, statement }).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) }));
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    const what = each ? `${r.count} invoice${r.count === 1 ? "" : "s"}, each in its own email,` : statement ? "Statement" : "Bill";
    setDone(`${what} sent to ${r.sent.join(", ")}: ${money(r.total)}${each ? "" : ` for ${r.count} invoice${r.count === 1 ? "" : "s"}`}.${remind ? " They'll get one reminder in 7 days if it's still open." : ""}`);
    // went to other people than the ones saved for their bills: ask once whether these are their billing contacts now
    const went = [...r.sent].map((e) => e.toLowerCase()).sort();
    if (v && went.join() !== [...v.saved].sort().join()) setKeep({ to: went });
    onSent?.();
  }

  return (
    <div className="dla-bg dock" role="dialog" aria-label="Send a bill">
      <div className="dla sbl">
        <div className="sbl-head">
          <div><h2>{(mode === "all" || stmt) && !each ? "Send a statement" : each ? "Send each invoice" : "Send a bill"}</h2><div className="faint">{v ? `${v.name}${v.terms ? ` · terms: ${v.terms}` : ""}` : "Loading…"}</div></div>
          <button type="button" className="btn ghost sbl-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </div>
        {done ? (
          <div className="sbl-done"><p>{done}</p>
            {keep && !keep.saved && (
              /* Nick, Dec 14 2026: "should we make this the account receivable contact… memorize this… not everybody gets invoices" */
              <div className="sbl-keep" role="group" aria-label="Billing contacts">
                <b>Make {keep.to.length === 1 ? "this" : "these"} {v?.name}&apos;s billing contact{keep.to.length === 1 ? "" : "s"}?</b>
                <p>{keep.to.join(", ")}{v?.saved.length ? <> instead of {v.saved.join(", ")}</> : null}. Every bill, statement and reminder goes to {keep.to.length === 1 ? "them" : "them all"} from now on.</p>
                {keep.err && <p className="err">{keep.err}</p>}
                <div className="sbl-acts">
                  <button type="button" className="btn" disabled={keep.saving} onClick={() => setKeep(null)}>Just this once</button>
                  <button type="button" className="btn primary" disabled={keep.saving} onClick={() => { setKeep({ ...keep, saving: true, err: "" }); void saveBillTo(customerId, keep.to).then((x) => setKeep(x.ok ? { to: x.to, saved: true } : { ...keep, saving: false, err: x.error })); }}>{keep.saving ? "Saving…" : "Yes, remember them"}</button>
                </div>
              </div>
            )}
            {keep?.saved && <p className="faint">Saved: {keep.to.join(", ")} get{keep.to.length === 1 ? "s" : ""} {v?.name}&apos;s bills from now on.</p>}
            <button type="button" className="btn primary" onClick={onClose}>Done</button></div>
        ) : !v ? (err ? <p className="err">{err}</p> : <p className="faint">Loading their open invoices…</p>) : !inv.length ? (
          <div className="sbl-done"><p>{v.name} doesn&apos;t owe anything right now.</p><button type="button" className="btn" onClick={onClose}>Close</button></div>
        ) : <>
          <div className="sbl-seg" role="group" aria-label="What to bill">
            <button type="button" className={mode === "all" ? "on" : ""} aria-pressed={mode === "all"} onClick={() => choose("all")}>Everything owed<b>{money(sum(allIds))}</b></button>
            <button type="button" className={mode === "ready" ? "on" : ""} aria-pressed={mode === "ready"} disabled={!readyIds.length} onClick={() => choose("ready")}>Ready to pay<b>{readyIds.length ? money(sum(readyIds)) : "None yet"}</b></button>
            <button type="button" className={mode === "pick" ? "on" : ""} aria-pressed={mode === "pick"} onClick={() => setMode("pick")}>Pick invoices<b>{mode === "pick" ? `${sel.length} picked` : "—"}</b></button>
          </div>
          <div className="sbl-list">
            {inv.map((o) => (
              <label key={o.id} className={"sbl-it" + (o.ready ? "" : " later")}>
                <input type="checkbox" checked={sel.includes(o.id)} onChange={() => toggle(o.id)} />
                <span><b>#{o.number}</b>{o.old && <span className="faint" title="From the old system (Printavo)"> P</span>} {o.nickname}{o.po_number ? <span className="faint"> · PO {o.po_number}</span> : null}<small>{o.ready ? (o.paid > 0.004 ? `Ready to pay · ${money(o.paid)} paid so far` : "Ready to pay") : "Still being made: billing it lets them pay now"}</small></span>
                <b className="nowrap">{money(o.balance)}</b>
              </label>
            ))}
          </div>
          <div className="sbl-tot"><span>{picked.length} invoice{picked.length === 1 ? "" : "s"}</span><b>{money(total)}</b></div>
          <div className="sbl-seg sbl-how" role="group" aria-label="Send as">
            <button type="button" className={!each ? "on" : ""} aria-pressed={!each} onClick={() => setEach(false)}>{mode === "all" || stmt ? "A statement" : "One email"}<b>{mode === "all" || stmt ? "everything on one" : "all picked on one bill"}</b></button>
            <button type="button" className={each ? "on" : ""} aria-pressed={each} disabled={picked.length < 2} onClick={() => setEach(true)}>Each on its own<b>{picked.length > 1 ? `${picked.length} emails` : "one invoice"}</b></button>
          </div>
          <div className="field"><label htmlFor="sbl-to">To</label><input id="sbl-to" type="text" value={to} onChange={(e) => setTo(e.target.value)} placeholder="their billing email" list="sbl-people" />
            <datalist id="sbl-people">{v.people.map((p) => <option key={p.email} value={p.email}>{p.name}</option>)}</datalist>
            <small className="faint">Whoever at {v.name} gets invoices. Separate several with commas.</small></div>
          <div className="field"><label htmlFor="sbl-note">A note (optional)</label><textarea id="sbl-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Thanks for the business! Here's everything ready to pay." /></div>
          <label className="check"><input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} /> Remind them in 7 days if it&apos;s still unpaid</label>
          {v.recent.length > 0 && <div className="faint sbl-last">Last bill: {v.recent[0].when}, {money(+v.recent[0].total)} to {v.recent[0].sent_to.join(", ")}</div>}
          {err && <p className="err">{err}</p>}
          {ask ? (
            /* not done yet (Nick, Nov 19 2026): the bill lets them pay it now, whatever their terms say */
            <div className="sbl-ask" role="alertdialog" aria-label="Let them pay before it's done?">
              <b>{early.length === 1 ? `#${early[0].number} isn't done yet` : `${early.length} of these aren't done yet`}</b>
              <p>{early.length === 1 ? `${early[0].nickname || "This order"} is still being made.` : early.map((o) => `#${o.number}`).join(", ") + " are still being made."} {v.terms ? `Their terms are ${v.terms.toLowerCase()}, so ` : "So "}they couldn&apos;t pay {early.length === 1 ? "it" : "them"} online until {early.length === 1 ? "it's" : "they're"} ready. Send the bill and let them pay now?</p>
              <div className="sbl-acts">
                <button type="button" className="btn" onClick={() => setAsk(false)}>Go back</button>
                <button type="button" className="btn primary" onClick={() => void send()}>Yes, let them pay now</button>
              </div>
            </div>
          ) : (
          <div className="sbl-acts">
            <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="button" className="btn primary" onClick={() => (early.length ? setAsk(true) : void send())} disabled={busy || !picked.length || !to.trim()}>{busy ? "Sending…" : `${each && picked.length > 1 ? `Send ${picked.length} emails` : mode === "all" || stmt ? "Send statement" : "Send bill"} · ${money(total)}`}</button>
          </div>
          )}
        </>}
      </div>
    </div>
  );
}

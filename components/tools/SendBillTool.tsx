"use client";
import { useEffect, useMemo, useState } from "react";
import { billReplies, billView, grantPortal, makePayLinkNow, previewBillNow, sendBillNow, type BillView } from "@/app/shop/bill-actions";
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
type Choice = { messageId: string; subject: string; from: string; fromEmail: string; at: string; likely?: boolean; thread?: boolean; /** a bill we sent from this mailbox */ bill?: boolean };
type Kind = "invoice" | "followup" | "easy";
const isEmail = (x: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(x.trim());
const day = (at: string) => new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function SendBillTool({ customerId, orderIds, start, how, onClose, onSent, inline, kind: kind0 }: { /** opened in the page under the customer's row (Receivables), not as a panel */ inline?: boolean; /** start as this email (Receivables' Actions) */ kind?: Kind; customerId: string; /** start with just these invoices (the order page) */ orderIds?: string[]; /** "all": a statement, everything owed (Messages ▾ → Send a statement); "ready": everything finished (Receivables) */ start?: "all" | "ready";
  /** one email for all, or each invoice on its own (Receivables' Send as); else how they were billed last */ how?: "statement" | "each"; onClose: () => void; onSent?: () => void }) {
  const [v, setV] = useState<BillView | null>(null);
  const [err, setErr] = useState("");
  const [mode, setMode] = useState<Pick>(orderIds?.length ? "pick" : "ready");
  const [sel, setSel] = useState<string[]>(orderIds || []);
  /** who gets it: picked from the people at the account (and anyone at their company who's written), or typed / pasted */
  const [tos, setTos] = useState<string[]>([]);
  const [typing, setTyping] = useState("");
  const [note, setNote] = useState("");
  /** from my own email (Nick, Dec 16 2026: "they should come from my email because they're my clients… I like the
   *  replies"), as a reply on one of their emails, like Send to customer (SendProofTool) */
  const [fromMe, setFromMe] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [after, setAfter] = useState("Thank you for your order!");
  const [typed, setTyped] = useState(false);
  /** the first email (here's the invoice) or a follow-up on one that's still open (Nick, Dec 16 2026) */
  const [kind, setKind] = useState<Kind>(kind0 || "invoice");
  const [kindSet, setKindSet] = useState(!!kind0);
  /** who it's to that can't sign in to the portal (Open Portal is left out for them) */
  const [granting, setGranting] = useState("");
  const [link, setLink] = useState<{ url: string; copied?: boolean } | null>(null);
  /** the email exactly as it'll go, on the right (Nick, Dec 16 2026: "see the email like… in the proofing tool") */
  const [pv, setPv] = useState<null | { from: string; to: string; subject: string; html: string; count: number }>(null);
  const [pvBusy, setPvBusy] = useState(false);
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
      setV(r.v); setTos(r.v.to.map((e) => e.toLowerCase())); setFromMe(!!r.v.box);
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
  // the emails it could answer, about the picked invoice first: offered, never picked for them (Nick, Nov 13)
  const selKey = sel.join(",");
  useEffect(() => {
    if (!v?.box || !fromMe) { setChoices([]); return; }
    let live = true;
    const t = setTimeout(() => { void billReplies(customerId, sel, [...v.people.map((p) => p.email), ...tos], tos).then((r) => { if (live) setChoices((r.choices || []) as Choice[]); }); }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [v, fromMe, selKey, tos.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  /** everyone to pick from: the account's people, then whoever at their company wrote lately */
  const pool = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of v?.people || []) m.set(p.email.toLowerCase(), p.name || "");
    for (const c of choices) if (!c.thread && !m.has(c.fromEmail)) m.set(c.fromEmail, c.from !== c.fromEmail ? c.from : "");
    return [...m].map(([email, name]) => ({ email, name, wrote: choices.find((c) => c.fromEmail === email)?.at || "" }));
  }, [v, choices]);
  const nameOf = (e: string) => pool.find((p) => p.email === e)?.name || "";
  const addTo = (raw: string) => {
    const got = raw.split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(isEmail);
    if (got.length) setTos((t) => [...new Set([...t, ...got])]);
    setTyping("");
  };
  const firsts = tos.map((e) => nameOf(e).trim().split(/\s+/)[0]).filter((x) => x && !x.includes("@"));
  const hiTo = firsts.length ? (firsts.length === 1 ? firsts[0] : `${firsts.slice(0, -1).join(", ")} and ${firsts[firsts.length - 1]}`) : "there";
  const what = picked.length === 1 ? picked[0].nickname || `#${picked[0].number}` : "";
  const defNote = kind === "easy"
    ? `Hi ${hiTo},\n\nHere's one link to pay ${picked.length === 1 ? (what || "this invoice") : `these ${picked.length} invoices`} together.`
    : kind === "followup"
    ? `Hi ${hiTo},\n\nJust checking in on ${picked.length === 1 ? `this invoice for ${what}` : `these ${picked.length} invoices`}. Please let me know if you have an update on payment, or if you need anything from us.`
    : `Hi ${hiTo},\n\nThanks for the order! ${picked.length === 1 ? `${what} is all wrapped up, and here's the invoice` : (mode === "all" || stmt) && !each ? "Here's your statement" : `Here are the ${picked.length} invoices`}. Please pay ${picked.length === 1 ? "it" : "them"} when you get a chance.`;
  // my words are written for me until I change them
  useEffect(() => { if (fromMe && !typed) setNote(defNote); if (!fromMe && !typed) setNote(""); }, [fromMe, defNote]); // eslint-disable-line react-hooks/exhaustive-deps
  // already billed for these: a follow-up to start with (until they pick)
  useEffect(() => {
    if (!v || kindSet) return;
    const billed = sel.length > 0 && sel.every((id) => v.recent.some((b) => (b.order_ids || []).includes(id)));
    setKind(billed ? "followup" : "invoice");
  }, [v, selKey, kindSet]); // eslint-disable-line react-hooks/exhaustive-deps
  // a follow-up goes on the bill email we sent them, picked for them (it's our own thread)
  useEffect(() => {
    if (kind !== "followup" || !fromMe || reply) return;
    const b = choices.find((c) => c.bill);
    if (b) setReply(b.messageId);
  }, [kind, fromMe, choices]); // eslint-disable-line react-hooks/exhaustive-deps
  // the preview follows everything on the left
  const pvKey = JSON.stringify([sel, tos, fromMe, reply, note, after, kind, each, mode, stmt, (v?.portal || []).length]);
  useEffect(() => {
    if (!v || !sel.length) { setPv(null); return; }
    let live = true; setPvBusy(true);
    const t = setTimeout(() => {
      const statement = (mode === "all" || stmt) && !each;
      void previewBillNow(customerId, { orderIds: sel, to: tos.length ? tos : v.to, note: each && !typed ? "" : note, remind, each, statement, fromMe, reply: fromMe ? reply : null, after: fromMe ? after : undefined, kind })
        .then((r) => { if (!live) return; setPvBusy(false); if (r.ok) setPv({ from: r.from, to: r.to, subject: r.subject, html: r.html, count: r.count }); });
    }, 600);
    return () => { live = false; clearTimeout(t); };
  }, [pvKey]); // eslint-disable-line react-hooks/exhaustive-deps
  function answer(c: Choice) { setReply(c.messageId); setTos([c.fromEmail]); }
  const likely = choices.find((c) => c.likely);
  const answering = choices.find((c) => c.messageId === reply);
  async function send() {
    setAsk(false); setBusy(true); setErr("");
    const statement = (mode === "all" || stmt) && !each;
    const all = [...tos, ...typing.split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(isEmail)];
    // each on its own: our words are written per email on the server (one invoice each), unless they typed their own
    const r = await sendBillNow(customerId, { orderIds: sel, to: all, note: each && !typed ? "" : note, remind, each, statement, fromMe, reply: fromMe ? reply : null, after: fromMe ? after : undefined, kind }).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) }));
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    const whatSent = kind === "easy" ? "Easy pay link" : kind === "followup" ? "Follow-up" : each ? `${r.count} invoice${r.count === 1 ? "" : "s"}, each in its own email,` : statement ? "Statement" : "Bill";
    setDone(`${whatSent} sent${r.from ? ` from ${r.from}` : ""}${r.from && reply ? " as a reply" : ""} to ${r.sent.join(", ")}: ${money(r.total)}${each ? "" : ` for ${r.count} invoice${r.count === 1 ? "" : "s"}`}.${remind ? " They'll get one reminder in 7 days if it's still open." : ""}`);
    // went to other people than the ones saved for their bills: ask once whether these are their billing contacts now
    const went = [...r.sent].map((e) => e.toLowerCase()).sort();
    if (v && went.join() !== [...v.saved].sort().join()) setKeep({ to: went });
    onSent?.();
  }

  return (
    <div className={inline ? "sbl-inline" : "dla-bg dock sbl-dock"} role={inline ? "region" : "dialog"} aria-label="Send a bill">
      <div className={"dla sbl" + (inline ? " sbl-wide" : "")}>
        <div className="sbl-head">
          <div><h2>{kind === "easy" ? "Easy pay link" : kind === "followup" ? "Follow up" : (mode === "all" || stmt) && !each ? "Send a statement" : each ? "Send each invoice" : "Send a bill"}</h2><div className="faint">{v ? `${v.name}${v.terms ? ` · terms: ${v.terms}` : ""}` : "Loading…"}</div></div>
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
        ) : <div className="sbl-cols"><div className="sbl-form">
          {kind !== "easy" && !stmt && <div className="sbl-seg sbl-kind" role="radiogroup" aria-label="Which email">
            <button type="button" role="radio" aria-checked={kind === "invoice"} className={kind === "invoice" ? "on" : ""} onClick={() => { setKind("invoice"); setKindSet(true); setTyped(false); if (reply?.startsWith("bill:")) setReply(null); }}>Send the invoice<b>the order&apos;s done, here&apos;s the bill</b></button>
            <button type="button" role="radio" aria-checked={kind === "followup"} className={kind === "followup" ? "on" : ""} onClick={() => { setKind("followup"); setKindSet(true); setTyped(false); }}>Follow up<b>checking in on payment</b></button>
          </div>}
          {kind === "easy" && <p className="faint sbl-easy">One link that pays the picked invoices together, in one payment, no sign-in. Email it from here, or make the link and paste it into a text.</p>}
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
          {kind !== "easy" && <div className="sbl-seg sbl-how" role="group" aria-label="Send as">
            <button type="button" className={!each ? "on" : ""} aria-pressed={!each} onClick={() => setEach(false)}>{mode === "all" || stmt ? "A statement" : "One email"}<b>{mode === "all" || stmt ? "everything on one" : "all picked on one bill"}</b></button>
            <button type="button" className={each ? "on" : ""} aria-pressed={each} disabled={picked.length < 2} onClick={() => setEach(true)}>Each on its own<b>{picked.length > 1 ? `${picked.length} emails` : "one invoice"}</b></button>
          </div>}
          {v.box && <div className="sbl-row"><span className="sbl-rl">From</span>
            <div className="sbl-seg sbl-from" role="radiogroup" aria-label="Send from">
              <button type="button" role="radio" aria-checked={fromMe} className={fromMe ? "on" : ""} onClick={() => setFromMe(true)} data-notranslate>My email<b>{v.box}</b></button>
              <button type="button" role="radio" aria-checked={!fromMe} className={!fromMe ? "on" : ""} onClick={() => { setFromMe(false); setReply(null); }}>The shop<b>portal@</b></button>
            </div></div>}
          <div className="sbl-row"><span className="sbl-rl">To</span>
            <div className="sbl-to">
              <div className="sbl-tobox" onClick={(e) => (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.focus()}>
                {tos.map((e) => <span key={e} className="sbl-chip" title={e} data-notranslate>{nameOf(e) || e}<button type="button" aria-label={`Remove ${e}`} onClick={() => setTos((t) => t.filter((x) => x !== e))}>×</button></span>)}
                <input aria-label="Add someone: type a name or paste an email" value={typing} placeholder={tos.length ? "Add another" : "Type a name or paste an email"}
                  onChange={(e) => { const x = e.target.value; if (/[,;\s]$/.test(x) && isEmail(x.slice(0, -1))) addTo(x); else setTyping(x); }}
                  onKeyDown={(e) => { if ((e.key === "Enter" || e.key === ",") && typing.trim()) { e.preventDefault(); const hit = pool.find((p) => !tos.includes(p.email) && (p.email.includes(typing.toLowerCase()) || p.name.toLowerCase().includes(typing.toLowerCase()))); if (isEmail(typing)) addTo(typing); else if (hit) { setTos((t) => [...t, hit.email]); setTyping(""); } } else if (e.key === "Backspace" && !typing && tos.length) setTos((t) => t.slice(0, -1)); }}
                  onBlur={() => { if (isEmail(typing)) addTo(typing); }} onPaste={(e) => { const x = e.clipboardData.getData("text"); if (x.includes("@")) { e.preventDefault(); addTo(x); } }} />
              </div>
              {pool.filter((p) => !tos.includes(p.email) && (!typing || p.email.includes(typing.toLowerCase()) || p.name.toLowerCase().includes(typing.toLowerCase()))).length > 0 && <div className="sbl-pool" role="group" aria-label={`People at ${v.name}`}>
                {pool.filter((p) => !tos.includes(p.email) && (!typing || p.email.includes(typing.toLowerCase()) || p.name.toLowerCase().includes(typing.toLowerCase()))).slice(0, 8).map((p) => (
                  <button key={p.email} type="button" onClick={() => { setTos((t) => [...t, p.email]); setTyping(""); }} data-notranslate><span><b>{p.name || p.email}</b>{p.name && <small> · {p.email}</small>}</span>{p.wrote && <small>wrote you {day(p.wrote)}</small>}</button>
                ))}
              </div>}
            </div></div>
          {(() => {
            const out = tos.filter((e) => !(v.portal || []).includes(e));
            return out.length > 0 && <div className="sbl-noportal" role="note">
              <b>{out.map((e) => (nameOf(e) || e).split(/\s+/)[0]).join(" and ")} can&apos;t sign in to {v.name}&apos;s portal.</b>
              <span>The email leaves out Open Portal. View Bill and Pay Bill work without a login.</span>
              <div className="sbl-acts">{out.map((e) => <button key={e} type="button" className="btn sm" disabled={!!granting} onClick={() => { setGranting(e); void grantPortal(customerId, e, nameOf(e)).then((r) => { setGranting(""); if (r.ok) setV((x) => (x ? { ...x, portal: [...(x.portal || []), e] } : x)); else setErr(r.error); }); }}>{granting === e ? "Giving access…" : `Give ${(nameOf(e) || e).split(/\s+/)[0]} portal access`}</button>)}</div>
            </div>;
          })()}
          {kind === "easy" && <div className="sbl-row"><span className="sbl-rl">Link</span>
            <div className="sbl-link">{link ? <><input readOnly value={link.url} aria-label="The pay link" onFocus={(e) => e.currentTarget.select()} /><button type="button" className="btn" onClick={() => { void navigator.clipboard.writeText(link.url).then(() => setLink({ ...link, copied: true })); }}>{link.copied ? "Copied" : "Copy"}</button></>
              : <button type="button" className="btn" disabled={!sel.length} onClick={() => { void makePayLinkNow(customerId, sel).then((r) => { if (r.ok) { setLink({ url: r.url }); void navigator.clipboard.writeText(r.url).then(() => setLink({ url: r.url, copied: true }), () => null); } else setErr(r.error); }); }}>Make the link to copy · {money(total)}</button>}
              <small className="faint">Works without a login, by card or bank, for 30 days.</small></div></div>}
          {fromMe && <div className="sbl-row"><span className="sbl-rl">Reply to</span>
            <div className="sbl-reply">
              <select value={reply || ""} aria-label="As a reply to" onChange={(e) => { const c = choices.find((x) => x.messageId === e.target.value); if (c) answer(c); else setReply(null); }}>
                <option value="">A new email (not a reply)</option>
                {choices.map((c) => <option key={c.messageId} value={c.messageId}>{c.bill ? c.subject : c.thread ? `${c.from}'s message on this order` : `${c.subject} · ${c.from}`} · {day(c.at)}</option>)}
              </select>
              {!reply && likely && <button type="button" className="sbl-guess" onClick={() => answer(likely)} data-notranslate>Reply to {likely.from.split(/\s+/)[0]}&apos;s {likely.thread ? "message on this order" : `email "${likely.subject}"`} from {day(likely.at)} instead?</button>}
              {answering && <small className="faint" data-notranslate>{answering.bill ? "Goes right under the bill you sent them, on the same thread." : `Goes on ${answering.from.split(/\s+/)[0]}'s thread, their email quoted under yours.`} See it at the bottom of the preview.</small>}
            </div></div>}
          <div className="field"><label htmlFor="sbl-note">{fromMe ? "Your message, above the bill" : "A note (optional)"}</label><textarea id="sbl-note" rows={fromMe ? 4 : 2} value={note} onChange={(e) => { setTyped(true); setNote(e.target.value); }} placeholder="Thanks for the business! Here's everything ready to pay." /></div>
          {fromMe && <div className="field"><label htmlFor="sbl-after">Under the bill</label><input id="sbl-after" value={after} onChange={(e) => setAfter(e.target.value)} /><small className="faint">Then your signature{reply ? ", then the email you're answering" : ""}. Each invoice has its own Pay link and PDF, no sign-in needed.</small></div>}
          <label className="check"><input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} /> {kind === "followup" ? "Follow up again" : "Follow up for me"} in 7 days if it&apos;s still unpaid</label>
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
            <button type="button" className="btn primary" onClick={() => (early.length && kind === "invoice" ? setAsk(true) : void send())} disabled={busy || !picked.length || !(tos.length || isEmail(typing))}>{busy ? "Sending…" : `${kind === "easy" ? "Email the link" : kind === "followup" ? "Send the follow-up" : each && picked.length > 1 ? `Send ${picked.length} emails` : mode === "all" || stmt ? "Send statement" : "Send the invoice"}${fromMe ? " from my email" : ""} · ${money(total)}`}</button>
          </div>
          )}
        </div>
        <div className="sbl-pv" aria-label="The email as it'll go">
          {pv ? <>
            <div className="sbl-pvh" data-notranslate><span>From</span><b>{pv.from}</b><span>To</span><b>{pv.to || "Pick who gets it"}</b><span>Subject</span><b>{pv.subject}</b></div>
            {pv.count > 1 && <small className="faint">The first of {pv.count} emails, one per invoice.</small>}
            <iframe title="The email" srcDoc={pv.html} sandbox="" className={pvBusy ? "busy" : ""} />
          </> : <div className="faint sbl-pv0">{sel.length ? "Making the preview…" : "Pick an invoice to see the email."}</div>}
        </div></div>}
      </div>
    </div>
  );
}

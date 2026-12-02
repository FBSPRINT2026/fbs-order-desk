"use client";
import { useEffect, useRef, useState } from "react";
import { messageView, sendCustomerMessage, type MsgView } from "@/app/shop/customer-message-actions";
import type { MessageKind } from "@/lib/customerMessages";

/**
 * Messages ▾ on a customer (Nick, Dec 1 2026, option F1): one menu in the customer's header, grouped by what it's for, and
 * ONE send panel on the right (like Send proof's): already written for this customer (lib/customerMessages.ts), sent as a
 * new email or a reply to their latest, from the person's own mailbox when it's connected. Send a bill and Send a
 * statement are kinds of it too: a bill's invoices are picked (none to start), a statement just goes. Like Send proof:
 * tick who it goes to, or answer one of their emails (everyone on it), with your signature. Nothing sends by itself.
 */
type Item = { k: MessageKind; t: string; s: string; ic: string };
export const MESSAGE_MENU: { g: string; items: Item[] }[] = [
  { g: "Money", items: [
    { k: "bill", t: "Send a bill", s: "Pick invoices · one Pay button", ic: "🧾" },
    { k: "statement", t: "Send a statement", s: "Their statement: everything open", ic: "📄" },
    { k: "payment", t: "Ask for a payment", s: "A friendly nudge on what's past due", ic: "💵" }] },
  { g: "Keep in touch", items: [
    { k: "checkin", t: "Check in", s: "“Anything coming up?”", ic: "👋" },
    { k: "holiday", t: "Holiday check-in", s: "Save press time before the holidays", ic: "🎄" },
    { k: "followup", t: "Follow up", s: "On a quote or a past message", ic: "↩" },
    { k: "reorder", t: "Reorder reminder", s: "Their last order, ready to run again", ic: "🔁" }] },
  { g: "Paperwork", items: [
    { k: "taxform", t: "Ask for a W-9 / tax form", s: "", ic: "🗂" },
    { k: "salestax", t: "Update sales tax certificate", s: "Resale or exemption on file", ic: "🏷" }] },
  { g: "", items: [{ k: "blank", t: "Blank message", s: "Write your own", ic: "✏️" }] },
];
const TITLE: Record<MessageKind, string> = { bill: "Send a bill", statement: "Send a customer statement", payment: "Ask for a payment", checkin: "Check in", holiday: "Holiday check-in", followup: "Follow up", reorder: "Reorder reminder", taxform: "Ask for a W-9 / tax form", salestax: "Update sales tax certificate", blank: "Message" };

/** the header button and its menu */
export function MessagesMenu({ onPick, money = true }: { onPick: (k: Item["k"]) => void; /** sees money: the Money group */ money?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (!open) return; const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", off); return () => document.removeEventListener("mousedown", off); }, [open]);
  return (
    <span className="cmm" ref={ref}>
      <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>✉ Messages ▾</button>
      {open && <div className="cmm-menu" role="menu">
        {MESSAGE_MENU.filter((g) => money || g.g !== "Money").map((g, gi) => <div key={gi} className="cmm-g">
          {g.g && <div className="cmm-gl">{g.g}</div>}
          {g.items.map((it) => <button key={it.k} type="button" role="menuitem" className="cmm-it" onClick={() => { setOpen(false); onPick(it.k); }}>
            <i aria-hidden>{it.ic}</i><span><b>{it.t}</b>{it.s && <small>{it.s}</small>}</span></button>)}
        </div>)}
      </div>}
    </span>
  );
}

export default function CustomerMessageTool({ customerId, kind, onClose, onSent }: { customerId: string; kind: MessageKind; onClose: () => void; onSent?: () => void }) {
  const [v, setV] = useState<MsgView | null>(null), [err, setErr] = useState("");
  const [to, setTo] = useState<string[]>([]), [other, setOther] = useState(""), [subject, setSubject] = useState(""), [body, setBody] = useState("");
  const [reply, setReply] = useState<string | null>(null), [quoteId, setQuoteId] = useState("");
  const [pick, setPick] = useState<string[]>([]), [remind, setRemind] = useState(true);
  const [busy, setBusy] = useState(false), [done, setDone] = useState("");
  const load = (q?: string) => messageView(customerId, kind, q).then((r) => {
    if (!r.ok) return setErr(r.error);
    setV(r.v); setTo(r.v.draft.to); setSubject(r.v.draft.subject); setBody(r.v.draft.body);
  }, (e) => setErr(e instanceof Error ? e.message : String(e)));
  useEffect(() => { void load(); }, [customerId, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
  const owed = v?.facts.owed || [];
  const picked = owed.filter((o) => pick.includes(o.id)), billTot = picked.reduce((a, o) => a + o.balance, 0), allTot = owed.reduce((a, o) => a + o.balance, 0);
  const people = v ? [...v.facts.people, ...to.filter((e) => !v.facts.people.some((p) => p.email === e)).map((e) => ({ email: e, name: "" }))] : [];
  const rc = reply ? v?.choices.find((c) => c.messageId === reply) : null;
  const when = (iso: string) => new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
  const toggle = (e: string) => setTo(to.includes(e) ? to.filter((x) => x !== e) : [...to, e]);
  const addOther = () => { const e = other.trim().toLowerCase(); if (/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e) && !to.includes(e)) setTo([...to, e]); setOther(""); };

  async function send() {
    setBusy(true); setErr("");
    const r = await sendCustomerMessage(customerId, { kind, to, subject, body, reply, orderIds: kind === "bill" ? pick : v?.draft.orderIds, remind }).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) }));
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    setDone(r.msg); onSent?.();
  }
  const ready = !!body.trim() && (reply ? true : to.length > 0) && (kind !== "bill" || picked.length > 0);

  return (
    <div className="dla-bg dock" role="dialog" aria-label={TITLE[kind]}>
      <div className="dla cms">
        <div className="sbl-head">
          <div><h2>{TITLE[kind]}</h2><div className="faint">{v ? v.facts.name : "Loading…"}</div></div>
          <button type="button" className="btn ghost sbl-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </div>
        {done ? <div className="sbl-done"><p>{done}</p><button type="button" className="btn primary" onClick={onClose}>Done</button></div>
          : !v ? (err ? <p className="err">{err}</p> : <p className="faint">Writing it…</p>) : <>
          {kind === "bill" && <div className="field"><label>Which invoices</label>
            {owed.length ? <div className="cms-inv">{owed.map((o) => <label key={o.id} className={"cms-iv" + (pick.includes(o.id) ? " on" : "")}>
              <input type="checkbox" checked={pick.includes(o.id)} onChange={() => setPick(pick.includes(o.id) ? pick.filter((x) => x !== o.id) : [...pick, o.id])} />
              <span><b>#{o.number}</b> {o.nickname}{o.po_number ? <small> · PO {o.po_number}</small> : null}<small>{o.pay_due ? (o.late ? `Past due · was due ${o.pay_due.slice(5).replace("-", "/")}` : "Ready to pay") : "Still being made"}</small></span>
              <b className="nowrap">{money(o.balance)}</b></label>)}</div> : <p className="faint">They don&apos;t owe anything right now.</p>}
            {owed.length > 0 && <div className="cms-tot"><span>{picked.length ? `${picked.length} picked` : "Tick the invoices this bill is for"}</span><b>{money(billTot)}</b></div>}</div>}
          {kind === "statement" && <div className="cms-stmt"><b>{owed.length} open invoice{owed.length === 1 ? "" : "s"} · {money(allTot)}</b><small>Their whole statement goes, with a button to view and pay it in their portal.</small></div>}
          <div className="field"><label>Send as</label>
            <div className="cms-replies">
              <label className={"cms-r" + (!reply ? " on" : "")}><input type="radio" name="cms-r" checked={!reply} onChange={() => setReply(null)} /><span><b>New email</b><small>to the people ticked below</small></span></label>
              {v.box ? v.choices.map((c) => <label key={c.messageId} className={"cms-r" + (reply === c.messageId ? " on" : "")}><input type="radio" name="cms-r" checked={reply === c.messageId} onChange={() => setReply(c.messageId)} />
                <span><b>Reply to &ldquo;{c.subject}&rdquo;</b><small>{c.from} · {when(c.at)}{c.likely ? " · most likely" : ""}</small></span></label>) : null}
            </div>
            {!v.box && <small className="faint">Connect your mailbox (Settings → Email) to reply to their emails and send with your signature.</small>}</div>
          {reply ? <p className="faint cms-chain">Replies to everyone on &ldquo;{rc?.subject}&rdquo;, in that thread.</p> : <div className="field"><label>To</label>
            <div className="cms-people">{people.map((p) => <label key={p.email} className={"cms-p" + (to.includes(p.email) ? " on" : "")}><input type="checkbox" checked={to.includes(p.email)} onChange={() => toggle(p.email)} /><span>{p.name && !/@/.test(p.name) ? <><b>{p.name}</b> {p.email}</> : <b>{p.email}</b>}</span></label>)}</div>
            <div className="cms-add"><input type="email" value={other} placeholder="Someone else's email" onChange={(e) => setOther(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addOther(); } }} /><button type="button" className="btn sm" onClick={addOther} disabled={!other.trim()}>Add</button></div></div>}
          {kind === "followup" && v.facts.quotes.length > 1 && <div className="field"><label htmlFor="cms-q">Which quote</label>
            <select id="cms-q" className="input" value={quoteId || v.facts.quotes[0].id} onChange={(e) => { setQuoteId(e.target.value); void load(e.target.value); }}>
              {v.facts.quotes.map((q) => <option key={q.id} value={q.id}>#{q.number} {q.nickname}</option>)}</select></div>}
          <div className="field"><label htmlFor="cms-sub">Subject</label><input id="cms-sub" type="text" value={reply ? `Re: ${(rc?.subject || subject).replace(/^re:\s*/i, "")}` : subject} disabled={!!reply} onChange={(e) => setSubject(e.target.value)} /></div>
          <div className="field"><label htmlFor="cms-b">Message</label><textarea id="cms-b" rows={kind === "bill" || kind === "statement" ? 7 : 11} value={body} onChange={(e) => setBody(e.target.value)} />
            {(kind === "bill" || kind === "statement") && <small className="faint">{kind === "bill" ? "Under it: the picked invoices, the total and a Pay button." : "Under it: every open invoice, the total and a button to view and pay."}</small>}</div>
          {kind === "bill" && <label className="check"><input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} /> Remind them in 7 days if it&apos;s still unpaid</label>}
          <small className="faint">{v.box ? `From ${v.box} with your signature; it lands in your Sent Items.` : "From FBS Print (your mailbox isn't connected); replies come to the shop."}{v.last ? ` Last message to them: "${v.last.subject}", ${when(v.last.at)}.` : ""}</small>
          {err && <p className="err">{err}</p>}
          <div className="sbl-acts"><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="button" className="btn primary" onClick={() => void send()} disabled={busy || !ready}>{busy ? "Sending…" : kind === "bill" && picked.length ? `Send bill · ${money(billTot)}` : kind === "statement" ? "Send statement" : "Send"}</button></div>
        </>}
      </div>
    </div>
  );
}

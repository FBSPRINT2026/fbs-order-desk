"use client";
import { useEffect, useRef, useState } from "react";
import { messageView, sendCustomerMessage, type MsgView } from "@/app/shop/customer-message-actions";
import type { MessageKind } from "@/lib/customerMessages";

/**
 * Messages ▾ on a customer (Nick, Dec 1 2026, option F1): one menu in the customer's header, grouped by what it's for, and
 * ONE send panel on the right (like Send proof's): already written for this customer (lib/customerMessages.ts), sent as a
 * new email or a reply to their latest, from the person's own mailbox when it's connected. Send a bill and Send a
 * statement open the Send a bill tool. Nothing sends by itself.
 */
type Item = { k: MessageKind | "bill" | "statement"; t: string; s: string; ic: string };
export const MESSAGE_MENU: { g: string; items: Item[] }[] = [
  { g: "Money", items: [
    { k: "bill", t: "Send a bill", s: "Pick invoices · one Pay button", ic: "🧾" },
    { k: "statement", t: "Send a statement", s: "Everything they owe, by invoice", ic: "📄" },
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
const TITLE: Record<MessageKind, string> = { payment: "Ask for a payment", checkin: "Check in", holiday: "Holiday check-in", followup: "Follow up", reorder: "Reorder reminder", taxform: "Ask for a W-9 / tax form", salestax: "Update sales tax certificate", blank: "Message" };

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
  const [to, setTo] = useState(""), [subject, setSubject] = useState(""), [body, setBody] = useState("");
  const [reply, setReply] = useState<string | null>(null), [quoteId, setQuoteId] = useState("");
  const [busy, setBusy] = useState(false), [done, setDone] = useState("");
  const load = (q?: string) => messageView(customerId, kind, q).then((r) => {
    if (!r.ok) return setErr(r.error);
    setV(r.v); setTo(r.v.draft.to.join(", ")); setSubject(r.v.draft.subject); setBody(r.v.draft.body);
  }, (e) => setErr(e instanceof Error ? e.message : String(e)));
  useEffect(() => { void load(); }, [customerId, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send() {
    setBusy(true); setErr("");
    const r = await sendCustomerMessage(customerId, { kind, to: to.split(/[,;\s]+/).filter(Boolean), subject, body, reply, orderIds: v?.draft.orderIds }).catch((e) => ({ ok: false as const, error: e instanceof Error ? e.message : String(e) }));
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    setDone(r.msg); onSent?.();
  }
  const rc = v?.choices.find((c) => c.likely) || v?.choices[0];
  const when = (iso: string) => new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });

  return (
    <div className="dla-bg dock" role="dialog" aria-label={TITLE[kind]}>
      <div className="dla cms">
        <div className="sbl-head">
          <div><h2>{TITLE[kind]}</h2><div className="faint">{v ? v.facts.name : "Loading…"}</div></div>
          <button type="button" className="btn ghost sbl-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg></button>
        </div>
        {done ? <div className="sbl-done"><p>{done}</p><button type="button" className="btn primary" onClick={onClose}>Done</button></div>
          : !v ? (err ? <p className="err">{err}</p> : <p className="faint">Writing it…</p>) : <>
          <div className="field"><label htmlFor="cms-to">To</label><input id="cms-to" type="text" value={to} onChange={(e) => setTo(e.target.value)} list="cms-people" placeholder="their email" />
            <datalist id="cms-people">{v.facts.people.map((p) => <option key={p.email} value={p.email}>{p.name}</option>)}</datalist>
            <small className="faint">Separate several with commas.</small></div>
          {v.box && rc ? <div className="field"><label>Send as</label>
            <div className="cms-seg"><button type="button" className={!reply ? "on" : ""} onClick={() => setReply(null)}>New email</button>
              <button type="button" className={reply ? "on" : ""} onClick={() => setReply(rc.messageId)} title={rc.subject}>Reply to &ldquo;{rc.subject}&rdquo; · {when(rc.at)}</button></div></div> : null}
          {kind === "followup" && v.facts.quotes.length > 1 && <div className="field"><label htmlFor="cms-q">Which quote</label>
            <select id="cms-q" className="input" value={quoteId || v.facts.quotes[0].id} onChange={(e) => { setQuoteId(e.target.value); void load(e.target.value); }}>
              {v.facts.quotes.map((q) => <option key={q.id} value={q.id}>#{q.number} {q.nickname}</option>)}</select></div>}
          <div className="field"><label htmlFor="cms-sub">Subject</label><input id="cms-sub" type="text" value={reply ? `Re: ${rc?.subject.replace(/^re:\s*/i, "") || subject}` : subject} disabled={!!reply} onChange={(e) => setSubject(e.target.value)} /></div>
          <div className="field"><label htmlFor="cms-b">Message</label><textarea id="cms-b" rows={12} value={body} onChange={(e) => setBody(e.target.value)} /></div>
          <small className="faint">{v.box ? `Goes from ${v.box} with your signature, and lands in your Sent Items.` : "Goes from FBS Print (your mailbox isn't connected). Replies come to the shop."}{v.last ? ` Last message to them: "${v.last.subject}", ${when(v.last.at)}.` : ""}</small>
          {err && <p className="err">{err}</p>}
          <div className="sbl-acts"><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="button" className="btn primary" onClick={() => void send()} disabled={busy || !to.trim() || !body.trim()}>{busy ? "Sending…" : "Send"}</button></div>
        </>}
      </div>
    </div>
  );
}

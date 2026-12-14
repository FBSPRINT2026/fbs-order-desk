"use client";
import ClickTwice from "@/components/ClickTwice";
import { FileTray, type MailFile } from "@/components/MailFolders";
import type { DeskRequest } from "@/app/shop/actions";

/**
 * A website quote request as filled-in facts (Dec 14 2026, Nick: "the way the quote requests are coming in is almost
 * impossible to read… can't these show up so that the quote request comes in as information filled out?"): one line of
 * what they want (or why it looks like junk), what needs a careful look, Who / What / When, their message in paragraphs,
 * the questions they asked, and a later note that only adds to it folded in. Start the quote opens the one Create order
 * tool with all of it (app/shop/lead-actions.ts startLeadQuote). The reading is lib/leadRead.ts.
 */
type Info = { email: string; domain: string; ip: string; phone: string; junk: string } | null;

const day = (d: string) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "");
const paras = (t: string) => String(t || "").split(/\n\s*\n|\n(?=\S)/).map((x) => x.trim()).filter(Boolean);
const DELIV = { pickup: "Pickup", ship: "Ship", deliver: "Local delivery" } as const;
const asMail = (r: DeskRequest): MailFile[] => r.files.map((f) => ({ key: f.path, name: f.name, size: f.size, type: f.type, href: `/api/files/open?${new URLSearchParams({ p: f.path, n: f.name })}` }));

function Rows({ rows }: { rows: [string, string | undefined][] }) {
  const has = rows.filter(([, v]) => String(v || "").trim());
  return has.length ? <dl className="ldc-dl">{has.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : <p className="ldc-none">Nothing said</p>;
}

export default function LeadCard({ r, ups, sent, busy, lead, onClose, onStart, onReply, onArchive, onBlock }: {
  r: DeskRequest; /** later notes that only add to it */ ups: DeskRequest[]; sent: string; busy: string; lead: Info;
  onClose?: () => void; onStart: () => void; onReply?: () => void; onArchive: () => void | Promise<void>; onBlock: () => void | Promise<void>;
}) {
  const f = r.lead!.form, rd = r.lead!.read, junk = r.lead!.junk || lead?.junk || "";
  const first = (f.name || r.contact || r.customer).split(/\s+/)[0];
  const cc = [...new Set([...(rd?.cc || []), ...ups.flatMap((u) => u.lead?.read?.cc || [])])];
  const needBy = rd?.needBy || f.by;
  return (
    <div className="panel ldc">
      <div className="panel-h ldc-h">
        <h2>{r.customer} · {f.account ? "Account request" : "Quote request"} #{r.number}</h2>
        <span className="ldc-pill">Website form · {sent}{f.isNew ? " · new customer" : ""}</span>
        {onClose && <button type="button" className="cu-x" aria-label="Close this request" title="Close" onClick={onClose}>✕</button>}
      </div>
      <div className="panel-b">
        {junk ? <div className="ldc-ai bad" role="status"><b>Looks like junk:</b> {junk}</div>
          : rd ? <div className="ldc-ai"><b>{rd.summary}</b></div>
          : <div className="ldc-ai wait">Reading what they sent…</div>}
        {!junk && rd?.flags.length ? <ul className="ldc-flags">{rd.flags.map((x) => <li key={x}>{x}</li>)}</ul> : null}

        <div className="ldc-grid">
          <section className="ldc-box"><h3>Who</h3>
            <Rows rows={[["Name", f.name], ["Company", f.company], ["Email", f.email], ["Copy", cc.join(", ")], ["Phone", f.phone], ["Website", f.site], ["They are", f.kind], ["Per month", f.monthly && `about ${f.monthly} pieces`]]} />
          </section>
          <section className="ldc-box"><h3>What</h3>
            <Rows rows={[["Service", rd?.service || f.needs.join(", ")], ["Pieces", rd?.qty || f.qty], ["Garment", rd?.garment || f.garment], ["Blanks", rd?.blanks === "theirs" ? "They supply them" : rd?.blanks === "ours" ? "We supply them" : ""], ["Prints", rd?.prints], ["Colors", rd?.colors], ["Art", rd?.art]]} />
          </section>
          <section className="ldc-box"><h3>When</h3>
            <Rows rows={[["Needed by", day(needBy)], ["Delivery", [rd?.delivery ? DELIV[rd.delivery] : "", rd?.deliveryNote].filter(Boolean).join(" · ")], ["Timing", rd?.timing], ["Sample", rd?.sample]]} />
          </section>
        </div>

        {f.message && <section className="ldc-sec"><h3>Their message</h3>{paras(f.message).map((p, i) => <p key={i}>{p}</p>)}</section>}
        {rd?.questions.length ? <section className="ldc-sec"><h3>They want to know</h3><ol className="ldc-q">{rd.questions.map((q, i) => <li key={i}>{q}</li>)}</ol></section> : null}
        {ups.length > 0 && <section className="ldc-sec"><h3>Later {ups.length === 1 ? "note" : "notes"} from them</h3>
          {ups.map((u) => <div key={u.id} className="ldc-up"><span className="ordno">#{u.number}</span> <span className="faint">{new Date(u.sentAt).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span><p>{u.lead?.read?.summary || u.lead?.form.message || u.about}</p></div>)}
        </section>}
        {r.files.length > 0 && <div className="ldc-sec"><FileTray files={asMail(r)} /></div>}

        <div className="ldc-acts">
          <button type="button" className="btn primary" disabled={!!busy} title="Opens Create order with all of this filled in" onClick={onStart}>Start the quote</button>
          {onReply && <button type="button" className="btn" disabled={!!busy} onClick={onReply}>Reply to {first}</button>}
          <span className="ldc-sp" />
          <ClickTwice className="btn ghost" label="Archive" again="Click again: archive" disabled={!!busy} onConfirm={onArchive} />
          <ClickTwice className="btn ghost" label="Ignore and block" again="Click again: block them" disabled={!!busy} onConfirm={onBlock} />
        </div>
        {busy && <div className="faint">{busy}</div>}
      </div>
    </div>
  );
}

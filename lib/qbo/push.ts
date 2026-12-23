import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Settings } from "@/lib/pricing";
import { Qbo, QboError, QBO_NO_DELETES } from "@/lib/qbo/client";
import {
  customerCreateBody, customerDiff, itemFor, OWNED_FIELDS, fromPrintavo, hashOf, invoiceFingerprint, invoicePayload, isInvoiceStatus, qboInvoiceable, matchPayment,
  ownedFromOurs, ownedFromQbo, paymentPayload, type OrderRow, type OurCustomer, type OurPayment, type Owned, type QboSettings,
} from "@/lib/qbo/map";

/**
 * Sends one queued change to QuickBooks (or, in preview, builds exactly what would be sent and keeps it on the queue
 * row). Linked records are always found by QuickBooks' Id (qbo_links), never by name.
 *
 *   customer  made in QuickBooks with its first invoice; after that only the fields we own are updated, and a field
 *             someone changed in QuickBooks since we last sent it is flagged for the owner instead of overwritten.
 *   invoice   #live_from_number and up: made / updated from our order (calcOrder), total checked against ours.
 *             #adopt_from_number up to live_from_number: Printavo made them; we only link to them (by number).
 *             Below adopt_from_number: never touched. Quotes are never sent.
 *   payment   applied to the order's QuickBooks invoice. One QuickBooks already has (Printavo's, or entered there)
 *             is linked, not made twice. Payments that came from Printavo are never made by us.
 */

export type QRow = { id: number; entity: "customer" | "invoice" | "payment"; local_id: string; op: "upsert" | "void" | "delete"; status: string; reason: string; attempts: number; request_key: string; resolution: Record<string, unknown> | null; result: Record<string, unknown> | null };
export type Outcome = {
  status: "done" | "skipped" | "needs_review" | "pending" | "error";
  reason: string;
  preview?: Record<string, unknown> | null;
  result?: Record<string, unknown> | null;
  /** pending / error: try again after this many minutes */
  retryMin?: number;
};
export type Link = { id: number; realm_id: string; entity: string; local_id: string; qbo_id: string; sync_token: string | null; is_primary: boolean; source: string; last_pushed_hash: string | null; last_sent: Record<string, unknown> | null; last_seen_qbo: Record<string, unknown> | null; qbo_owned_fields: string[]; ours_base?: Record<string, unknown> | null; note?: string };
type Rec = Record<string, unknown> & { Id: string; SyncToken: string };

const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
const now = () => new Date().toISOString();
const r2 = (n: number) => Math.round((+n || 0) * 100) / 100;

export class Pusher {
  /** qbo: null when QuickBooks isn't connected (previews are still built). live: false = preview, nothing is sent. */
  constructor(private admin: SupabaseClient, private qs: QboSettings, private settings: Settings, private qbo: Qbo | null, private realm: string, private live: boolean, private test = false) {}

  async process(row: QRow): Promise<Outcome> {
    if (row.entity === "customer") return this.customer(row);
    if (row.entity === "invoice") return row.op === "void" ? this.voidInvoice(row) : this.invoice(row);
    return row.op === "delete" ? this.deletePayment(row) : this.payment(row);
  }

  /* ---------- links ---------- */

  async link(entity: string, localId: string): Promise<Link | null> {
    if (!this.realm) return null;
    const { data } = await this.admin.from("qbo_links").select("*").eq("realm_id", this.realm).eq("entity", entity).eq("local_id", localId).eq("is_primary", true).maybeSingle();
    return (data as Link) || null;
  }
  async linkByQbo(entity: string, qboId: string): Promise<Link | null> {
    if (!this.realm) return null;
    const { data } = await this.admin.from("qbo_links").select("*").eq("realm_id", this.realm).eq("entity", entity).eq("qbo_id", qboId).maybeSingle();
    return (data as Link) || null;
  }
  async saveLink(x: { entity: string; local_id: string; qbo_id: string; source: string; rec?: Rec | null; last_sent?: unknown; ours_base?: unknown; hash?: string | null; pushed?: boolean; note?: string }) {
    const has = await this.link(x.entity, x.local_id);
    const row: Record<string, unknown> = {
      realm_id: this.realm, entity: x.entity, local_id: x.local_id, qbo_id: x.qbo_id, source: x.source, updated_at: now(),
      is_primary: !has || has.qbo_id === x.qbo_id,
      ...(x.rec ? { sync_token: x.rec.SyncToken, last_seen_qbo: x.rec, last_seen_at: now() } : {}),
      ...(x.last_sent !== undefined ? { last_sent: x.last_sent } : {}),
      ...(x.ours_base !== undefined ? { ours_base: x.ours_base } : {}),
      ...(x.hash !== undefined ? { last_pushed_hash: x.hash } : {}),
      ...(x.pushed ? { last_pushed_at: now(), changed_in_qbo: null } : {}),
      ...(x.note !== undefined ? { note: x.note } : {}),
    };
    const exist = await this.linkByQbo(x.entity, x.qbo_id);
    if (exist) { delete row.source; delete row.is_primary; }
    const { error } = exist ? await this.admin.from("qbo_links").update(row).eq("id", exist.id) : await this.admin.from("qbo_links").insert(row);
    if (error) throw new Error(`Couldn't save the QuickBooks link: ${error.message}`);
    // an invoice number that's been in QuickBooks is one and done (Oct 24, Nick): kept even after the order is deleted
    const doc = String((x.rec as { DocNumber?: string } | null | undefined)?.DocNumber || "");
    if (x.entity === "invoice" && doc) await this.recordDoc(doc, x.local_id, x.qbo_id, exist?.source || x.source, x.note === "voided");
  }
  async recordDoc(doc: string, orderId: string, qboId: string, source: string, voided = false) {
    const num = Number(doc.replace(/\D/g, "")) || null;
    const isUuid = /^[0-9a-f-]{36}$/i.test(orderId);
    await this.admin.from("qbo_doc_numbers").upsert({ doc_number: doc, order_number: num, order_id: isUuid ? orderId : null, qbo_id: qboId, source, ...(voided ? { voided_at: now() } : {}) }, { onConflict: "doc_number" });
  }
  private key(row: QRow, ...parts: string[]) {
    // the same queued change always sends the same request id, so a retried create can't make a second copy;
    // after QuickBooks refused one (salt), a fixed retry gets a new id
    const salt = String((row.result as { salt?: number } | null)?.salt || 0);
    return `fbs-${row.entity[0]}-${hashOf([row.request_key, salt, ...parts])}${hashOf([row.id, ...parts]).slice(0, 8)}`;
  }

  /* ---------- customers ---------- */

  private async ourCustomer(id: string): Promise<OurCustomer | null> {
    const { data } = await this.admin.from("customers").select("id, company, name, email, phone, address, ship_address, tax_exempt, payment_terms, is_test").eq("id", id).maybeSingle();
    return (data as OurCustomer) || null;
  }
  private async needsQboCustomer(customerId: string) {
    const { data } = await this.admin.from("orders").select("number, printavo_id, status, type, declined_at").eq("customer_id", customerId).or(`number.gte.${Math.min(this.qs.adopt_from_number || this.qs.live_from_number, this.qs.live_from_number)},printavo_id.not.is.null`).limit(200);
    // an older Printavo job made editable here counts like a 40,000 (invoice(): editedOld)
    return (data || []).some((o) => qboInvoiceable(o) && (+o.number >= Math.min(this.qs.adopt_from_number || this.qs.live_from_number, this.qs.live_from_number) || !!o.printavo_id));
  }

  async customer(row: QRow, dependency = false): Promise<Outcome & { qboId?: string }> {
    const c = await this.ourCustomer(row.local_id);
    if (!c) return { status: "skipped", reason: "The customer was deleted." };
    if (c.is_test && !this.test) return { status: "skipped", reason: "Test customer: never sent." };
    let link = await this.link("customer", c.id);
    const res = (row.resolution || {}) as { link_qbo_id?: string; force_fields?: string[] };

    if (!link) {
      const body = customerCreateBody(c, this.qs);
      if (!dependency && !(await this.needsQboCustomer(c.id))) return { status: "skipped", reason: "No invoice to send yet: the customer is added to QuickBooks with their first invoice (unless matching links them to one that's already there).", preview: { action: "none yet", wouldCreate: body } };
      const preview = { action: "create", body };
      if (!this.qbo) return { status: "pending", reason: "Not connected: would create this customer in QuickBooks.", preview };
      const same = await this.qbo.with({ entity: "customer", localId: c.id }).query<Rec & { DisplayName?: string; PrimaryEmailAddr?: { Address?: string }; Active?: boolean }>("Customer", `WHERE DisplayName = '${esc(String(body.DisplayName))}' AND Active IN (true, false)`);
      if (same.length) {
        const e = same[0], other = await this.linkByQbo("customer", e.Id);
        if (!other && res.link_qbo_id === e.Id) {
          // baselines: ours as it is now and QuickBooks' as it is now; only what changes here from now on is sent
          await this.saveLink({ entity: "customer", local_id: c.id, qbo_id: e.Id, source: "manual", rec: e, ours_base: ownedFromOurs(c, this.qs), last_sent: ownedFromQbo(e) });
          link = await this.link("customer", c.id);
        } else {
          let otherName = "";
          if (other) { const { data: oc } = await this.admin.from("customers").select("company, name").eq("id", other.local_id).maybeSingle(); otherName = String(oc?.company || oc?.name || other.local_id); }
          return {
            status: "needs_review",
            reason: other
              ? `QuickBooks customer "${e.DisplayName}" (#${e.Id}) is already linked to another of our customers (${otherName}). QuickBooks names must be unique: rename one of them, or merge the two customers here.`
              : `QuickBooks already has a customer named "${e.DisplayName}" (#${e.Id}${e.Active === false ? ", inactive" : ""}) that isn't linked to anyone. If it's this customer, press "Link to it"; if not, rename ours.`,
            preview: { ...preview, existing: { Id: e.Id, DisplayName: e.DisplayName, email: e.PrimaryEmailAddr?.Address || "", active: e.Active !== false, linkedTo: otherName || null }, canLink: !other ? e.Id : null },
          };
        }
      } else {
        if (!this.live) return { status: "pending", reason: "Preview: would create this customer in QuickBooks.", preview };
        const made = await this.qbo.with({ entity: "customer", localId: c.id }).create<Rec>("Customer", body, this.key(row, "create"));
        await this.saveLink({ entity: "customer", local_id: c.id, qbo_id: made.Id, source: "created", rec: made, last_sent: ownedFromQbo(made), ours_base: ownedFromOurs(c, this.qs), hash: hashOf(body), pushed: true });
        return { status: "done", reason: `Created QuickBooks customer #${made.Id}.`, result: { qboId: made.Id }, qboId: made.Id, preview };
      }
    }
    if (!link) return { status: "error", reason: "Link wasn't saved." };

    // linked: compare with QuickBooks as it is now, change only what we own and only what differs
    if (!this.qbo) return { status: "pending", reason: `Not connected: would compare with QuickBooks customer #${link.qbo_id} and send what changed.`, preview: { action: "update", qboId: link.qbo_id, ours: ownedFromOurs(c, this.qs) } };
    const q = this.qbo.with({ entity: "customer", localId: c.id, qboId: link.qbo_id });
    const cur = await q.read<Rec>("Customer", link.qbo_id);
    if (!cur) return { status: "needs_review", reason: `The linked QuickBooks customer #${link.qbo_id} is gone (deleted or merged in QuickBooks). Unlink it under Customer matching and link the right one.` };
    // a link made before baselines existed (or by hand in the database): take both sides as they are now, send nothing
    if (!link.ours_base && link.source !== "created") {
      // baselines saved, then ours is sent below like any change (the portal wins)
      await this.saveLink({ entity: "customer", local_id: c.id, qbo_id: link.qbo_id, source: link.source, rec: cur, ours_base: ownedFromOurs(c, this.qs), last_sent: link.last_sent || ownedFromQbo(cur) });
      link = (await this.link("customer", c.id)) || link;
    }
    // QuickBooks' side baseline: what it had when first read after linking
    const lastSent = (link.last_sent as Owned) || ownedFromQbo(cur);
    // the portal is the gold standard (Nick, Dec 4 2026: "our portal is the gold standard and should override quickbooks now
    // that we have transitioned from printavo"): every field we have a value for wins over QuickBooks, changed there or
    // not; only fields staff chose to leave to QuickBooks (qbo_owned_fields) and ones we have nothing for are left alone
    const d = customerDiff(c, cur, lastSent, this.qs, link.qbo_owned_fields || [], [...OWNED_FIELDS], (link.ours_base as Owned) || null);
    const changes = d.change.map((f) => ({ field: f, from: d.now[f] || "", to: d.ours[f] || "" }));
    if (d.conflicts.length) {
      return {
        status: "needs_review",
        reason: "Changed in QuickBooks since we last sent it: " + d.conflicts.map((x) => `${x.label} (QuickBooks: "${x.qbo}", ours: "${x.ours}")`).join("; ") + ". Pick which one wins.",
        preview: { action: "update", qboId: link.qbo_id, conflicts: d.conflicts, changes, body: d.body },
      };
    }
    if (!d.body) {
      await this.saveLink({ entity: "customer", local_id: c.id, qbo_id: link.qbo_id, source: link.source, rec: cur, ...(link.last_sent ? {} : { last_sent: lastSent }) });
      return { status: "done", reason: d.differences.length ? `Nothing changed here to send. ${d.differences.length} field(s) differ from QuickBooks (${d.differences.map((x) => x.label).join(", ")}): see Customer matching → Differences.` : "Already the same in QuickBooks.", qboId: link.qbo_id, preview: { action: "none", qboId: link.qbo_id, differences: d.differences } };
    }
    const body = { ...d.body, Id: link.qbo_id, SyncToken: cur.SyncToken, sparse: true };
    const preview = { action: "update", qboId: link.qbo_id, rename: d.rename ? { from: d.now.DisplayName, to: d.ours.DisplayName } : null, changes, body, differences: d.differences };
    if (!this.live) return { status: "pending", reason: d.rename ? `Preview: would rename QuickBooks customer #${link.qbo_id} "${d.now.DisplayName}" → "${d.ours.DisplayName}".` : `Preview: would update ${changes.map((x) => x.field).join(", ")}.`, preview, qboId: link.qbo_id };
    const upd = await q.sparseUpdate<Rec>("Customer", link.qbo_id, cur.SyncToken, d.body);
    await this.saveLink({ entity: "customer", local_id: c.id, qbo_id: link.qbo_id, source: link.source, rec: upd, last_sent: ownedFromQbo(upd), ours_base: ownedFromOurs(c, this.qs), hash: hashOf(d.body), pushed: true });
    return { status: "done", reason: d.rename ? `Renamed QuickBooks customer #${link.qbo_id} to "${d.ours.DisplayName}".` : `Updated ${changes.map((x) => x.field).join(", ")}.`, result: { qboId: link.qbo_id, changes }, qboId: link.qbo_id, preview };
  }

  /* ---------- invoices ---------- */

  private async order(id: string): Promise<OrderRow | null> {
    const { data } = await this.admin.from("orders").select("*").eq("id", id).maybeSingle();
    return (data as OrderRow) || null;
  }

  async invoice(row: QRow): Promise<Outcome & { qboId?: string }> {
    const o = await this.order(row.local_id);
    if (!o) return { status: "skipped", reason: "The order was deleted." };
    const n = +o.number;
    // an older Printavo job is ours only once it's been made editable here (lib/printavoEdit.ts: it carries Printavo's id);
    // then it's handled like a 40,000: Printavo's QuickBooks invoice found by its number and brought to ours
    const editedOld = n < this.qs.adopt_from_number && !!(o as { printavo_id?: string | null }).printavo_id;
    if (n < this.qs.adopt_from_number && !editedOld) return { status: "skipped", reason: `#${n} is from Printavo's time (below #${this.qs.adopt_from_number}): never touched.` };
    const cust = o.customer_id ? await this.ourCustomer(o.customer_id) : null;
    if (cust?.is_test) return { status: "skipped", reason: "Test customer: never sent." };
    // held back from QuickBooks by hand (orders.qbo_hold): it waits, with why, until the hold is taken off
    const held = (o as { qbo_hold?: string | null }).qbo_hold;
    if (held) return { status: "needs_review", reason: `#${n} is held back from QuickBooks: ${held}` };
    const link0 = await this.link("invoice", o.id);
    const res = (row.resolution || {}) as { force?: boolean; void?: boolean };

    // a quote (a closed one included) or a canceled invoice is never pushed live: handled like one that went back to a quote
    if (!qboInvoiceable(o)) {
      if (link0 && link0.source === "created") {
        if (res.void) return this.voidInvoice(row);
        // Canceled on the order is the staff's answer (Nick, Dec 1 2026: #50016 was canceled and its invoice stayed open in
        // QuickBooks waiting on a button): voided now, unless money was taken on it (that waits for a person: the payment
        // has to go somewhere)
        const canceled = !!(o as { declined_at?: string | null }).declined_at && o.status === "completed" && o.type !== "quote";
        if (canceled) {
          const { data: pays } = await this.admin.from("payments").select("amount").eq("order_id", o.id);
          const took = ((pays || []) as { amount: number }[]).reduce((a, p) => a + (+p.amount || 0), 0);
          if (took < 0.005) return this.voidInvoice(row);
          return { status: "needs_review", reason: `#${n} was canceled, but $${took.toFixed(2)} was paid on it. Refund or move that payment, then press "Void in QuickBooks" (invoice #${link0.qbo_id}).`, preview: { action: "void?", qboId: link0.qbo_id } };
        }
        return { status: "needs_review", reason: `#${n} went back to a quote after it was sent to QuickBooks (invoice #${link0.qbo_id}). Press "Void in QuickBooks" if it's cancelled, or Skip to leave it.`, preview: { action: "void?", qboId: link0.qbo_id } };
      }
      return { status: "skipped", reason: "Quote: quotes aren't sent to QuickBooks." };
    }
    // #40000-#49999 (Nick, Nov 12 2026: "you're going to have to sync invoices that were already created in Printavo. We're
    // going to have to add shipping to a lot of those"): our order is the truth. Printavo's QuickBooks invoice is found by
    // its number and brought to ours (lines, fees, shipping, total), keeping Printavo's number and date; one Printavo
    // never sent is made by us like any new invoice.
    let link: Link | null = link0;
    let adopted: (Rec & { CustomerRef?: { value: string; name?: string }; TotalAmt?: number }) | null = null;
    if (n < this.qs.live_from_number) {
      const a = await this.adoptFind(o, link);
      if ("stop" in a) return a.stop;
      // an old job made editable here whose QuickBooks invoice isn't found: never made on its own (an old job billed twice)
      if (editedOld && !a.rec && !a.link && !res.force) return { status: "needs_review", reason: `Printavo's QuickBooks invoice #${n} wasn't found (an older job: maybe never sent, or under another number). Not made, so it isn't billed twice. If it really isn't in QuickBooks, press "Send ours anyway".` };
      link = a.link;
      adopted = a.rec;
    }

    if (!o.customer_id) return { status: "needs_review", reason: "The order has no customer." };
    let custLink = await this.link("customer", o.customer_id);
    // the QuickBooks customer on Printavo's invoice is this customer's: linked to it, never a second one made
    if (adopted?.CustomerRef?.value) {
      const owner = await this.linkByQbo("customer", String(adopted.CustomerRef.value));
      if (owner && owner.local_id !== o.customer_id) return { status: "needs_review", reason: `Printavo's QuickBooks invoice #${n} is under ${adopted.CustomerRef.name || "a QuickBooks customer"}, which is linked to a different customer of ours. Check the customer matching, then Retry.` };
      if (!custLink) {
        if (this.live) { await this.saveLink({ entity: "customer", local_id: o.customer_id, qbo_id: String(adopted.CustomerRef.value), source: "adopted_invoice" }); custLink = await this.link("customer", o.customer_id); }
        else custLink = { qbo_id: String(adopted.CustomerRef.value) } as Link;
      } else if (custLink.qbo_id !== String(adopted.CustomerRef.value)) {
        return { status: "needs_review", reason: `Printavo's QuickBooks invoice #${n} is under ${adopted.CustomerRef.name || "another QuickBooks customer"}, but this customer is linked to QuickBooks customer #${custLink.qbo_id}. Check the customer matching, then Retry.` };
      }
    }
    if (!custLink && this.qbo) {
      // the customer goes first (made with its first invoice)
      const co = await this.customer({ ...row, entity: "customer", local_id: o.customer_id, resolution: null }, true);
      if (co.status === "done") custLink = await this.link("customer", o.customer_id);
      else if (this.live) {
        await this.admin.rpc("qbo_enqueue", { p_entity: "customer", p_local_id: o.customer_id, p_op: "upsert", p_reason: `for invoice #${n}` });
        if (row.attempts >= 12) return { status: "needs_review", reason: `Waiting for the customer to be added to QuickBooks: ${co.reason}` };
        return { status: "pending", reason: `Waiting for the customer: ${co.reason}`, retryMin: 10 };
      }
    }
    const build = invoicePayload({ order: o, customer: cust, customerRef: custLink ? { value: custLink.qbo_id } : null, settings: this.settings, qs: this.qs });
    // Printavo's invoice keeps its own number and date
    if (adopted) { const b = build.body as Record<string, unknown>; delete b.DocNumber; delete b.TxnDate; }
    const qboTotal = adopted ? r2(+(adopted.TotalAmt || 0)) : null;
    const preview: Record<string, unknown> = { action: link ? (adopted ? "adopt-update" : "update") : "create", qboId: link?.qbo_id || null, qboTotal, total: build.total, storedTotal: build.storedTotal, summary: build.summary, warnings: build.warnings, problems: build.problems, body: build.body };
    const localProblems = build.problems.filter((p) => !/isn't in QuickBooks yet/.test(p));
    if (!this.qbo) return { status: "pending", reason: `Not connected: would ${link ? "update" : "create"} QuickBooks invoice #${n} for ${build.total.toFixed(2)}.`, preview };

    let lk = link;
    if (!lk) {
      // already in QuickBooks under this number? link to it rather than make a second one
      const ex = await this.qbo.with({ entity: "invoice", localId: o.id }).query<Rec & { DocNumber?: string; CustomerRef?: { value: string; name?: string }; TotalAmt?: number; PrivateNote?: string }>("Invoice", `WHERE DocNumber = '${n}'`);
      if (ex.length) {
        const e = ex[0], owner = await this.linkByQbo("customer", String(e.CustomerRef?.value || ""));
        // only one we made ourselves (a create whose answer was lost) carries our note; anything else needs a person
        const ours = new RegExp(`Portal order #${n}\\b`).test(String(e.PrivateNote || ""));
        if (owner?.local_id === o.customer_id && ours) { await this.saveLink({ entity: "invoice", local_id: o.id, qbo_id: e.Id, source: "adopted_docnumber", rec: e }); lk = await this.link("invoice", o.id); }
        else return { status: "needs_review", reason: `QuickBooks already has an invoice numbered #${n} (QuickBooks #${e.Id}, for ${e.CustomerRef?.name || "another customer"}, ${r2(+(e.TotalAmt || 0)).toFixed(2)})${ours ? "" : " that wasn't made by the portal"}. Not sent, so it isn't duplicated: check it in QuickBooks.`, preview };
      }
    }
    // Printavo's invoice at the same total as our saved order, and we've never sent it anything: it stays as it is, just
    // linked, with our order's version noted. The first time the order changes here (a quantity, a fee, shipping), the
    // invoice is replaced with ours whole (Nick, Nov 12 2026: "if we change something in our system… you have to
    // completely override the invoice. But if it stays the same, it stays the same").
    const asIs = !!adopted && !!lk && !(lk.last_sent as { fingerprint?: string } | null)?.fingerprint && !lk.last_pushed_hash && qboTotal === r2(build.storedTotal) && !res.force;
    if (asIs && lk) {
      if (!this.live) return { status: "pending", reason: `Preview: Printavo's QuickBooks invoice #${n} is ${qboTotal!.toFixed(2)}, the same as ours: linked and left as it is until the order changes here.`, preview };
      await this.saveLink({ entity: "invoice", local_id: o.id, qbo_id: lk.qbo_id, source: lk.source, rec: adopted, last_sent: { fingerprint: invoiceFingerprint(adopted) }, hash: hashOf(build.body), note: "as Printavo made it" });
      return { status: "done", reason: `Printavo's QuickBooks invoice #${n} matches ours (${qboTotal!.toFixed(2)}): linked and left as it is. It's replaced with ours the first time the order changes here.`, qboId: lk.qbo_id, preview };
    }
    if (!this.live) {
      if (adopted) return { status: "pending", reason: qboTotal === build.total ? `Preview: Printavo's QuickBooks invoice #${n} is ${qboTotal!.toFixed(2)}, the same as ours: lines brought to ours, total unchanged.` : `Preview: would change Printavo's QuickBooks invoice #${n} from ${qboTotal!.toFixed(2)} to ours, ${build.total.toFixed(2)}.`, preview };
      return { status: "pending", reason: `Preview: would ${lk ? "update" : "create"} QuickBooks invoice #${n} for ${build.total.toFixed(2)}.`, preview };
    }
    if (localProblems.length || !custLink) return { status: "needs_review", reason: [...localProblems, ...(!custLink ? ["The customer isn't in QuickBooks yet."] : [])].join(" "), preview };
    // the saved order total is what the customer was shown: if today's prices give a different total, a person decides
    if (build.total !== build.storedTotal) return { status: "needs_review", reason: `#${n}'s saved total is ${build.storedTotal.toFixed(2)} but its lines work out to ${build.total.toFixed(2)} with today's prices (a price list changed since it was saved?). Not sent: open the order, check it and save it, then Retry.`, preview };

    const q = this.qbo.with({ entity: "invoice", localId: o.id, qboId: lk?.qbo_id });
    let rec: Rec & { TotalAmt?: number };
    if (!lk) {
      rec = await q.create("Invoice", build.body, this.key(row, "create"));
      await this.saveLink({ entity: "invoice", local_id: o.id, qbo_id: rec.Id, source: "created", rec, last_sent: { fingerprint: invoiceFingerprint(rec) }, hash: hashOf(build.body), pushed: true });
    } else {
      const cur = await q.read<Rec & { TotalAmt?: number; PrivateNote?: string }>("Invoice", lk.qbo_id);
      if (!cur) return { status: "needs_review", reason: `QuickBooks invoice #${lk.qbo_id} is gone (deleted in QuickBooks).`, preview };
      // Printavo's invoice we've never sent to is brought to ours whatever was done to it in QuickBooks before
      const sentBefore = !!(lk.last_sent as { fingerprint?: string } | null)?.fingerprint;
      const base = (lk.last_sent as { fingerprint?: string } | null)?.fingerprint || (lk.last_seen_qbo ? invoiceFingerprint(lk.last_seen_qbo) : "");
      const fp = invoiceFingerprint(cur);
      if (base && fp !== base && !res.force && (sentBefore || !adopted)) {
        return { status: "needs_review", reason: `QuickBooks invoice #${n} was changed in QuickBooks since we last sent it (its total there is ${r2(+(cur.TotalAmt || 0)).toFixed(2)}, ours is ${build.total.toFixed(2)}). Press "Send ours anyway" to replace it with ours, or Skip to leave QuickBooks' version.`, preview: { ...preview, qboTotal: cur.TotalAmt } };
      }
      if (lk.last_pushed_hash === hashOf(build.body) && fp === base) return { status: "done", reason: "No changes since it was last sent.", qboId: lk.qbo_id, preview };
      // a different total from Printavo's: ours replaces it whole (Nick, Nov 12 2026: "anytime you see a difference, you
      // should write what's in our system")
      rec = await q.sparseUpdate("Invoice", lk.qbo_id, cur.SyncToken, build.body);
      await this.saveLink({ entity: "invoice", local_id: o.id, qbo_id: lk.qbo_id, source: lk.source, rec, last_sent: { fingerprint: invoiceFingerprint(rec) }, hash: hashOf(build.body), pushed: true });
    }
    // checked against the SAVED order total (what the customer was shown)
    const diff = r2(+(rec.TotalAmt || 0) - build.storedTotal);
    if (Math.abs(diff) >= 0.01) return { status: "needs_review", reason: `Sent, but QuickBooks' total for #${n} is ${r2(+(rec.TotalAmt || 0)).toFixed(2)} and the order's saved total is ${build.storedTotal.toFixed(2)} (difference ${diff.toFixed(2)}). Usually the sales tax setting: check it, then Retry.`, preview, result: { qboId: rec.Id, qboTotal: rec.TotalAmt } };
    return { status: "done", reason: adopted ? `Brought Printavo's QuickBooks invoice #${n} to ours: ${qboTotal!.toFixed(2)} → ${build.total.toFixed(2)}.` : `${link ? "Updated" : "Created"} QuickBooks invoice #${n} (${build.total.toFixed(2)}).`, preview, result: { qboId: rec.Id, total: rec.TotalAmt }, qboId: rec.Id };
  }

  /**
   * One test invoice, sent on purpose by the owner (Oct 24, Nick: "the real quickbooks… just try to sync this one
   * invoice to make sure it's working ok"). An invoice (never a quote), even a test customer's: the customer is made (or
   * found) in QuickBooks, and the invoice is made numbered "TEST-<order #>" with a note to void it, so it can't be
   * mistaken for (or collide with) a real invoice. The order isn't linked to it; testVoid() voids it by its id.
   */
  async testInvoice(orderId: string): Promise<Outcome & { qboId?: string; docNumber?: string; customerQboId?: string }> {
    const o = await this.order(orderId);
    if (!o) return { status: "error", reason: "Order not found." };
    if (!this.qbo) return { status: "error", reason: "QuickBooks isn't connected." };
    if (!o.customer_id) return { status: "error", reason: "The order has no customer." };
    // like the real sync (and Printavo): a quote never goes to QuickBooks, only an invoice (Oct 24, Nick)
    if (!qboInvoiceable(o)) return { status: "error", reason: `#${o.number} is a quote or canceled. Quotes never go to QuickBooks: turn it into an invoice first, then send it.` };
    const n = +o.number, doc = `TEST-${n}`;
    const cust = await this.ourCustomer(o.customer_id);
    let custLink = await this.link("customer", o.customer_id);
    if (!custLink) {
      const co = await this.customer({ id: 0, entity: "customer", local_id: o.customer_id, op: "upsert", status: "pending", reason: "test", attempts: 0, request_key: `test-${o.customer_id}`, resolution: null, result: null }, true);
      if (co.status !== "done") return { status: "error", reason: `Couldn't add the customer to QuickBooks: ${co.reason}`, preview: co.preview || null };
      custLink = await this.link("customer", o.customer_id);
      if (!custLink) return { status: "error", reason: "The customer was made in QuickBooks but the link wasn't saved." };
    } else {
      // already there: bring its fields up to date first (Taxable, name, address…)
      const cu = await this.customer({ id: 0, entity: "customer", local_id: o.customer_id, op: "upsert", status: "pending", reason: "test", attempts: 0, request_key: `test-${o.customer_id}-u`, resolution: { force_fields: ["Taxable"] }, result: null }, true);
      if (cu.status === "error") return { status: "error", reason: `Couldn't update the customer in QuickBooks: ${cu.reason}`, preview: cu.preview || null };
    }
    const build = invoicePayload({ order: o, customer: cust, customerRef: { value: custLink.qbo_id }, settings: this.settings, qs: this.qs });
    const body = { ...build.body, DocNumber: doc, PrivateNote: `TEST from the FBS portal: void this. ${String((build.body as { PrivateNote?: string }).PrivateNote || "")}`.slice(0, 4000) };
    const preview = { action: "create", docNumber: doc, total: build.total, storedTotal: build.storedTotal, summary: build.summary, warnings: build.warnings, problems: build.problems, body };
    const localProblems = build.problems.filter((p) => !/isn't in QuickBooks yet/.test(p));
    if (localProblems.length) return { status: "needs_review", reason: localProblems.join(" "), preview };
    const q = this.qbo.with({ entity: "invoice", localId: o.id });
    const ex = await q.query<Rec & { TotalAmt?: number }>("Invoice", `WHERE DocNumber = '${esc(doc)}'`);
    // already there: update it to match the order (a changed quantity, a new tax setting), never a second copy, and never
    // a voided one (Oct 24, Nick: "I just updated the quantity to 13 on the mediums… nothing has updated" in QuickBooks)
    if (ex.length) {
      const cur = ex[0] as Rec & { TotalAmt?: number; PrivateNote?: string };
      if (/^voided/i.test(String(cur.PrivateNote || ""))) return { status: "needs_review", reason: `Test invoice ${doc} is voided in QuickBooks, so it isn't changed.`, preview, qboId: cur.Id, docNumber: doc };
      const { DocNumber: _d, ...fields } = body as Record<string, unknown>;
      void _d;
      const up = await q.with({ qboId: cur.Id }).sparseUpdate<Rec & { TotalAmt?: number }>("Invoice", cur.Id, cur.SyncToken, fields);
      await this.saveLink({ entity: "invoice", local_id: o.id, qbo_id: cur.Id, source: "test", rec: up, pushed: true });
      const d2 = r2(+(up.TotalAmt || 0) - build.total);
      return { status: Math.abs(d2) >= 0.01 ? "needs_review" : "done", reason: `Updated test invoice ${doc} (QuickBooks #${cur.Id}) to match the order: ${r2(+(up.TotalAmt || 0)).toFixed(2)}.${Math.abs(d2) >= 0.01 ? ` Ours is ${build.total.toFixed(2)}.` : ""}`, preview, qboId: cur.Id, docNumber: doc, customerQboId: custLink.qbo_id };
    }
    const rec = await q.create<Rec & { TotalAmt?: number }>("Invoice", body, `fbs-test-${hashOf([o.id, doc, Date.now()])}`);
    // linked to the order, so the order shows it's in QuickBooks and deleting it offers to void it (Oct 24, Nick)
    await this.saveLink({ entity: "invoice", local_id: o.id, qbo_id: rec.Id, source: "test", rec });
    const diff = r2(+(rec.TotalAmt || 0) - build.total);
    return {
      status: Math.abs(diff) >= 0.01 ? "needs_review" : "done",
      reason: Math.abs(diff) >= 0.01 ? `Made test invoice ${doc} (QuickBooks #${rec.Id}), but QuickBooks' total is ${r2(+(rec.TotalAmt || 0)).toFixed(2)} and ours is ${build.total.toFixed(2)} (usually the sales tax setting).` : `Made test invoice ${doc} in QuickBooks (#${rec.Id}) for ${r2(+(rec.TotalAmt || 0)).toFixed(2)}, the same as ours.`,
      preview, result: { qboId: rec.Id, total: rec.TotalAmt }, qboId: rec.Id, docNumber: doc, customerQboId: custLink.qbo_id,
    };
  }
  /** Void a test invoice made by testInvoice (only one numbered TEST-…). */
  async testVoid(qboId: string): Promise<Outcome> {
    if (!this.qbo) return { status: "error", reason: "QuickBooks isn't connected." };
    const q = this.qbo.with({ entity: "invoice", localId: "test", qboId });
    const cur = await q.read<Rec & { DocNumber?: string }>("Invoice", qboId);
    if (!cur) return { status: "error", reason: `QuickBooks invoice #${qboId} isn't there.` };
    if (!/^TEST-/.test(String(cur.DocNumber || ""))) return { status: "error", reason: `QuickBooks invoice #${qboId} isn't a test invoice (its number is ${cur.DocNumber}), so it wasn't voided.` };
    const v = await q.voidInvoice(qboId, cur.SyncToken, true);
    // its order (if linked) shows it voided, and its number stays used
    const l = await this.linkByQbo("invoice", qboId);
    if (l) await this.saveLink({ entity: "invoice", local_id: l.local_id, qbo_id: qboId, source: l.source, rec: v as Rec, note: "voided" });
    return { status: "done", reason: `Voided test invoice ${cur.DocNumber} (QuickBooks #${qboId}).` };
  }

  /**
   * Is this order in QuickBooks? (Oct 24, Nick: "on the order page… some sort of indicator that it's synced with
   * QuickBooks already"). The link says; with `deep`, QuickBooks is also asked for an invoice numbered like the order
   * (or its test copy), so one sent before links were kept is found too.
   */
  async orderState(orderId: string, number: number, deep = false): Promise<{ synced: boolean; voided: boolean; qboId?: string; docNumber?: string; source?: string; total?: number }> {
    let link = await this.link("invoice", orderId);
    if (!link && deep && this.qbo) {
      const docs = [`TEST-${number}`, String(number)];
      const found = await this.qbo.with({ entity: "invoice", localId: orderId }).query<Rec & { DocNumber?: string; TotalAmt?: number; PrivateNote?: string }>("Invoice", `WHERE DocNumber IN (${docs.map((d) => `'${esc(d)}'`).join(", ")})`);
      const test = found.find((f) => f.DocNumber === docs[0]);
      if (test) { await this.saveLink({ entity: "invoice", local_id: orderId, qbo_id: test.Id, source: "test", rec: test }); link = await this.link("invoice", orderId); }
      else if (found[0]) return { synced: true, voided: /^voided/i.test(String(found[0].PrivateNote || "")), qboId: found[0].Id, docNumber: found[0].DocNumber, source: "unlinked", total: r2(+(found[0].TotalAmt || 0)) };
    }
    if (!link) return { synced: false, voided: false };
    const rec = (link.last_seen_qbo || {}) as { DocNumber?: string; TotalAmt?: number; PrivateNote?: string };
    return { synced: true, voided: link.note === "voided" || /^voided/i.test(String(rec.PrivateNote || "")), qboId: link.qbo_id, docNumber: rec.DocNumber, source: link.source, total: r2(+(rec.TotalAmt || 0)) };
  }

  /**
   * Void an order's invoice in QuickBooks now, when the order is deleted and the person said yes (Oct 24, Nick: "this
   * order has already been synced… would you like me to void the order in QuickBooks?"). Only invoices the portal made
   * (real or test); one Printavo made is left for Printavo / QuickBooks. Voiding keeps the invoice and its number in
   * QuickBooks with $0, and the number is never used again here (qbo_doc_numbers).
   */
  async voidOrder(orderId: string, number: number): Promise<Outcome> {
    if (!this.qbo) return { status: "error", reason: "QuickBooks isn't connected." };
    const st = await this.orderState(orderId, number, true);
    if (!st.synced || !st.qboId) return { status: "skipped", reason: "This order was never in QuickBooks." };
    if (st.voided) return { status: "done", reason: `QuickBooks invoice ${st.docNumber || st.qboId} is already voided.` };
    if (st.source !== "created" && st.source !== "test") return { status: "needs_review", reason: `QuickBooks invoice ${st.docNumber || st.qboId} was made by Printavo (or by hand in QuickBooks), so it isn't voided from here. Void it in QuickBooks.` };
    const q = this.qbo.with({ entity: "invoice", localId: orderId, qboId: st.qboId });
    const cur = await q.read<Rec & { DocNumber?: string }>("Invoice", st.qboId);
    if (!cur) return { status: "done", reason: "It's no longer in QuickBooks." };
    const v = await q.voidInvoice(st.qboId, cur.SyncToken, st.source === "test");
    await this.saveLink({ entity: "invoice", local_id: orderId, qbo_id: st.qboId, source: st.source, rec: v as Rec, note: "voided" });
    if (cur.DocNumber) await this.recordDoc(String(cur.DocNumber), orderId, st.qboId, st.source, true);
    return { status: "done", reason: `Voided QuickBooks invoice ${cur.DocNumber || st.qboId}.` };
  }

  /**
   * #40000-#49999: finds Printavo's QuickBooks invoice for the order (by its number, or Printavo's), links to it, and hands
   * it back so invoice() brings it to ours. None found: rec is null and invoice() makes it like a new one (Printavo
   * stopped sending to QuickBooks on Nov 4 2026). A test invoice link is never treated as Printavo's.
   */
  private async adoptFind(o: OrderRow, link: Link | null): Promise<{ link: Link | null; rec: (Rec & { CustomerRef?: { value: string; name?: string }; TotalAmt?: number }) | null } | { stop: Outcome & { qboId?: string } }> {
    const n = +o.number;
    if (!this.qbo) return { stop: { status: "pending", reason: `Not connected: would bring QuickBooks invoice #${n} (made by Printavo) to ours.` } };
    type Inv = Rec & { DocNumber?: string; CustomerRef?: { value: string; name?: string }; TotalAmt?: number };
    const q = this.qbo.with({ entity: "invoice", localId: o.id });
    if (link && link.source !== "test") {
      if (link.source === "created") return { link, rec: null };
      const cur = await q.with({ qboId: link.qbo_id }).read<Inv>("Invoice", link.qbo_id);
      if (!cur) return { stop: { status: "needs_review", reason: `QuickBooks invoice #${link.qbo_id} (Printavo's #${n}) is gone (deleted in QuickBooks). Skip, or remove the link to make ours.` } };
      return { link, rec: cur };
    }
    const nums = [...new Set([String(n), String(o.printavo_visual_id || "").trim()].filter(Boolean))];
    const found = await q.query<Inv>("Invoice", `WHERE DocNumber IN (${nums.map((x) => `'${esc(x)}'`).join(", ")})`);
    if (!found.length) return { link: null, rec: null };
    let pick = found[0];
    if (found.length > 1) {
      const mine: Inv[] = [];
      for (const f of found) { const owner = await this.linkByQbo("customer", String(f.CustomerRef?.value || "")); if (owner?.local_id === o.customer_id) mine.push(f); }
      if (mine.length !== 1) return { stop: { status: "needs_review", reason: `QuickBooks has ${found.length} invoices numbered ${nums.map((x) => "#" + x).join(" / ")}: check which is this order's, then Retry.` } };
      pick = mine[0];
    }
    await this.saveLink({ entity: "invoice", local_id: o.id, qbo_id: pick.Id, source: "adopted_docnumber", rec: pick });
    return { link: await this.link("invoice", o.id), rec: pick };
  }

  async voidInvoice(row: QRow): Promise<Outcome> {
    const link = await this.link("invoice", row.local_id);
    if (!link) return { status: "skipped", reason: "Never in QuickBooks: nothing to void." };
    // already voided when the order was deleted (it asked first), or a test invoice: nothing more to do
    if (link.note === "voided") return { status: "done", reason: `QuickBooks invoice #${link.qbo_id} is already voided.` };
    if (link.source === "test") return { status: "skipped", reason: "A test invoice: voided from the order's Delete, never by the sync." };
    if (link.source !== "created") return { status: "needs_review", reason: `QuickBooks invoice #${link.qbo_id} was made by Printavo, so it isn't voided automatically. Void it in QuickBooks if the order is cancelled, then Skip.` };
    const preview = { action: "void", qboId: link.qbo_id };
    if (!this.qbo) return { status: "pending", reason: `Not connected: would void QuickBooks invoice #${link.qbo_id}.`, preview };
    if (!this.live) return { status: "pending", reason: `Preview: would void QuickBooks invoice #${link.qbo_id}.`, preview };
    const q = this.qbo.with({ entity: "invoice", localId: row.local_id, qboId: link.qbo_id });
    const cur = await q.read<Rec>("Invoice", link.qbo_id);
    if (!cur) return { status: "done", reason: "Already gone from QuickBooks." };
    const v = await q.voidInvoice(link.qbo_id, cur.SyncToken);
    await this.saveLink({ entity: "invoice", local_id: row.local_id, qbo_id: link.qbo_id, source: link.source, rec: v as Rec, note: "voided" });
    return { status: "done", reason: `Voided QuickBooks invoice #${link.qbo_id}.`, preview };
  }

  /* ---------- payments ---------- */

  async payment(row: QRow): Promise<Outcome> {
    const { data: pd } = await this.admin.from("payments").select("*").eq("id", row.local_id).maybeSingle();
    const p = pd as OurPayment | null;
    if (!p) return { status: "skipped", reason: "The payment was deleted." };
    // paid in the portal on an old Printavo invoice (migration 260): Printavo made that invoice in QuickBooks, so the
    // payment is applied there by hand, never made by us
    const oldInv = (p as OurPayment & { archived_order_id?: string | null }).archived_order_id;
    // a charge in the portal goes to QuickBooks as it was paid (Nov 9, Nick: "mark them in real time as they get paid"):
    // one QuickBooks payment per charge, applied to each invoice it paid, by the invoice's number, whether the invoice is
    // an old Printavo one, a 40,000 one Printavo made, or ours; one charge, one payment, so it matches the bank deposit
    const pid0 = String((p as { processor_id?: string | null }).processor_id || "");
    const charge = pid0 && !/^(credit|stax-refund|printavo|achoff):/.test(pid0) && r2(+p.amount) > 0;
    if (charge && (oldInv || !(p.order_id && (await this.link("invoice", p.order_id))))) return this.chargePayment(row, p);
    if (oldInv) {
      const { data: a } = await this.admin.from("archived_orders").select("visual_id").eq("id", oldInv).maybeSingle();
      // a credit applied to an old Printavo invoice (Nick, Dec 4 2026, Visible Dialogue #34635): its QuickBooks invoice is
      // found by its number and the credit applied there like any other
      if (pid0.startsWith("credit:")) {
        if (r2(+p.amount) < 0) return { status: "skipped", reason: `The other half of a credit moved to another invoice (${(p as { note?: string }).note || ""}); see that invoice's payment.` };
        if (await this.link("payment", p.id)) return { status: "done", reason: "Already applied in QuickBooks." };
        if (!this.qbo) return { status: "pending", reason: `Not connected: would apply ${r2(+p.amount).toFixed(2)} of the customer's credit to QuickBooks invoice #${a?.visual_id}.` };
        const found = await this.qbo.with({ entity: "invoice", localId: p.id }).query<Rec>("Invoice", `WHERE DocNumber = '${esc(String(a?.visual_id || ""))}'`, 5);
        if (!found.length) return { status: "needs_review", reason: `Old Printavo invoice #${a?.visual_id} isn't in QuickBooks, so the credit can't be applied there.` };
        return this.creditOn(row, p, +(a?.visual_id || 0), found[0].Id);
      }
      if (String((p as { processor_id?: string | null }).processor_id || "").startsWith("achoff:")) return this.achOff(row, p, String(a?.visual_id || ""));
      return { status: "needs_review", reason: `Paid in the portal on old Printavo invoice #${a?.visual_id || "?"}: record ${r2(+p.amount).toFixed(2)} on that invoice in QuickBooks, then Skip.` };
    }
    const o = await this.order(p.order_id);
    if (!o) return { status: "skipped", reason: "Its order was deleted." };
    const n = +o.number;
    // an older Printavo job made editable here is handled like a 40,000 (see invoice(): editedOld), its payments too (Nick,
    // Dec 4 2026: The Bar's ACH on #34392 and four more were skipped after their invoices were brought to ours)
    if (n < this.qs.adopt_from_number && !(o as { printavo_id?: string | null }).printavo_id) return { status: "skipped", reason: `Payment on #${n}, from Printavo's time: never touched.` };
    const cust = o.customer_id ? await this.ourCustomer(o.customer_id) : null;
    if (cust?.is_test) return { status: "skipped", reason: "Test customer: never sent." };
    if ((o as { qbo_hold?: string | null }).qbo_hold) return { status: "needs_review", reason: `Payment on #${n}: the invoice is held back from QuickBooks (${(o as { qbo_hold?: string | null }).qbo_hold}).` };
    const link = await this.link("payment", p.id);

    if (link && link.source !== "created") {
      const qa = r2(+((link.last_seen_qbo as { TotalAmt?: number } | null)?.TotalAmt || 0));
      if (qa && qa !== r2(+p.amount)) return { status: "needs_review", reason: `Our payment is now ${r2(+p.amount).toFixed(2)}, but its QuickBooks copy (#${link.qbo_id}, made by Printavo or in QuickBooks) is ${qa.toFixed(2)}. Fix it in QuickBooks, then Skip.` };
      return { status: "done", reason: `Matched to QuickBooks payment #${link.qbo_id}; not changed.` };
    }
    // credits (lib/credits.ts, Nov 3): a credit moved between invoices is two payments that cancel out (no money moved), and
    // a refund is a negative payment on the invoice it came from. Neither is made as a new QuickBooks payment (that would
    // count the money twice): each is listed here with what to do in QuickBooks.
    const pid = String((p as { processor_id?: string | null }).processor_id || "");
    if (!link && pid.startsWith("credit:")) {
      if (r2(+p.amount) < 0) return { status: "skipped", reason: `The other half of a credit moved to another invoice (${(p as { note?: string }).note || ""}); see that invoice's payment.` };
      return this.applyCredit(row, p, o);
    }
    if (!link && pid.startsWith("stax-refund:")) return this.refundCredit(row, p, o);
    // Printavo's own refunds / returns: Printavo sends them to QuickBooks itself; never made (or reviewed) here
    if (r2(+p.amount) <= 0 && !link && fromPrintavo(p)) return { status: "skipped", reason: `A ${r2(+p.amount) < 0 ? "refund / return" : "zero payment"} that came from Printavo, which sends its own to QuickBooks. Never made by us.` };
    if (r2(+p.amount) <= 0 && !link) return { status: "needs_review", reason: paymentPayload({ payment: p, orderNumber: n, invoiceId: "", customerRef: "", qs: this.qs }).problems.join(" ") };

    let inv = await this.link("invoice", o.id);
    if (!inv && this.qbo) {
      const io = await this.invoice({ ...row, entity: "invoice", local_id: o.id, op: "upsert", resolution: null });
      if (io.status === "done") inv = await this.link("invoice", o.id);
    }
    if (!inv) {
      if (fromPrintavo(p)) {
        const why = `Came from Printavo, which sends its own payments to QuickBooks: once invoice #${n} is linked it's matched to Printavo's copy, never made by us.`;
        if (!this.qbo || !this.live) return { status: "pending", reason: `${this.qbo ? "Preview" : "Not connected"}: ${why}`, preview: { action: "match only", amount: r2(+p.amount), paid_on: p.paid_on } };
        if (row.attempts >= 12) return { status: "skipped", reason: why };
        return { status: "pending", reason: `Waiting for invoice #${n} to be linked. ${why}`, retryMin: 60 };
      }
      const preview = { action: "create", body: paymentPayload({ payment: p, orderNumber: n, invoiceId: "(invoice #" + n + ")", customerRef: "(the invoice's customer)", qs: this.qs }).body };
      if (!this.qbo || !this.live) return { status: "pending", reason: `${this.qbo ? "Preview" : "Not connected"}: would apply ${r2(+p.amount).toFixed(2)} to QuickBooks invoice #${n} once it's there.`, preview };
      await this.admin.rpc("qbo_enqueue", { p_entity: "invoice", p_local_id: o.id, p_op: "upsert", p_reason: "for a payment" });
      if (row.attempts >= 12) return { status: "needs_review", reason: `Invoice #${n} isn't in QuickBooks yet, so the payment can't be applied. See the invoice's row.`, preview };
      return { status: "pending", reason: `Waiting for invoice #${n} to be in QuickBooks.`, retryMin: 15, preview };
    }

    // the invoice's own QuickBooks customer (for merged customers it can be one of the other linked ones)
    let invRec = inv.last_seen_qbo as (Rec & { CustomerRef?: { value: string }; LinkedTxn?: { TxnId: string; TxnType: string }[] }) | null;
    if (this.qbo) invRec = (await this.qbo.with({ entity: "invoice", localId: o.id, qboId: inv.qbo_id }).read<Rec & { CustomerRef?: { value: string }; LinkedTxn?: { TxnId: string; TxnType: string }[] }>("Invoice", inv.qbo_id)) || invRec;
    const customerRef = String(invRec?.CustomerRef?.value || (o.customer_id ? (await this.link("customer", o.customer_id))?.qbo_id : "") || "");
    const build = paymentPayload({ payment: p, orderNumber: n, invoiceId: inv.qbo_id, customerRef, qs: this.qs });

    if (link) {
      // ours, already sent: update it if it changed here
      const h = hashOf(build.body);
      if (h === link.last_pushed_hash) return { status: "done", reason: "No changes since it was last sent." };
      const preview = { action: "update", qboId: link.qbo_id, body: build.body };
      if (build.problems.length) return { status: "needs_review", reason: build.problems.join(" "), preview };
      if (!this.qbo) return { status: "pending", reason: `Not connected: would update QuickBooks payment #${link.qbo_id}.`, preview };
      if (!this.live) return { status: "pending", reason: `Preview: would update QuickBooks payment #${link.qbo_id}.`, preview };
      const q = this.qbo.with({ entity: "payment", localId: p.id, qboId: link.qbo_id });
      const cur = await q.read<Rec>("Payment", link.qbo_id);
      if (!cur) return { status: "needs_review", reason: `QuickBooks payment #${link.qbo_id} is gone (deleted in QuickBooks).`, preview };
      const upd = await q.sparseUpdate<Rec>("Payment", link.qbo_id, cur.SyncToken, build.body);
      await this.saveLink({ entity: "payment", local_id: p.id, qbo_id: link.qbo_id, source: link.source, rec: upd, hash: h, pushed: true });
      return { status: "done", reason: `Updated QuickBooks payment #${link.qbo_id}.`, preview };
    }

    // already in QuickBooks? (Printavo sent it, or someone entered it there): same amount within 3 days, on this invoice
    if (this.qbo && invRec) {
      const ids = (invRec.LinkedTxn || []).filter((t) => t.TxnType === "Payment").map((t) => t.TxnId).slice(0, 25);
      if (ids.length) {
        const q = this.qbo.with({ entity: "payment", localId: p.id });
        const cands = await q.query<Rec & { TotalAmt?: number; TxnDate?: string }>("Payment", `WHERE Id IN (${ids.map((x) => `'${esc(x)}'`).join(", ")})`);
        const { data: taken } = await this.admin.from("qbo_links").select("qbo_id").eq("realm_id", this.realm).eq("entity", "payment").in("qbo_id", ids);
        const m = matchPayment(p, cands, new Set((taken || []).map((t) => String(t.qbo_id))));
        if (m) {
          await this.saveLink({ entity: "payment", local_id: p.id, qbo_id: m.Id, source: "matched_payment", rec: m as Rec });
          return { status: "done", reason: `Already in QuickBooks: matched to payment #${m.Id} (${r2(+(m.TotalAmt || 0)).toFixed(2)} on ${m.TxnDate}).` };
        }
      }
    }
    if (fromPrintavo(p)) return { status: "skipped", reason: `Came from Printavo, which sends its own payments to QuickBooks${this.qbo ? `; no matching payment found on QuickBooks invoice #${n}` : ""}. Never made by us.` };

    const preview = { action: "create", invoiceQboId: inv.qbo_id, body: build.body };
    if (build.problems.length) return { status: "needs_review", reason: build.problems.join(" "), preview };
    if (!customerRef) return { status: "needs_review", reason: "Couldn't tell which QuickBooks customer the invoice is under.", preview };
    if (!this.qbo) return { status: "pending", reason: `Not connected: would apply ${build.amount.toFixed(2)} to QuickBooks invoice #${n}.`, preview };
    if (!this.live) return { status: "pending", reason: `Preview: would apply ${build.amount.toFixed(2)} to QuickBooks invoice #${n}.`, preview };
    const made = await this.qbo.with({ entity: "payment", localId: p.id }).create<Rec>("Payment", build.body, this.key(row, "create"));
    await this.saveLink({ entity: "payment", local_id: p.id, qbo_id: made.Id, source: "created", rec: made, hash: hashOf(build.body), pushed: true });
    return { status: "done", reason: `Applied ${build.amount.toFixed(2)} to QuickBooks invoice #${n} (payment #${made.Id}).`, preview, result: { qboId: made.Id } };
  }

  /**
   * A credit applied in the portal goes to QuickBooks too (Nick, Dec 4 2026: "you aren't syncing the credits… i already
   * applied those credits within the portal"). In the portal it's two rows that cancel out (lib/credits.ts): −X on the
   * invoice it came from, +X on the one it pays. In QuickBooks the money is the overpayment left unapplied on the
   * customer's payment(s): that unapplied amount is applied to this invoice, preferring the payment that paid the invoice
   * the credit came from, then the customer's oldest. No money moves and no new payment is made.
   */
  /**
   * A credit refunded to the card or bank it was paid with (lib/credits.ts, a Stax refund: a negative row on the invoice it
   * came from) goes to QuickBooks too (Nick, Dec 4 2026: "yes", after credits were made to sync). The money was the
   * customer's overpayment, left unapplied on their QuickBooks payment; Stax takes the refund out of its next deposit. So:
   * a journal entry charges it back to the customer (Accounts Receivable) out of Undeposited Funds (the next Stax deposit
   * is that much smaller), and the customer's unapplied payment is applied to it. Nothing is left open on either side.
   */
  async refundCredit(row: QRow, p: OurPayment, o: OrderRow): Promise<Outcome> {
    const n = +o.number, amt = r2(-(+p.amount));
    const pid = String((p as { processor_id?: string | null }).processor_id || "");
    if (!(amt > 0)) return { status: "skipped", reason: "Not a refund." };
    const preview = { action: "refund credit", amount: amt };
    if (!this.qbo) return { status: "pending", reason: `Not connected: would record the ${amt.toFixed(2)} refund on #${n} in QuickBooks.`, preview };
    if (!this.live) return { status: "pending", reason: `Preview: would record the ${amt.toFixed(2)} refund on #${n} in QuickBooks.`, preview };
    const inv = await this.link("invoice", o.id);
    const custLink = o.customer_id ? await this.link("customer", o.customer_id) : null;
    let cust = custLink?.qbo_id || "";
    if (inv) { const r = await this.qbo.with({ entity: "invoice", localId: o.id, qboId: inv.qbo_id }).read<Rec & { CustomerRef?: { value: string } }>("Invoice", inv.qbo_id); cust = String(r?.CustomerRef?.value || cust); }
    if (!cust) return { status: "needs_review", reason: `The refund on #${n}: this customer isn't linked to QuickBooks yet. Link them under Customer matching, then Retry.`, preview };
    const q = this.qbo.with({ entity: "payment", localId: p.id });
    const accts = await q.query<Rec & { AccountType?: string; AccountSubType?: string; Active?: boolean }>("Account", "WHERE AccountType IN ('Accounts Receivable', 'Other Current Asset')");
    const ar = accts.find((a) => a.AccountType === "Accounts Receivable" && a.Active !== false);
    const uf = accts.find((a) => a.AccountSubType === "UndepositedFunds" && a.Active !== false);
    if (!ar || !uf) return { status: "needs_review", reason: "QuickBooks has no Accounts Receivable or Undeposited Funds account to record the refund with.", preview };
    const desc = `Refund of the credit on #${n} to the card or bank it was paid with (Stax refund ${pid.slice(12, 20)}), from the FBS portal`;
    const je = await q.create<Rec>("JournalEntry", {
      ...((p as { paid_on?: string }).paid_on ? { TxnDate: (p as { paid_on?: string }).paid_on } : {}), PrivateNote: desc,
      Line: [
        { Amount: amt, DetailType: "JournalEntryLineDetail", Description: desc, JournalEntryLineDetail: { PostingType: "Debit", AccountRef: { value: ar.Id }, Entity: { Type: "Customer", EntityRef: { value: cust } } } },
        { Amount: amt, DetailType: "JournalEntryLineDetail", Description: desc, JournalEntryLineDetail: { PostingType: "Credit", AccountRef: { value: uf.Id } } },
      ],
    }, this.key(row, "refund"));
    await this.saveLink({ entity: "payment", local_id: p.id, qbo_id: `refund:${je.Id}`, source: "refund_recorded", note: `journal entry #${je.Id}` });
    const { need, used } = await this.applyUnapplied(q, cust, inv?.qbo_id || null, amt, { TxnId: je.Id, TxnType: "JournalEntry" });
    if (need >= 0.005) return { status: "needs_review", reason: `Recorded the ${amt.toFixed(2)} refund on #${n} (journal entry #${je.Id}); ${need.toFixed(2)} of it had no unapplied payment to come from. Apply their credit to that journal entry in Receive Payment, then Skip.`, preview };
    return { status: "done", reason: `Recorded the ${amt.toFixed(2)} refund on #${n}: journal entry #${je.Id} out of Undeposited Funds (so the next Stax deposit matches), paid by their unapplied payment (${used.join(", ")}).`, preview };
  }

  /** apply up to `amount` of the customer's unapplied QuickBooks payments to one invoice or journal entry: the payment that
   *  paid `prefer` (an invoice's QuickBooks id) first, then the oldest */
  private async applyUnapplied(q: Qbo, cust: string, prefer: string | null, amount: number, target: { TxnId: string; TxnType: string }) {
    type Pay = Rec & { TotalAmt?: number; UnappliedAmt?: number; TxnDate?: string; CustomerRef?: { value: string }; Line?: { Amount?: number; LinkedTxn?: { TxnId: string; TxnType: string }[] }[] };
    const first = (x: Pay) => (prefer && (x.Line || []).some((l) => (l.LinkedTxn || []).some((t) => t.TxnId === prefer)) ? 0 : 1);
    const pays = (await q.query<Pay>("Payment", `WHERE CustomerRef = '${esc(cust)}'`, 500))
      .filter((x) => r2(+(x.UnappliedAmt || 0)) > 0.004)
      .sort((a, b) => first(a) - first(b) || String(a.TxnDate || "").localeCompare(String(b.TxnDate || "")));
    let need = r2(amount);
    const used: string[] = [];
    for (const pay of pays) {
      if (need < 0.005) break;
      const take = Math.min(need, r2(+(pay.UnappliedAmt || 0)));
      await q.with({ qboId: pay.Id }).sparseUpdate("Payment", pay.Id, String(pay.SyncToken), { Line: [...(pay.Line || []), { Amount: take, LinkedTxn: [target] }], TotalAmt: pay.TotalAmt, CustomerRef: pay.CustomerRef });
      used.push(`#${pay.Id} ${take.toFixed(2)}`);
      need = r2(need - take);
    }
    return { need, used };
  }

  async applyCredit(row: QRow, p: OurPayment, o: OrderRow): Promise<Outcome> {
    const n = +o.number, amt = r2(+p.amount);
    const pid = String((p as { processor_id?: string | null }).processor_id || "");
    let inv = await this.link("invoice", o.id);
    if (!inv) {
      await this.admin.rpc("qbo_enqueue", { p_entity: "invoice", p_local_id: o.id, p_op: "upsert", p_reason: "for a credit" });
      if (row.attempts >= 12) return { status: "needs_review", reason: `Invoice #${n} isn't in QuickBooks yet, so the credit can't be applied. See the invoice's row.` };
      return { status: "pending", reason: `Waiting for invoice #${n} to be in QuickBooks.`, retryMin: 15 };
    }
    return this.creditOn(row, p, n, inv.qbo_id);
  }

  /** the credit applied to one QuickBooks invoice (ours, or an old Printavo one found by its number) */
  private async creditOn(row: QRow, p: OurPayment, n: number, invQboId: string): Promise<Outcome> {
    const amt = r2(+p.amount);
    const pid = String((p as { processor_id?: string | null }).processor_id || "");
    void row;
    const inv = { qbo_id: invQboId };
    const preview = { action: "apply credit", invoiceQboId: inv.qbo_id, amount: amt };
    if (!this.qbo) return { status: "pending", reason: `Not connected: would apply ${amt.toFixed(2)} of the customer's credit to QuickBooks invoice #${n}.`, preview };
    if (!this.live) return { status: "pending", reason: `Preview: would apply ${amt.toFixed(2)} of the customer's credit to QuickBooks invoice #${n}.`, preview };
    const q = this.qbo.with({ entity: "payment", localId: p.id });
    const invRec = await this.qbo.with({ entity: "invoice", localId: p.id, qboId: inv.qbo_id }).read<Rec & { Balance?: number; CustomerRef?: { value: string } }>("Invoice", inv.qbo_id);
    if (!invRec) return { status: "needs_review", reason: `QuickBooks invoice #${n} is gone.`, preview };
    // already paid there (applied by hand): nothing to do
    if (r2(+(invRec.Balance || 0)) < 0.005) {
      await this.saveLink({ entity: "payment", local_id: p.id, qbo_id: `credit:${inv.qbo_id}:${p.id.slice(0, 8)}`, source: "credit_applied", note: "invoice already paid in QuickBooks" });
      return { status: "done", reason: `Invoice #${n} is already paid in QuickBooks; the credit needed nothing more.` };
    }
    // the invoice the credit came from (its other half), so its own payment's leftover is used first
    const { data: sib } = await this.admin.from("payments").select("order_id").eq("processor_id", pid).lt("amount", 0).limit(1);
    const fromId = (sib || [])[0]?.order_id as string | undefined;
    const fromLink = fromId ? await this.link("invoice", fromId) : null;
    const { need, used } = await this.applyUnapplied(q, String(invRec.CustomerRef?.value || ""), fromLink?.qbo_id || null, Math.min(amt, r2(+(invRec.Balance || 0))), { TxnId: inv.qbo_id, TxnType: "Invoice" });
    if (!used.length) return { status: "needs_review", reason: `${(p as { note?: string }).note || "A credit"} on #${n}: QuickBooks has no unapplied payment for this customer to apply it from. Check the overpayment is in QuickBooks, then Retry.`, preview };
    await this.saveLink({ entity: "payment", local_id: p.id, qbo_id: `credit:${inv.qbo_id}:${p.id.slice(0, 8)}`, source: "credit_applied", note: used.join(", ") });
    if (need >= 0.005) return { status: "needs_review", reason: `Applied ${r2(amt - need).toFixed(2)} of the credit to QuickBooks invoice #${n} (${used.join(", ")}); ${need.toFixed(2)} more had no unapplied payment to come from.`, preview };
    return { status: "done", reason: `Applied the ${amt.toFixed(2)} credit to QuickBooks invoice #${n} from the customer's unapplied payment (${used.join(", ")}).`, preview };
  }

  /**
   * A card surcharge taken off an old Printavo invoice because it was paid by ACH (app/portal/pay-actions.ts, `achoff:`):
   * QuickBooks gets a credit memo for it (the Card surcharge item) and a $0 payment that applies the memo to the invoice,
   * so the invoice closes there as it did here (Nick, Dec 23 2026: Oak Highlands $15.36, Nine18 $4.38 and States Made's
   * $267.05 stayed open in QuickBooks, each waiting for someone to take it off by hand). One already paid there needs
   * nothing; one with less left open than the surcharge is credited only what's open.
   */
  private async achOff(row: QRow, p: OurPayment, doc: string): Promise<Outcome> {
    const amt = r2(+p.amount);
    if (await this.link("payment", p.id)) return { status: "done", reason: "Already taken off in QuickBooks." };
    if (!doc) return { status: "needs_review", reason: "A card surcharge taken off an old invoice whose number we don't have." };
    if (!this.qbo) return { status: "pending", reason: `Not connected: would credit the ${amt.toFixed(2)} card surcharge on QuickBooks invoice #${doc}.` };
    const q = this.qbo.with({ entity: "payment", localId: p.id });
    type Inv = Rec & { DocNumber?: string; Balance?: number; CustomerRef?: { value: string } };
    const found = await q.query<Inv>("Invoice", `WHERE DocNumber = '${esc(doc)}'`, 5);
    if (found.length !== 1) return { status: "needs_review", reason: found.length ? `QuickBooks has more than one invoice #${doc}: take the ${amt.toFixed(2)} surcharge off there by hand, then Skip.` : `Invoice #${doc} isn't in QuickBooks, so its ${amt.toFixed(2)} surcharge can't be taken off there.` };
    const inv = found[0], open = r2(+(inv.Balance || 0)), take = Math.min(amt, open);
    if (take < 0.005) {
      await this.saveLink({ entity: "payment", local_id: p.id, qbo_id: `achoff:${inv.Id}:${p.id.slice(0, 8)}`, source: "matched_payment", note: "invoice already paid in QuickBooks" });
      return { status: "done", reason: `#${doc} is already paid in QuickBooks; the surcharge needed nothing more.` };
    }
    const item = itemFor("surcharge", this.qs) || itemFor("fee", this.qs);
    if (!item) return { status: "needs_review", reason: "No QuickBooks item is set for the card surcharge (Settings → QuickBooks → Items)." };
    const memoBody = { CustomerRef: { value: String(inv.CustomerRef?.value || "") }, TxnDate: p.paid_on || undefined,
      PrivateNote: `Card surcharge on #${doc} taken off: paid by ACH in the FBS portal`,
      Line: [{ DetailType: "SalesItemLineDetail", Amount: take, Description: `Card surcharge on #${doc} taken off (paid by ACH)`, SalesItemLineDetail: { ItemRef: { value: item }, Qty: 1, UnitPrice: take } }] };
    const payBody = { CustomerRef: memoBody.CustomerRef, TotalAmt: 0, TxnDate: p.paid_on || undefined, PrivateNote: `Applies the ACH surcharge credit to #${doc}`,
      Line: [{ Amount: take, LinkedTxn: [{ TxnId: inv.Id, TxnType: "Invoice" }] }] as { Amount: number; LinkedTxn: { TxnId: string; TxnType: string }[] }[] };
    if (!this.live) return { status: "pending", reason: `Preview: would credit ${take.toFixed(2)} on #${doc} and apply it.`, preview: { action: "credit memo + apply", memoBody, payBody } };
    const memo = await q.create<Rec>("CreditMemo", memoBody, this.key(row, "achoff-memo"));
    payBody.Line.push({ Amount: take, LinkedTxn: [{ TxnId: memo.Id, TxnType: "CreditMemo" }] });
    const pay = await q.create<Rec>("Payment", payBody, this.key(row, "achoff-apply"));
    await this.saveLink({ entity: "payment", local_id: p.id, qbo_id: pay.Id, source: "created", rec: pay, note: `credit memo #${memo.Id}` });
    return { status: "done", reason: `Took the ${take.toFixed(2)} card surcharge off QuickBooks invoice #${doc} (credit memo #${memo.Id}, applied by payment #${pay.Id}).`, result: { qboId: pay.Id } };
  }

  /** one portal charge (all the payments with its processor id) as one QuickBooks payment, on the invoices it paid */
  async chargePayment(row: QRow, p: OurPayment): Promise<Outcome> {
    const pid = String((p as { processor_id?: string | null }).processor_id || "");
    const { data: sib } = await this.admin.from("payments").select("id, order_id, archived_order_id, amount, method, paid_on, note").eq("processor_id", pid).gt("amount", 0).order("id");
    // only the parts that go as this one QuickBooks payment: an invoice of ours already in QuickBooks gets its own payment
    // (payment() above), so it is never this charge's lead (Dec 18 2026, Amanda: Nine18's ACH on Dec 16 paid 7 new
    // invoices and 18 old Printavo ones; the lead was a new invoice's payment, sent on its own, and the 18 old parts saw it
    // sent and called themselves done, so QuickBooks never got them)
    const all0 = (sib || []) as { id: string; order_id: string | null; archived_order_id: string | null; amount: number; method: string | null; paid_on: string | null }[];
    const all: typeof all0 = [];
    for (const x of all0) if (x.archived_order_id || !(x.order_id && (await this.link("invoice", x.order_id)))) all.push(x);
    const lead = all[0]?.id === p.id;
    if (!lead) {
      if (await this.link("payment_also", p.id) || await this.link("payment", all[0]?.id || "")) return { status: "done", reason: "Sent with the rest of its charge, as one QuickBooks payment." };
      return { status: "pending", reason: "Goes with the rest of its charge, as one QuickBooks payment.", retryMin: 10 };
    }
    // each payment's invoice number
    const parts: { id: string; amount: number; doc: string }[] = [];
    const held = new Map<string, string>();
    for (const x of all) {
      // a part already sent on its own (its own QuickBooks payment) is never sent again with the rest
      if (x.id !== p.id && await this.link("payment", x.id)) continue;
      if (x.archived_order_id) {
        const { data: a } = await this.admin.from("archived_orders").select("visual_id").eq("id", x.archived_order_id).maybeSingle();
        if (a?.visual_id) parts.push({ id: x.id, amount: r2(+x.amount), doc: String(a.visual_id) });
      } else if (x.order_id) {
        const o = await this.order(x.order_id);
        const cust = o?.customer_id ? await this.ourCustomer(o.customer_id) : null;
        const doc = String((o as { printavo_visual_id?: string | null } | null)?.printavo_visual_id || o?.number || "");
        if (o && (o as { qbo_hold?: string | null }).qbo_hold) held.set(doc, `#${o.number}, held back from QuickBooks (${(o as { qbo_hold?: string | null }).qbo_hold})`);
        if (o && !cust?.is_test) parts.push({ id: x.id, amount: r2(+x.amount), doc });
      }
    }
    if (!parts.length) return { status: "skipped", reason: "Test customer or no invoice: never sent." };
    if (!this.qbo) return { status: "pending", reason: `Not connected: would apply ${parts.reduce((t, x) => t + x.amount, 0).toFixed(2)} to QuickBooks invoices ${parts.map((x) => "#" + x.doc).join(", ")}.` };
    const docs = [...new Set(parts.map((x) => x.doc))];
    type Inv = Rec & { DocNumber?: string; Balance?: number; CustomerRef?: { value: string }; PrivateNote?: string };
    const q = this.qbo.with({ entity: "payment", localId: p.id });
    const invs: Inv[] = [];
    for (let i = 0; i < docs.length; i += 30) invs.push(...await q.query<Inv>("Invoice", `WHERE DocNumber IN (${docs.slice(i, i + 30).map((d) => `'${esc(d)}'`).join(", ")})`));
    const byDoc = new Map<string, Inv[]>();
    for (const v of invs) { const k = String(v.DocNumber || ""); byDoc.set(k, [...(byDoc.get(k) || []), v]); }
    const missing = docs.filter((d) => !byDoc.get(d)?.length), twice = docs.filter((d) => (byDoc.get(d) || []).length > 1);
    if (missing.length) return { status: row.attempts >= 12 ? "needs_review" : "pending", reason: `Invoice ${missing.map((d) => "#" + d).join(", ")} isn't in QuickBooks yet.`, retryMin: 60 };
    if (twice.length) return { status: "needs_review", reason: `QuickBooks has more than one invoice numbered ${twice.map((d) => "#" + d).join(", ")}: apply the payment there by hand, then Skip.` };
    // already paid there (entered by hand, or by Printavo): left as it is
    // paid here past what's open there (Nov 12, Cedar's $18,172 charge waited a day on #28786: $176.25 paid, $175.25 open):
    // the open amount is applied and the rest stays on the payment as the customer's credit, so the money is all there
    const lines: { inv: Inv; amount: number }[] = [], paid: string[] = [], over: string[] = [];
    let extra = 0;
    // one charge across several invoices waits whole while a held-back invoice in it is still open there (never half
    // posted); one already paid in QuickBooks doesn't hold the rest up
    const heldOpen = [...held].filter(([d]) => r2(+(byDoc.get(d)![0].Balance || 0)) > 0.004);
    if (heldOpen.length) return { status: "needs_review", reason: `Part of this charge is on ${heldOpen.map(([, why]) => why).join("; ")}.` };
    for (const x of parts) {
      const inv = byDoc.get(x.doc)![0], bal = r2(+(inv.Balance || 0));
      if (bal <= 0.004) { paid.push(x.doc); continue; }
      if (bal + 0.004 < x.amount) { lines.push({ inv, amount: bal }); extra = r2(extra + x.amount - bal); over.push(`#${x.doc} ${r2(x.amount - bal).toFixed(2)}`); continue; }
      lines.push({ inv, amount: x.amount });
    }
    if (!lines.length) {
      await this.saveLink({ entity: "payment", local_id: p.id, qbo_id: `paid:${pid}`.slice(0, 60), source: "matched_payment", note: "Already paid in QuickBooks" });
      return { status: "done", reason: `Already paid in QuickBooks (${paid.map((d) => "#" + d).join(", ")}); nothing sent.` };
    }
    const custs = [...new Set(lines.map((l) => String(l.inv.CustomerRef?.value || "")))];
    if (custs.length > 1 || !custs[0]) return { status: "needs_review", reason: `This charge paid invoices under ${custs.length} QuickBooks customers: apply it there by hand, then Skip.` };
    const total = r2(lines.reduce((t, l) => t + l.amount, 0) + extra);
    const m = String(p.method || "").toLowerCase();
    const map = (this.qs as { payment_method_map?: Record<string, string> }).payment_method_map || {};
    const methodId = m.startsWith("ach") ? map["ACH"] : /card/.test(m) ? map["Credit card"] || map["Card"] : m.startsWith("check") ? map["Check"] : m.startsWith("cash") ? map["Cash"] : "";
    const body: Record<string, unknown> = {
      CustomerRef: { value: custs[0] }, TotalAmt: total, TxnDate: p.paid_on || undefined,
      ...(methodId ? { PaymentMethodRef: { value: methodId } } : {}),
      ...((this.qs as { deposit_account_id?: string }).deposit_account_id ? { DepositToAccountRef: { value: (this.qs as { deposit_account_id?: string }).deposit_account_id } } : {}),
      PrivateNote: ((pid.startsWith("rec:") ? `Recorded in the FBS portal (${p.method || "payment"}${(p as { note?: string | null }).note ? `, ${String((p as { note?: string | null }).note).split(" · ")[0]}` : ""}): ${lines.map((l) => "#" + l.inv.DocNumber).join(", ")}` : `Paid in the FBS portal (${p.method || "payment"}${pid ? `, ${pid.slice(0, 8)}` : ""}): ${lines.map((l) => "#" + l.inv.DocNumber).join(", ")}`) + (over.length ? `. Paid past the open balance, left as credit: ${over.join(", ")}` : "")).slice(0, 4000),
      Line: lines.map((l) => ({ Amount: l.amount, LinkedTxn: [{ TxnId: l.inv.Id, TxnType: "Invoice" }] })),
    };
    const preview = { action: "create", body };
    if (!this.live) return { status: "pending", reason: `Preview: would apply ${total.toFixed(2)} to ${lines.map((l) => "#" + l.inv.DocNumber).join(", ")}.`, preview };
    const made = await q.create<Rec>("Payment", body, this.key(row, "create"));
    await this.saveLink({ entity: "payment", local_id: p.id, qbo_id: made.Id, source: "created", rec: made, hash: hashOf(body), pushed: true });
    for (const x of all.slice(1)) await this.saveLink({ entity: "payment_also", local_id: x.id, qbo_id: `${made.Id}:${x.id}`.slice(0, 80), source: "created", note: `Part of QuickBooks payment #${made.Id}` });
    return { status: "done", reason: `Applied ${total.toFixed(2)} to QuickBooks invoices ${lines.map((l) => "#" + l.inv.DocNumber).join(", ")} (payment #${made.Id})${extra ? `; ${extra.toFixed(2)} left as credit (${over.join(", ")})` : ""}${paid.length ? `; ${paid.map((d) => "#" + d).join(", ")} were already paid there` : ""}.`, preview, result: { qboId: made.Id } };
  }

  async deletePayment(row: QRow): Promise<Outcome> {
    const link = await this.link("payment", row.local_id);
    if (!link) return { status: "skipped", reason: "Never in QuickBooks: nothing to delete." };
    if (link.source !== "created") return { status: "needs_review", reason: `Deleted here, but QuickBooks payment #${link.qbo_id} was made by Printavo (or in QuickBooks), so it isn't deleted automatically. Delete it there if it should go, then Skip.` };
    const preview = { action: "delete", qboId: link.qbo_id };
    if (QBO_NO_DELETES) return { status: "needs_review", reason: `The payment was deleted here, but deleting in QuickBooks is turned off for now. Delete QuickBooks payment #${link.qbo_id} by hand if it should go, then Skip.`, preview };
    if (!this.qbo) return { status: "pending", reason: `Not connected: would delete QuickBooks payment #${link.qbo_id}.`, preview };
    if (!this.live) return { status: "pending", reason: `Preview: would delete QuickBooks payment #${link.qbo_id}.`, preview };
    const q = this.qbo.with({ entity: "payment", localId: row.local_id, qboId: link.qbo_id });
    const cur = await q.read<Rec>("Payment", link.qbo_id);
    if (cur) await q.deleteEntity("Payment", link.qbo_id, cur.SyncToken);
    await this.saveLink({ entity: "payment", local_id: row.local_id, qbo_id: link.qbo_id, source: link.source, note: "deleted in QuickBooks" });
    return { status: "done", reason: `Deleted QuickBooks payment #${link.qbo_id}.`, preview };
  }
}

/** A QuickBooks refusal in plain words (duplicate name, stale object…), for needs_review. */
export function explainQboError(e: QboError): string {
  if (e.code === "6240") return `QuickBooks says the name is already used by another customer, vendor or employee: ${e.detail || e.message}. Rename ours (or link to that one).`;
  if (e.code === "6000" && /business validation/i.test(e.message)) return `QuickBooks refused it: ${e.detail || e.message}`;
  return `QuickBooks refused it: ${e.message}`;
}

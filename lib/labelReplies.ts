import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { acct } from "@/lib/portalInbox";
import { all, attr, call, ewsAttachment, esc, one, unesc } from "@/lib/mail/ews";
import { readLabelPages } from "@/lib/labelRead";
import { trackingInName } from "@/lib/shipping";
import type { SuppliedLabel, ThirdParty } from "@/lib/thirdParty";

/**
 * Labels a customer sends back (Nick, Dec 1 2026: "he'll reply to portal at FBS print, and then it'll automatically upload
 * the labels to the job"): portal@'s inbox, the last 3 days, for an email naming a job "[FBS #50048]" (Request labels'
 * subject; any "FBS #50048" works) with a PDF or picture attached, on an order shipping on customer supplied labels.
 * Each attachment is uploaded to the job (each page of a PDF a box, tracking read off it), added to the order's labels,
 * and logged. Every 10 minutes, every 2 from 4 to 6 PM (app/api/cron/label-replies). Nothing is moved or answered.
 */
const KEY = "label_replies";
type State = { seen?: string[]; last_run?: string; log?: { at: string; order: number; files: number; from: string }[] };

export async function checkLabelReplies(admin: SupabaseClient) {
  const a = await acct(admin);
  if (!a) return { skipped: "The portal's mailbox isn't connected." };
  const { data: sr } = await admin.from("app_keys").select("value").eq("name", KEY).maybeSingle();
  const st = (sr?.value as State | null) || {}, seen = new Set(st.seen || []), log = [...(st.log || [])];
  const since = new Date(Date.now() - 3 * 864e5).toISOString().replace(/\.\d+Z$/, "Z");
  const out = { looked: 0, added: 0, errors: [] as string[] };
  const x = await call(a, `<m:FindItem Traversal="Shallow"><m:ItemShape><t:BaseShape>IdOnly</t:BaseShape><t:AdditionalProperties><t:FieldURI FieldURI="item:Subject"/><t:FieldURI FieldURI="message:From"/><t:FieldURI FieldURI="message:InternetMessageId"/><t:FieldURI FieldURI="item:HasAttachments"/></t:AdditionalProperties></m:ItemShape><m:IndexedPageItemView MaxEntriesReturned="200" Offset="0" BasePoint="Beginning"/><m:Restriction><t:IsGreaterThan><t:FieldURI FieldURI="item:DateTimeReceived"/><t:FieldURIOrConstant><t:Constant Value="${since}"/></t:FieldURIOrConstant></t:IsGreaterThan></m:Restriction><m:SortOrder><t:FieldOrder Order="Ascending"><t:FieldURI FieldURI="item:DateTimeReceived"/></t:FieldOrder></m:SortOrder><m:ParentFolderIds><t:DistinguishedFolderId Id="inbox"/></m:ParentFolderIds></m:FindItem>`);
  const items = all(x, "Message").map((m) => ({ id: attr(all(m.inner, "ItemId")[0]?.attrs || "", "Id"), subject: unesc(one(m.inner, "Subject")), from: unesc(one(one(m.inner, "From"), "EmailAddress")).toLowerCase(), mid: unesc(one(m.inner, "InternetMessageId")), att: one(m.inner, "HasAttachments") === "true" }));
  for (const it of items) {
    const key = it.mid || it.id, num = +(it.subject.match(/FBS\s*#\s*(\d{4,6})/i)?.[1] || 0);
    if (!it.id || !it.att || !num || seen.has(key)) continue;
    out.looked++;
    try {
      const { data: o } = await admin.from("orders").select("id, number, third_party, delivery_method").eq("number", num).is("discarded_at", null).maybeSingle();
      const tp = (o?.third_party as ThirdParty | null) || null;
      if (!o || !tp?.supplied) { seen.add(key); continue; }
      const g = await call(a, `<m:GetItem><m:ItemShape><t:BaseShape>IdOnly</t:BaseShape><t:AdditionalProperties><t:FieldURI FieldURI="item:Attachments"/></t:AdditionalProperties></m:ItemShape><m:ItemIds><t:ItemId Id="${esc(it.id)}"/></m:ItemIds></m:GetItem>`);
      const add: SuppliedLabel[] = [];
      for (const f of all(g, "FileAttachment")) {
        const name = unesc(one(f.inner, "Name"));
        if (!/\.(pdf|png|jpe?g|gif|webp)$/i.test(name) || /^image0\d*\.|logo|signature/i.test(name)) continue;
        const file = await ewsAttachment(a, attr(all(f.inner, "AttachmentId")[0]?.attrs || "", "Id")).catch(() => null);
        if (!file || file.content.length > 15 * 1024 * 1024 || (/^image\//.test(file.type) && file.content.length < 15000)) continue; // a small picture is a signature logo
        const path = `shipping/${o.id}/${Date.now()}-${name.replace(/[^\w.-]+/g, "_")}`;
        const up = await admin.storage.from("proofs").upload(path, file.content, { upsert: true, contentType: file.type || "application/octet-stream" });
        if (up.error) { out.errors.push(`#${num} ${name}: ${up.error.message}`); continue; }
        const pages = await readLabelPages(new Uint8Array(file.content), name, file.type, admin);
        pages.forEach((p, i) => add.push({ path, name, ...(pages.length > 1 ? { page: i + 1 } : {}), ...(p.tracking || trackingInName(name) ? { tracking: p.tracking || trackingInName(name) } : {}), ...(p.carrier ? { carrier: p.carrier } : {}) }));
      }
      seen.add(key);
      if (!add.length) continue;
      const { data: cur } = await admin.from("orders").select("third_party").eq("id", o.id).maybeSingle();
      const t2 = ((cur?.third_party as ThirdParty | null) || tp) as ThirdParty;
      await admin.from("orders").update({ third_party: { ...t2, labels: [...(t2.labels || []), ...add], labels_at: new Date().toISOString() } }).eq("id", o.id);
      await admin.from("order_events").insert({ order_id: o.id, kind: "note", detail: `Shipping labels came in from ${it.from}: ${add.length} label${add.length === 1 ? "" : "s"} put on the job, ready to print on Outbound`, actor: "Portal inbox" });
      out.added += add.length;
      log.unshift({ at: new Date().toISOString(), order: num, files: add.length, from: it.from });
    } catch (e) { out.errors.push(`#${num}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  await admin.from("app_keys").upsert({ name: KEY, value: { seen: [...seen].slice(-800), last_run: new Date().toISOString(), log: log.slice(0, 50) } }, { onConflict: "name" });
  return out;
}

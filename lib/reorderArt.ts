"use client";
import { createClient } from "@/lib/supabase/client";
import { uploadDesign } from "@/lib/designs";
import { pullOffMockup } from "@/lib/mockupPull";
import { artFromArtPdf, artShape, filmFor, measureFilm, type ArtPiece, type FilmPiece } from "@/lib/printavoArt";
import type { EODraft } from "@/lib/emailOrderShared";
import { bodyOf, REF_BODY } from "@/lib/garmentBody";
import { newImprint } from "@/lib/pricing";

/**
 * A reorder of an old Printavo job (from the Inbox or the archive's Reorder), its art in this order:
 *  1. the original art on the old job (a see-through picture of the logo) becomes the design;
 *  2. otherwise the art is pulled out of our old Illustrator mockup PDF (front and back) with the size and drop it had;
 *  3. otherwise the film's own art is used.
 * The job's film in Dropbox (FBS Film Folder/<customer>) is always found and measured: its size is the print size.
 * Size and ink are marked "production confirms" unless they're off the film.
 * Returns the films used, to copy onto the new order's production files (attachFilms).
 */
export async function pullReorderArt(x: EODraft, o: { customerId: string; jobLabel?: string; jobDate?: string; onStep?: (s: string) => void }): Promise<{ draft: EODraft; films: { id: string; name: string }[]; notes: string[] }> {
  const films: { id: string; name: string }[] = [], notes: string[] = [];
  if (!x.groups.some((g) => g.imprints.some((im) => !im.design_id))) return { draft: x, films, notes };
  const y = JSON.parse(JSON.stringify(x)) as EODraft, sb = createClient();
  const pulled: { imId: string; widthIn: number; heightIn: number; sizeKnown?: boolean }[] = [];
  // 1. the original art: a see-through picture on the old job (the logo itself, not a photo of the garment). It
  //    becomes the design; the film says how big it printed.
  for (const g of y.groups) {
    if (!g.pvRef?.length || g.imprints.every((im) => im.design_id)) continue;
    o.onStep?.("Looking for the original art on the old Printavo job…");
    const open = g.imprints.filter((im) => !im.design_id && !/sleeve/i.test(im.location))
      .sort((a, b) => Number(/back|yoke/i.test(a.location)) - Number(/back|yoke/i.test(b.location)));
    for (const f of g.pvRef) {
      if (!open.length) break;
      const { data: su } = await sb.storage.from("proofs").createSignedUrl(f.path, 600);
      const res = su?.signedUrl ? await fetch(su.signedUrl).catch(() => null) : null;
      const blob = res?.ok ? await res.blob() : null;
      const shape = blob ? await artShape(blob).catch(() => null) : null;
      if (!blob || !shape) continue;
      const im = open.shift()!, job = f.name.replace(/ mockup\.\w+$/i, "");
      const file = new File([blob], `${y.nickname || "Art"}.${(blob.type.split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: blob.type || "image/png" });
      const dsg = await uploadDesign(sb, { draft: true, file, customer_id: o.customerId, name: y.nickname || "Art", colors: im.colors || 1, inks: im.inks || "", notes: `The original art from ${job}`, method: im.method });
      im.design_id = dsg.id;
      im.notes = [im.notes, `Art: the original from ${job}`].filter(Boolean).join(". ").slice(0, 300);
      im.confirm = { size: true, ink: true, why: `Reorder of ${job}: the art is the original; no size or ink on file` };
      pulled.push({ imId: im.id, widthIn: 1, heightIn: shape.ratio, sizeKnown: false });
    }
  }
  // 2. no original art: pulled out of our old Illustrator mockup PDF
  for (const g of y.groups) {
    if (!g.pvArt?.length || g.imprints.every((im) => im.design_id)) continue;
    o.onStep?.("Pulling the art from the old Printavo mockup…");
    let got: ArtPiece[] = [], from = "";
    const bufs: { f: { path: string; name: string }; buf: ArrayBuffer }[] = [];
    for (const f of g.pvArt) {
      const { data: su } = await sb.storage.from("proofs").createSignedUrl(f.path, 600);
      if (!su?.signedUrl) continue;
      const res = await fetch(su.signedUrl).catch(() => null);
      if (!res?.ok) continue;
      const buf = await res.arrayBuffer();
      bufs.push({ f, buf: buf.slice(0) });
      // the Helper's way: shirt photos (ours, a person) first, then shirts drawn flat (lib/mockupPull.ts)
      got = (await pullOffMockup(new Blob([buf], { type: "application/pdf" }), `${y.nickname || "Art"}.pdf`).catch(() => null))?.pieces || [];
      if (got.length) { from = f.name; break; }
    }
    // not a mockup sheet: the PDF is the art itself (the customer's Illustrator file); the film says how big it printed
    if (!got.length) {
      const open = g.imprints.filter((im) => !im.design_id && !/sleeve/i.test(im.location))
        .sort((a, b) => Number(/back|yoke/i.test(a.location)) - Number(/back|yoke/i.test(b.location)));
      // every PDF's art first, then the likeliest print art first (Oct 20, Little Groupies "The Bottles": the job's
      // first PDF was the barcode label, a long thin one-color strip, and it was taken instead of the 7-color design)
      const arts: { f: { path: string; name: string }; art: { file: File; ratio: number }; score: number }[] = [];
      for (const { f, buf } of bufs) {
        const art = await artFromArtPdf(buf, y.nickname || "Art").catch(() => null);
        if (art) arts.push({ f, art, score: await artScore(art) });
      }
      arts.sort((a, b) => b.score - a.score);
      const usedArt = new Set<number>();
      for (const [ai, { f, art }] of arts.entries()) {
        if (!open.length) break;
        usedArt.add(ai);
        const im = open.shift()!, job = f.name.replace(/ mockup\.\w+$/i, "");
        const dsg = await uploadDesign(sb, { draft: true, file: art.file, customer_id: o.customerId, name: y.nickname || "Art", colors: im.colors || 1, inks: im.inks || "", notes: `The original art from ${job}`, method: im.method });
        im.design_id = dsg.id;
        im.notes = [im.notes, `Art: the original from ${job}`].filter(Boolean).join(". ").slice(0, 300);
        im.confirm = { size: true, ink: true, why: `Reorder of ${job}: the art is the original; no size or ink on file` };
        pulled.push({ imId: im.id, widthIn: 1, heightIn: art.ratio, sizeKnown: false });
      }
      // every piece of art on the old job is a print (Nov 1, #34448 Count Joy: a front film and a back film on the line,
      // and Printavo listed one print): art left over becomes the next print, the back first, for production to confirm
      const sides = ["Full Back", "Left Sleeve", "Right Sleeve"];
      for (const { f, art } of arts.filter((_, ai) => !usedArt.has(ai)).slice(0, 2)) {
        if (open.length) break;
        const loc = sides.find((x) => !g.imprints.some((im) => im.location === x));
        if (!loc) break;
        const like = g.imprints.find((im) => im.method) || null;
        const im = newImprint(loc);
        im.method = like?.method || "screen"; im.colors = 1;
        const job = f.name.replace(/ mockup\.\w+$/i, "");
        const dsg = await uploadDesign(sb, { draft: true, file: art.file, customer_id: o.customerId, name: `${y.nickname || "Art"} ${loc.toLowerCase()}`, colors: 1, inks: "", notes: `The original art from ${job}`, method: im.method });
        im.design_id = dsg.id;
        im.notes = `Art: another film on ${job}; placed on the ${loc.toLowerCase()} as a guess`;
        im.confirm = { size: true, ink: true, why: `Reorder of ${job}: this art was on the old job beside the front; where it goes, its size and ink aren't on file` };
        g.imprints.push(im);
        pulled.push({ imId: im.id, widthIn: 1, heightIn: art.ratio, sizeKnown: false });
      }
      if (g.imprints.some((im) => !im.design_id && !/sleeve/i.test(im.location))) notes.push("The old job's PDF has no art that could be pulled out of it.");
      continue;
    }
    // the mockup photo shows the garment the size of an adult tee: on a toddler or baby piece the art is smaller
    const body = bodyOf({ sizes: [...new Set(g.lines.flatMap((l) => Object.keys(l.sizes || {})))] });
    const kw = body.widthIn / REF_BODY.widthIn < 0.97 ? body.widthIn / REF_BODY.widthIn : 1, kl = body.lengthIn / REF_BODY.lengthIn < 0.97 ? body.lengthIn / REF_BODY.lengthIn : 1;
    const q = (v: number) => Math.round(v * 4) / 4;
    got = got.map((p) => ({ ...p, widthIn: q(p.widthIn * kw), heightIn: q(p.heightIn * kw), dropIn: q(p.dropIn * kl), offIn: q(p.offIn * kw) }));
    const used = new Set<ArtPiece>();
    for (const im of g.imprints) {
      if (im.design_id || /sleeve/i.test(im.location)) continue;
      const side = /back|yoke|shoulder/i.test(im.location) ? "back" : "front";
      const pc = got.filter((p) => !used.has(p) && p.side === side).sort((a, b) => b.widthIn - a.widthIn)[0];
      if (!pc) continue;
      used.add(pc);
      const dsg = await uploadDesign(sb, { draft: true, file: pc.file, customer_id: o.customerId, name: `${y.nickname || "Art"} ${side}`, colors: im.colors || 1, inks: "", notes: `Pulled from ${from}`, method: im.method });
      im.design_id = dsg.id;
      im.size = `${pc.widthIn}" wide`;
      im.location = side === "back" ? (pc.widthIn <= 4.5 && pc.dropIn < 3.5 ? "Upper Back (Yoke)" : pc.widthIn <= 8 ? "Medium Back" : "Full Back")
        : pc.widthIn > 8 ? "Full Front" : pc.widthIn > 5 ? "Medium Front" : Math.abs(pc.offIn) >= 1.75 ? (pc.offIn > 0 ? "Left Chest" : "Right Chest") : "Center Chest";
      im.drop = String(pc.dropIn);
      // a guess on this order only (flagged below): never saved to the design, and Printavo's color count stays (Oct 14)
      if (!im.inks) im.inks = pc.ink;
      im.notes = [im.notes, `Art, size (${pc.widthIn}" wide) and placement (${pc.dropIn}" down) from the old mockup; ink looks like ${pc.ink} (${pc.hex})`].filter(Boolean).join(". ").slice(0, 300);
      im.confirm = { size: true, ink: true, why: `Reorder of ${from.replace(/ mockup\.pdf$/, "")}: size and placement measured off the old mockup, ink guessed from its color` };
      pulled.push({ imId: im.id, widthIn: pc.widthIn, heightIn: pc.heightIn });
    }
  }
  // the film folder in Dropbox has the real print sizes (and the art itself when the old mockup didn't give it up)
  const bare = y.groups.flatMap((g) => g.imprints.filter((im) => !im.design_id && !/sleeve/i.test(im.location)).map((im) => ({ g, im })));
  if (pulled.length || bare.length) {
    o.onStep?.("Looking for the film in Dropbox…");
    const q = y.nickname || (o.jobLabel || "").replace(/^#\d+\s*/, "").replace(/\s*\(Printavo\)$/, "");
    const r = await fetch(`/api/dropbox/film?customer=${encodeURIComponent(o.customerId)}&q=${encodeURIComponent(q)}&date=${encodeURIComponent(o.jobDate || "")}`).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) as { films?: { id: string; name: string; score: number }[]; folder?: string | null; error?: string } | null : null;
    if (!j) notes.push("Dropbox couldn't be searched for the film.");
    else if (!j.folder) notes.push("This customer has no film folder in Dropbox (link it on the customer page); the film can be picked from all of FBS Film Folder.");
    // the film's name has to match the job's (a word at least, 2+ points): being made near the job's date only adds 1,
    // and on its own that took another job's film (Oct 17: Sit Down Shirts got Spiral.ai)
    const cands = (j?.films || []).filter((z) => z.score >= 2 && /\.(ai|pdf)$/i.test(z.name)).slice(0, 3);
    if (j?.folder && !cands.length) notes.push(`No film in ${j.folder.replace(/^\/FBS Film Folder\//i, "")} matches "${q}".`);
    for (const f of cands) {
      const c = await fetch("/api/dropbox/film", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: f.id }) }).then((z) => z.json()).catch(() => null) as { url?: string } | null;
      if (!c?.url) continue;
      let fp: FilmPiece[] = [];
      try { fp = await measureFilm(await (await fetch(c.url)).arrayBuffer(), bare.length > 0, y.nickname || "Art"); } catch { notes.push(`${f.name} couldn't be read (save it PDF-compatible in Illustrator).`); continue; }
      if (!fp.length) continue;
      let hit = false;
      for (const pu of pulled) {
        const m = filmFor(pu.widthIn, pu.heightIn, fp, pu.sizeKnown !== false);
        if (!m) continue;
        hit = true;
        for (const g of y.groups) for (const im of g.imprints) if (im.id === pu.imId) {
          im.size = `${Math.round(m.widthIn * 4) / 4}" wide`; im.sizeFrom = "film";
          if (pu.sizeKnown === false) {
            // the original art at the film's size; the location by that size, judged as on an adult tee
            const body = bodyOf({ sizes: [...new Set(g.lines.flatMap((l) => Object.keys(l.sizes || {})))] });
            const adultW = m.widthIn / Math.min(1, body.widthIn / REF_BODY.widthIn);
            if (!/back|yoke/i.test(im.location)) im.location = adultW > 8 ? "Full Front" : adultW > 5 ? "Medium Front" : "Center Chest";
            im.confirm = { size: false, ink: true, why: `The original art at the film's size (${f.name}); placement is the standard one and the ink isn't on file` };
            im.notes = [im.notes, `Size from the film: ${f.name} (${Math.round(m.widthIn * 4) / 4}" wide)`].filter(Boolean).join(". ").slice(0, 300);
            continue;
          }
          // the film has the real size; the ink is still a guess and placement came from the mockup
          im.confirm = { size: false, ink: true, why: `Size from the film ${f.name}; placement from the old mockup, ink guessed from its color` };
          im.notes = `${(im.notes || "").replace(/size \([\d.]+" wide\) and /, "")}. Size from the film: ${f.name} (${m.widthIn}" × ${m.heightIn}")`.slice(0, 300);
        }
      }
      // prints the mockup gave nothing for: the film's art (the biggest pieces first, fronts first) at its real size
      const left = fp.filter((p) => p.file).sort((a, b) => b.widthIn * b.heightIn - a.widthIn * a.heightIn);
      for (const { g, im } of bare.sort((a, b) => Number(/back|yoke/i.test(a.im.location)) - Number(/back|yoke/i.test(b.im.location)))) {
        const p = left.shift(); if (!p?.file) break;
        hit = true;
        const dsg = await uploadDesign(sb, { draft: true, file: p.file, customer_id: o.customerId, name: `${y.nickname || "Art"} (from film)`, colors: im.colors || 1, inks: im.inks || "", notes: `From the film ${f.name}`, method: im.method });
        im.design_id = dsg.id;
        im.size = `${Math.round(p.widthIn * 4) / 4}" wide`; im.sizeFrom = "film";
        // the location by size, judged as on an adult tee (a 5" print on a onesie is its full front)
        const body = bodyOf({ sizes: [...new Set(g.lines.flatMap((l) => Object.keys(l.sizes || {})))] });
        const adultW = p.widthIn / Math.min(1, body.widthIn / REF_BODY.widthIn);
        if (!/back|yoke/i.test(im.location)) im.location = adultW > 8 ? "Full Front" : adultW > 5 ? "Medium Front" : "Center Chest";
        im.confirm = { size: true, ink: true, why: `Art and size (${p.widthIn}" × ${p.heightIn}") from the film ${f.name}; placement is the standard one and the ink isn't on file` };
        im.notes = [im.notes, `Art and size from the film: ${f.name} (${p.widthIn}" × ${p.heightIn}")`].filter(Boolean).join(". ").slice(0, 300);
      }
      if (hit) { films.push({ id: f.id, name: f.name }); break; }
    }
  }
  if (notes.length) y.artNotes = notes;
  return { draft: y, films, notes };
}

/** how much a piece of art looks like the print, not a label: its colors, minus a lot for a barcode-like strip
 *  (much wider than tall, or taller than wide) */
async function artScore(a: { file: File; ratio: number }) {
  let colors = 1;
  try {
    const u = URL.createObjectURL(a.file);
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; });
    const { detectColors } = await import("@/lib/inkColors");
    colors = detectColors(img, 10).length; URL.revokeObjectURL(u);
  } catch { /* keep 1 */ }
  const strip = a.ratio < 0.33 || a.ratio > 3;
  return colors - (strip ? 6 : 0);
}

/** the films a reorder used, into the order's production files */
export async function attachFilms(orderId: string, films: { id: string }[]) {
  for (const f of films) await fetch("/api/dropbox/film", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: f.id, orderId }) }).catch(() => null);
}

"use client";
import InkNameList from "@/components/InkNameList";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { useSticky } from "@/lib/useSticky";
import { orderGroups, type Design, type Group, type Order } from "@/lib/pricing";
import { DEFAULT_SEP, printedHex, baseByDefault, neverBase, printShade, composite, filmBits, solidLines, findColors, filmDot, findSimInks, gradientShare, isDark, baseShirt, minDot, resamplePlate, separate, cropToInk, inkBox, snapInk, spotMixer, type Plate, type Px, type SepCover, type SepInk, type SepResult, type SepSettings } from "@/lib/separate";
import { closestPms, colorHex, matchWord, repaintLogo, suggestInk } from "@/lib/inkColors";
import InkMatch from "@/components/InkMatch";
import { garmentHex, guessHex, shirtHex, SHIRT_COLORS } from "@/lib/mockup";
import { filmPagesPdf, filmSinglePdf, filmNestPdf, filmBox, nestLayout, deflate } from "@/lib/filmPdf";
import { ripPdf } from "@/lib/ripPdf";
import { allowFolder, sendViaDropbox, folderPrintable, forgetFolder, pickFolder, savedFolder, sendToFolder, type DirHandle } from "@/lib/filmFolder";
import { illustratorPdf } from "@/lib/illustratorPdf";
import { parseSvg, type VArt } from "@/lib/svgVector";
import { parseEps, vartSvg, vpathD } from "@/lib/epsVector";
import { findBackdrop, fitToShapes, withoutBackdrop } from "@/lib/vectorBg";
import { artCropBox, cropSvg, takeOutWhite, whiteIsBackdrop } from "@/lib/artBackdrop";
import CustomerPick from "@/components/CustomerPick";
import PicZoom from "@/components/PicZoom";
import { shirtSets } from "@/lib/shirtSets";
import { adjustInks, colorWord, dropInk, fadesOf, inkName, planFor, planPrint, shown, withMiddle, type PrintPlan } from "@/lib/printPlan";
import { browserInflate, parsePdf } from "@/lib/pdfVector";
import { makePreview } from "@/lib/artPrep";
import { deltaE } from "@/lib/inkColors";
import { mergeProduction, withIssue, type EquipRow, type Machine } from "@/lib/production";
import PressSetupCard, { planOnPress } from "@/components/PressSetupCard";
import { plateOf, printOrder, type Slot } from "@/lib/pressSetup";
import { overlaps } from "@/lib/pressPlan";
import SepCoach from "@/components/SepCoach";
import { holdsUm, meshFor, smallestDetail } from "@/lib/meshPlan";
import { inkNamesFromFiles } from "@/lib/sepInkNames";
import { useRole } from "@/components/RoleContext";
import { lessonFits, type CoachChange, type LessonDefault } from "@/lib/sepCoach";

/**
 * Separation Studio: our own separations, in the browser. Pick the method (spot color or simulated process), the
 * shirt color and how many inks; the art is split into plates (underbase, colors, highlight white) and shown on the
 * shirt. Fix any ink name, reorder, check it on a press, then save: an Illustrator file (spot colors, vector for spot
 * jobs), films (PDF with registration marks) and plate images go on the separation, and Approve writes the screen
 * count and inks back to the order. Art separated somewhere else (Separo…) can be uploaded here too.
 */
export type SepRow = {
  id: string; number: number; order_id: string | null; group_id: string | null; imprint_id: string | null; location: string; design_id: string | null; customer_id: string | null;
  garment_color: string; status: "requested" | "in_progress" | "review" | "approved" | "films" | "cancelled"; method: string; source: string;
  settings: Record<string, unknown>; channels: Channel[]; files: SepFile[]; preview_path: string | null; notes: string; due_date: string | null;
  requested_by: string; assigned_to: string | null; approved_by: string | null; approved_at: string | null; created_at: string; updated_at: string;
};
export type Channel = { key: string; name: string; hex: string; kind: Plate["kind"]; order: number; mesh: number; coverage: number; file?: string };
export type SepFile = { path: string; name: string; kind: "plate" | "preview" | "illustrator" | "films" | "upload"; size?: number };
export { ARCHIVE_DAYS, SEP_STATUS, sepStage, type SepStage } from "@/lib/sepStatus";
import { ARCHIVE_DAYS, SEP_STATUS } from "@/lib/sepStatus";
import { openZips } from "@/lib/sepZip";
import SepRuler from "@/components/SepRuler";
import SepStart, { type SepPath } from "@/components/SepStart";
import FilmsRecord from "@/components/FilmsRecord";
import { FILMS_SENT } from "@/components/FilmCheck";
import { logStudioFilms, type MadeBy } from "@/app/shop/sep-film-actions";

/** where every separation starts (Restart Separation goes back here) */
const START = { ...DEFAULT_SEP, widthIn: 11, lpi: 55, angle: 22.5, dpi: 720, removeBg: true, lib: "auto" as const };
type Studio = SepSettings & { widthIn: number; lpi: number; angle: number; dpi: number; removeBg: boolean;
  /** vector art: take out the background layer (a page-size box of cream / white behind the art); unset = not asked yet */
  dropBackdrop?: boolean; lib: "auto" | "wilflex" | "pms"; solidOut?: "pixels" | "vector";
  /** underbase choke and color trap, in points at the print size (so they mean the same at any resolution) */
  chokePt?: number; trapPt?: number; blackOver?: boolean;
  /** fine detail (small type, thin lines): narrower than finePt (0 = off), the base is choked only fineChokePt and the
   *  color on top is fattened bumpPt onto the shirt instead */
  finePt?: number; fineChokePt?: number; bumpPt?: number;
  /** films: halftone dot shape */
  dot?: "ellipse" | "round" | "square";
  /** halftone frequency per screen (lpi), when it differs from the job's LPI */
  lpiFor?: Record<string, number>;
  /** films: crop marks at the corners / registration targets on the four sides (default on) */
  cropMarks?: boolean; regMarks?: boolean;
  /** where the art sits on the film (Oct 29, Nick): centered, or left / right chest `filmOffsetIn` (default 4") off the
   *  screen's center with the targets still centered; `filmFlip` burns it upside down (sleeves, totes). Unset = from the
   *  print's location and garment */
  filmPos?: "center" | "lc" | "rc"; filmOffsetIn?: number; filmFlip?: boolean;
  /** which size was typed: the width (default) or the height (`heightIn`, kept when the art's proportions change) */
  sizeBy?: "w" | "h"; heightIn?: number;
  /** the order's print size the width was last taken from: when the order's size changes, the order wins (#50227) */ sizeOf?: string;
  /** dot gain on press, taken off the halftone plates ahead of time (Illustrator file and films); 0 if the RIP does it.
   *  (`gain` from SepSettings is filled from this; an old saved films-only `gain` is ignored.) */
  pressGain?: number };
/** inches to 2 places, for the size boxes (no long decimals cut off in a small box) */
const r2 = (n: number) => Math.round(n * 100) / 100;
/** a chest print's art center from the screen's center on the film (Oct 29, Nick: "4 inches by default, then override it") */
const CHEST_OFFSET_IN = 4;
const DOT_NAME = { ellipse: "elliptical", round: "round", square: "square" } as const;
const PRESS_GAIN = 0.15;
/** underbase choke: Separo's (Nick, Dec 10 2026: "do what separo does"): ~1.5 px at 300 dpi, about 0.35 pt */
const CHOKE_PT = 0.35, TRAP_PT = 0.25, FINE_PT = 2, FINE_CHOKE_PT = 0.15, BUMP_PT = 0.25;
/** points at the print size → pixels of a copy `w` px wide (fractions kept: edges move by exact sub-pixel amounts) */
const ptPx = (pt: number, w: number, widthIn: number) => (pt * w) / (widthIn * 72);
/** the separation settings in pixels of a copy `w` px wide */
/** no shirt picked yet (garment ""): every color prints (nothing is left to the shirt); worked out as on a dark (black)
 * shirt with an underbase, the shop's usual job (head 1 is the underbase on almost every job), never as white */
const shirtOf = (st: Studio) => st.garment || "#000000";
/** a screen's halftone frequency: its own, else the job's */
const lpiOf = (st: Studio, key: string) => st.lpiFor?.[key] ?? st.lpi;
const sepOpts = (st: Studio, w: number): SepSettings => ({ ...st, garment: shirtOf(st), dropGarment: !!st.garment && st.dropGarment, gain: st.pressGain ?? PRESS_GAIN, choke: ptPx(st.chokePt ?? CHOKE_PT, w, st.widthIn), trap: ptPx(st.trapPt ?? TRAP_PT, w, st.widthIn),
  fine: ptPx(st.finePt ?? FINE_PT, w, st.widthIn), fineChoke: ptPx(st.fineChokePt ?? FINE_CHOKE_PT, w, st.widthIn), bump: ptPx(st.bumpPt ?? BUMP_PT, w, st.widthIn) });
/**
 * The inks as the mockup shows them (Oct 22, Nick on #40091 / #40092: the black and white Boneyard logo was changed to
 * all white in the mockup, but separations brought in the art as uploaded: "you've got to bring in the version that it
 * became"). The Mockup Creator saves each logo color's ink on the print (imprint.inkMap): every ink found in the art takes
 * the mockup's ink, and colors that became the same ink print on one screen.
 */
function inksAsOnMockup(list: SepInk[], im: { inkMap?: { design: string; map: Record<string, { name: string; hex: string }> } } | undefined, designId: string | null): { list: SepInk[]; note: string } {
  const map = im?.inkMap && (!designId || im.inkMap.design === designId) ? im.inkMap.map : null;
  if (!map || !Object.keys(map).length) return { list, note: "" };
  const target = (hex: string) => { let best: { name: string; hex: string } | null = null, bd = 14; for (const [src, v] of Object.entries(map)) { const d = deltaE(src, hex); if (d < bd) { bd = d; best = v; } } return best; };
  const out: SepInk[] = [], said: string[] = [];
  for (const k of list) {
    // every color of the ink on its own (a saved ink can hold several): each goes to its mockup ink
    const { also, ...one } = k, parts = [k.hex, ...(also || [])], tg = parts.map(target);
    if (tg.every((t) => !t)) { out.push(k); continue; }
    parts.forEach((hex, n) => {
      const b = tg[n];
      if (!b) { out.push({ ...one, hex }); return; }
      if (b.name === "none") { out.push({ ...one, hex, shirt: true, noPrint: true }); said.push(`${k.name} → not printed (taken out on the mockup)`); return; }
      // colors that became the same ink print on one screen, never folded into one that doesn't print (Oct 22, #40091:
      // the black became White and was merged into the white that's taken out, so nothing printed)
      const same = out.find((x) => !x.noPrint && x.name.trim().toLowerCase() === b.name.trim().toLowerCase());
      if (same) { same.also = [...(same.also || []), hex]; said.push(`${k.name} → ${b.name} (one screen)`); return; }
      if (k.name !== b.name) said.push(`${k.name} → ${b.name}`);
      const { noPrint: _n, shirt: _s, ...printed } = one;
      out.push({ ...printed, hex, name: b.name, ...(k.noPrint ? {} : k.shirt !== undefined ? { shirt: k.shirt } : {}) });
    });
  }
  return { list: out, note: said.length ? `Inks as on the mockup: ${[...new Set(said)].join(", ")}.` : "" };
}
/** one setting on one line: its name, its main control, and ⌄ for the rest */
function SetRow({ k, label, main, note, open, onToggle, children }: { k: string; label: string; main: ReactNode; note?: ReactNode; open: string[]; onToggle: (k: string) => void; children?: ReactNode }) {
  const on = open.includes(k);
  return (
    <div className={"sep-sr" + (on ? " open" : "")}>
      <div className="sep-sr-h">
        <span className="sep-sr-l">{label}</span>
        <div className="sep-sr-m">{main}</div>
        {children ? <button type="button" className="sep-sr-more" aria-expanded={on} aria-label={on ? `Less ${label}` : `More ${label}`} title={on ? "Less" : "More"} onClick={() => onToggle(k)}><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg></button> : <span className="sep-sr-more none" />}
      </div>
      {note}
      {on && children ? <div className="sep-sr-b">{children}</div> : null}
    </div>
  );
}
/** the working size on screen (fast); the files are separated again at full size (OUT_PPI at the print width) */
const MAX_SIDE = 2400;
const OUT_PPI = 400, OUT_MAX_SIDE = 7200, OUT_MAX_PX = 36e6;
/** print order of locations for the tabs: front ones, then back, then sleeves and the rest */
const locRank = (loc: string) => { const l = (loc || "").toLowerCase(); return /sleeve/.test(l) ? 3 : /back|yoke|shoulder/.test(l) ? 2 : /front|chest|pocket|vertical/.test(l) ? 1 : 4; };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "plate";
/** what an ink name is and how close it is to the art's color: "Standard · very close", "PMS · close", "Custom" */
function inkKind(name: string, art: string): { kind: string; word: string; dE: number } | null {
  const hex = colorHex(name); if (!hex) return null;
  const kind = WILFLEX_NAMES[name] ? "Standard" : /^#/.test(name) ? "Custom" : "PMS", dE = Math.round(deltaE(art, hex) * 10) / 10;
  return { kind, word: matchWord(dE), dE };
}

/**
 * The art as pixels, at most `side` on the long side (vector art is drawn at exactly that size; pictures are never
 * blown up). With removeBg, a white background around the art becomes transparent (lib/artBackdrop.ts); a see-through
 * picture's white is art and stays.
 */
/**
 * Vector art: what each ink covers, drawn straight from the shapes at the size of `px` (spot color). Each shape's fill
 * becomes its inks' shares (an ink's own color = 100% of it; another color = halftone tints of the inks that make it),
 * and every shape is painted in the art's order, so a shape on top knocks out what's under it on every other ink.
 * Edges are the shapes' own curves (anti-aliased), never a soft pixel read as a third color: no slivers, no steps.
 * `blackOver`: black prints on top of the colors (overprint): a black shape doesn't cut the colors printed before it,
 * so thin black lines leave no cracks and a dot under a black outline stays whole. The knocked-out version of each ink
 * comes back too, for the underbase (black never goes on the base). The highlight white prints after black, so black
 * still knocks it out.
 * Where the art's background was taken out (`px` transparent), nothing prints.
 */
/**
 * A traced picture's shading, settled (Dec 1 2026, Nick, #50212: "keeps causing issues"): tracing turns a soft edge or
 * shading into many small shapes of in-between colors. Each one alone goes to whichever ink it's a hair closer to, so a
 * smooth gray outline on a gray shirt burned as a row of white blobs on the White film. A shape that's small and sits
 * between two inks (not clearly its own color) takes the ink of the shape it's drawn on, when that's one of the two,
 * the way a person reads it: shading inside a gray outline is gray. A small shape that IS its own color (an eye's white
 * highlight) keeps it. Used for the proof and the films alike.
 */
const settled = new WeakMap<VArt, { key: string; v: VArt }>();
function settleShading(v: VArt, inks: SepInk[], s: SepSettings): VArt {
  // the inks and the shirt, each color once (the shirt's own ink and the shirt are the same candidate)
  const cands: string[] = [];
  for (const c of [...inks.map((k) => k.hex), ...(s.dropGarment && s.garment ? [s.garment] : [])]) if (!cands.some((x) => deltaE(x, c) < 3)) cands.push(c);
  if (cands.length < 2 || v.shapes.length < 2) return v;
  const widthIn = (s as SepSettings & { widthIn?: number }).widthIn || 10;
  const key = cands.join(",") + `|${widthIn}`;
  const hit = settled.get(v); if (hit?.key === key) return hit.v;
  const inchPer = widthIn / (v.w || 1), SMALL = 0.12; // sq in
  const near = (hex: string) => { const d = cands.map((c) => deltaE(hex, c)); const o = d.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]); return { i1: o[0][1], d1: o[0][0], i2: o[1][1], d2: o[1][0] }; };
  const box = (ops: string) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, area = 0, px0 = NaN, py0 = NaN, sx = NaN, sy = NaN;
    for (const line of ops.trim().split("\n")) {
      const p = line.trim().split(/\s+/), op = p.pop(), nums = p.map(Number);
      for (let i = 0; i + 1 < nums.length; i += 2) { const X = nums[i], Y = nums[i + 1]; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
      if (nums.length >= 2) { const X = nums[nums.length - 2], Y = nums[nums.length - 1]; if (op === "m") { sx = X; sy = Y; } else if (!isNaN(px0)) area += px0 * Y - X * py0; px0 = X; py0 = Y; }
      else if (op === "h" && !isNaN(sx)) { area += px0 * sy - sx * py0; px0 = sx; py0 = sy; }
    }
    return { x0, y0, x1, y1, area: Math.abs(area) / 2 };
  };
  const ctx = document.createElement("canvas").getContext("2d")!;
  const paths: (Path2D | null)[] = v.shapes.map(() => null);
  const pathOf = (j: number) => (paths[j] ||= new Path2D(vpathD(v.shapes[j].ops)));
  const inside = (j: number, X: number, Y: number) => { const sh = v.shapes[j]; if (sh.clip?.length) return false; return ctx.isPointInPath(pathOf(j), X, Y, sh.evenodd ? "evenodd" : "nonzero"); };
  const shapes = v.shapes.slice(); let changed = 0;
  for (let j = 1; j < shapes.length; j++) {
    const sh = shapes[j];
    if (sh.grad || sh.clip?.length || sh.ink || sh.fill === "none") continue; // a line drawn as a stroke, a gradient, a clipped shape or a named spot swatch is what it says
    const b = box(sh.ops);
    if (!isFinite(b.x0) || b.area * inchPer * inchPer > SMALL) continue;
    const nj = near(sh.fill);
    if (nj.d1 < 4 || nj.d1 / Math.max(0.01, nj.d2) < 0.45) continue; // clearly its own ink
    // a point inside it, then the shape drawn just under that point
    let pt: [number, number] | null = null;
    for (let a = 1; a < 6 && !pt; a++) for (let c = 1; c < 6 && !pt; c++) { const X = b.x0 + ((b.x1 - b.x0) * a) / 6, Y = b.y0 + ((b.y1 - b.y0) * c) / 6; if (inside(j, X, Y)) pt = [X, Y]; }
    if (!pt) continue;
    let under = -1;
    for (let i = j - 1; i >= 0; i--) if (!shapes[i].grad && shapes[i].fill !== "none" && inside(i, pt[0], pt[1])) { under = i; break; }
    if (under < 0) continue;
    const nu = near(shapes[under].fill);
    if (nu.i1 !== nj.i1 && nu.i1 !== nj.i2) continue; // what's under it isn't one of its two inks
    if (nu.i1 === nj.i1 && shapes[under].fill === sh.fill) continue;
    shapes[j] = { ...sh, fill: shapes[under].fill }; changed++;
  }
  const out = changed ? { ...v, shapes } : v;
  settled.set(v, { key, v: out });
  return out;
}

function vectorCover(v0: VArt, px: Px, inks: SepInk[], s: SepSettings, blackOver: boolean): SepCover {
  const v = settleShading(v0, inks, s);
  const { w, h } = px, n = w * h, m = inks.length;
  const mix = spotMixer(inks, s);
  const rgb = (f: string) => (f.match(/[0-9a-f]{2}/gi) || ["00", "00", "00"]).slice(0, 3).map((x) => parseInt(x, 16)) as [number, number, number];
  // a stroke shape (an outline drawn as a line) prints in its line's color
  const colorOf = (sh: VArt["shapes"][number]) => (sh.stroke && sh.fill === "none" ? sh.stroke.hex : sh.fill);
  const shares = v.shapes.map((sh) => mix(...rgb(colorOf(sh)), true));
  // a gradient shape: each ink's share all along the fade (its halftone ramps up and down with it)
  const gshares = v.shapes.map((sh) => sh.grad ? sh.grad.stops.map((st) => ({ t: st.t, s: mix(...rgb(st.hex), true) })) : null);
  gshares.forEach((g, j) => { if (g) { const top = new Float32Array(m + 1); for (const st of g) for (let c = 0; c <= m; c++) top[c] = Math.max(top[c], st.s[c]); shares[j] = top; } });
  const paths = v.shapes.map((sh) => new Path2D(vpathD(sh.ops)));
  // black inks, and the shapes that print (mostly) black
  const blackInk = inks.map((k) => neverBase(printShade(k)));
  const isBlack = shares.map((sh, j) => { if (gshares[j]) return false; let b = 0; for (let c = 0; c < m; c++) if (blackInk[c]) b += sh[c]; return b > 0.9; });
  const whiteInk = inks.map((k) => { const [r, g, b] = rgb(k.hex); return r > 235 && g > 235 && b > 235; });
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  const k = w / v.w;
  const draw = (ch: number, skipBlack: boolean) => {
    const out = new Uint8Array(n);
    const first = shares.findIndex((sh) => sh[ch] > 0.02);
    if (first < 0) return out;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h);
    x.setTransform(k, 0, 0, k, -v.x * k, -v.y * k);
    for (let j = first; j < paths.length; j++) {
      const t = shares[j][ch] > 0.02 ? Math.round(Math.min(1, shares[j][ch]) * 255) : 0;
      if (!t && skipBlack && isBlack[j]) continue;
      const g = v.shapes[j].grad, gs = gshares[j];
      if (g && gs && t) {
        const cg = g.kind === "linear" ? x.createLinearGradient(g.x0, g.y0, g.x1, g.y1) : x.createRadialGradient(g.x0, g.y0, g.r0 || 0, g.x1, g.y1, g.r1 || 0);
        for (const st of gs) { const u = st.s[ch] > 0.02 ? Math.round(Math.min(1, st.s[ch]) * 255) : 0; cg.addColorStop(st.t, `rgb(${u},${u},${u})`); }
        x.fillStyle = cg;
      } else x.fillStyle = `rgb(${t},${t},${t})`;
      // a clipping mask (Illustrator): fill only inside its outline
      const cl = v.shapes[j].clip;
      const sk = v.shapes[j].fill === "none" ? v.shapes[j].stroke : undefined;
      const paint = () => {
        if (sk) { x.strokeStyle = x.fillStyle; x.lineWidth = sk.w; x.lineCap = (["butt", "round", "square"] as const)[sk.cap || 0] || "butt"; x.lineJoin = (["miter", "round", "bevel"] as const)[sk.join || 0] || "miter"; x.stroke(paths[j]); }
        else x.fill(paths[j], v.shapes[j].evenodd ? "evenodd" : "nonzero");
      };
      if (cl?.length) { x.save(); for (const c of cl) x.clip(new Path2D(vpathD(c.ops)), c.evenodd ? "evenodd" : "nonzero"); paint(); x.restore(); }
      else paint();
    }
    const d = x.getImageData(0, 0, w, h).data;
    for (let i = 0; i < n; i++) { const a = d[i * 4 + 3]; if (a && px.data[i * 4 + 3]) out[i] = Math.round((d[i * 4] * a) / 255); }
    return out;
  };
  const knock = inks.map((_, ch) => draw(ch, false));
  const over = blackOver && isBlack.some(Boolean);
  const cover = inks.map((_, ch) => (over && !blackInk[ch] && !whiteInk[ch] ? draw(ch, true) : knock[ch]));
  return { cover, knock, white: draw(m, false) };
}

/** the picture cropped to its art: see-through margins always, near-white margins when the white is a background (lib/artBackdrop.ts) */
async function cropImgToArt(img: HTMLImageElement, white: boolean): Promise<HTMLImageElement> {
  const W = img.naturalWidth, H = img.naturalHeight;
  if (!W || !H || W * H > 40_000_000) return img;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(img, 0, 0);
  let d: Uint8ClampedArray;
  try { d = x.getImageData(0, 0, W, H).data; } catch { return img; }
  const box = artCropBox(d, W, H, white && whiteIsBackdrop(d, W, H));
  if (!box) return img;
  const { x: bx, y: by, w: bw, h: bh } = box;
  if (bw >= W * 0.97 && bh >= H * 0.97) return img;
  // an SVG stays an SVG: its window moves, so it still draws sharp at the print size (never frozen at this small size)
  const src = await fetch(img.src).then((r) => r.blob()).catch(() => null);
  if (src && /svg/i.test(src.type)) {
    const t = cropSvg(await src.text(), box, W, H);
    if (t) return loadImg(URL.createObjectURL(new Blob([t], { type: "image/svg+xml" })));
  }
  const o = document.createElement("canvas"); o.width = bw; o.height = bh;
  o.getContext("2d")!.drawImage(c, bx, by, bw, bh, 0, 0, bw, bh);
  const blob = await new Promise<Blob | null>((res) => o.toBlob(res, "image/png"));
  return blob ? loadImg(URL.createObjectURL(blob)) : img;
}

function pixelsOf(img: HTMLImageElement, removeBg: boolean, vector = false, side = MAX_SIDE): Px {
  const nat = Math.max(img.naturalWidth || 1, img.naturalHeight || 1);
  const k = vector ? side / nat : Math.min(1, side / nat);
  const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true })!; x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, w, h);
  const data = x.getImageData(0, 0, w, h).data;
  if (removeBg && whiteIsBackdrop(data, w, h)) takeOutWhite(data, w, h);
  return { w, h, data };
}
/** art uploaded straight to a separation (no order): kept in its folder, remembered in settings.art */
export type SepArt = { path: string; name: string; type: string; preview?: string; /** the .ai / PDF this picture was drawn from */ original?: { path: string; name: string }; /** why it's separated as a picture */ note?: string };
export const ART_ACCEPT = ".png,.jpg,.jpeg,.webp,.svg,.eps,.ai,.pdf,.zip,image/png,image/jpeg,image/webp,image/svg+xml,application/postscript,application/pdf,application/illustrator";
export const ART_KINDS = "PNG, JPG, WebP, SVG, Illustrator (.ai), PDF or EPS";
const isEps = (name: string, type = "") => /\.eps$/i.test(name) || (/postscript/i.test(type) && !/\.ai$/i.test(name));
const isPdf = (name: string, type = "") => /\.(pdf|ai)$/i.test(name) || /pdf|illustrator/i.test(type);
/** vector files we read ourselves (EPS, .ai, PDF): their shapes, or null for pictures and SVG */
/** `strokes`: keep a PDF / .ai file's stroked lines as stroke shapes (the Studio separates them as lines; Dec 1 2026) */
export async function readVector(blob: Blob, name: string, type = "", o: { strokes?: boolean } = {}): Promise<VArt | null> {
  if (isEps(name, type)) return parseEps(await blob.text());
  if (isPdf(name, type)) {
    try { return await parsePdf(new Uint8Array(await blob.arrayBuffer()), browserInflate, o.strokes ? { strokes: true } : undefined); }
    catch (e) { return { ok: false, why: e instanceof Error ? e.message : "couldn't be read", x: 0, y: 0, w: 1, h: 1, shapes: [] }; }
  }
  return null;
}
/** a finished separation (Separo's or Photoshop's DCS EPS: one plate per ink), not art to separate */
const isDoneSep = async (f: File) => isEps(f.name, f.type) && /%%PlateFile:/.test(await f.slice(0, 64 * 1024).text());
/** the art in a zip, or a finished separation's original next to it: the original picture first, then any art file */
async function artFromZip(f: File): Promise<File | null> {
  const fs = await openZips([f]);
  const ok = fs.filter((x) => artOk(x));
  const plain: File[] = []; for (const x of ok) if (!(await isDoneSep(x))) plain.push(x);
  return plain.find((x) => /^original\./i.test(x.name)) || plain.find((x) => /^image\//.test(x.type)) || plain[0] || null;
}
export const artOk = (f: File) => /^image\/(png|jpe?g|webp|svg\+xml)$/i.test(f.type) || /\.(png|jpe?g|webp|svg|eps|ai|pdf)$/i.test(f.name);
/** null when the file can be separated, else why not (an EPS has to be flat filled shapes) */
export async function artProblem(f: File): Promise<string | null> {
  if (!artOk(f)) return `Use a ${ART_KINDS}.`;
  const v = await readVector(f, f.name, f.type);
  if (!v || v.ok) return null;
  const kind = isEps(f.name, f.type) ? "EPS" : /\.ai$/i.test(f.name) ? "Illustrator file" : "PDF";
  return `This ${kind} ${v.why}. Fix that in Illustrator, or save it as PNG (at the print size) to separate it as a picture.`;
}
/**
 * Get uploaded art ready to separate. Vector art that's all filled shapes (EPS, .ai, PDF) is read as shapes. An .ai or
 * PDF with live text, strokes, gradients or placed pictures is drawn from the file at high resolution (up to 5,000 px)
 * and separated as a picture, with a note why; the original is kept with it. Only files that can't be opened at all
 * (an old PostScript-style .ai, or an EPS that isn't flat shapes) are refused.
 */
export async function prepareSepArt(f0: File): Promise<{ file: File; original?: File; note: string } | { error: string }> {
  let f = f0;
  if (/\.zip$/i.test(f.name) || /zip/i.test(f.type)) {
    const inner = await artFromZip(f);
    if (!inner) return { error: `That zip has no art in it. Use a ${ART_KINDS}.` };
    f = inner;
  }
  if (!artOk(f)) return { error: `Use a ${ART_KINDS}.` };
  // a finished separation as the art: it's already separated (its plates are pictures); say where it goes
  if (await isDoneSep(f)) return { error: "That's a finished separation (one plate per ink, like Separo's separation.eps), not art to separate. Upload it under Learn from Separo, or upload the original art (Separo's zip has it as original.png)." };
  const v = await readVector(f, f.name, f.type);
  if (!v || v.ok) return { file: f, note: "" };
  const kind = isEps(f.name, f.type) ? "EPS" : /\.ai$/i.test(f.name) ? "Illustrator file" : "PDF";
  if (isPdf(f.name, f.type) && !/PostScript|isn't a PDF/i.test(v.why || "")) {
    const png = await makePreview(new File([f], f.name, { type: f.type || "application/pdf" }), 5000).catch(() => null);
    if (png) return { file: new File([png], f.name.replace(/\.[^.]+$/, "") + ".png", { type: "image/png" }), original: f, note: v.distress?.length
      ? `This ${kind} has a distress layer: it's knocked out of the art (it doesn't print, the shirt shows through), and the art is separated as a picture at high resolution with the distress in it.`
      : `This ${kind} ${v.why}, so it's separated as a picture drawn from the file at high resolution. For crisp vector films, fix that in Illustrator and upload it again.` };
  }
  return { error: `This ${kind} ${v.why}. Fix that in Illustrator, or save it as PNG (at the print size) to separate it as a picture.` };
}
export async function uploadSepArt(sb: ReturnType<typeof createClient>, id: string, f: File, original?: File): Promise<SepArt> {
  const stamp = Date.now(), path = `separations/${id}/art-${stamp}-${f.name.replace(/[^\w.-]+/g, "_")}`;
  const type = f.type || (/\.svg$/i.test(f.name) ? "image/svg+xml" : isEps(f.name) ? "application/postscript" : isPdf(f.name) ? "application/pdf" : "application/octet-stream");
  const r = await sb.storage.from("proofs").upload(path, f, { upsert: true, contentType: type });
  if (r.error) throw new Error(r.error.message);
  const art: SepArt = { path, name: f.name, type };
  // an .ai / PDF separated as a picture: the original file is kept beside it
  if (original) { const op = `separations/${id}/orig-${stamp}-${original.name.replace(/[^\w.-]+/g, "_")}`; const u = await sb.storage.from("proofs").upload(op, original, { upsert: true, contentType: original.type || "application/pdf" }); if (!u.error) art.original = { path: op, name: original.name }; }
  {
    // vector files (EPS, .ai, PDF): a picture of it for the list (the Studio reads the file itself)
    const v = await readVector(f, f.name, f.type);
    if (v?.ok) { const pv = `separations/${id}/art-${stamp}-preview.svg`; const u = await sb.storage.from("proofs").upload(pv, new Blob([vartSvg(v)], { type: "image/svg+xml" }), { upsert: true, contentType: "image/svg+xml" }); if (!u.error) art.preview = pv; }
  }
  return art;
}

const loadImg = (url: string) => new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => bad(new Error("Couldn't load the art")); i.src = url; });
const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/png"));
const download = (data: Uint8Array | Blob, name: string, type = "application/pdf") => { const a = document.createElement("a"); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data as BlobPart], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

export default function SeparationStudio({ id }: { id: string }) {
  const sb = useMemo(() => createClient(), []);
  const [row, setRow] = useState<SepRow | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [artUrl, setArtUrl] = useState(""), [origUrl, setOrigUrl] = useState("");
  // null while loading; false = nothing to separate yet (show the upload box)
  const [hasArt, setHasArt] = useState<boolean | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  /** the whole picture's width over its ink's width (1 when the ink fills it): the picture prints st.widthIn × span wide */
  const spanRef = useRef(1);
  const [span, setSpan] = useState(1);
  // SVG art: its shapes, kept as vector for the Illustrator file
  const [vraw, setVart] = useState<VArt | null>(null);
  const [me, setMe] = useState({ email: "", boss: false });
  const [err, setErr] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState("");
  const [st, setSt] = useState<Studio>(START);
  const printW = st.widthIn * span;
  // vector art's background layer (stock art's cream / white page box): asked once, then kept in the settings
  const backdrop = useMemo(() => findBackdrop(vraw), [vraw]);
  // measured by the art's own shapes, not the page it sits on: the print width is the art's width
  // and by what prints: a box or shapes left to the shirt (#50128's navy rectangle behind the back art, PMS 289 C on a Navy
  // shirt) don't count, so W is the ink's width for vector art too (inkFrame: the printing part of the frame, found from
  // the separation; Nick, Nov 23 2026: "you just fixed the one file… it did it again")
  const [inkFrame, setInkFrame] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const vfit = useMemo(() => { const v = vraw && backdrop && st.dropBackdrop ? withoutBackdrop(vraw, backdrop) : vraw; return v?.ok ? fitToShapes(v) : v; }, [vraw, backdrop, st.dropBackdrop]);
  useEffect(() => { setInkFrame(null); }, [vfit]);
  const vart = useMemo(() => (vfit?.ok && inkFrame ? { ...vfit, ...inkFrame } : vfit), [vfit, inkFrame]);
  // after the background comes out (or goes back), the inks are found again once the new art is drawn
  const refind = useRef<HTMLImageElement | null | false>(false);
  // EPS / PDF art: the Studio's picture of it is drawn from its shapes
  const fromShapes = useRef(false);
  const [inks, setInks] = useState<SepInk[]>([]);
  // which inks are left to the shirt decides what prints: when that changes, the vector frame is found again
  const shirtKey = inks.map((k) => `${k.hex}${k.noPrint || k.shirt ? "s" : ""}`).join(",");
  useEffect(() => { setInkFrame(null); }, [shirtKey, st.method]);
  const [res, setRes] = useState<SepResult | null>(null);
  const [orderKeys, setOrderKeys] = useState<string[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [solo, setSolo] = useState<string | null>(null);
  /** film close-up: where on the plate (px of the screen copy) */
  const [loupe, setLoupe] = useState<{ x: number; y: number } | null>(null);
  const loupeCv = useRef<HTMLCanvasElement>(null);
  const [mesh, setMesh] = useState<Record<string, number>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [presses, setPresses] = useState<Machine[]>([]);
  const [pressId, setPressId] = useSticky("sep.press", "");
  // press setup for this job: what goes on each head (null = automatic, from the press defaults)
  const [setup, setSetup] = useState<Slot[] | null>(null);
  // the two side panes are tabbed so the whole studio fits the window: left = how it separates, right = what comes out
  // two tabs: the inks, and the underbase with the output settings
  const [rtab0, setRtab] = useSticky<"screens" | "press" | "films" | "coach">("sep.rtab", "screens");
  // two tabs: screens with their films, the press with the coach
  const rtab = rtab0 === "films" ? "screens" : rtab0 === "coach" ? "press" : rtab0;
  // ?films=separo|illustrator (the corner card's "Something's wrong"): the films record opens on that way
  const [filmsPick, setFilmsPick] = useState<MadeBy | null>(null);
  const rulerHost = useRef<HTMLDivElement | null>(null);
  // "What would you like to do?" (components/SepStart.tsx): asked when a separation still to be made is opened and
  // nobody has picked a way yet; ?films= (from the corner card) already says which
  const [startOpen, setStartOpen] = useState<boolean | null>(null);
  useEffect(() => { const f = new URLSearchParams(window.location.search).get("films"); if (f === "separo" || f === "illustrator" || f === "studio" || f === "customer") { setFilmsPick(f); setTab("studio"); setRtab("screens"); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [pick, setPick] = useState(false);
  const [cancelAsk, setCancelAsk] = useState(false), [restartAsk, setRestartAsk] = useState(false);
  // the name (click it to rename); null = not editing
  const [editName, setEditName] = useState<string | null>(null);
  // after a restart the inks are found fresh from the art (not from the logo's saved print plan)
  const freshFind = useRef(false);
  // how many inks the art itself needs (from the last automatic find): fewer is a choice, not "shading"
  const [natural, setNatural] = useState(0);
  // the ink whose Suggested colors box is open (index in the ink bar)
  const [matchAt, setMatchAt] = useState<number | null>(null);
  const [tab, setTab] = useSticky<"studio" | "outside">("sep.tab", "studio");
  const cv = useRef<HTMLCanvasElement>(null);
  const cvOrig = useRef<HTMLCanvasElement>(null);
  // like Separo's soft proof: the print, the original art, or the two side by side with a slider
  const [view, setView] = useSticky<"proof" | "original" | "compare" | "films">("sep.view", "proof");
  // "Films": every screen's film side by side in print order, black = ink, to check before printing
  const films = view === "films" && !solo;
  const [split, setSplit] = useState(50);
  // where the art sits in the stage (it's shrunk to fit), so the compare slider runs exactly across it
  const [artBox, setArtBox] = useState<{ l: number; w: number } | null>(null);
  useEffect(() => {
    const c = cv.current, box = c?.parentElement; if (!c || !box || typeof ResizeObserver === "undefined") return;
    const run = () => { const a = c.getBoundingClientRect(), b = box.getBoundingClientRect(); setArtBox((o) => (o && Math.abs(o.l - (a.left - b.left)) < 1 && Math.abs(o.w - a.width) < 1 ? o : { l: a.left - b.left, w: a.width })); };
    const ro = new ResizeObserver(run); ro.observe(c); ro.observe(box); run();
    return () => ro.disconnect();
  }, [res, tab, hasArt]);
  const [bg, setBg] = useSticky<"shirt" | "checker">("sep.bg", "shirt");
  const pxRef = useRef<Px | null>(null);
  // which frame of the vector art each picture was drawn in (Amanda, Dec 4 2026, #50227 Roulettes: the art came out cut
  // off at the bottom). The printing part of the frame is measured on the picture and placed in the frame that picture
  // was drawn in; measured on a picture of an older, larger frame and placed in the newer one, it cut the art again each
  // round. The frame is only narrowed from a picture of the frame in use now.
  const urlFrame = useRef<{ url: string; v: VArt } | null>(null);
  const imgFrame = useMemo(() => new WeakMap<HTMLImageElement, VArt | null>(), []);
  const pxFrame = useRef<VArt | null>(null);
  const [pxTick, setPxTick] = useState(0);
  const set = (p: Partial<Studio>) => setSt((s) => ({ ...s, ...p }));
  // "Make Separations Better": the production manager (and the owner) talk to the coach
  const { perms } = useRole();
  const coachOn = perms.coach;
  const lessonNote = useRef("");

  // the shirt's real color from the catalog (Oct 26, Nick: a Comfort Colors 1717 Blue Spruce showed gray, "supposed to be
  // green"): the supplier's color for the order's style + color, before the names we know, before a guess
  const catHex = useRef<Record<string, string>>({});
  const [, setCatN] = useState(0);
  const ckey = (c: string) => (c || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const hexOfShirt = (c: string) => (c ? catHex.current[ckey(c)] || shirtHex(c) || colorHex(c) || guessHex(c) || "" : "");

  /* ---------- load ---------- */
  const load = useCallback(async () => {
    const { data: r } = await sb.from("separations").select("*").eq("id", id).maybeSingle();
    if (!r) { setErr("Separation not found."); return; }
    const row0 = r as SepRow; setRow(row0);
    const { data: { user } } = await sb.auth.getUser();
    const email = (user?.email || "").toLowerCase();
    const { data: sf } = await sb.from("staff").select("role").eq("email", email).maybeSingle();
    setMe({ email, boss: !!sf });
    const [{ data: o }, { data: d }, { data: s0 }, { data: eq0 }] = await Promise.all([
      row0.order_id ? sb.from("orders").select("*").eq("id", row0.order_id).maybeSingle() : Promise.resolve({ data: null }),
      row0.design_id ? sb.from("designs").select("*").eq("id", row0.design_id).maybeSingle() : Promise.resolve({ data: null }),
      sb.from("settings").select("data").eq("id", 1).maybeSingle(),
      sb.from("production_equipment").select("*"),
    ]);
    setOrder((o as Order) || null);
    {
      const styles = [...new Set(orderGroups((o as Order) || ({ groups: [], lines: [] } as never)).flatMap((g) => g.lines.map((l) => (l.style || "").trim())).filter(Boolean))];
      const { data: gz } = styles.length ? await sb.from("garments").select("style, color_images").in("style", styles) : { data: [] };
      const cat: Record<string, string> = {};
      for (const g of (gz || []) as { color_images: Record<string, { hex?: string }> | null }[]) for (const [c, v] of Object.entries(g.color_images || {})) { const h = garmentHex(v?.hex, c); if (h && h !== "#9aa1ab" && !cat[ckey(c)]) cat[ckey(c)] = h; }
      catHex.current = cat; setCatN(Object.keys(cat).length);
    }
    // the other print locations of this order group (front, back, sleeve…): a tab each at the top
    if (row0.order_id) {
      // every print of the job (Oct 22, Nick: "it should just be the jobs… when you click in, you've got the front, back"),
      // each with a small picture: its saved proof, else its art
      const { data: sib } = await sb.from("separations").select("id, location, status, imprint_id, group_id, design_id, preview_path, channels").eq("order_id", row0.order_id).neq("status", "cancelled");
      const all = ((sib || []) as (Pick<SepRow, "id" | "location" | "status" | "imprint_id" | "group_id" | "design_id" | "preview_path"> & { channels: unknown[] | null })[]).map((x) => ({ ...x, screens: Array.isArray(x.channels) ? x.channels.length : 0 }));
      // the picture: the art in the mockup's inks on the shirt it goes on (Oct 22, Nick on #40092: "it should be red with
      // white… not white with black"), else the saved proof, else the art
      const dids = [...new Set(all.map((x) => x.design_id).filter(Boolean))] as string[];
      const { data: dz } = dids.length ? await sb.from("designs").select("id, preview_path, file_path").in("id", dids) : { data: [] };
      const artOf = (x: (typeof all)[number]) => ((dz || []) as { id: string; preview_path: string | null; file_path: string | null }[]).find((d) => d.id === x.design_id)?.preview_path || "";
      const ord = (o as Order) || null;
      const imOf = (x: (typeof all)[number]) => (ord ? orderGroups(ord).flatMap((g) => g.imprints).find((y) => y.id === x.imprint_id) : undefined) as { inkMap?: { design: string; map: Record<string, { name: string; hex: string }> } } | undefined;
      const mapOf = (x: (typeof all)[number]) => { const im = imOf(x), m = im?.inkMap && (!x.design_id || im.inkMap.design === x.design_id) ? im.inkMap.map : null; return m && Object.keys(m).length ? m : null; };
      const shirtOfSib = (x: (typeof all)[number]) => {
        if (!ord) return "";
        const g = orderGroups(ord).find((y) => y.id === x.group_id);
        const c = g?.lines.find((l) => l.color && Object.values(l.sizes || {}).some((q) => +(q || 0) > 0))?.color || g?.lines.find((l) => l.color)?.color || "";
        return hexOfShirt(c);
      };
      const pathOf = (x: (typeof all)[number]) => (mapOf(x) && artOf(x)) || x.preview_path || artOf(x);
      const paths = [...new Set(all.map(pathOf).filter(Boolean))];
      const { data: sg } = paths.length ? await sb.storage.from("proofs").createSignedUrls(paths, 3600) : { data: [] };
      const urlOf = new Map(paths.map((pp, i) => [pp, sg?.[i]?.signedUrl || ""]));
      const sibs = all.map(({ channels: _c, ...x }) => ({ ...x, pic: urlOf.get(pathOf({ ...x, channels: null })) || "", bg: shirtOfSib({ ...x, channels: null }) })).sort((a, b) => locRank(a.location) - locRank(b.location) || a.location.localeCompare(b.location));
      setSiblings(sibs);
      for (const x of sibs) {
        const m = mapOf({ ...x, channels: null });
        if (!m || !x.pic) continue;
        const pic = new Image(); pic.crossOrigin = "anonymous";
        pic.onload = () => { try { const painted = repaintLogo(pic, Object.fromEntries(Object.entries(m).map(([src, v]) => [src, v.name === "none" ? "none" : v.hex])), 160); setSiblings((xs) => xs.map((y) => (y.id === x.id ? { ...y, pic: painted } : y))); } catch { /* the plain art stays */ } };
        pic.src = x.pic;
      }
    }
    const today = new Date().toISOString().slice(0, 10);
    const ps = mergeProduction((s0?.data as { production?: unknown } | null)?.production);
    setPresses(ps.machines.filter((m) => m.type === "screen" && m.active).map((m) => withIssue(m, ((eq0 || []) as EquipRow[]).find((e) => e.machine === m.id), today)));
    // saved settings win; otherwise the garment from the order
    const saved = row0.settings as Partial<Studio> & { inks?: SepInk[]; order?: string[]; mesh?: Record<string, number>; names?: Record<string, string> };
    // the shirt: saved, else the order's garment color; none picked = every color prints
    const garment = (saved.garment as string) ?? (row0.garment_color ? hexOfShirt(row0.garment_color) : "");
    const im = orderGroups((o as Order) || { groups: [], lines: [] } as never).flatMap((g) => g.imprints).find((x) => x.id === row0.imprint_id);
    // the print's size on the order is the size (Dec 2, #50227: the backs went to 12.75" and 10.75" wide on the order, but
    // each separation kept the 12" and 10" it was made with, and the films printed small). A separation remembers which
    // order size its width came from (sizeOf); when the order's size changes, the order's size wins and it says so. A width
    // changed here in the studio stands until the order's size changes again. A youth separation goes by the youth size.
    const youthRow = /\(youth\)/i.test(row0.location || "");
    const ordSize = String((youthRow ? (im as { youth?: { size?: string } } | undefined)?.youth?.size : "") || im?.size || "");
    const ordN = parseFloat(ordSize.replace(/[^\d.]/g, " ").trim().split(/\s+/)[0]) || 0, ordTall = /tall|high/i.test(ordSize);
    const ordW = ordTall ? 0 : ordN, ordH = ordTall ? ordN : 0;
    const sizeOf = (saved as { sizeOf?: string }).sizeOf;
    // a size by height ("16.5\" tall") is checked once the art's shape is known (tallCheck below)
    const orderMoved = !!ordW && !!saved.widthIn && (sizeOf != null ? sizeOf !== ordSize : Math.abs(saved.widthIn - ordW) > 0.01);
    const tallMoved = !!ordH && sizeOf != null && sizeOf !== ordSize;
    tallCheck.current = !!ordH && sizeOf == null && !(saved.sizeBy === "h" && Math.abs((saved.heightIn || 0) - ordH) < 0.01) ? ordH : 0;
    const widthIn = orderMoved ? ordW : saved.widthIn || ordW || 11;
    if (orderMoved) setMsg(`The order's print size changed: ${ordW}" wide now (this separation was ${saved.widthIn}"). Print Films again if the old ones went out.`);
    if (tallMoved) setMsg(`The order's print size changed: ${ordH}" tall now. Print Films again if the old ones went out.`);
    // the inks the order names for this print (the mockup's, snapped to the customer's brand colors): a found ink close
    // to one of them takes its name (Oct 16, Nick: #40070 found PMS 179 C / Cool Gray 4 C for their PMS 199 C / Cool Gray 5 C)
    im0.current = im ? { colors: im.colors, size: im.size || "" } : null;
    orderInks.current = String(im?.inks || "").split(",").map((n) => n.trim()).filter(Boolean).map((name) => ({ name, hex: colorHex(name) || "" })).filter((k) => k.hex);
    // the customer's brand colors only when the order names no inks for this print (several sets can't be guessed between)
    if (row0.customer_id && !orderInks.current.length) {
      const { data: cb } = await sb.from("customers").select("brand_colors").eq("id", row0.customer_id).maybeSingle();
      for (const bc of ((cb?.brand_colors || []) as { ink: string }[])) { const hx = colorHex(bc.ink); if (hx && !orderInks.current.some((k) => k.name === bc.ink)) orderInks.current.push({ name: bc.ink, hex: hx }); }
    }
    // a fashion hit on the order (Oct 16, Nick): no underbase unless the separation was already set otherwise
    const fashion = im?.printStyle === "fashion";
    setSt((s) => ({ ...s, ...saved, garment, widthIn, ...(ordSize ? { sizeOf: ordSize } : {}), ...(orderMoved ? { sizeBy: "w" as const, heightIn: undefined } : {}), ...(tallMoved ? { sizeBy: "h" as const, heightIn: ordH } : {}), method: (saved.method as SepSettings["method"]) || s.method, ...(fashion && !saved.underbase ? { underbase: "off" as const } : {}) }));
    if (fashion) setMsg(`Fashion hit on the order: no underbase. Each color prints, flashes and prints again through the same screen${im?.softHand ? ", with soft hand additive" : ""}.`);
    // a new separation starts from what the coach has learned (Make Separations Better, last 30 days)
    if (!saved.inks?.length) {
      const { data: ls } = await sb.from("sep_lessons").select("lesson, default_setting").eq("active", true).gt("expires_at", new Date().toISOString()).not("default_setting", "is", null).order("created_at");
      // "light" in a lesson means a shirt that gets no underbase by the shop's rule (white, cream), not every
      // shirt lighter than navy: a "light shirts: underbase off" lesson turned it off on gray, teal and kelly green (Nov 11)
      const meth = (saved.method as string) || "spot", dk = !garment || baseShirt(garment), p: Partial<Studio> = {}, used: string[] = [];
      for (const l of (ls || []) as { lesson: string; default_setting: LessonDefault }[]) {
        const d = l.default_setting; if (!d || !lessonFits(d, meth, dk) || d.setting === "method" || d.setting === "addMiddle" || d.setting === "colors") continue;
        (p as Record<string, unknown>)[d.setting] = d.value; used.push(l.lesson);
      }
      // the print says it (the order's underbase switch): that wins over anything learned
      if (im?.underbase === false) p.underbase = "off"; else if (im?.underbase === true) p.underbase = "on";
      if (!used.length && p.underbase) setSt((s) => ({ ...s, underbase: p.underbase! }));
      if (used.length) { setSt((s) => ({ ...s, ...p })); lessonNote.current = `Started from what the coach learned: ${used.join(" · ")}`; setMsg(lessonNote.current); }
    }
    // the inks follow the print on the order, whatever stage the separation is at (Nick, Nov 30 2026, #50013: the back
    // went to 1 color after its 6 films were made, and the studio still opened the 6-color set): once on film, it says
    // the films are from before the change and new ones are needed
    if (saved.inks?.length) {
      const m = inksAsOnMockup(saved.inks, im, row0.design_id);
      setInks(m.list);
      const onFilm = !["requested", "in_progress"].includes(row0.status);
      if (m.note) setMsg(onFilm ? `The print on the order changed after these films were made. ${m.note} Shown as it prints now: Back to working, then save, to make its new films.` : m.note);
    }
    if (saved.order) setOrderKeys(saved.order);
    if (saved.mesh) setMesh(saved.mesh);
    if (saved.names) setNames(saved.names);
    const ps0 = (saved as { pressSetup?: { press: string; heads: Slot[]; manual?: boolean } }).pressSetup;
    if (ps0?.press) setPressId(ps0.press);
    setSetup(ps0?.manual && Array.isArray(ps0.heads) ? ps0.heads : null);
    if (row0.status === "requested") { await sb.from("separations").update({ status: "in_progress", assigned_to: email, updated_at: new Date().toISOString() }).eq("id", id); setRow({ ...row0, status: "in_progress", assigned_to: email }); }
    // the art: the imprint's design, else art uploaded straight to this separation
    const d0 = d as Design | null, up = (row0.settings as { art?: SepArt }).art;
    designRef.current = (d0 as (Design & { print_plan?: PrintPlan | null }) | null) || null;
    const des = d0?.file_path ? { file_path: d0.file_path, file_type: d0.file_type, file_name: d0.file_name, preview_path: d0.preview_path } : up?.path ? { file_path: up.path, file_type: up.type, file_name: up.name, preview_path: null as string | null } : null;
    setHasArt(!!des);
    // a logo distressed with a mask (Oct 22, Nick on Peticolas: "take that mask and duplicate it 3 times… and that creates
    // enough distress to output the screens… a black film, composite film"): the film is drawn from the clean art with
    // the mask stacked that many times (the mockup shows one)
    const dsp = (d0?.specs || null) as { cleanPreview?: string; distress?: { mask?: string; layers?: number; fit?: "cover" | "stretch" } } | null;
    if (dsp?.cleanPreview && dsp.distress?.mask) {
      const [{ data: cb }, { data: mb }, { data: su }] = await Promise.all([sb.storage.from("proofs").download(dsp.cleanPreview), sb.storage.from("proofs").download(dsp.distress.mask), sb.storage.from("proofs").createSignedUrl(des?.file_path || dsp.cleanPreview, 3600)]);
      if (cb && mb) {
        const { applyDistress } = await import("@/lib/distress");
        const f = await applyDistress(cb, mb, { layers: dsp.distress.layers || 3, fit: dsp.distress.fit || "cover", name: "film.png" }).catch(() => null);
        if (f) { setOrigUrl(su?.signedUrl || ""); setArtUrl(URL.createObjectURL(f)); return; }
      }
    }
    // Illustrator EPS: read its shapes (vector all the way to the Illustrator file)
    if (des && (isEps(des.file_name || des.file_path, des.file_type || "") || isPdf(des.file_name || des.file_path, des.file_type || ""))) {
      const [{ data: ev }, { data: su }] = await Promise.all([sb.storage.from("proofs").download(des.file_path), sb.storage.from("proofs").createSignedUrl(des.file_path, 3600)]);
      setOrigUrl(su?.signedUrl || "");
      const v = ev ? await readVector(ev, des.file_name || des.file_path, des.file_type || "", { strokes: true }) : null;
      if (v?.ok) { fromShapes.current = true; setVart(v); return; } // (the picture of it is drawn from the shapes, below)
      if (v) setVart(v); // shows why, and a picture of it is separated instead
      // .ai / PDF that isn't flat shapes: drawn from the file itself at high resolution (sharper than the saved preview)
      const drawn = ev && isPdf(des.file_name || des.file_path, des.file_type || "") && !/PostScript|isn't a PDF/i.test(v?.why || "")
        ? await makePreview(new File([ev], des.file_name || "art.ai", { type: des.file_type || "application/pdf" }), 5000).catch(() => null) : null;
      if (drawn) { setArtUrl(URL.createObjectURL(drawn)); return; }
      if (!des.preview_path) { setErr(`This art file ${v?.why || "couldn't be read"}. Fix that in Illustrator, or upload a PNG at the print size.`); setHasArt(false); return; }
      const { data: pb } = await sb.storage.from("proofs").download(des.preview_path);
      if (pb) setArtUrl(URL.createObjectURL(pb));
      return;
    }
    if (des) {
      const raster = /^image\/(png|jpe?g|webp)/i.test(des.file_type || "") || /\.(png|jpe?g|webp)$/i.test(des.file_name || "");
      const svg = /svg/i.test(des.file_type || "") || /\.svg$/i.test(des.file_name || des.file_path || "");
      const paths = [raster || svg ? des.file_path : des.preview_path || des.file_path, des.file_path].filter(Boolean) as string[];
      // SVG that's all filled shapes: the picture is drawn from its shapes (fitted to the art, see `vart`), never the file
      // itself. Setting the file's picture here after the shapes were drawn put a page-size picture under shapes measured
      // by the art, which cut off the outer edge (the sun's ray tips) whenever this download finished last.
      let shapesOnly = false;
      if (svg) { const { data: sv } = await sb.storage.from("proofs").download(des.file_path); if (sv) { const v = parseSvg(await sv.text(), { strokes: true }); if (v.ok) { fromShapes.current = true; shapesOnly = true; } setVart(v); } }
      const { data: urls } = await sb.storage.from("proofs").createSignedUrls(paths, 3600);
      setOrigUrl(urls?.[1]?.signedUrl || urls?.[0]?.signedUrl || "");
      if (shapesOnly) return;
      // the art as a local blob, so the canvas can read its pixels (no cross-site image)
      const { data: blob } = await sb.storage.from("proofs").download(paths[0]);
      setArtUrl(blob ? URL.createObjectURL(blob) : urls?.[0]?.signedUrl || "");
    }
  }, [sb, id]);
  useEffect(() => { load(); }, [load]);
  // vector art: the picture the Studio works from is drawn from its shapes (without the background, when removed)
  useEffect(() => { if (vart?.ok && (fromShapes.current || vart !== vraw || vart.w !== vraw?.w)) { const u = URL.createObjectURL(new Blob([vartSvg(vart)], { type: "image/svg+xml" })); urlFrame.current = { url: u, v: vart }; setArtUrl(u); } }, [vart]);
  // a picture is cropped to its art (empty see-through space, or a white background when that isn't printed), so the
  // print width, the ppi and the films measure the graphic, not the box around it
  useEffect(() => { if (!artUrl) return; const fr = urlFrame.current?.url === artUrl ? urlFrame.current.v : null; loadImg(artUrl).then((im) => (vart?.ok ? im : cropImgToArt(im, st.removeBg))).then((im) => { imgFrame.set(im, fr); setImg(im); }).catch((e) => setErr(e.message)); }, [artUrl, st.removeBg]); // eslint-disable-line react-hooks/exhaustive-deps
  // vector art drawn from its shapes has no white background: flooding near-white from the edges took out white
  // letters that touch the art's edge (Oct 16, #40070's "C O O" and the MH monogram)
  useEffect(() => { if (!img) return; pxRef.current = pixelsOf(img, st.removeBg && !vart?.ok, !!vart); pxFrame.current = imgFrame.get(img) || null; setPxTick((t) => t + 1); }, [img, st.removeBg, vart]);

  /* ---------- fades (gradients) between inks ---------- */
  // each fade in the art, with its middle color (from the art itself) and whether two inks' halftones can make it:
  // yellow and blue dots side by side mix in light toward a dull gray-green, not the art's bright green, so the shop
  // adds a third screen for the middle (as with Separo)
  const fadeRows = useMemo(() => fadesOf(inks, pxRef.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inks, pxTick]);
  function addMiddle(ah: string, bh: string, mid: string) {
    setInks((l) => withMiddle(l, ah, bh, mid, st.lib));
    setSt((x) => ({ ...x, maxColors: Math.min(12, inks.length + 1) }));
  }
  /* ---------- combining inks (drag one swatch onto another) ---------- */
  const [dragInk, setDragInk] = useState<number | null>(null), [dropOn, setDropOn] = useState<number | null>(null);
  /** ink `from` prints as ink `to` from now on: its art colors join `to`'s, one screen */
  function combineInks(from: number, to: number) {
    setInks((l) => {
      const src = l[from], dst = l[to]; if (!src || !dst) return l;
      const moved = [src.hex, ...(src.also || [])];
      const merged: SepInk = { ...dst, also: [...(dst.also || []), ...moved].filter((h, q, a) => h !== dst.hex && a.indexOf(h) === q) };
      // fades that ran to the combined ink now run to the ink it joined
      const fix = (x: SepInk): SepInk => (x.fadeTo?.some((h) => moved.includes(h)) ? { ...x, fadeTo: [...new Set(x.fadeTo.map((h) => (moved.includes(h) ? dst.hex : h)))].filter((h) => h !== x.hex) } : x);
      const fadeTo = [...new Set([...(dst.fadeTo || []), ...(src.fadeTo || [])])].filter((h) => h !== dst.hex && !moved.includes(h));
      return l.map((x, j) => (j === to ? { ...merged, ...(fadeTo.length ? { fadeTo } : { fadeTo: undefined }) } : fix(x))).filter((_, j) => j !== from);
    });
    setMatchAt(null);
    setSt((x) => ({ ...x, maxColors: Math.max(1, inks.length - 1) }));
    setMsg(`Combined: ${inks[from]?.name} now prints as ${inks[to]?.name} (one screen). Split it again from that ink.`);
  }
  function splitInk(i: number) {
    setInks((l) => { const k = l[i]; if (!k?.also?.length) return l; const back = k.also.map((h) => ({ hex: h, name: inkName(h, st.lib) })); return [...l.slice(0, i), { ...k, also: undefined }, ...back, ...l.slice(i + 1)]; });
    setSt((x) => ({ ...x, maxColors: Math.min(12, inks.length + (inks[i]?.also?.length || 0)) }));
  }
  /* ---------- Make Separations Better (the coach) ---------- */
  const pendingFind = useRef(false);
  function applyCoach(changes: CoachChange[]) {
    const p: Partial<Studio> = {}, notes: string[] = [];
    for (const c of changes) {
      if (c.setting === "method") { const m = c.value === "sim" ? "sim" : "spot"; set({ method: m }); findInks(m, true); continue; }
      if (c.setting === "colors") { p.maxColors = +c.value; pendingFind.current = true; continue; }
      if (c.setting === "addMiddle") {
        const [a, b] = String(c.value).split("|").map((x) => x.trim().toLowerCase());
        const f = fadeRows.find((r) => [r.a.name.toLowerCase(), r.b.name.toLowerCase()].sort().join("|") === [a, b].sort().join("|"));
        if (f) addMiddle(f.a.hex, f.b.hex, f.mid); else notes.push(`no fade between ${c.value.toString().replace("|", " and ")}`);
        continue;
      }
      (p as Record<string, unknown>)[c.setting] = c.value;
    }
    if (Object.keys(p).length) set(p);
    setMsg(notes.length ? `Applied, except: ${notes.join("; ")}.` : "Applied. Save Draft to keep it.");
  }
  useEffect(() => { if (pendingFind.current) { pendingFind.current = false; findInks(); } }); // eslint-disable-line react-hooks/exhaustive-deps
  const coachContext = () => ({
    order_id: row?.order_id || undefined, separation: row ? `S-${row.number}` : undefined, location: row?.location, status: row?.status,
    shirt: st.garment ? { color: st.garment, name: row?.garment_color, dark: isDark(st.garment) } : "none picked: every color prints",
    method: st.method, art: vart?.ok ? "vector" : img ? `picture ${img.naturalWidth}×${img.naturalHeight} px (${Math.round((img.naturalWidth || 0) / st.widthIn)} ppi at the print size)` : "none",
    print_width_in: st.widthIn,
    settings: { colors: st.maxColors, underbase: st.underbase, highlight: st.highlight, chokePt: st.chokePt ?? CHOKE_PT, trapPt: st.trapPt ?? TRAP_PT, finePt: st.finePt ?? FINE_PT, fineChokePt: st.fineChokePt ?? FINE_CHOKE_PT, bumpPt: st.bumpPt ?? BUMP_PT, blackOver: st.blackOver ?? true, lpi: st.lpi, angle: st.angle, dot: st.dot || "ellipse", pressGain: st.pressGain ?? PRESS_GAIN, dpi: st.dpi },
    inks: inks.map((k) => ({ name: k.name, art_color: k.hex, ...(k.also?.length ? { combined_with: k.also } : {}), ...(k.fadeTo?.length ? { fades_to: k.fadeTo.map((h) => inks.find((q) => q.hex === h)?.name || h) } : {}) })),
    plates: plates.map((p, i) => ({ order: i + 1, name: p.name, kind: p.kind, coverage: `${(p.coverage * 100).toFixed(1)}%`, mesh: p.mesh, halftone: st.method === "sim" || !!p.tonal })),
    fades: fadeRows.map((f) => ({ from: f.a.name, to: f.b.name, middle: f.midWord, muddy_middle_risk: !!f.risky })),
    shading_between_colors: hint ? `${Math.round(hint * 100)}%` : undefined,
  });
  const coachImages = () => {
    const out: { label: string; data: string }[] = [];
    const grab = (c: HTMLCanvasElement | null, label: string) => {
      if (!c || !c.width) return;
      try {
        const k = Math.min(1, 1100 / Math.max(c.width, c.height)), t = document.createElement("canvas");
        t.width = Math.round(c.width * k); t.height = Math.round(c.height * k);
        const g = t.getContext("2d")!; g.fillStyle = shirtOf(st); g.fillRect(0, 0, t.width, t.height); g.drawImage(c, 0, 0, t.width, t.height);
        out.push({ label, data: t.toDataURL("image/jpeg", 0.85).split(",")[1] });
      } catch { /* a canvas that can't be read is just left out */ }
    };
    if (cv.current) grab(cv.current, solo ? "The film for one screen (black = ink):" : "Soft proof: how the separation prints on the shirt:");
    else if (res) {
      // the Coach tab: the proof canvas isn't on screen, so draw the proof here
      const c = document.createElement("canvas"); c.width = res.w; c.height = res.h;
      const x = c.getContext("2d")!, id = x.createImageData(res.w, res.h);
      id.data.set(composite({ plates, w: res.w, h: res.h }, shirtOf(st), undefined, st.pressGain ?? PRESS_GAIN)); x.putImageData(id, 0, 0); grab(c, "Soft proof: how the separation prints on the shirt:");
    }
    if (cvOrig.current) grab(cvOrig.current, "The original art:");
    else if (img) { const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d")!.drawImage(img, 0, 0); grab(c, "The original art:"); }
    return out;
  };

  /* ---------- find inks (first time, or on request) ---------- */
  // auto: find as many inks as the art needs and set the Colors count to that; otherwise use the Colors count (fewer
  // than the art has: the inks easiest to mix from the others are left out and printed as halftones of them)
  // the inks as the mockup shows them (Oct 22, Nick on #40091 / #40092: the black and white Boneyard logo was changed to
  // all white in the mockup, but separations brought in the art as uploaded: "you've got to bring in the version that it
  // became"). The Mockup Creator saves each logo color's ink on the print (imprint.inkMap): every ink found in the art
  // takes the mockup's ink, and colors that became the same ink print on one screen
  const asOnMockup = (list: SepInk[]) => {
    const im = order && row?.imprint_id ? orderGroups(order).flatMap((g) => g.imprints).find((x) => x.id === row.imprint_id) : undefined;
    return inksAsOnMockup(list, im, row?.design_id || null);
  };
  const findInks = useCallback((method = st.method, auto = false, fromPlan = false) => {
    const px = pxRef.current; if (!px) return;
    // sim tries every candidate ink against the whole art (a few seconds): let the page say so first
    setBusy("Finding inks…");
    setTimeout(() => {
      // the print plan: the same one the Mockup Creator shows for this logo (saved on the design), else worked out
      // here the same way (and saved on the design, so the mockup and the price match the screens)
      if (auto) {
        const d0 = designRef.current;
        let plan = fromPlan ? planFor(d0?.print_plan, px, shirtOf(st), st.lib) : null;
        const fresh = !plan;
        if (!plan) plan = planPrint(px, { garment: shirtOf(st), lib: st.lib, method: fromPlan ? undefined : method });
        const spots = (vart?.shapes || []).filter((sh) => sh.ink && !/%$/.test(sh.ink));
        const swatch = (hex: string) => { let best = "", bd = 4; for (const sh of spots) { const dd = deltaE(hex, sh.fill); if (dd < bd) { bd = dd; best = sh.ink!; } } return best; };
        const m = asOnMockup(plan.inks.map((k) => ({ ...k, name: swatch(k.hex) || orderName(k.hex) || k.name })));
        const list = m.list;
        setSt((x) => ({ ...x, method: plan!.method, maxColors: Math.max(1, list.length) }));
        setNatural(list.length);
        setInks(list);
        setMsg((fromPlan && !fresh ? `From the logo's print plan (same as the mockup): ${plan.why}` : plan.why) + (m.note ? ` ${m.note}` : "") + (lessonNote.current ? ` ${lessonNote.current}` : ""));
        lessonNote.current = "";
        if (fresh && fromPlan && d0?.id) { sb.from("designs").update({ print_plan: plan }).eq("id", d0.id).then(() => {}); d0.print_plan = plan; }
        setOrderKeys([]); setNames({}); setHidden(new Set()); setMatchAt(null); setBusy("");
        return;
      }
      // Colors + Apply (spot): change how many inks the logo prints in, starting from the inks it has now. Fewer: the
      // ink easiest to do without goes (a fade's middle screen first; its area prints as the others' halftones).
      // More: a fade gets another step, else the next color in the art gets its own ink.
      if (method === "spot" && inks.length) {
        const r = adjustInks(px, inks, st.maxColors, st.lib);
        setInks(r.inks); setMsg(r.note); setSt((x) => ({ ...x, maxColors: r.inks.length }));
        setOrderKeys([]); setMatchAt(null); setBusy("");
        return;
      }
      const want = auto ? (method === "sim" ? 8 : 12) : st.maxColors;
      const f = method === "sim" ? findSimInks(px, shirtOf(st), want) : findColors(px, want, 9, 0.004, shirtOf(st));
      if (auto || f.length < want) setSt((x) => ({ ...x, maxColors: Math.max(1, f.length) }));
      if (auto) setNatural(f.length);
      if (!auto && f.length < want) setMsg(`This art has ${f.length} color${f.length === 1 ? "" : "s"}. More inks would print almost nothing, so it stays at ${f.length}.`);
      // vector art with spot swatches (.ai / PDF): an ink that is one of the art's swatches takes the swatch's name
      const spots = (vart?.shapes || []).filter((sh) => sh.ink && !/%$/.test(sh.ink));
      const swatch = (hex: string) => { let best = "", bd = 4; for (const sh of spots) { const d = deltaE(hex, sh.fill); if (d < bd) { bd = d; best = sh.ink!; } } return best; };
      const m = asOnMockup(f.map((x) => ({ hex: x.hex, name: swatch(x.hex) || orderName(x.hex) || inkName(x.hex, st.lib), ...("fadeTo" in x && x.fadeTo?.length ? { fadeTo: x.fadeTo } : {}) })));
      let list: SepInk[] = m.list;
      if (m.note) setMsg(m.note);
      // one-color art is its ink, whatever color it's drawn in (Nov 11: #40351's logo drawn black, printed White on a
      // black shirt, was read as "shirt" and printed almost nothing): the print names one ink and the art is one color
      if (method === "spot" && orderInks.current.length === 1 && !(im0.current && +(im0.current.colors || 0) > 1)) {
        const raw = findColors(px, 3, 9, 0.004);
        if (raw.length && raw[0].share >= 0.9) { list = [{ hex: raw[0].hex, name: orderInks.current[0].name, shirt: false }]; setMsg(`One-color art: printed as ${orderInks.current[0].name}, the ink this print names.`); }
      }
      setInks(list);
      setOrderKeys([]); setNames({}); setHidden(new Set()); setMatchAt(null); setBusy("");
    }, 30);
  }, [st.method, st.garment, st.maxColors, st.lib, vart, sb, inks, order, row]); // eslint-disable-line react-hooks/exhaustive-deps
  const hint = useMemo(() => { const px = pxRef.current; if (!px || !inks.length || st.method === "sim") return 0; return gradientShare(px, inks.map((k) => k.hex)); }, [pxTick, inks, st.method]);
  useEffect(() => {
    if (!pxTick) return;
    if (refind.current !== false && img !== refind.current) { refind.current = false; findInks(st.method, true, false); return; }
    if (!inks.length) { const fresh = freshFind.current; freshFind.current = false; findInks(st.method, true, !fresh); }
  }, [pxTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // the shirts this print goes on (Oct 22, Nick on #40092: Battle of the Boneyard prints on Athletic Heather AND
  // Scarlet: "the way you had it was going to knock out the gray because it goes on the gray, but it also goes on the
  // black, so it would have printed wrong"). One set of screens prints every shirt in the group, so with more than one
  // shirt color nothing is left to the shirt: every color prints
  const groupShirts = useMemo(() => {
    if (!order || !row) return [] as { name: string; hex: string }[];
    // the row's group, and any other group printing the same art in the same spot (they share the screens)
    const gs = orderGroups(order).filter((x) => x.id === row.group_id || (!!row.design_id && x.imprints.some((im) => im.design_id === row.design_id && im.location === row.location)));
    const out: { name: string; hex: string }[] = [];
    for (const c of [...new Set(gs.flatMap((g) => g.lines).filter((l) => Object.values(l.sizes || {}).some((q) => +(q || 0) > 0)).map((l) => l.color).filter(Boolean))]) {
      const hex = hexOfShirt(c);
      if (hex && !out.some((o) => deltaE(o.hex, hex) < 12)) out.push({ name: c, hex });
    }
    // colors that print alike are one shirt (Violet and Purple): only really different shirts count
    return shirtSets(out).map((x) => ({ name: x.names.join(" / "), hex: x.hex }));
  }, [order, row]);
  const multiShirt = groupShirts.length > 1;
  // the mockup(s) of the garments this print goes on, so the film room sees what it's for (Oct 22, Nick on #40092:
  // "there's no way for Jose to know what the original shirt looks like… there's got to be a mock-up")
  const [mocks, setMocks] = useState<{ url: string; cap: string }[]>([]);
  useEffect(() => {
    if (!order || !row) { setMocks([]); return; }
    const gs = orderGroups(order).filter((x) => x.id === row.group_id || (!!row.design_id && x.imprints.some((im) => im.design_id === row.design_id && im.location === row.location)));
    // one mockup per style and color (a line repeated for extras has none of its own)
    const uniq = (g: (typeof gs)[number]) => g.lines.filter((l, i, a) => a.findIndex((y) => `${y.style}|${y.color}`.toLowerCase() === `${l.style}|${l.color}`.toLowerCase()) === i);
    const want = gs.flatMap((g) => { const ls = uniq(g); return (g.mockupThumbs || []).map((p, i) => ({ p, cap: [g.name, ls[i] ? [ls[i].style, ls[i].color].filter(Boolean).join(" ") : ""].filter(Boolean).join(" · ") })); }).filter((x) => x.p).slice(0, 8);
    if (!want.length) { setMocks([]); return; }
    let live = true;
    sb.storage.from("proofs").createSignedUrls(want.map((x) => x.p), 3600).then(({ data }) => { if (live) setMocks(want.map((x, i) => ({ url: data?.[i]?.signedUrl || "", cap: x.cap })).filter((x) => x.url)); });
    return () => { live = false; };
  }, [order, row]); // eslint-disable-line react-hooks/exhaustive-deps
  /** what the separator is given: with several shirt colors no ink is left to the shirt */
  const sepIn = (w: number) => ({
    ks: inks.map((k) => ({ hex: k.hex, name: k.name, fadeTo: k.fadeTo, also: k.also, shirt: k.noPrint ? true : multiShirt ? false : k.shirt })),
    so: { ...sepOpts({ ...st, widthIn: st.widthIn * spanRef.current }, w), ...(multiShirt ? { dropGarment: false } : {}) } as SepSettings,
  });

  /* ---------- separate (a moment after anything changes) ---------- */
  useEffect(() => {
    const px = pxRef.current; if (!px || !inks.length) return;
    // the frame these pixels were drawn in, taken with them (Dec 8 2026, #50280: the films lost the art's bottom ½"):
    // a setting changed while vector art was being drawn again in a new frame measured the old picture's ink and laid
    // it on the new frame. Vector art is only separated, and its frame only measured, in the frame its pixels show.
    const fr = pxFrame.current;
    if (vart?.ok && fr !== vart) return; // the picture in this frame is still being drawn: it separates when it lands
    setBusy("Separating…");
    const t = setTimeout(() => {
      const { ks, so } = sepIn(px.w);
      const r = separate(px, ks, so, vart?.ok && st.method === "spot" ? vectorCover(vart, px, ks, so, st.blackOver ?? true) : undefined);
      // show the ink's real color, not the art's
      r.plates.forEach((p) => { const k = inks.find((x) => "c" + x.hex.slice(1) === p.key); if (k) p.hex = shown(k); });
      hiRef.current = null;
      // the print width is the ink's width (#50127: a background left to the shirt made 11.5" print 9"): how much wider
      // the whole picture is than its ink, for every size worked out from the picture. Vector art is drawn again from its
      // shapes in just the printing part of its frame (#50128: its 10" was a navy box, the ink 5.4"), so its films,
      // Illustrator file and sizes are the ink; it settles in one step (the next separation fills the frame)
      if (vart?.ok && fr === vart) {
        const vb = inkBox(r);
        // (this separation still shows; the next one, in the new frame, replaces it)
        if (vb) setInkFrame({ x: vart.x + (vb.x / r.w) * vart.w, y: vart.y + (vb.y / r.h) * vart.h, w: (vb.w / r.w) * vart.w, h: (vb.h / r.h) * vart.h });
      }
      const b = vart?.ok ? null : inkBox(r);
      const sp = b ? r.w / b.w : 1;
      if (Math.abs(sp - spanRef.current) > 0.002) { spanRef.current = sp; setSpan(sp); }
      setRes(r); setBusy("");
    }, 60);
    return () => clearTimeout(t);
  }, [pxTick, inks, st.method, st.garment, st.underbase, st.chokePt, st.highlight, st.dropGarment, st.trapPt, st.blackOver, st.widthIn, st.baseFor, st.finePt, st.fineChokePt, st.bumpPt, st.pressGain, multiShirt]); // eslint-disable-line react-hooks/exhaustive-deps

  // plates in the chosen print order (new plates keep their default spot)
  // suggested mesh per screen from its smallest detail (156 unless the detail is very small; the base matches the
  // finest color on it)
  const [meshSug, setMeshSug] = useState<Record<string, { mesh: number; why: string }>>({});
  useEffect(() => {
    if (!res) return;
    const t = setTimeout(() => {
      const out: Record<string, { mesh: number; why: string }> = {};
      for (const p of res.plates) {
        if (p.tonal || st.method === "sim" || p.kind === "highlight") continue;
        if (p.kind === "underbase") { out[p.key] = { mesh: 156, why: "Underbase: 156, or as fine as the finest color printed on it." }; continue; }
        const d = smallestDetail(p.alpha, res.w, res.h, printW);
        const m = d ? meshFor(d.smallestUm, d.kind) : 156;
        out[p.key] = { mesh: m, why: d ? `Smallest detail: ${d.what} ${(d.smallestUm / 1000).toFixed(2)} mm at ${st.widthIn}" wide. ${m} mesh holds ${d.kind === "dot" ? "dots" : "lines"} about ${(holdsUm(m, d.kind) / 1000).toFixed(2)} mm and up.` : "No fine detail: 156." };
      }
      const base = res.plates.find((p) => p.kind === "underbase");
      if (base && out[base.key]) {
        // the base prints under the colors' dots too: as fine as the finest based color
        const based = res.plates.filter((p) => p.kind === "color" && !neverBase(printShade({ hex: "#" + p.key.slice(1), name: p.name })) && (st.baseFor?.[p.key] ?? baseByDefault(printShade({ hex: "#" + p.key.slice(1), name: p.name }))) && out[p.key]);
        const finest = based.reduce((a, p) => (out[p.key].mesh > a.mesh ? { mesh: out[p.key].mesh, name: p.name } : a), { mesh: out[base.key].mesh, name: "" });
        if (finest.name && finest.mesh > out[base.key].mesh) out[base.key] = { mesh: finest.mesh, why: `${finest.name} needs ${finest.mesh} for its small detail, and the base prints under it, so the base is ${finest.mesh} too.` };
      }
      setMeshSug(out);
    }, 120);
    return () => clearTimeout(t);
  }, [res, st.widthIn, printW, st.method, st.baseFor]);
  const arrange = useCallback((ps: Plate[]) => {
    const list = ps.map((p) => ({ ...p, name: names[p.key] || p.name, mesh: mesh[p.key] ?? meshSug[p.key]?.mesh ?? p.mesh }));
    if (!orderKeys.length) return list;
    return [...list].sort((a, b) => { const x = orderKeys.indexOf(a.key), y = orderKeys.indexOf(b.key); return (x < 0 ? 999 : x) - (y < 0 ? 999 : y); });
  }, [orderKeys, names, mesh, meshSug]);
  const plates = useMemo(() => (res ? arrange(res.plates) : []), [res, arrange]);

  /* ---------- draw ---------- */
  useEffect(() => {
    const c = cv.current; if (!c || !res) return;
    c.width = res.w; c.height = res.h;
    const x = c.getContext("2d")!;
    const imgData = x.createImageData(res.w, res.h);
    if (solo) {
      // one plate as film: black where the ink goes
      const p = plates.find((q) => q.key === solo);
      if (p) for (let i = 0; i < p.alpha.length; i++) { const v = 255 - p.alpha[i]; imgData.data[i * 4] = imgData.data[i * 4 + 1] = imgData.data[i * 4 + 2] = v; imgData.data[i * 4 + 3] = 255; }
    } else {
      imgData.data.set(composite({ plates, w: res.w, h: res.h }, shirtOf(st), new Set(plates.filter((p) => !hidden.has(p.key)).map((p) => p.key)), st.pressGain ?? PRESS_GAIN, bg === "checker" || !st.garment));
    }
    x.putImageData(imgData, 0, 0);
  }, [res, plates, hidden, solo, st.garment, bg, tab]); // eslint-disable-line react-hooks/exhaustive-deps

  // film close-up: about 0.6" of the real film around the clicked spot, at the film settings (dots, dpi, mesh)
  const LOUPE_IN = 0.6;
  useEffect(() => {
    const c = loupeCv.current, p = plates.find((q) => q.key === solo); if (!c || !p || !res || !loupe) return;
    const ppi = res.w / printW, n = Math.max(8, Math.round(LOUPE_IN * ppi)), x0 = Math.max(0, Math.min(res.w - n, loupe.x - (n >> 1))), y0 = Math.max(0, Math.min(res.h - n, loupe.y - (n >> 1)));
    const cw = Math.min(n, res.w), ch = Math.min(n, res.h), a = new Uint8Array(cw * ch), within = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const j = (y0 + y) * res.w + x0 + x; a[y * cw + x] = p.alpha[j];
      let m = 0; for (const q of plates) if (q.alpha[j] > m) m = q.alpha[j]; within[y * cw + x] = m;
    }
    const ht = st.method === "sim" || !!p.tonal;
    const f = filmBits({ ...p, alpha: a }, cw, ch, cw / ppi, st.dpi, { halftone: ht, lpi: lpiOf(st, p.key), angle: st.angle, dot: st.dot || "ellipse", mesh: p.mesh, within });
    c.width = f.W; c.height = f.H;
    const x = c.getContext("2d")!, d = x.createImageData(f.W, f.H), rb = Math.ceil(f.W / 8);
    for (let yy = 0; yy < f.H; yy++) for (let xx = 0; xx < f.W; xx++) { const on = f.bits[yy * rb + (xx >> 3)] & (0x80 >> (xx & 7)), o = (yy * f.W + xx) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = on ? 0 : 255; d.data[o + 3] = 255; }
    x.putImageData(d, 0, 0);
  }, [loupe, solo, plates, res, st.widthIn, printW, st.dpi, st.lpi, st.lpiFor, st.angle, st.dot, st.method]);

  // "Original" and Compare show the art as it became on the mockup (Oct 22, Nick on #40091: "this original versus compare
  // mode… it's got the black"): each logo color in the mockup's ink, colors taken out on the mockup see-through
  const mockMap = useMemo(() => {
    if (!order || !row?.imprint_id) return null;
    const im = orderGroups(order).flatMap((g) => g.imprints).find((x) => x.id === row.imprint_id) as { inkMap?: { design: string; map: Record<string, { name: string; hex: string }> } } | undefined;
    const m = im?.inkMap && (!row.design_id || im.inkMap.design === row.design_id) ? im.inkMap.map : null;
    return m && Object.keys(m).length ? m : null;
  }, [order, row]);
  useEffect(() => {
    const c = cvOrig.current, px = pxRef.current; if (!c || !px) return;
    c.width = px.w; c.height = px.h;
    const data = new Uint8ClampedArray(px.data);
    if (mockMap) {
      const rgb = (h: string) => { const v = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) || 0); };
      const pairs = Object.entries(mockMap).map(([src, v]) => ({ s: rgb(src), t: v.name === "none" ? null : rgb(v.hex || colorHex(v.name) || src) }));
      const memo = new Map<number, number[] | null | undefined>();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
        let out = memo.get(key);
        if (!memo.has(key)) {
          let best = -1, bd = Infinity;
          for (let j = 0; j < pairs.length; j++) { const q = pairs[j].s, dd = (data[i] - q[0]) ** 2 + (data[i + 1] - q[1]) ** 2 + (data[i + 2] - q[2]) ** 2; if (dd < bd) { bd = dd; best = j; } }
          out = best < 0 || bd > 70 * 70 ? undefined : pairs[best].t ? [0, 1, 2].map((q) => Math.max(0, Math.min(255, data[i + q] + pairs[best].t![q] - pairs[best].s[q]))) : null;
          memo.set(key, out);
        }
        if (out === undefined) continue;
        if (out === null) { data[i + 3] = 0; continue; }
        data[i] = out[0]; data[i + 1] = out[1]; data[i + 2] = out[2];
      }
    }
    c.getContext("2d")!.putImageData(new ImageData(data, px.w, px.h), 0, 0);
  }, [pxTick, view, mockMap, tab]);

  // eyedropper: click the preview to add that color from the art as an ink
  const onPick = (e: MouseEvent<HTMLCanvasElement>) => {
    if (solo && !pick && res) {
      // film close-up of this spot
      const r = e.currentTarget.getBoundingClientRect();
      setLoupe({ x: Math.floor(((e.clientX - r.left) / r.width) * res.w), y: Math.floor(((e.clientY - r.top) / r.height) * res.h) });
      return;
    }
    if (!pick) return;
    const px = pxRef.current, c = cv.current; if (!px || !c) return;
    const r = c.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * px.w), y = Math.floor(((e.clientY - r.top) / r.height) * px.h);
    const o = (y * px.w + x) * 4; if (px.data[o + 3] < 128) { setMsg("That spot is the shirt (no art there)."); return; }
    const hex = "#" + [px.data[o], px.data[o + 1], px.data[o + 2]].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
    setInks((l) => [...l, { hex, name: inkName(hex, st.lib) }]); setPick(false);
  };

  /* ---------- full size (for the files) ---------- */
  // the screen works on a copy of at most 2,400 px; the Illustrator file and films are separated again from the art
  // at full size: the art's own pixels (up to OUT_PPI at the print width), vector art drawn at OUT_PPI
  const [siblings, setSiblings] = useState<(Pick<SepRow, "id" | "location" | "status" | "imprint_id" | "group_id" | "design_id" | "preview_path"> & { screens: number; pic?: string; bg?: string })[]>([]);
  const [zoom, setZoom] = useState<number | null>(null);
  // which settings lines are opened up (remembered, like the other toggles)
  const [more, setMore] = useSticky<string[]>("sep.more", []);
  const toggleMore = (k: string) => setMore(more.includes(k) ? more.filter((x) => x !== k) : [...more, k]);
  const designRef = useRef<(Design & { print_plan?: PrintPlan | null }) | null>(null);
  const orderInks = useRef<{ name: string; hex: string }[]>([]);
  const im0 = useRef<{ colors?: number | string; size?: string } | null>(null);
  /** an older separation of a print sized by height: the order's height (in), checked against its width once the art's shape is known */
  const tallCheck = useRef(0);
  /** the order's own ink name for a found color, when one is close (ΔE under 20) */
  const orderName = (hex: string) => { let best = "", bd = 20; for (const k of orderInks.current) { const d = deltaE(hex, k.hex); if (d < bd) { bd = d; best = k.name; } } return best; };
  const hiRef = useRef<{ key: string; plates: Plate[]; w: number; h: number; ppi: number } | null>(null);
  const outSize = useCallback(() => {
    if (!img) return { side: MAX_SIDE, ppi: 0 };
    const nw = img.naturalWidth || 1, nh = img.naturalHeight || 1, long = Math.max(nw, nh);
    let side = (printW * OUT_PPI * long) / nw;
    if (!vart) side = Math.min(side, long);
    side = Math.min(side, OUT_MAX_SIDE, Math.sqrt(OUT_MAX_PX * (long / Math.min(nw, nh))));
    return { side: Math.round(side), ppi: Math.round((side * (nw / long)) / printW) };
  }, [img, vart, printW]);
  /** what the films would leave off: the whole art (vector, before it's narrowed to its ink) separated on its own,
   * its printing part measured, and compared with the frame the films use. "" when nothing's cut. */
  async function artCutOff(): Promise<string> {
    if (!vart?.ok || !vfit?.ok || vart === vfit) return "";
    const im = await loadImg(URL.createObjectURL(new Blob([vartSvg(vfit)], { type: "image/svg+xml" }))).catch(() => null);
    if (!im) return "";
    const px = pixelsOf(im, false, true, 900);
    const { ks, so } = sepIn(px.w);
    const r = separate(px, ks, so, st.method === "spot" ? vectorCover(vfit, px, ks, so, st.blackOver ?? true) : undefined);
    const b = inkBox(r, 0) || { x: 0, y: 0, w: r.w, h: r.h };
    const ink = { x0: vfit.x + (b.x / r.w) * vfit.w, y0: vfit.y + (b.y / r.h) * vfit.h, x1: vfit.x + ((b.x + b.w) / r.w) * vfit.w, y1: vfit.y + ((b.y + b.h) / r.h) * vfit.h };
    const tol = (2 / r.w) * vfit.w + vfit.w * 0.004, inch = printW / vart.w;
    const off = { top: vart.y - ink.y0, bottom: ink.y1 - (vart.y + vart.h), left: vart.x - ink.x0, right: ink.x1 - (vart.x + vart.w) };
    const cut = (Object.entries(off) as [string, number][]).filter(([, d]) => d > tol).map(([k, d]) => `${(Math.round(d * inch * 100) / 100).toFixed(2)}" at the ${k}`);
    return cut.length ? `These films would leave off art (${cut.join(", ")}), so none were made. The Studio is measuring the art again; check the picture shows all of it and make the films again.` : "";
  }
  async function fullSep() {
    const key = JSON.stringify([inks, st, names, mesh, orderKeys, !!vart?.ok, multiShirt]);
    if (hiRef.current?.key === key) return hiRef.current;
    if (!img || !pxRef.current) throw new Error("The art isn't loaded yet.");
    if (vart?.ok && imgFrame.get(img) !== vart) throw new Error("The art is still being drawn. Try again in a moment.");
    // the films never cut the art (Nick, Dec 8 2026: "we should never do things like cut off film"): the whole art is
    // separated again on its own, and everything that prints must sit inside the films' frame, or no film is made
    const cut = await artCutOff();
    if (cut) { setInkFrame(null); hiRef.current = null; throw new Error(cut); }
    setBusy("Separating at full size…"); await new Promise((r) => setTimeout(r, 40));
    const { side, ppi } = outSize();
    const px = pixelsOf(img, st.removeBg && !vart?.ok, !!vart, side);
    const { ks, so } = sepIn(px.w);
    const r0 = separate(px, ks, so, vart?.ok && st.method === "spot" ? vectorCover(vart, px, ks, so, st.blackOver ?? true) : undefined);
    // the films are the ink, st.widthIn wide: a picture's empty or shirt-colored edges are cut off (#50127)
    const r = vart?.ok ? r0 : cropToInk(r0);
    r.plates.forEach((p) => { const q = inks.find((x) => "c" + x.hex.slice(1) === p.key); if (q) p.hex = shown(q); });
    // a picture under 400 ppi: the plates (not the art) are drawn again at 400 ppi, following the art's own soft
    // edges, so the Illustrator file doesn't step in the art's pixels
    let w = r.w, h = r.h, outPpi = ppi;
    if (!vart && ppi && ppi < OUT_PPI) {
      const k = Math.min(OUT_PPI / ppi, OUT_MAX_SIDE / Math.max(r.w, r.h), Math.sqrt(OUT_MAX_PX / (r.w * r.h)));
      if (k > 1.15) {
        setBusy("Smoothing the plates to 400 ppi…"); await new Promise((res) => setTimeout(res, 20));
        const W = Math.round(r.w * k), H = Math.round(r.h * k);
        r.plates.forEach((p) => { p.alpha = resamplePlate(p, r.w, r.h, W, H); delete p.bump; });
        w = W; h = H; outPpi = Math.round(W / st.widthIn);
      }
    }
    // solid films: slivers where the art's shapes meet taken out and lines too thin for the screen drawn at the thinnest
    // it holds, so nothing burns dashed or broken (Dec 1, Nick, #50212); films, the RIP file and the Illustrator file
    const plates = arrange(r.plates), lp = w / st.widthIn;
    void lp; void solidLines; // held back: first try roughened shape edges (Dec 1), being reworked
    hiRef.current = { key, plates, w, h, ppi: outPpi };
    return hiRef.current;
  }

  /* ---------- outputs ---------- */
  const title = `${order ? `#${order.number}` : `S-${row?.number ?? ""}`} ${row?.location || ""}`.trim();
  // the art's height over its width, for the Size row's height box
  // (the ink's own box: what the W and H sizes and the films are)
  const inkB = useMemo(() => (res && !vart?.ok ? inkBox(res) : null), [res, vart]);
  const artAsp = inkB ? inkB.h / inkB.w : res && res.w ? res.h / res.w : img && img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0;
  // a size that's likely wrong, said before any film is made (Nick, Nov 23 2026: #50127 / #50128 printed the wrong size):
  // bigger than a screen prints, or not the size the order asks for
  const sizeWarn = useMemo(() => {
    if (!res || !artAsp) return "";
    const W = st.widthIn, H = st.widthIn * artAsp, f = (v: number) => v.toFixed(2).replace(/\.?0+$/, "");
    const want = String(im0.current?.size || ""), n = parseFloat(want.replace(/[^\d.]/g, " ").trim().split(/\s+/)[0] || "");
    const tall = /tall|high/i.test(want);
    if (n > 0 && Math.abs((tall ? H : W) - n) / n > 0.08) return `The order says ${want}; these films print ${f(W)}" × ${f(H)}". Check the size before printing films.`;
    if (H > 15 || W > 15) return `${f(W)}" × ${f(H)}" is past the 15" most screens print. Check the size before printing films.`;
    return "";
  }, [res, artAsp, st.widthIn]);
  // sized by its height: the height stays when the art's proportions change (a crop, a new trace)
  // an older separation of a print the order sizes by height: when its width doesn't make that height, the order's height wins
  useEffect(() => {
    const h = tallCheck.current; if (!h || !artAsp) return; tallCheck.current = 0;
    if (Math.abs(st.widthIn * artAsp - h) > 0.1) { set({ sizeBy: "h", heightIn: h, widthIn: h / artAsp }); setMsg(`Sized to the order: ${h}" tall (this separation was ${Math.round(st.widthIn * artAsp * 100) / 100}" tall). Print Films again if the old ones went out.`); }
  }, [artAsp]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (st.sizeBy === "h" && st.heightIn && artAsp) { const w = st.heightIn / artAsp; if (Math.abs(w - st.widthIn) > 0.005) set({ widthIn: w }); } }, [artAsp]); // eslint-disable-line react-hooks/exhaustive-deps
  // where the art sits on the film: a left chest 4" right of the screen's center as you look at the film (the wearer's
  // left is on your right with the shirt facing up), a right chest 4" left; sleeves and bags burned upside down
  const loc = row?.location || "";
  const autoPos: NonNullable<Studio["filmPos"]> = /\bleft\s*chest\b|^\s*l\.?\s*c\.?\s*$/i.test(loc) ? "lc" : /\bright\s*chest\b|^\s*r\.?\s*c\.?\s*$/i.test(loc) ? "rc" : "center";
  const onBag = !!order && !!row && orderGroups(order).filter((x) => x.id === row.group_id || (!!row.design_id && x.imprints.some((im) => im.design_id === row.design_id && im.location === row.location)))
    .some((g) => g.lines.some((l) => /\b(tote|bag|backpack|drawstring|cinch)\b/i.test(`${l.style || ""} ${l.garment || ""}`)));
  const autoFlip = /sleeve/i.test(loc) || onBag;
  const filmPos = st.filmPos ?? autoPos, filmOffsetIn = st.filmOffsetIn ?? CHEST_OFFSET_IN, filmFlip = filmPos === "center" && (st.filmFlip ?? autoFlip); // upside down only for centered prints (sleeves, bags), never a chest (Nick, Oct 29)
  const filmOffsetPt = filmPos === "lc" ? filmOffsetIn * 72 : filmPos === "rc" ? -filmOffsetIn * 72 : 0;
  const filmMarks = { targets: st.regMarks !== false, offsetPt: filmOffsetPt, flip: filmFlip };
  const filmWhere = [filmPos === "center" ? "" : `${filmPos === "lc" ? "Left" : "Right"} chest: art ${+filmOffsetIn.toFixed(2)}" ${filmPos === "lc" ? "right" : "left"} of center`, filmFlip ? "burned upside down" : ""].filter(Boolean).join(", ");
  const tonal = st.method === "sim";
  // spot color on vector art: each original shape goes on the plates of the inks that print its color (solid, or as
  // tints when its color is mixed from other inks)
  const vectorOut = (ps: Plate[]) => (vart?.ok && !tonal ? {
    art: vart,
    mixOf: (fill: string) => {
      const ws = spotMixer(inks.map((k) => ({ hex: k.hex, name: k.name, fadeTo: k.fadeTo, also: k.also, shirt: k.shirt })), sepOpts(st, 1000))(...(fill.match(/[0-9a-f]{2}/gi) || ["00", "00", "00"]).map((h) => parseInt(h, 16)) as [number, number, number]);
      const out: { plate: number; tint: number }[] = [];
      inks.forEach((k, j) => {
        if (ws[j] <= 0.02) return;
        const white = /^#F[A-F0-9]F[A-F0-9]F[A-F0-9]$/i.test(k.hex) || k.name === "White";
        // (simulated process: the art's white is the highlight white; spot: its own White plate)
        let at = white && res?.underbase && st.highlight ? ps.findIndex((p) => p.key === "hw") : -1;
        if (at < 0) at = ps.findIndex((p) => p.key === "c" + k.hex.slice(1));
        if (at >= 0) out.push({ plate: at, tint: ws[j] });
      });
      if (ws[inks.length] > 0.02) { const at = ps.findIndex((p) => p.key === "hw"); if (at >= 0) out.push({ plate: at, tint: ws[inks.length] }); }
      // the shares are what should show; each ink covers its share of what's under it (printed later = on top), and
      // a tint is a halftone, so dot gain comes off it (the same as the picture plates)
      const G = st.pressGain ?? PRESS_GAIN; let open = 1;
      for (const e of [...out].sort((a, b) => b.plate - a.plate)) {
        const t = open > 0.004 ? Math.min(1, e.tint / open) : 1; open *= 1 - t;
        e.tint = t >= 0.98 ? 1 : filmDot(t, G);
      }
      return out;
    },
  } : undefined);
  async function aiFile() {
    const hr = await fullSep();
    setBusy("Making the Illustrator file…"); await new Promise((r) => setTimeout(r, 30));
    return illustratorPdf(hr.plates, hr.w, hr.h, { marks: { crop: st.cropMarks !== false, targets: st.regMarks !== false }, widthIn: st.widthIn, tonal, title, vector: vectorOut(hr.plates), solid: st.solidOut || "pixels", minDot: hr.plates.map((p) => minDot(p.mesh, lpiOf(st, p.key))) }, deflate);
  }
  /** for FilmMaker (or any RIP): one page per screen, each its own named spot color; the RIP makes the dots */
  async function ripFile() {
    const hr = await fullSep();
    setBusy("Making the RIP file…"); await new Promise((r) => setTimeout(r, 30));
    return ripPdf(hr.plates, hr.w, hr.h, { marks: { crop: st.cropMarks !== false, targets: st.regMarks !== false }, widthIn: st.widthIn, title, tonal, minDot: hr.plates.map((p) => minDot(p.mesh, lpiOf(st, p.key))),
      screens: hr.plates.map((p) => (tonal || p.tonal ? { lpi: lpiOf(st, p.key), angle: st.angle, dot: st.dot || "ellipse" } : null)),
      sub: (p) => `${p.kind === "underbase" ? "underbase, flash after" : p.kind === "highlight" ? "highlight white" : "color"} - mesh ${p.mesh} - ${tonal || p.tonal ? `halftone: ${lpiOf(st, p.key)} lpi ${st.angle} deg` : "solid"} - print ${st.widthIn}" wide at 100%` }, deflate);
  }
  /** the films, black and finished (our dots): a page each, or all on one sheet for a roll printer */
  /** the Films PDF download: the same films Print films sends (targets top and bottom ¾" from the art, the label by
   *  the top target, no crop marks), a page each; nested on one sheet when "nest instead of trim" is on */
  async function filmsFile(rollIn = ROLL_IN) {
    const { pages, names } = await filmPages(), named = pages.map((p, i) => ({ ...p, ink: names[i] || `screen ${i + 1}` }));
    let nest = false; try { const j = JSON.parse(localStorage.getItem("fbs:sep.films.nest") || "false"); nest = (j && typeof j === "object" && "v" in j ? j.v : j) === true; } catch { /* no storage (useSticky saves { v, t }) */ }
    return nest && named.length > 1 ? filmNestPdf(named, rollIn, title, deflate, filmMarks)
      : filmPagesPdf(named, rollIn, title, deflate, filmMarks);
  }
  /** Print films: one file per screen in print order, each upright (turned only if too wide for the roll) and just the
   *  size of its film, so FilmMaker (Auto Page, white space removed) trims the film after every screen */
  /** `only`: just that film (0-based, print order), for reprinting one that came out wrong */
  async function filmsEach(rollIn: number, only?: number, nest = false) {
    const { pages, names } = await filmPages(), n = pages.length, pad = String(n).length;
    const out: { name: string; bytes: Uint8Array }[] = [];
    // override: every film nested on one sheet (small prints), cut apart by hand instead of trimmed one by one
    if (nest && only == null && n > 1) {
      const bytes = await filmNestPdf(pages.map((p, i) => ({ ...p, ink: names[i] || `screen ${i + 1}` })), rollIn, title, deflate, filmMarks);
      return [{ name: `${slug(title)}-nested-${n}-films.pdf`, bytes }];
    }
    for (let i = 0; i < n; i++) {
      if (only != null && i !== only) continue;
      const ink = names[i] || `screen ${i + 1}`;
      // on the film, right of the top target: just the ink, the job # and the location
      const bytes = await filmSinglePdf({ ...pages[i], ink }, rollIn, title, deflate, filmMarks);
      out.push({ name: `${slug(title)}-${String(i + 1).padStart(pad, "0")}-of-${n}-${slug(ink)}.pdf`, bytes });
    }
    return out;
  }
  async function filmPages() {
    const hr = await fullSep();
    setBusy("Making films…"); await new Promise((r) => setTimeout(r, 30));
    // where the art prints at all: halftone dots are cut only at the art's edge
    const within = new Uint8Array(hr.w * hr.h);
    for (const p of hr.plates) for (let j = 0; j < within.length; j++) if (p.alpha[j] > within[j]) within[j] = p.alpha[j];
    const pages = hr.plates.map((p, i) => {
      const ht = tonal || !!p.tonal;
      const f = filmBits(p, hr.w, hr.h, st.widthIn, st.dpi, { halftone: ht, lpi: lpiOf(st, p.key), angle: st.angle, dot: st.dot || "ellipse", mesh: p.mesh, within });
      return { ...f, widthIn: st.widthIn, heightIn: st.widthIn * (hr.h / hr.w), ink: `${p.name}  (${i + 1}/${hr.plates.length})`, label: `${title} - ${i + 1}/${hr.plates.length} ${p.name}`, sub: `${p.kind === "underbase" ? "Underbase (flash after)" : p.kind === "highlight" ? "Highlight white" : "Color"} - mesh ${p.mesh}${ht ? ` - ${st.lpi} lpi ${st.angle} deg ${DOT_NAME[st.dot || "ellipse"]} dot${(st.pressGain ?? PRESS_GAIN) ? ` - ${Math.round((st.pressGain ?? PRESS_GAIN) * 100)}% dot gain allowed for` : ""}` : " - solid"} - print ${st.widthIn}" wide at 100%` };
    });
    return { pages, names: hr.plates.map((p) => p.name) };
  }
  async function save(status: SepRow["status"], done = "Saved."): Promise<SepRow | null> {
    if (!row || !res) return null;
    let saved: SepRow | null = null;
    setBusy("Saving…"); setErr("");
    try {
      const base = `separations/${row.id}`, files: SepFile[] = [];
      const up = async (path: string, body: Blob, kind: SepFile["kind"], name: string) => { const r = await sb.storage.from("proofs").upload(path, body, { upsert: true, contentType: body.type || "application/octet-stream" }); if (r.error) throw new Error(r.error.message); files.push({ path, name, kind, size: body.size }); };
      // the shirt preview
      await up(`${base}/preview.png`, await toBlob(cv.current!), "preview", "Preview.png");
      // plates as black-on-white images
      const channels: Channel[] = [];
      for (let i = 0; i < plates.length; i++) {
        const p = plates[i], c = document.createElement("canvas"); c.width = res.w; c.height = res.h;
        const x = c.getContext("2d")!, d = x.createImageData(res.w, res.h);
        for (let j = 0; j < p.alpha.length; j++) { const v = 255 - p.alpha[j]; d.data[j * 4] = d.data[j * 4 + 1] = d.data[j * 4 + 2] = v; d.data[j * 4 + 3] = 255; }
        x.putImageData(d, 0, 0);
        const path = `${base}/plate-${i + 1}-${slug(p.name)}.png`;
        await up(path, await toBlob(c), "plate", `${i + 1} ${p.name}.png`);
        channels.push({ key: p.key, name: p.name, hex: p.hex, kind: p.kind, order: i + 1, mesh: p.mesh, coverage: Math.round(p.coverage * 1000) / 10, file: path });
      }
      setBusy("Saving the Illustrator file…");
      const fname = `${slug(title)}-seps.pdf`;
      await up(`${base}/${fname}`, new Blob([await aiFile() as BlobPart], { type: "application/pdf" }), "illustrator", `${title} seps (Illustrator).pdf`);
      const keep = (row.files || []).filter((f) => f.kind === "upload");
      const patch = { status, method: st.method, source: "studio", channels, files: [...keep, ...files], preview_path: `${base}/preview.png`, settings: { ...row.settings, ...st, inks, order: plates.map((p) => p.key), mesh, names, ...(onPress && press ? { pressSetup: { press: press.id, heads: onPress.heads, manual: !!setup, at: new Date().toISOString() } } : {}) }, updated_at: new Date().toISOString() };
      const r = await sb.from("separations").update(patch).eq("id", row.id).select("*").single();
      if (r.error) throw new Error(r.error.message);
      setRow(r.data as SepRow); saved = r.data as SepRow;
      // the logo's print plan follows what the separation settled on (inks, method, colors), so the next mockup and
      // price for this logo match the screens
      const d0 = designRef.current;
      if (d0?.id) {
        const plan: PrintPlan = { v: 1, method: st.method === "sim" ? "sim" : "spot", inks, colors: inks.length, at: new Date().toISOString(), dark: isDark(shirtOf(st)),
          why: `${st.method === "sim" ? "Simulated process" : "Screen print"}, ${inks.length} ${st.method === "sim" ? "screens" : `color${inks.length === 1 ? "" : "s"}`}${inks.some((k) => k.fadeTo?.length) ? " (with fades)" : ""}, as separated (S-${row.number}).` };
        sb.from("designs").update({ print_plan: plan, colors: plan.colors, inks: plan.method === "spot" ? [...new Set(inks.map((k) => k.name))].join(", ") : `Simulated process (${plan.colors})` }).eq("id", d0.id).then(() => {});
        d0.print_plan = plan;
      }
      setMsg(done);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy("");
    return saved;
  }
  /** films printed: save it as Printed, and put its screens and inks back on the order's imprint */
  async function markPrinted() {
    const r = await save("films", "Films printed: saved as Printed.");
    if (!r) return;
    // screens and inks back on the order's imprint (the underbase is added by the schedule on dark shirts)
    if (r.order_id && r.imprint_id) {
      const { data: o } = await sb.from("orders").select("groups").eq("id", r.order_id).maybeSingle();
      const groups = ((o?.groups || []) as Group[]).map((g) => ({ ...g, imprints: g.imprints.map((im) => im.id !== r.imprint_id ? im : { ...im, colors: r.channels.filter((c) => c.kind !== "underbase").length || im.colors, inks: r.channels.filter((c) => c.kind !== "underbase").map((c) => c.name).join(", ") || im.inks }) }));
      if (groups.length) await sb.from("orders").update({ groups }).eq("id", r.order_id);
    }
  }
  async function setStatus(status: SepRow["status"]) { if (!row) return; const r = await sb.from("separations").update({ status, updated_at: new Date().toISOString() }).eq("id", row.id).select("*").single(); if (!r.error) setRow(r.data as SepRow); }
  /** uploaded art: swap in a new file (the inks are found again) */
  async function replaceArt(f?: File) {
    if (!row || !f) return;
    const prep = await prepareSepArt(f); if ("error" in prep) { setErr(prep.error); return; }
    setBusy("Uploading…"); setErr("");
    try {
      const art = await uploadSepArt(sb, row.id, prep.file, prep.original);
      if (prep.note) art.note = prep.note;
      const { inks: _i, order: _o, names: _n, mesh: _m, ...keep } = row.settings as Record<string, unknown>; void _i; void _o; void _n; void _m;
      const r = await sb.from("separations").update({ settings: { ...keep, art }, updated_at: new Date().toISOString() }).eq("id", row.id).select("*").single();
      if (r.error) throw new Error(r.error.message);
      setRow(r.data as SepRow); setInks([]); setOrderKeys([]); setNames({}); setMesh({}); setHidden(new Set()); setSolo(null); setVart(null); setImg(null); setRes(null);
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy("");
  }
  // "Shirt color" on an ink: that color is the shirt (knocked out), and the viewer's shirt turns that color; unchecking
  // goes back to the shirt it was
  const shirtBefore = useRef<string | null>(null);
  // an ink very close to the shirt picked (Rise of the Titans: PMS 2728 C on a Royal shirt, ΔE 5): ask whether the
  // shirt should be that color, even when it's already left out on its own. Yes = not printed, the shirt shows
  // through; No = printed. Either answer is kept on the ink, so it's asked once (Nicholas, Oct 7 2026).
  // 15: close enough to ask (navy art on a royal shirt, ΔE 18, isn't asked)
  const SHIRT_CLOSE = 15;
  function answerShirt(i: number, yes: boolean) { setInks((l) => l.map((x, j) => (j === i ? { ...x, shirt: yes } : x))); }
  function shirtInk(i: number, on: boolean) {
    const k = inks[i]; if (!k) return;
    setInks((l) => l.map((x, j) => (j === i ? { ...x, shirt: on } : on && x.shirt === true ? { ...x, shirt: undefined } : x)));
    if (on) { if (shirtBefore.current === null) shirtBefore.current = st.garment; set({ garment: k.hex }); }
    else if (st.garment === k.hex) { set({ garment: shirtBefore.current ?? "" }); shirtBefore.current = null; }
  }
  /** rename it (the name shows in the list, the customer's files and on the films) */
  async function rename(v: string) {
    setEditName(null);
    const name = v.trim(); if (!row || !name || name === row.location) return;
    const r = await sb.from("separations").update({ location: name, updated_at: new Date().toISOString() }).eq("id", row.id).select("*").single();
    if (r.error) setErr(r.error.message); else setRow(r.data as SepRow);
  }
  /** start over on the same art: inks, settings, screens, press setup and saved files go; the art, name, customer and
   *  shirt from the order stay (no uploading the same file again) */
  async function restart() {
    if (!row) return;
    setRestartAsk(false); setBusy("Restarting…"); setErr("");
    const old = row.settings as Record<string, unknown>;
    const keep: Record<string, unknown> = {};
    for (const k of ["art", "garments"]) if (old[k] !== undefined) keep[k] = old[k];
    const r = await sb.from("separations").update({ settings: keep, channels: [], files: (row.files || []).filter((f) => f.kind === "upload"), preview_path: null, status: row.status === "cancelled" ? "cancelled" : "in_progress", method: "spot", updated_at: new Date().toISOString() }).eq("id", row.id).select("*").single();
    if (r.error) { setErr(r.error.message); setBusy(""); return; }
    setRow(r.data as SepRow);
    setSt(START); setInks([]); setOrderKeys([]); setNames({}); setMesh({}); setHidden(new Set()); setSolo(null); setSetup(null); setMatchAt(null);
    setVart(null); setImg(null); setRes(null); setArtUrl("");
    freshFind.current = true;
    await load();
    setBusy(""); setMsg("Restarted: same art, everything else from the start.");
  }
  /** save this separation to a customer (it shows in their Artwork, under Separations) */
  async function setCustomer(cid: string | null) {
    if (!row) return;
    const r = await sb.from("separations").update({ customer_id: cid, updated_at: new Date().toISOString() }).eq("id", row.id).select("*").single();
    if (r.error) { setErr(r.error.message); return; }
    setRow(r.data as SepRow); setMsg(cid ? "Saved to the customer: it's in their Artwork, under Separations." : "Taken off the customer.");
  }
  function setBackdrop(drop: boolean) {
    if (!!st.dropBackdrop !== drop) refind.current = img;
    set({ dropBackdrop: drop });
  }
  // a job's print follows its mockup, no question (Oct 22, Nick on #40091: "we did those edits, like removing the white
  // background, when we created the mock-up… I don't want the production manager to make that decision"). The page box
  // comes out unless the mockup kept that color as an ink; only art uploaded straight to Separations still asks.
  const fromMockup = !!(order && row?.imprint_id);
  useEffect(() => {
    if (!backdrop || !vraw?.ok || st.dropBackdrop !== undefined || !fromMockup) return;
    const im = orderGroups(order!).flatMap((g) => g.imprints).find((x) => x.id === row!.imprint_id) as { inkMap?: { design: string; map: Record<string, { name: string; hex: string }> } } | undefined;
    const map = im?.inkMap && (!row!.design_id || im.inkMap.design === row!.design_id) ? im.inkMap.map : {};
    let ink: { name: string } | null = null, bd = 14;
    for (const [src, v] of Object.entries(map)) { const d = deltaE(src, backdrop.hex); if (d < bd) { bd = d; ink = v; } }
    const keep = !!ink && ink.name !== "none";
    setBackdrop(!keep);
    setMsg(keep ? `The ${backdrop.name} background prints, as on the mockup.` : `The ${backdrop.name} background was taken out, as on the mockup.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backdrop, vraw, st.dropBackdrop, fromMockup]);
  async function openFile(path: string) { const { data } = await sb.storage.from("proofs").createSignedUrl(path, 600); if (data?.signedUrl) window.open(data.signedUrl, "_blank"); }

  /* ---------- press setup: the plates on a press, in print order, the underbase just before a flash ---------- */
  const press = presses.find((m) => m.id === pressId) || presses[0];
  // which screens print on top of which (for wet-on-wet: a light color over a dark one still wet wants a flash)
  const ovm = useMemo(() => (res ? overlaps(res.plates.map((p) => p.alpha)) : null), [res]);
  // the press setup card (components/PressSetupCard.tsx), shared with the production mockup
  const onPress = useMemo(() => {
    const all = res ? res.plates.map((p) => { const q = plates.find((x) => x.key === p.key); return { key: p.key, name: q?.name || p.name, hex: p.hex, kind: p.kind, coverage: p.coverage, tonal: !!p.tonal }; }) : [];
    return planOnPress(press, plates.map((p) => ({ key: p.key, name: p.name, hex: p.hex, kind: p.kind, mesh: p.mesh })), setup, { all, dark: baseShirt(shirtOf(st)), noShirt: !st.garment, ov: ovm || undefined });
  }, [press, plates, setup, st.garment, res, ovm]);
  // automatic: the Screens tab's print order is the suggested one
  useEffect(() => {
    const o = onPress?.recOrder; if (!o || setup) return;
    if (o.join("|") !== plates.map((p) => p.key).join("|")) setOrderKeys(o);
  }, [onPress?.recOrder?.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  // the screens' print order follows the heads they're on (a pallet reaches head 1 first)
  function commitSetup(n: Slot[]) {
    setSetup(n);
    setOrderKeys([...printOrder(n), ...plates.map((p) => p.key).filter((k) => !n.includes("p:" + k))]);
  }
  // …and moving a screen up in Print Order moves it to the earlier head
  useEffect(() => {
    if (!setup) return;
    const placed = printOrder(setup), want = plates.map((p) => p.key).filter((k) => placed.includes(k));
    if (want.join("|") === placed.join("|")) return;
    const at = setup.map((x, i) => (plateOf(x) ? i : -1)).filter((i) => i >= 0), n = [...setup];
    at.forEach((i, j) => { n[i] = "p:" + want[j]; });
    setSetup(n);
  }, [plates]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err && !row) return <div className="empty">{err}</div>;
  if (!row) return <div className="empty">Loading…</div>;
  const path0 = (row.settings as { path?: SepPath }).path;
  // asked on every separation nobody has picked a way for yet, printed ones too (Nick, Nov 23 2026: #50135, printed
  // Nov 19, didn't ask); never on a cancelled one
  const showStart = startOpen ?? (!path0 && !filmsPick && row.status !== "cancelled");
  const pickPath = async (p: SepPath) => {
    setStartOpen(false);
    const r = await sb.from("separations").update({ settings: { ...row.settings, path: p, pathAt: new Date().toISOString() }, updated_at: new Date().toISOString() }).eq("id", row.id).select("*").single();
    if (!r.error) setRow(r.data as SepRow);
    if (p !== "studio") { setTab("studio"); setRtab("screens"); setFilmsPick(p === "own" ? "illustrator" : "separo"); setTimeout(() => document.querySelector(".frc")?.scrollIntoView({ behavior: "smooth", block: "center" }), 300); }
  };
  const starter = async () => {
    try {
      setErr("");
      const hr = await fullSep();
      setBusy("Making the starter file…"); await new Promise((r) => setTimeout(r, 30));
      const cust = order ? (await sb.from("customers").select("company, name").eq("id", order.customer_id).maybeSingle()).data : null;
      const lines = [String(cust?.company || cust?.name || ""), `${order ? `#${order.number} ` : `S-${row.number} `}${row.location || ""}`.trim(), `${st.widthIn.toFixed(2).replace(/\.?0+$/, "")}" wide`];
      const bytes = await illustratorPdf(hr.plates, hr.w, hr.h, { widthIn: st.widthIn, tonal: false, title, starter: { lines } }, deflate);
      download(bytes, `${slug(title)}-starter.pdf`);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(""); }
  };
  const s0 = SEP_STATUS[row.status];
  const dark = baseShirt(shirtOf(st)), noShirt = !st.garment;
  const garments = [...new Set(order ? orderGroups(order).find((g) => g.id === row.group_id)?.lines.map((l) => l.color).filter(Boolean) || [] : [])];
  // the shirt's name: from the order, the garment list, the shirt colors, or the ink picked as the shirt color
  const shirtLabel = noShirt ? "" : [row.garment_color, ...garments, ...SHIRT_COLORS.flatMap((g) => g.colors.map(([c]) => c))].find((c) => c && hexOfShirt(c).toLowerCase() === (st.garment || "").toLowerCase()) || inks.find((k) => k.hex === st.garment)?.name || st.garment;

  return (
    <div className="sep">
      {showStart && <SepStart title={title} colors={plates.filter((p) => p.kind !== "underbase").length} ready={!!res} busy={busy && busy !== "Separating…" ? busy : ""} artUrl={origUrl}
        onPick={(p) => void pickPath(p)} onStarter={() => void starter()} onClose={() => setStartOpen(false)} />}
      <div className="page-head">
        <div>
          <div className="eyebrow sep-eyebrow"><Link href="/shop/separations">Separations</Link> · S-{row.number}
            {/* whose art this is: an order's separation belongs to the order's customer; any other can be saved to one */}
            {(!row.order_id || row.customer_id) && <span className="sep-cust">· <CustomerPick compact disabled={!!row.order_id} value={row.customer_id} placeholder="Save to a customer…" onPick={(cid) => setCustomer(cid)} /></span>}
            {row.customer_id && <Link className="sep-cust-l" href={`/shop/customers/${row.customer_id}?area=artwork`} title="This customer's production files (staff only)">Production files ↗</Link>}</div>
          {order ? <h1>#{order.number}{order.nickname ? ` ${order.nickname}` : ""}</h1>
            : <h1>{editName !== null
            ? <input className="sep-rename" value={editName} autoFocus aria-label="Separation name" onChange={(e) => setEditName(e.target.value)} onBlur={(e) => rename(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEditName(null); }} />
            : <button type="button" className="sep-name" title="Click to rename" onClick={() => setEditName(row.location || "")}>{row.location || "Separation"}<span className="sep-name-ed" aria-hidden>✎</span></button>}</h1>}
        </div>
        <div className="row" style={{ gap: 8, alignItems: "center" }}>
          <span className="pill" style={{ ["--sc" as string]: s0.c }}>{s0.label}</span>
          {tab === "studio" && <>
            {row.status !== "cancelled" && <button type="button" className="btn primary" disabled={!res || !!busy} onClick={() => save(row.status === "films" ? "films" : "in_progress")}>Save</button>}
            {row.status === "films" && <button type="button" className="btn" disabled={!!busy} title="Films need redoing: back to Working" onClick={() => setStatus("in_progress")}>Back to Working</button>}
            {/* films printed another way (the Illustrator file, the films PDF): mark it Printed so the next order reprints from it (Nov 11, Nick: #40118) */}
            {row.status !== "films" && row.status !== "cancelled" && !!res && <button type="button" className="btn" disabled={!!busy} title="The films are printed (any way): save it as Printed, ready to reprint next time" onClick={() => markPrinted()}>Mark Printed</button>}
          </>}
          {order && <Link className="btn" href={`/shop/orders/${order.id}`}>Open Order</Link>}
          {!!(row.settings as { art?: SepArt }).art && row.status !== "films" && row.status !== "cancelled" && <label className="btn" title="Upload a different file (the inks are found again)"><input type="file" accept={ART_ACCEPT} hidden onChange={(e) => { replaceArt(e.target.files?.[0]); e.target.value = ""; }} />Replace Art</label>}
          {tab === "studio" && hasArt && (restartAsk
            ? <span className="sep-ask">Start over on this art? Inks, settings, screens and press setup reset. <button type="button" className="btn sm primary" onClick={restart}>Yes, Restart</button> <button type="button" className="btn sm" onClick={() => setRestartAsk(false)}>No</button></span>
            : <button type="button" className="btn" disabled={!!busy} onClick={() => { setCancelAsk(false); setRestartAsk(true); }} title="Same art, everything else back to the start (no new upload)">Restart Separation</button>)}
          {row.status === "cancelled"
            ? <button type="button" className="btn primary" onClick={() => setStatus("in_progress")} title="Back to Working">Restore</button>
            : cancelAsk
              ? <span className="sep-ask">Archive this separation? It stays in Archived for {ARCHIVE_DAYS} days. <button type="button" className="btn sm" onClick={() => { setCancelAsk(false); setStatus("cancelled").then(() => location.assign("/shop/separations")); }}>Yes, Archive</button> <button type="button" className="btn sm" onClick={() => setCancelAsk(false)}>No</button></span>
              : <button type="button" className="btn" onClick={() => setCancelAsk(true)} title="Not using it: move it to Archived">Archive</button>}
        </div>
      </div>
      {msg && <div className="ms-toast" role="status"><span>{msg}</span><button type="button" aria-label="Dismiss" onClick={() => setMsg("")}>×</button></div>}
      {err && <div className="pv-err">{err}</div>}
      {/* a customer's mockup (.ai / PDF art on a shirt photo): the shirt was left out and the art read as shapes */}
      {!noShirt && inks.map((k, i) => ({ k, i, d: deltaE(printedHex(k), st.garment) })).filter(({ k, d }) => k.shirt === undefined && d < SHIRT_CLOSE).slice(0, 2).map(({ k, i, d }) => (
        <div key={k.hex + i} className="sep-ask">
          <span className="sep-ask-sw" style={{ background: shown(k) }} aria-hidden /><span className="sep-ask-sw" style={{ background: st.garment }} aria-hidden />
          <span><b data-notranslate>{k.name}</b> is very close to the <b>{shirtLabel}</b> shirt{st.dropGarment && d < 12 ? " and is being left to the shirt" : ""}. Let the shirt be that color (don&apos;t print it)?</span>
          <button type="button" className="btn sm primary" onClick={() => answerShirt(i, true)}>Yes, use the shirt</button>
          <button type="button" className="btn sm" onClick={() => answerShirt(i, false)}>No, print it</button>
        </div>
      ))}
      {vart?.ok && vart.mockup && <div className="sep-art-note">{vart.mockup}. Check the proof: if something you need was under the shirt, upload the art without the shirt.</div>}
      {!!(row?.settings as { art?: SepArt } | undefined)?.art?.note && <div className="sep-art-note">{(row!.settings as { art: SepArt }).art.note}{(row!.settings as { art: SepArt }).art.original ? ` (Original kept: ${(row!.settings as { art: SepArt }).art.original!.name}.)` : ""}</div>}
      <div className="sep-topbar">
      {order && siblings.length > 0 && (
        <nav className="sep-locs sep-locs2" aria-label="The prints on this job">
          {siblings.map((x) => {
            const st0 = SEP_STATUS[x.status];
            // the same spot on two groups: say which
            const twin = siblings.filter((y) => y.location === x.location).length > 1;
            const gname = twin ? orderGroups(order).find((g) => g.id === x.group_id)?.name || "" : "";
            const inner = <>
              <span className="sep-loc-pic" style={x.bg ? { background: x.bg } : undefined}>{x.pic ? <img src={x.pic} alt="" /> : null}</span>
              <span className="sep-loc-t"><b>{x.location || "Print"}{gname ? <small className="sep-loc-g"> · {gname}</small> : null}</b>
                <small>{x.screens ? `${x.screens} screen${x.screens === 1 ? "" : "s"} · ` : ""}{st0?.label}</small></span>
            </>;
            return x.id === row.id
              ? <span key={x.id} className="sep-loc on" aria-current="page">{inner}{editName !== null
                ? <input className="sep-rename sm" value={editName} autoFocus aria-label="Print name" onChange={(e) => setEditName(e.target.value)} onBlur={(e) => rename(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEditName(null); }} />
                : <button type="button" className="sep-loc-ed" title="Rename this print" aria-label="Rename this print" onClick={() => setEditName(row.location || "")}>✎</button>}</span>
              : <Link key={x.id} className="sep-loc" href={`/shop/separations/${x.id}`}>{inner}</Link>;
          })}
        </nav>
      )}
      {mocks.length > 0 && <div className="sep-mockstrip" aria-label="Mockups from the order">
        {/* says what these are (Oct 22, Nick: "they're just kind of floating there") */}
        <span className="sep-mockstrip-l"><b>Order mockups</b><small>Click to zoom</small></span>{mocks.map((m, i) => <button type="button" key={i} onClick={() => setZoom(i)} title={`${m.cap || "Mockup"}: see it big`}><img src={m.url} alt={m.cap || "Mockup"} /></button>)}
        <PicZoom pics={mocks} at={zoom} onClose={() => setZoom(null)} /></div>}
      <div className="rv-seg sep-tabs">{([["studio", "Separations"], ["outside", "✦ Coach & Learning"]] as const).map(([k, l]) => <button key={k} type="button" className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      </div>

      {backdrop && st.dropBackdrop === undefined && vraw?.ok && !fromMockup && (
        <div className="mk-modal-back" role="dialog" aria-modal="true" aria-labelledby="bg-t">
          <div className="mk-modal">
            <h2 id="bg-t">Remove the {backdrop.name} background?</h2>
            <div className="sep-bgask">
              <span className="sep-bgask-sw" style={{ background: backdrop.hex }} />
              <p>I noticed this vector art has a <b>{backdrop.name}</b> background ({backdrop.hex}): {backdrop.what}, the size of the whole page. As it is, it would print as a {backdrop.name} box on the shirt.</p>
            </div>
            <p className="muted">Removing it takes out just that background layer. The art itself stays vector, exactly as it was, and any {backdrop.name} inside the design (highlights, details) still prints. You can change this later under the art.</p>
            <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn ghost" onClick={() => setBackdrop(false)}>Keep it (it prints)</button>
              <button type="button" className="btn primary" autoFocus onClick={() => setBackdrop(true)}>Remove background</button>
            </div>
          </div>
        </div>
      )}
      {tab === "outside" ? <div className="sep-learn">
        {coachOn && <div className="sep-learn-coach">{res ? <SepCoach sepId={row.id} designId={row.design_id} context={coachContext} images={coachImages} onApply={applyCoach} /> : <div className="sep-card faint">Loading the separation…</div>}</div>}
        <div className="sep-learn-out"><Outside row={row} origUrl={origUrl} onSaved={(r) => { setRow(r); setMsg("Uploaded and sent for review."); }} openFile={openFile}
        ours={() => ({ ours: { method: st.method, natural, inks: inks.map((k) => ({ name: k.name, hex: k.hex, ...(k.fadeTo?.length ? { fadeTo: k.fadeTo.map((h) => inks.find((q) => q.hex === h)?.name || h) } : {}), ...(k.also?.length ? { also: k.also } : {}) })), settings: coachContext().settings }, art: { vector: !!vart?.ok, shirt: row.garment_color || st.garment, dark: isDark(shirtOf(st)), width_in: st.widthIn, location: row.location } })}
        artImage={() => { try { if (!img) return null; const k = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight)), t = document.createElement("canvas"); t.width = Math.round(img.naturalWidth * k); t.height = Math.round(img.naturalHeight * k); const g = t.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, t.width, t.height); g.drawImage(img, 0, 0, t.width, t.height); return t.toDataURL("image/jpeg", 0.85).split(",")[1]; } catch { return null; } }} /></div>
      </div> : hasArt === false ? <AddArt row={row} onDone={(r) => { setRow(r); load(); }} /> : (
      <div className="sep-grid">
        {/* settings */}
        {/* the settings, one line each (Oct 22, Nick: "the underbase tools… the size… have to remain on top… the toolbar
            under method two lines and weird"): the main control on its line, the rest behind ⌄ */}
        <aside className="sep-side">
          <div className="sep-set">
            <SetRow k="size" label="Size" open={more} onToggle={toggleMore} main={<>
              {/* width or height (Oct 29, Nick: "we should be able to set the width or height… it just should never get cut
                  off"): type either, the other follows the art; the one typed stays outlined and is the one kept */}
              <div className="sep-sz">
                <label className={"sep-szf" + (st.sizeBy !== "h" ? " set" : "")} title="Print width"><small>W</small><input type="number" min={0.5} max={20} step={0.25} value={r2(st.widthIn)} onChange={(e) => { const w = Math.max(0.25, +e.target.value || 0.25); set({ widthIn: w, sizeBy: "w", heightIn: undefined }); }} aria-label="Print width in inches" /><i>in</i></label>
                <span className="sep-szx" aria-hidden>×</span>
                <label className={"sep-szf" + (st.sizeBy === "h" ? " set" : "")} title="Print height"><small>H</small><input type="number" min={0.5} max={30} step={0.25} value={artAsp ? r2(st.sizeBy === "h" && st.heightIn ? st.heightIn : st.widthIn * artAsp) : ""} disabled={!artAsp} onChange={(e) => { const h = Math.max(0.25, +e.target.value || 0.25); if (artAsp) set({ heightIn: h, sizeBy: "h", widthIn: h / artAsp }); }} aria-label="Print height in inches" /><i>in</i></label>
              </div>
</>}>
            {img && (() => {
              // pictures can't be blown up (Separo can't either): say how sharp the art is at this print size
              if (vart?.ok) return <div className="sep-res ok">Vector art: sharp at any size.</div>;
              const ppi = Math.round((img.naturalWidth || 0) / st.widthIn), best = Math.floor((img.naturalWidth || 0) / 300 * 4) / 4;
              const lvl = ppi >= 250 ? "ok" : ppi >= 150 ? "warn" : "bad";
              return <div className={"sep-res " + lvl}>Art is {img.naturalWidth} px wide: <b>{ppi} ppi</b> at {st.widthIn}&quot;. {lvl === "ok" ? "Sharp." : lvl === "warn" ? `Usable; edges soften a little past ${best}" (300 ppi).` : `Too small for ${st.widthIn}": it will print pixelated. Up to ${best}" is sharp; get bigger art or vector (SVG / EPS)${st.method === "spot" ? ", or try Smooth vector for solid inks" : ""}.`}</div>;
            })()}
            {(tonal || plates.some((p) => p.tonal)) && <><label className="sep-f" title="Halftone frequency (lines per inch) for every halftone screen; lower = bigger dots that hold better on coarser mesh. One screen can differ: pick its LPI in Screens.">Halftone LPI<select value={st.lpi} onChange={(e) => set({ lpi: +e.target.value })}>{[...new Set([...LPIS, st.lpi])].sort((x, y) => x - y).map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
              <p className="sep-help">Films from here have the dots made at this frequency. The FilmMaker / RIP file carries each screen&apos;s frequency, angle and dot too: FilmMaker uses them when its queue has Print Mode Overrides → Halftones → &quot;Override print mode halftoning&quot; and &quot;Enable application halftoning&quot; checked; otherwise it uses its own ink settings.</p><label className="sep-f">Angle<input type="number" min={0} max={90} step={0.5} value={st.angle} onChange={(e) => set({ angle: +e.target.value })} /></label>
              <label className="sep-f" title="Elliptical: neighbors join near 40% one way and 60% the other, so midtones don't jump (the usual pick for screen printing). Round: joins at 78%. Square: all four corners join at 50%.">Dot<select value={st.dot || "ellipse"} onChange={(e) => set({ dot: e.target.value as Studio["dot"] })}><option value="ellipse">Elliptical</option><option value="round">Round</option><option value="square">Square</option></select></label>
              {(() => {
                // a halftone needs about 4 threads per dot (mesh ≥ 4 × LPI), and dots smaller than a thread and an opening wash out
                const ht = plates.filter((p) => tonal || p.tonal), low = ht.filter((p) => p.mesh < lpiOf(st, p.key) * 4);
                const mds = ht.map((p) => Math.round(minDot(p.mesh, lpiOf(st, p.key)) * 100)), lo = Math.min(...mds), hi = Math.max(...mds);
                return <div className={"sep-res " + (low.length ? "warn" : "ok")}>{low.length ? <>Mesh too open for {st.lpi} lpi on {low.map((p) => p.name).join(", ")}: use {Math.ceil((st.lpi * 4) / 10) * 10}+ mesh or a lower LPI.</> : <>Mesh fits {st.lpi} lpi.</>} Smallest dot the mesh holds: {lo === hi ? `${lo}%` : `${lo}–${hi}%`} (lighter tones drop out; the films print whole dots, none too small to hold).</div>;
              })()}</>}
            {st.method === "spot" && <label className="sep-f" title="Each color spreads this far under the darker color printed after it, so colors that touch overlap a hair (no gaps if a screen is a little off). Keep it small on based colors; 0 = colors just touch. Black never spreads onto the white base.">Trap <input type="range" min={0} max={2} step={0.25} value={st.trapPt ?? TRAP_PT} onChange={(e) => set({ trapPt: +e.target.value })} /> <b>{st.trapPt ?? TRAP_PT} pt</b></label>}
            {st.method === "spot" && vart?.ok && <label className="sep-chk" title="Vector art: black prints on top of the colors (overprint), so the colors under it aren't cut out. Thin black lines leave no cracks in a color's screen, a dot or a stripe under a black outline stays whole, and no slivers of color are left between black lines. The underbase still stops where black is. Off: black knocks out the colors under it (trap only).">
              <input type="checkbox" checked={st.blackOver ?? true} onChange={(e) => set({ blackOver: e.target.checked })} /> Black prints on top (no knockout under black)</label>}
            {st.method === "spot" && !vart?.ok && <label className="sep-f" title="Pixels: the art's own pixels at full size, like Separo. Smooth vector: traced curves, for low-resolution art.">Solid inks<select value={st.solidOut || "pixels"} onChange={(e) => set({ solidOut: e.target.value as Studio["solidOut"] })}><option value="pixels">Pixels (exact)</option><option value="vector">Smooth vector</option></select></label>}
            {(tonal || plates.some((p) => p.tonal)) && <label className="sep-f" title="Halftone dots print bigger than on the film (at 15% a 50% dot prints about 65%). The halftone plates are made that much lighter so they print as the art, and the proof shows how it prints. Pick None if your RIP adds its own dot gain curve (FilmMaker: a Press Calibration curve that isn't straight). Use one or the other, not both.">Dot gain on press<select value={st.pressGain ?? PRESS_GAIN} onChange={(e) => set({ pressGain: +e.target.value })}>{[0, 0.1, 0.15, 0.2, 0.25, 0.3].map((g) => <option key={g} value={g}>{g ? `${Math.round(g * 100)}%` : "None (RIP does it)"}</option>)}</select></label>}
            <label className="sep-f">Film DPI<select value={st.dpi} onChange={(e) => set({ dpi: +e.target.value })}>{[360, 600, 720, 1200, 1440].map((d) => <option key={d} value={d}>{d}</option>)}</select></label>
            <div className="sep-marks"><span>Film marks</span>
              <label className="sep-chk"><input type="checkbox" checked={st.cropMarks !== false} onChange={(e) => set({ cropMarks: e.target.checked })} /> Crop marks</label>
              <label className="sep-chk"><input type="checkbox" checked={st.regMarks !== false} onChange={(e) => set({ regMarks: e.target.checked })} /> Registration targets</label>
            </div>
            </SetRow>
            <SetRow k="base" label="Underbase" open={more} onToggle={toggleMore} main={
              <div className="rv-seg sep-full">{([["auto", "Auto"], ["on", "On"], ["off", "Off"]] as const).map(([k, l]) => <button key={k} type="button" className={st.underbase === k ? "on" : ""} onClick={() => set({ underbase: k })}>{l}</button>)}</div>}
              note={!dark ? <p className="sep-help">Light shirt: no underbase on Auto.</p> : null}>
            {res?.underbase && plates.some((p) => p.kind === "color") && (
              <div className="sep-basefor">
                <div className="sep-f-h">Underbase under each color</div>
                {plates.filter((p) => p.kind === "color").map((p) => {
                  const art = printShade({ hex: "#" + p.key.slice(1), name: p.name }), never = neverBase(art), on = !never && (st.baseFor?.[p.key] ?? baseByDefault(art));
                  return <label key={p.key} className={"sep-chk" + (never ? " faint" : "")} title={never ? "Black never gets underbase: black ink on white bubbles" : on ? "Uncheck to print this color straight on the shirt (no white under it)" : "Check to put white underbase under this color"}>
                    <input type="checkbox" checked={on} disabled={never} onChange={(e) => set({ baseFor: { ...(st.baseFor || {}), [p.key]: e.target.checked } })} />
                    <span className="sep-sw" style={{ background: p.hex }} /> <span data-notranslate>{p.name}</span>{never ? " (black: never)" : !on ? " (straight on the shirt)" : ""}</label>;
                })}
              </div>
            )}
            <label className="sep-f" title="How far the underbase is pulled in from the edges of the colors, so it never peeks out">Choke <input type="range" min={0} max={3} step={0.25} value={st.chokePt ?? CHOKE_PT} onChange={(e) => set({ chokePt: +e.target.value })} /> <b>{st.chokePt ?? CHOKE_PT} pt</b></label>
            {(() => { const on = (st.finePt ?? FINE_PT) > 0; return (<div className="sep-fine">
              <label className="sep-chk" title="Small type and thin lines (sponsor backs): the full choke would thin their base to nothing. There the base is choked only a little and the color on top gets a small stroke instead, so it still covers the white."><input type="checkbox" checked={on} onChange={(e) => set({ finePt: e.target.checked ? FINE_PT : 0 })} /> Small type &amp; thin lines</label>
              {on && <>
                <label className="sep-f" title="Parts of the art thinner than this count as fine detail">Thinner than <input type="range" min={0.5} max={4} step={0.25} value={st.finePt ?? FINE_PT} onChange={(e) => set({ finePt: +e.target.value })} /> <b>{st.finePt ?? FINE_PT} pt</b></label>
                <label className="sep-f" title="How far the base is pulled in on fine detail (instead of the full choke)">Base choke there <input type="range" min={0} max={Math.max(0.25, st.chokePt ?? CHOKE_PT)} step={0.05} value={Math.min(st.fineChokePt ?? FINE_CHOKE_PT, st.chokePt ?? CHOKE_PT)} onChange={(e) => set({ fineChokePt: +e.target.value })} /> <b>{Math.min(st.fineChokePt ?? FINE_CHOKE_PT, st.chokePt ?? CHOKE_PT)} pt</b></label>
                <label className="sep-f" title="A stroke on the top color on fine detail, so it covers the white's edge">Color stroke <input type="range" min={0} max={1} step={0.05} value={st.bumpPt ?? BUMP_PT} onChange={(e) => set({ bumpPt: +e.target.value })} /> <b>{st.bumpPt ?? BUMP_PT} pt</b></label>
              </>}
            </div>); })()}
            {st.method === "sim" && <label className="sep-chk"><input type="checkbox" checked={st.highlight} onChange={(e) => set({ highlight: e.target.checked })} /> Highlight white on top</label>}
            <label className="sep-chk"><input type="checkbox" checked={st.removeBg} onChange={(e) => set({ removeBg: e.target.checked })} /> White background isn&apos;t printed</label>
            </SetRow>
            <SetRow k="method" label="Method" open={more} onToggle={toggleMore} main={
              <div className="rv-seg sep-full">{([["spot", "Spot", "Spot color: flat colors, solid screens. Logos, text, cartoon art."], ["sim", "Sim process", "Simulated process: photos and painted art, a few bright inks in halftones mixed on the shirt."]] as const).map(([k, l, t]) => <button key={k} type="button" title={t} className={st.method === k ? "on" : ""} onClick={() => { set({ method: k }); findInks(k, true); }}>{l}</button>)}</div>}
              note={<>
              {st.method === "spot" && hint > 0.18 && inks.length >= natural && !inks.some((k) => k.fadeTo?.length) && <div className="sep-tip">This art has a lot of shading ({Math.round(hint * 100)}% between colors). <button type="button" className="linkbtn" onClick={() => { set({ method: "sim" }); findInks("sim", true); }}>Try simulated process</button></div>}
              </>}>
              <p className="sep-help">{st.method === "spot" ? "Flat colors, solid screens. Logos, text, cartoon art." : "Photos and painted art: a few bright inks in halftones, mixed on the shirt."}</p>
            </SetRow>
            <SetRow k="shirt" label="Shirt" open={more} onToggle={toggleMore} main={<div className="sep-row">
              {/* no shirt picked: an empty swatch (every color prints); tap it for any color */}
              <label className={"sep-shirt-sw" + (noShirt ? " none" : "")} style={noShirt ? undefined : { background: st.garment }} title={noShirt ? "No shirt picked: every color prints. Tap for any color." : `Shirt ${st.garment}. Tap for any color.`}>
                <input type="color" value={st.garment || "#ffffff"} onChange={(e) => set({ garment: e.target.value.toUpperCase() })} aria-label="Shirt color" />
              </label>
              <select value={noShirt ? "" : "_"} onChange={(e) => { const v = e.target.value; if (v === "_") return; set({ garment: v ? hexOfShirt(v) : "" }); }} aria-label="Shirt color">
                <option value="">All colors printed</option>
                {!noShirt && <option value="_">{shirtLabel}</option>}
                {garments.length > 0 && <optgroup label="From the order">{garments.map((c) => <option key={c} value={c}>{c}</option>)}</optgroup>}
                {SHIRT_COLORS.map((g) => <optgroup key={g.group} label={g.group}>{g.colors.map(([c]) => <option key={c} value={c}>{c}</option>)}</optgroup>)}
              </select>
            </div>}
              note={multiShirt ? <div className="sep-multi2">On {groupShirts.length} shirts: {groupShirts.map((x, k) => <span key={x.hex}>{k ? ", " : ""}<button type="button" className="linkbtn" title={`Show the proof on ${x.name}`} onClick={() => set({ garment: x.hex })}><i className="sep-bgask-sw sm" style={{ background: x.hex }} /> {x.name}</button></span>)}. One set of screens, so every color prints.</div> : null}>
              {noShirt ? <p className="sep-help">No shirt picked yet: worked out as a dark shirt with an underbase (head 1), and every color prints. Pick the shirt to leave the colors that match it to the shirt.</p>
                : <label className="sep-chk"><input type="checkbox" checked={st.dropGarment} disabled={multiShirt} onChange={(e) => set({ dropGarment: e.target.checked })} /> Let the shirt be colors that match it</label>}
            </SetRow>
            <SetRow k="art" label="Art" open={more} onToggle={toggleMore} main={<span className="sep-sr-sum">{vart?.ok ? "Vector" : vart ? "Traced picture" : "Picture"}{backdrop && vraw?.ok ? (st.dropBackdrop ? ` · ${backdrop.name} background out` : ` · ${backdrop.name} background prints`) : ""}{fromMockup ? " · as on the mockup" : ""}</span>}>
              {vart && <div className={vart.ok ? "sep-ok" : "sep-tip"}>{vart.ok ? `Vector art (${vart.shapes.length} shapes): the Illustrator file keeps the original shapes for each ink.` : `Vector art, but it ${vart.why}: the plates are traced from a picture of it instead.`}</div>}
              {backdrop && vraw?.ok && <label className="sep-chk" title={`The art sits on ${backdrop.what} in ${backdrop.name} (${backdrop.hex}), the size of the page. Checked: that background layer is taken out and doesn't print; the rest of the art is untouched.`}><input type="checkbox" checked={!!st.dropBackdrop} onChange={(e) => setBackdrop(e.target.checked)} /> <span className="sep-bgask-sw sm" style={{ background: backdrop.hex }} /> Remove the {backdrop.name} background layer</label>}
            </SetRow>
            <SetRow k="inks" label="Inks" open={more} onToggle={toggleMore} main={<>
              <select value={st.lib} aria-label="Ink names" onChange={(e) => { const lib = e.target.value as Studio["lib"]; set({ lib }); setInks((l) => l.map((x) => ({ ...x, name: inkName(x.hex, lib) }))); }} title="Names every ink again"><option value="auto">Suggested</option><option value="wilflex">All standard</option><option value="pms">All PMS</option></select>
              <button type="button" className="btn sm" onClick={() => findInks(st.method, true)} title="Start over: find the inks the art needs">Find again</button></>}>
              <p className="sep-help">{st.lib === "auto" ? "Suggested: a standard (stock) ink when one is very close, a PMS when only the PMS is. Tap an ink's match line to see both." : st.lib === "wilflex" ? "Every ink named as the closest Wilflex RFU stock ink." : "Every ink named as the closest PMS coated color."}</p>
            </SetRow>
            <SetRow k="film" label="Film" open={more} onToggle={toggleMore} main={
              <div className="rv-seg sep-full" role="radiogroup" aria-label="Where the art sits on the film">{([["center", "Center"], ["lc", "L chest"], ["rc", "R chest"]] as const).map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={filmPos === v} className={filmPos === v ? "on" : ""} onClick={() => set({ filmPos: v })}>{l}</button>)}</div>}>
              {filmPos !== "center" && <label className="sep-f">Offset from center (in)<input type="number" min={0} max={8} step={0.25} value={filmOffsetIn} onChange={(e) => set({ filmOffsetIn: Math.max(0, Math.min(8, +e.target.value || 0)) })} /></label>}
              {filmPos !== "center" && st.filmOffsetIn != null && st.filmOffsetIn !== CHEST_OFFSET_IN && <button type="button" className="linkbtn" onClick={() => set({ filmOffsetIn: undefined })}>Back to {CHEST_OFFSET_IN}&quot; (shop default)</button>}
              {filmPos === "center" && <label className="sep-chk"><input type="checkbox" checked={filmFlip} onChange={(e) => set({ filmFlip: e.target.checked })} /> Burn upside down (art turned on the film)</label>}
              <p className="sep-help">{st.filmPos == null && st.filmFlip == null ? `From the print${loc ? ` (${loc})` : ""}. ` : ""}The targets stay on the screen&apos;s center; every screen of this print moves together.{filmFlip ? " The film has an up arrow and BURN UPSIDE DOWN left of the top target." : ""}</p>
            </SetRow>
          </div>
        </aside>

        {/* preview */}
        <section className="sep-main">
          {/* the inks, big, like Separo: art color → ink, click the name to change it */}
          <div className={"sep-inkbar" + (busy ? " busy" : "")} aria-busy={!!busy}>
            {/* the underbase is a screen like the colors: always shown, first (head 1) */}
            {(() => {
              const ub = plates.find((p) => p.kind === "underbase");
              return (
                <div className={"sep-chip sep-chip-ub" + (ub ? "" : " off")} role={ub ? undefined : "button"} onClick={(e) => { if (!ub && !(e.target as HTMLElement).closest("input,label")) set({ underbase: "on", baseFor: Object.fromEntries(Object.entries(st.baseFor || {}).filter(([, v]) => v !== false)) as Record<string, boolean> }); }} title={ub ? "The underbase: a white screen that prints first (head 1) and gets flashed, under the colors." : "No underbase on this job (light shirt). Check Print it to add one."}>
                  <span className="sep-chip-sw" style={{ background: "#FFFFFF" }}><i style={{ background: "#FFFFFF" }} /></span>
                  <input value={ub ? ub.name : "Underbase White"} onChange={(e) => { if (ub) setNames((m) => ({ ...m, [ub.key]: e.target.value })); }} readOnly={!ub} aria-label="Underbase" data-notranslate />
                  <span className="sep-chip-m q-exact">{ub ? "Underbase · head 1" : "Underbase · off"}</span>
                  <label className={"sep-chip-shirt" + (ub ? " on" : "")} title="Print a white underbase under the colors"><input type="checkbox" checked={!!ub} onChange={(e) => set(e.target.checked ? { underbase: "on", baseFor: Object.fromEntries(Object.entries(st.baseFor || {}).filter(([, v]) => v !== false)) as Record<string, boolean> } : { underbase: "off" })} /> Print it</label>
                </div>
              );
            })()}
            {inks.map((k, i) => (
              <div key={k.hex + i} className={"sep-chip" + (res?.dropped.includes(k.hex) ? " shirt" : "") + (dragInk === i ? " dragging" : "") + (dropOn === i && dragInk !== null && dragInk !== i ? " drop" : "")}
                title={res?.dropped.includes(k.hex) ? "Matches the shirt: not printed (the shirt shows through)" : "Drag onto another ink to combine them into one screen"}
                draggable onDragStart={(e) => { setDragInk(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }}
                onDragEnd={() => { setDragInk(null); setDropOn(null); }}
                onDragOver={(e) => { if (dragInk !== null && dragInk !== i) { e.preventDefault(); setDropOn(i); } }}
                onDragLeave={() => setDropOn((d) => (d === i ? null : d))}
                onDrop={(e) => { e.preventDefault(); if (dragInk !== null && dragInk !== i) combineInks(dragInk, i); setDragInk(null); setDropOn(null); }}>
                <span className="sep-chip-sw" style={{ background: shown(k) }} title={`In the art: ${[k.hex, ...(k.also || [])].join(", ")}`}><i style={{ background: k.hex }} />{(k.also || []).map((h, q) => <i key={h} className="also" style={{ background: h, right: 6 + 14 * (q + 1) }} />)}</span>
                {(k.also?.length || 0) > 0 && <button type="button" className="sep-chip-split" onClick={() => splitInk(i)} title="Separate the combined colors into their own inks again">Split {(k.also?.length || 0) + 1}</button>}
                <input list="sep-inklist" value={k.name} onChange={(e) => setInks((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-label="Ink" data-notranslate />
                {(() => { const m = vart?.shapes.some((sh) => sh.ink === k.name) ? { kind: "Swatch", word: "from the art", dE: 0 } : inkKind(k.name, k.hex); return (
                  <button type="button" className={"sep-chip-m" + (matchAt === i ? " on" : "") + (m ? " q-" + (m.kind === "Swatch" ? "exact" : m.word.replace(/ /g, "-")) : "")} onClick={() => setMatchAt(matchAt === i ? null : i)} title="Standard ink or PMS: see both and pick">
                    {m ? <>{m.kind} · {m.word}</> : "Pick an ink"}
                  </button>
                ); })()}
                {(() => {
                  // this color IS the shirt: knocked out (the shirt shows there); unchecking one that matches the shirt prints it anyway
                  const on = !!res?.dropped.includes(k.hex);
                  // UB: white underbase under this color (dark shirts); black never, and not on a color left to the shirt
                  const key = "c" + k.hex.slice(1), never = neverBase(printShade(k)), ub = !on && !never && (st.baseFor?.[key] ?? baseByDefault(printShade(k)));
                  return <div className="sep-chip-ft">
                    <label className={"sep-chip-shirt" + (on ? " on" : "") + (multiShirt ? " off" : "")} title={multiShirt ? `This print goes on ${groupShirts.map((x) => x.name).join(" and ")} shirts: one set of screens prints them all, so every color prints` : on ? "Knocked out: the shirt shows here. Uncheck to print this color." : "Check if this color is the shirt color: it's knocked out and the shirt shows there."}>
                      <input type="checkbox" checked={on} disabled={multiShirt} onChange={(e) => shirtInk(i, e.target.checked)} /> Shirt
                    </label>
                    {res?.underbase && <label className={"sep-chip-shirt" + (ub ? " on" : "") + (never || on ? " off" : "")} title={never ? "Black never gets underbase (black ink on white bubbles)" : on ? "Left to the shirt: not printed, so no underbase" : ub ? "White underbase prints under this color. Uncheck to print it straight on the shirt." : "No underbase: prints straight on the shirt. Check to put white under it."}>
                      <input type="checkbox" checked={ub} disabled={never || on} onChange={(e) => set({ baseFor: { ...(st.baseFor || {}), [key]: e.target.checked } })} /> UB
                    </label>}
                  </div>;
                })()}
                <button type="button" className="sep-chip-x" onClick={() => { setMatchAt(null); setInks((l) => dropInk(l, i)); }} aria-label={`Remove ${k.name}`} title="Remove (its part of the art goes to the nearest other ink)">×</button>
              </div>
            ))}
            <button type="button" className={"sep-add" + (pick ? " on" : "")} onClick={() => setPick(!pick)} title="Add an ink: click a color in the art">{pick ? "Click the art" : "+"}</button>
            <span className="spacer" />
            <label className="sep-count">Colors <select value={st.maxColors} onChange={(e) => { set({ maxColors: +e.target.value }); }}>{Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            <button type="button" className="btn sm" onClick={() => findInks()} title="Separate with this many inks. Fewer than the art has: the colors left out are mixed from the other inks as halftones.">Apply</button>
          </div>
          {st.method === "spot" && fadeRows.length > 0 && (
            <div className="sep-fades">
              {fadeRows.map((f) => (
                <div key={f.a.hex + f.b.hex} className={"sep-fade" + (f.risky ? " warn" : "")}>
                  <span className="sep-fade-bar" style={{ background: `linear-gradient(90deg, ${shown(f.a)}, ${f.mid}, ${shown(f.b)})` }} />
                  <span><b data-notranslate>{f.a.name}</b> fades to <b data-notranslate>{f.b.name}</b>{f.risky ? <>: the {f.midWord} in the middle can print muddy as {f.a.name} and {f.b.name} halftones crossing.</> : <>, printed as the two inks&apos; halftones crossing over.</>}</span>
                  <button type="button" className={"btn sm" + (f.risky ? " primary" : "")} onClick={() => addMiddle(f.a.hex, f.b.hex, f.mid)} title="A third screen for the middle of the fade (like adding the green between yellow and blue): the fade goes A → middle → B">Add {/^[aeiou]/.test(f.midWord) ? "an" : "a"} {f.midWord} screen in the middle</button>
                </div>
              ))}
            </div>
          )}
          {matchAt != null && inks[matchAt] && (
            <div className="sep-matchbox">
              <InkMatch hex={inks[matchAt].hex} title={`INK ${matchAt + 1} OF ${inks.length}: SUGGESTED COLORS`} cur={{ name: inks[matchAt].name, hex: colorHex(inks[matchAt].name) || inks[matchAt].hex }}
                onPick={(v) => { const at = matchAt; setInks((l) => l.map((x, j) => (j === at ? { ...x, name: v.name } : x))); setMatchAt(at + 1 < inks.length ? at + 1 : null); }} />
              <button type="button" className="sep-matchbox-x" onClick={() => setMatchAt(null)} aria-label="Close">×</button>
            </div>
          )}
          <InkNameList id="sep-inklist" />
          {/* the views: their own full-width bar right on top of the proof (Oct 22, Nick: "move that down so it takes up the
              whole space above the mock-up window"); the ink bar above keeps just the inks and Colors / Apply */}
          <div className="sep-vbar full">
            <div className="rv-seg">{([["proof", "Proof"], ["compare", "Compare"], ["original", "Original"], ["films", "Films"]] as const).map(([k, l]) => <button key={k} type="button" className={view === k ? "on" : ""} onClick={() => { setView(k); setSolo(null); }}>{l}</button>)}</div>
            <div className="rv-seg">{([["shirt", "On the shirt"], ["checker", "Transparent"]] as const).map(([k, l]) => <button key={k} type="button" className={bg === k ? "on" : ""} onClick={() => setBg(k)}>{l}</button>)}</div>
          </div>
          <div className={"srl-host" + (res && !solo && !films ? " on" : "")} ref={rulerHost}>
          <div className={"sep-stage" + (bg === "checker" && !solo && !films ? " checker" : "")} style={{ background: solo || films ? "#fff" : bg === "shirt" && !noShirt ? st.garment : bg === "checker" ? undefined : "#fff" }}>
            {films && res && <FilmsView plates={plates} w={res.w} h={res.h} onOpen={(k) => { setSolo(k); setLoupe(null); }} />}
            <div className={"sep-canvases" + (films ? " gone" : "")}>
              <canvas ref={cv} className={(pick ? "pick " : solo ? "zoom " : "") + (view === "original" && !solo ? "gone" : "")} onClick={onPick} />
              <canvas ref={cvOrig} className={"sep-orig" + (view === "proof" || view === "films" || solo ? " gone" : "")} style={view === "compare" && !solo ? { clipPath: `inset(0 ${100 - split}% 0 0)` } : undefined} onClick={onPick} />
              {view === "compare" && !solo && <input className="sep-split" type="range" min={0} max={100} value={split} onChange={(e) => setSplit(+e.target.value)} aria-label="Original | proof" style={artBox ? { left: artBox.l, width: artBox.w, right: "auto" } : undefined} />}
            </div>
            {/* working: a spinner over the picture so it's clear it's thinking (Nov 11, Nick) */}
            {(busy || (!img && !err)) && <div className="sep-think" role="status" aria-live="polite"><span className="sep-spin" aria-hidden /><b>{busy || "Loading the art…"}</b></div>}
          </div>
          {res && !solo && !films && <SepRuler canvas={cv} host={rulerHost} printW={printW} resW={res.w} box={inkB} w={st.widthIn} h={st.widthIn * (artAsp || 0)} />}
          </div>
          {sizeWarn && !solo && <div className="sep-sizewarn">⚠ {sizeWarn}</div>}
          {solo && (
            <div className="sep-loupe">
              {loupe ? <canvas ref={loupeCv} aria-label="Film close-up" /> : <div className="sep-loupe-hint">Click the film to see the real dots up close</div>}
              <small>{loupe ? <>{LOUPE_IN}&quot; of film at {st.dpi} dpi{(st.method === "sim" || plates.find((p) => p.key === solo)?.tonal) ? `, ${st.lpi} lpi ${DOT_NAME[st.dot || "ellipse"]} dots` : ", solid"}. Click elsewhere to move.</> : "Film close-up"}</small>
            </div>
          )}
          <div className="sep-legend faint">{solo ? <>Film for <b>{plates.find((p) => p.key === solo)?.name}</b> (black = ink). Click it for a close-up of the real film. <button type="button" className="linkbtn" onClick={() => { setSolo(null); setLoupe(null); }}>{view === "films" ? "Back to all films" : "Back to the proof"}</button></> : films ? <>The films, in print order: black = ink, exactly what prints on each screen. Halftone screens show their tone here; click a film to see it bigger and its real dots up close.</> : view === "compare" ? <>Left of the line: {mockMap ? "the art as on the mockup" : "the original art"}. Right: how it prints.</> : <>{view === "original" ? (mockMap ? "The art as on the mockup" : "The original art") : "Soft proof: how it prints"}{noShirt ? " (no shirt picked: every color prints)" : bg === "shirt" ? ` on a ${shirtLabel} shirt` : ""} · {plates.length} screen{plates.length === 1 ? "" : "s"}{res?.dropped.length ? ` · ${res.dropped.length} color${res.dropped.length === 1 ? "" : "s"} left to the shirt` : ""}</>}</div>
        </section>

        {/* screens, press, films, coach */}
        <aside className="sep-side">
          <div className="rv-seg sep-ptabs" role="tablist">{([["screens", `Screens ${plates.length || ""} & Films`], ["press", "Press"]] as [typeof rtab, string][]).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={rtab === k} className={rtab === k ? "on" : ""} onClick={() => setRtab(k)}>{l}</button>)}</div>
          <div className="sep-pane">
          {rtab === "screens" && <section className="sep-card">
            <h3>Print order</h3>
            <ol className="sep-plates">{plates.map((p, i) => (
              <li key={p.key} className={(hidden.has(p.key) ? "off" : "") + (solo === p.key ? " solo" : "")}>
                <span className="sep-n">{i + 1}</span>
                <span className="sep-sw" style={{ background: p.hex }} />
                <input className="sep-pname" value={p.name} onChange={(e) => setNames((m) => ({ ...m, [p.key]: e.target.value }))} aria-label="Plate name" />
                <small className="sep-meta">{p.kind === "underbase" ? "Base · flash after" : p.kind === "highlight" ? "Top white" : "Color"} · {(p.coverage * 100).toFixed(1)}%

                  {" "}<span className="sep-nw">· mesh <select className="sep-mesh" value={p.mesh} onChange={(e) => setMesh((m) => ({ ...m, [p.key]: +e.target.value }))} aria-label="Mesh">{[...new Set([...SHOP_MESH, p.mesh])].sort((x, y) => x - y).map((v) => <option key={v} value={v}>{v}</option>)}</select></span>
                  {(tonal || p.tonal) && <>{" "}<span className="sep-nw">· <select className="sep-mesh sep-lpi" value={lpiOf(st, p.key)} title="Halftone frequency for this screen (lines per inch): lower = bigger dots" aria-label="Halftone LPI"
                    onChange={(e) => { const v = +e.target.value, n = { ...(st.lpiFor || {}) }; if (v === st.lpi) delete n[p.key]; else n[p.key] = v; set({ lpiFor: n }); }}>
                    {[...new Set([...LPIS, lpiOf(st, p.key)])].sort((x, y) => x - y).map((v) => <option key={v} value={v}>{v} lpi</option>)}</select></span></>}
                  {meshSug[p.key] && (mesh[p.key] == null || mesh[p.key] === meshSug[p.key].mesh
                    ? <span className="sep-meshsug" title={meshSug[p.key].why}>suggested</span>
                    : <button type="button" className="linkbtn sep-meshsug" title={meshSug[p.key].why} onClick={() => setMesh((m) => { const n = { ...m }; delete n[p.key]; return n; })}>suggests {meshSug[p.key].mesh}</button>)}</small>
                <span className="sep-pa">
                  <button type="button" className="btn icon ghost sm" title="Show / hide on the shirt" onClick={() => setHidden((h) => { const n = new Set(h); if (n.has(p.key)) n.delete(p.key); else n.add(p.key); return n; })}>{hidden.has(p.key) ? "◌" : "●"}</button>
                  <button type="button" className="btn icon ghost sm" title="See this film" onClick={() => setSolo(solo === p.key ? null : p.key)}>▣</button>
                  
                </span>
              </li>
            ))}</ol>
          </section>}
          {rtab === "press" && !onPress && <div className="sep-card faint">No screen presses set up (Settings → Production).</div>}
          {rtab === "press" && onPress && press && (
            <PressSetupCard compact presses={presses} setPresses={setPresses} press={press} onPickPress={(id) => { setPressId(id); setSetup(null); }} onPress={onPress} setup={setup} commit={commitSetup} clearSetup={() => setSetup(null)}
              sheet={{ title: `Press setup S-${row.number}`, heading: `Press setup · ${row.location || ""}${order ? ` · #${order.number} ${order.nickname || ""}` : ""}`, sub: `S-${row.number} · ${plates.length} screens · shirt ${row.garment_color || st.garment || "not picked"}` }} />
          )}
          {rtab === "screens" && <FilmsRecord sepId={row.id} origUrl={origUrl} pick={filmsPick} size={{ w: st.widthIn, h: st.widthIn * (artAsp || 0), colors: plates.length }}
            illustrator={async () => { download(await aiFile(), `${slug(title)}-seps.pdf`); }} />}
          {rtab === "screens" && res && <PrintFilms warn={sizeWarn} n={plates.length} inks={plates.map((p) => p.name)} aspect={artAsp} widthIn={st.widthIn} dpi={st.dpi} title={title} busy={!!busy} offsetPt={filmOffsetPt} where={filmWhere}
            make={async (rollIn, only, nest) => { try { return await filmsEach(rollIn, only, nest); } finally { setBusy(""); } }}
            onSent={() => {
              if (row.status !== "cancelled") markPrinted();
              // every Print Films waits for "Printed right / Something's wrong" in the corner (components/FilmCheck.tsx)
              void logStudioFilms(row.id, { width: st.widthIn, height: st.widthIn * (artAsp || 0), colors: plates.length, method: st.method }).then(() => window.dispatchEvent(new Event(FILMS_SENT)));
            }} />}
          {rtab === "screens" && <section className="sep-card">
            <h3>Files</h3>
            <div className="sep-dl">
              <button type="button" className="linkbtn" disabled={!res || !!busy} onClick={async () => { try { setErr(""); download(await aiFile(), `${slug(title)}-seps.pdf`); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } setBusy(""); }}>Illustrator file (spot colors)</button>
              <button type="button" className="linkbtn" disabled={!res || !!busy} onClick={async () => { try { setErr(""); download(await filmsFile(ROLL_IN), `${slug(title)}-films-${ROLL_IN}in.pdf`); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } setBusy(""); }}>Films PDF ({ROLL_IN}&quot; roll, {st.dpi} dpi{tonal || plates.some((p) => p.tonal) ? `, ${st.lpi} lpi` : ""})</button>
              <button type="button" className="linkbtn" disabled={!res || !!busy} title="For FilmMaker (or any RIP): one page per screen, each its own spot color, with marks and the ink name. FilmMaker makes the halftone dots with its own settings per ink." onClick={async () => { try { setErr(""); download(await ripFile(), `${slug(title)}-filmmaker.pdf`); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } setBusy(""); }}>FilmMaker / RIP file (one page per screen)</button>
            </div>
            {(row.files || []).length > 0 && <ul className="sep-files">{row.files.filter((f) => f.kind !== "plate").map((f) => <li key={f.path}><button type="button" className="linkbtn" onClick={() => openFile(f.path)}>{f.name}</button></li>)}</ul>}
            <p className="sep-help">The Illustrator file opens straight in Illustrator: each ink is a spot color swatch, so File → Print → Separations prints one film per ink.{img && !vart ? ` Files are made from the art at full size: ${outSize().ppi} pixels per inch at ${st.widthIn}" wide${outSize().ppi < 200 ? " (low: consider Smooth vector for solid inks, or better art)" : ""}.` : vart?.ok ? " Vector art: the original shapes, sharp at any size." : ""}</p>
          </section>}
          </div>
        </aside>
      </div>
      )}
    </div>
  );
}

import { WILFLEX_HEX as WILFLEX_NAMES } from "@/lib/inkColors";

/** a picture file as a JPEG (base64, at most 1100 px) for Claude to look at */
async function jpegOf(f: File): Promise<string | null> {
  try {
    const u = URL.createObjectURL(f), im = await loadImg(u);
    const k = Math.min(1, 1100 / Math.max(im.naturalWidth, im.naturalHeight)), t = document.createElement("canvas");
    t.width = Math.round(im.naturalWidth * k); t.height = Math.round(im.naturalHeight * k);
    const g = t.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, t.width, t.height); g.drawImage(im, 0, 0, t.width, t.height);
    URL.revokeObjectURL(u); return t.toDataURL("image/jpeg", 0.85).split(",")[1];
  } catch { return null; }
}

/** "Films" view: each screen's film in print order, black where the ink goes (a halftone screen in its tone); a film
 *  opens on its own (with the close-up of the real dots) when clicked */
function FilmsView({ plates, w, h, onOpen }: { plates: Plate[]; w: number; h: number; onOpen: (key: string) => void }) {
  // zoom: how wide each film shows (px), from thumbnails up to one film filling the width (then scroll)
  const [size, setSize] = useSticky("sep.films.size", 200);
  const z = (k: number) => setSize((v) => Math.max(120, Math.min(2400, Math.round(v * k))));
  return (
    <div className="sep-films-wrap">
      <div className="sep-films-zoom">
        <button type="button" className="btn sm icon" onClick={() => z(1 / 1.5)} aria-label="Smaller films" title="Smaller">−</button>
        <input type="range" min={120} max={2400} step={20} value={size} onChange={(e) => setSize(+e.target.value)} aria-label="Film size (zoom)" />
        <button type="button" className="btn sm icon" onClick={() => z(1.5)} aria-label="Bigger films" title="Bigger">+</button>
        <button type="button" className="linkbtn" onClick={() => setSize(200)}>All</button>
        <button type="button" className="linkbtn" onClick={() => setSize(2400)}>One at a time</button>
      </div>
      <div className="sep-films" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${size}px, 100%), 1fr))` }}>
      {plates.map((p, i) => (
        <button key={p.key} type="button" className="sep-film" onClick={() => onOpen(p.key)} title={`See the ${p.name} film bigger, and its real dots`}>
          <FilmCanvas p={p} w={w} h={h} />
          <span className="sep-film-l"><b>{i + 1}</b> <span data-notranslate>{p.name}</span>{p.tonal ? <small> · halftone</small> : null}</span>
        </button>
      ))}
      </div>
    </div>
  );
}
function FilmCanvas({ p, w, h }: { p: Plate; w: number; h: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    c.width = w; c.height = h;
    const x = c.getContext("2d")!, d = x.createImageData(w, h);
    for (let i = 0; i < p.alpha.length; i++) { const v = 255 - p.alpha[i]; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
    x.putImageData(d, 0, 0);
  }, [p, w, h]);
  return <canvas ref={ref} aria-label={`${p.name} film`} />;
}

/** No art yet: upload a picture or SVG straight to this separation. */
function AddArt({ row, onDone }: { row: SepRow; onDone: (r: SepRow) => void }) {
  const sb = useMemo(() => createClient(), []);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [over, setOver] = useState(false);
  async function go(f?: File) {
    if (!f) return;
    const prep = await prepareSepArt(f); if ("error" in prep) { setErr(prep.error); return; }
    setBusy(true); setErr("");
    try {
      const art = await uploadSepArt(sb, row.id, prep.file, prep.original);
      if (prep.note) art.note = prep.note;
      const r = await sb.from("separations").update({ settings: { ...row.settings, art }, updated_at: new Date().toISOString() }).eq("id", row.id).select("*").single();
      if (r.error) throw new Error(r.error.message);
      onDone(r.data as SepRow);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  }
  return (
    <div className="sep-outside">
      <section className="sep-card">
        <h3>Art to separate</h3>
        <p className="sep-help">{row.order_id ? "This imprint has no design attached. Upload the art here, or add it to the order's imprint." : "Upload the art to separate."}</p>
        <label className={"tmx-drop" + (over ? " over" : "")} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); go(e.dataTransfer.files[0]); }}>
          <input type="file" accept={ART_ACCEPT} onChange={(e) => go(e.target.files?.[0])} />
          <b>{busy ? "Uploading…" : "Drop the art here or choose a file"}</b>
          <span className="faint">{ART_KINDS} (SVG and EPS keep the real vector shapes)</span>
        </label>
        {err && <div className="pv-err">{err}</div>}
      </section>
    </div>
  );
}

/** Separated somewhere else: download the art, upload what came back, list the inks. */
function Outside({ row, origUrl, onSaved, openFile, ours, artImage }: { row: SepRow; origUrl: string; onSaved: (r: SepRow) => void; openFile: (p: string) => void;
  /** what our Studio picked for this art, to learn from the difference */
  ours: () => Record<string, unknown>; artImage: () => string | null }) {
  const sb = useMemo(() => createClient(), []);
  const [files, setFiles] = useState<File[]>([]);
  // why it went to Separo (what was wrong with ours), and what was learned from it
  const [why, setWhy] = useState("");
  const [learned, setLearned] = useState<{ summary: string; lessons: { id: string; lesson: string }[] } | null>(null), [learning, setLearning] = useState(false);
  const [readInks, setReadInks] = useState(0);
  const [dropOver, setDropOver] = useState(false);
  /** Separo's download link pasted instead of the file (Nick, Nov 23 2026): our server fetches it (api/separo/file) */
  const [link, setLink] = useState(""), [getting, setGetting] = useState(false);
  async function fromLink() {
    setGetting(true); setErr("");
    try {
      const r = await fetch("/api/separo/file", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: link }) });
      const j = (await r.json().catch(() => ({}))) as { url?: string; name?: string; error?: string };
      if (!j.url) throw new Error(j.error || "Couldn't get that file.");
      const blob = await (await fetch(j.url)).blob();
      setLink("");
      await pickFiles([new File([blob], j.name || "separation.zip", { type: "application/zip" })]);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setGetting(false);
  }
  /** choosing Separo's files is the whole step: they're saved and learned from right away (Nicholas, Oct 7 2026).
   *  Only when no ink names can be read from them does it wait for the inks to be typed. */
  async function pickFiles(fs0: File[]) {
    if (!fs0.length) return;
    // Separo's download is a zip (separation.eps, original.png, readme.txt): opened here, the EPS read for its inks
    const fs = await openZips(fs0);
    if (!fs.length) { setErr("That zip had nothing in it to use."); return; }
    setFiles(fs);
    const names = await inkNamesFromFiles(fs);
    if (names.length) { setInkText(names.join("\n")); setReadInks(names.length); await save(fs, names); }
    else if (inkText.trim()) await save(fs, inkText.split(/\n|,/).map((x) => x.trim()).filter(Boolean));
  }
  /** Separo's result next to ours → lessons for our separations (and notes for the engine) */
  async function learn(chs: Channel[], fs: File[]) {
    setLearning(true);
    try {
      const imgs: { label: string; data: string }[] = [];
      const art = artImage(); if (art) imgs.push({ label: "The original art:", data: art });
      // a look at what came back: a PNG / JPG as is, else the PDF / .ai / EPS drawn (its first page)
      const comp = fs.find((f) => /^image\/(png|jpe?g)$/i.test(f.type) && f.size < 15e6 && !/^original\./i.test(f.name));
      if (comp) { const d = await jpegOf(comp); if (d) imgs.push({ label: `What came back from ${src} (${comp.name}):`, data: d }); }
      else {
        const doc = fs.find((f) => /\.(pdf|ai|eps)$/i.test(f.name) && f.size < 60e6);
        const png = doc ? await makePreview(doc).catch(() => null) : null;
        const d = png ? await jpegOf(png) : null;
        if (d && doc) imgs.push({ label: `What came back from ${src} (${doc.name}, first page):`, data: d });
      }
      const r = await fetch("/api/separations/learn", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ separation_id: row.id, design_id: row.design_id, source: src, why, theirs: { inks: chs.map((c) => ({ name: c.name, hex: c.hex })), files: files.map((f) => f.name) }, ...ours(), images: imgs }) });
      const j = await r.json().catch(() => ({}));
      if (j.summary) setLearned({ summary: j.summary, lessons: j.lessons || [] });
    } catch { /* learning is extra: the upload already saved */ }
    setLearning(false);
  }
  const [inkText, setInkText] = useState(row.channels.map((c) => c.name).join("\n"));
  const [src, setSrc] = useState(row.source && row.source !== "studio" ? row.source : "Separo");
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  async function save(fs: File[] = files, given?: string[]) {
    setBusy(true); setErr("");
    try {
      const added: SepFile[] = [];
      for (const f of fs) {
        const path = `separations/${row.id}/upload-${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
        const r = await sb.storage.from("proofs").upload(path, f, { upsert: true, contentType: f.type || "application/octet-stream" });
        if (r.error) throw new Error(r.error.message);
        added.push({ path, name: f.name, kind: "upload", size: f.size });
      }
      const names = given || inkText.split(/\n|,/).map((x) => x.trim()).filter(Boolean);
      // Separo names inks "7405 C", "Base", "White": a PMS number gets its color, a white after the base is the highlight
      const hasBase = names.some((n) => /base/i.test(n));
      const channels: Channel[] = names.map((n, i) => ({ key: "u" + i, name: n, hex: colorHex(n) || colorHex("PMS " + n) || (/^white$/i.test(n) || /base/i.test(n) ? "#FFFFFF" : "#999999"), kind: /base|underbase/i.test(n) ? "underbase" : /highlight/i.test(n) || (hasBase && /^white$/i.test(n.trim())) ? "highlight" : "color", order: i + 1, mesh: /base/i.test(n) ? 156 : 230, coverage: 0 }));
      const r = await sb.from("separations").update({ status: "review", method: "outside", source: src, channels, files: [...(row.files || []), ...added], updated_at: new Date().toISOString() }).eq("id", row.id).select("*").single();
      if (r.error) throw new Error(r.error.message);
      onSaved(r.data as SepRow);
      await learn(channels, fs);
      setFiles([]);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  }
  return (
    <div className="sep-outside">
      <section className="sep-card">
        <h3>Learn from Separo · 1. Get the art</h3>
        <p className="sep-help">When a job has to be separated in Separo, just upload what comes back below: it&apos;s saved, compared with ours and learned from right away.</p>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {origUrl ? <a className="btn" href={origUrl} target="_blank" rel="noreferrer">Download the Art</a> : <span className="faint">No art on this imprint.</span>}
          <a className="btn" href="https://separo.io" target="_blank" rel="noreferrer">Open Separo ↗</a>
        </div>
      </section>
      <section className="sep-card">
        <h3>2. Upload what came back</h3>
        {/* drop files on it too (Nick, Nov 23 2026: "drag and drop isn't working here") */}
        <label className={"tmx-drop" + (dropOver ? " over" : "")} onDragOver={(e) => { e.preventDefault(); setDropOver(true); }} onDragLeave={() => setDropOver(false)} onDrop={(e) => { e.preventDefault(); setDropOver(false); void pickFiles([...(e.dataTransfer.files || [])]); }}><input type="file" multiple accept=".eps,.pdf,.ai,.psd,.tif,.tiff,.png,.jpg,.zip" onChange={(e) => { void pickFiles([...(e.target.files || [])]); e.target.value = ""; }} /><b>{busy ? "Uploading…" : learning ? "Learning from it…" : files.length ? files.map((f) => f.name).join(", ") : "Choose Separo's files (EPS, PDF, AI, PSD, TIFF, PNG, ZIP): it learns from them right away"}</b></label>
        <div className="sep-link"><input value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && link.trim()) void fromLink(); }} placeholder="Or paste Separo's download link (…cloudfront.net/separations/…zip)" /><button type="button" className="btn" disabled={!link.trim() || getting || busy} onClick={() => void fromLink()}>{getting ? "Getting it…" : "Get it"}</button></div>
        {readInks > 0 && <div className="sep-ok">Read {readInks} ink{readInks === 1 ? "" : "s"} from the file: saved and sent for review.</div>}
        {/* only when the inks couldn't be read from the files: type them, then save */}
        {files.length > 0 && !readInks && !busy && !learning && <>
          <label className="sep-f">Couldn&apos;t read the inks from these files. Type them in print order (one per line)<textarea rows={6} value={inkText} onChange={(e) => setInkText(e.target.value)} placeholder={"Underbase\n7405 C\n2347 C\n288 C\nHighlight White\nBlack"} /></label>
          <button type="button" className="btn primary" disabled={!inkText.trim()} onClick={() => save()}>Save &amp; Learn</button>
        </>}
        <details className="sep-more"><summary className="faint">Add a note (optional): why Separo this time, from another program</summary>
          <label className="sep-f">What was wrong with ours? (it learns from this too; type it before choosing the files)<textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. ours used 5 colors for the gradient, Separo did it in 3; our underbase was too heavy" /></label>
          <label className="sep-f">From<input value={src} onChange={(e) => setSrc(e.target.value)} /></label>
        </details>
        {err && <div className="pv-err">{err}</div>}
      </section>
      {learned && (
        <section className="sep-card sep-coach">
          <h3>What we learned from {src}</h3>
          <p style={{ fontSize: 13, margin: "4px 0 8px" }}>{learned.summary}</p>
          {learned.lessons.length > 0 && <ul className="sc-lessons">{learned.lessons.map((l) => <li key={l.id}><span>{l.lesson}</span></li>)}</ul>}
          <p className="sep-help">Our separations use these for the next 30 days (Make Separations Better shows them). The differences are also kept to improve the separation engine itself.</p>
        </section>
      )}
      {(row.files || []).some((f) => f.kind === "upload") && <section className="sep-card"><h3>Uploaded</h3><ul className="sep-files">{row.files.filter((f) => f.kind === "upload").map((f) => <li key={f.path}><button type="button" className="linkbtn" onClick={() => openFile(f.path)}>{f.name}</button></li>)}</ul></section>}
    </div>
  );
}

/**
 * Print films: the finished black films (our dots: nothing for FilmMaker to separate, convert or screen), one file per
 * screen in print order, sent straight to FilmMaker's hot folder. Each is just its film (upright, turned only if too
 * wide for the roll), so the queue (Auto Page, white space removed) trims after every screen. Nobody opens Illustrator.
 */
/** the shop's screen meshes (the mesh picker on each screen) */
const SHOP_MESH = [80, 110, 156, 195, 230, 305];
/** halftone frequencies to pick from (lines per inch) */
const LPIS = [35, 40, 45, 50, 55, 60, 65, 75, 85];
/** the film printer's roll (Epson, 17"): every film goes on it */
const ROLL_IN = 17;
function PrintFilms({ n, inks, aspect, widthIn, dpi, title, busy, make, onSent, offsetPt = 0, where = "", warn = "" }: {
  /** a size that's likely wrong: asked once before the films are made */ warn?: string;
  n: number; inks: string[]; aspect: number; widthIn: number; dpi: number; title: string; busy: boolean; offsetPt?: number; where?: string;
  /** `only`: one film (0-based, print order) */
  make: (rollIn: number, only?: number, nest?: boolean) => Promise<{ name: string; bytes: Uint8Array }[]>; onSent: () => void;
}) {
  const rollIn = ROLL_IN;
  const [folder, setFolder] = useState<string | null>(null), [canFolder, setCanFolder] = useState(false);
  const [msg, setMsg] = useState(""), [err, setErr] = useState(""), [working, setWorking] = useState(false);
  /** the film being reprinted (0-based), while it's being made and sent */
  const [again, setAgain] = useState<number | null>(null);
  // the folder itself, loaded with the page, so Print films can ask for it the moment it's clicked
  const handle = useRef<DirHandle | null>(null);
  useEffect(() => { setCanFolder(folderPrintable()); savedFolder().then((h) => { handle.current = h; setFolder(h?.name || null); }); }, []);
  const W = widthIn * 72, H = W * aspect;
  // override: nest every film on one sheet instead of trimming after each (small prints: sleeves, napes)
  const [nest, setNest] = useSticky("sep.films.nest", false);
  const nesting = nest && n > 1;
  const B = filmBox(W, H, rollIn, offsetPt), NL = nestLayout(n, W, H, rollIn, offsetPt), total = nesting ? NL.lengthIn : n * B.lengthIn;
  const fits = nesting ? NL.fits : B.fits;
  async function choose() {
    setErr("");
    try { const h = await pickFolder(); handle.current = h; setFolder(h.name); return true; }
    catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) setErr(e instanceof Error ? e.message : String(e)); return false; }
  }
  /** print every film, or `only` one again (a reprint: ran out of film, a bad film): a reprint doesn't move the
   *  separation along again */
  async function print(only?: number) {
    if (warn && only == null && !window.confirm(`${warn}\n\nPrint the films anyway?`)) return;
    setErr(""); setMsg(""); setWorking(true); setAgain(only ?? null);
    try {
      // through Dropbox first (Oct 29): the portal saves each film into Dropbox's FILM DIRECT TO PRINT, which syncs to
      // the film PC; nothing on this computer has to allow anything. Only if Dropbox can't take it, the old ways below
      {
        const files = await make(rollIn, only, only == null && nesting);
        const at = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        const d0 = new Date(), stamp = [d0.getHours(), d0.getMinutes(), d0.getSeconds()].map((v) => String(v).padStart(2, "0")).join("");
        let sent = 0, why = "";
        for (const f of files) {
          const r = await sendViaDropbox(f.bytes, f.name.replace(/(\.[a-z0-9]+)$/i, `-${stamp}$1`));
          if (r.ok) { sent++; continue; }
          why = r.error;
          break;
        }
        if (sent === files.length) {
          if (only == null) onSent();
          setMsg(only != null ? `Sent film ${only + 1} of ${n} (${inks[only] || "screen"}) again to FilmMaker at ${at}.` : `Sent ${files.length} film${files.length === 1 ? "" : "s"} to FilmMaker at ${at}, one per screen. They print once Dropbox syncs to the film PC (seconds to a minute).`);
          return;
        }
        if (sent > 0) {
          // part went: the rest download, to drop into FILM DIRECT TO PRINT by hand
          for (const g of files.slice(sent)) download(g.bytes, g.name);
          if (only == null) onSent();
          setErr(`Sent ${sent} of ${files.length} through Dropbox, then it stopped (${why}). The other ${files.length - sent} downloaded: move them into FILM DIRECT TO PRINT.`);
          return;
        }
        if (!canFolder) { for (const g of files) download(g.bytes, g.name); if (only == null) onSent(); setErr(`Couldn't send through Dropbox (${why}), so the films downloaded: move them into FILM DIRECT TO PRINT.`); return; }
        // nothing went through Dropbox: this computer's own hot folder, as before
      }
      if (canFolder && !folder && !(await choose())) return;
      // ask for the folder first, while the click still counts: making the films can take longer than that
      if (canFolder) {
        const ok = await allowFolder(handle.current);
        if (ok === "denied") { setErr("The browser wasn't allowed to save into the hot folder. Click Print films again and choose Allow (or Allow on every visit)."); return; }
      }
      const files = await make(rollIn, only, only == null && nesting);
      const at = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      const many = only != null ? `film ${only + 1} of ${n} (${inks[only] || "screen"}) again` : `${files.length} film${files.length === 1 ? "" : "s"}`;
      const done = () => { if (only == null) onSent(); };
      if (canFolder) {
        // one at a time, in print order, so FilmMaker queues them 1, 2, 3…
        let sent = 0;
        // a new name every time (Oct 22, #40091: printed once, then "Aborted due to security policy" and FilmMaker's
        // "Unknown error"): sending the same name again wrote over the file FilmMaker already had open
        const d0 = new Date(), stamp = [d0.getHours(), d0.getMinutes(), d0.getSeconds()].map((v) => String(v).padStart(2, "0")).join("");
        for (const f of files) {
          const r = await sendToFolder(f.bytes, f.name.replace(/(\.[a-z0-9]+)$/i, `-${stamp}$1`));
          if (r === "sent") { sent++; continue; }
          if (r === "gone") { await forgetFolder(); handle.current = null; setFolder(null); setErr("The hot folder isn't there any more. Pick it again (Change folder) and print again."); return; }
          if (r === "denied") { setErr("The browser wasn't allowed to save into the hot folder. Click Print films again and choose Allow (or Allow on every visit)."); return; }
          // Oct 22, #40091: "Aborted due to security policy": this browser's check refused the hot folder. Don't stop
          // with nothing: the films download, to be dropped into the hot folder by hand
          if (r === "blocked") {
            for (const g of files.slice(sent)) download(g.bytes, g.name);
            setErr(`This browser's security check wouldn't let the portal save into the hot folder${sent ? ` after ${sent} film${sent === 1 ? "" : "s"}` : ""}, so the rest were downloaded instead (${files.length - sent}). Move them from Downloads into the FilmMaker hot folder. If this keeps happening on the film PC, tell Nick.`);
            done(); return;
          }
          if (r === "no-folder") break;
        }
        if (sent === files.length) { setMsg(only != null ? `Sent ${many} to FilmMaker at ${at}.` : nesting ? `Sent ${n} films nested on one sheet to FilmMaker at ${at}: cut them apart by hand.` : `Sent ${many} to FilmMaker at ${at}, one file per screen (FilmMaker trims after each).`); done(); return; }
      }
      for (const f of files) download(f.bytes, f.name);
      setMsg(`Downloaded ${many} at ${at}.${canFolder ? "" : " On the film PC (Chrome or Edge) these go straight to FilmMaker."}`);
      done();
    } catch (e) {
      // Windows wouldn't let the browser save there (a Dropbox / OneDrive folder kept online-only)
      if (e instanceof DOMException && e.name === "InvalidStateError") setErr("Windows wouldn't let the browser save into the hot folder. If it's a Dropbox folder, right-click it → Make available offline, wait for the green check, then Print films again.");
      else setErr(e instanceof Error ? e.message : String(e));
    }
    finally { setWorking(false); setAgain(null); }
  }
  // the roll, drawn: one film after another down the roll, a dashed cut after each
  const pic = (() => {
    const RW = rollIn * 72, RL = Math.max(total * 72, 72), k = Math.min(150 / RW, 210 / RL), fh = B.h;
    if (nesting) return (
      <svg className="pf-roll" width={RW * k + 2} height={RL * k + 2} viewBox={`-1 -1 ${RW + 2 / k} ${RL + 2 / k}`} aria-hidden>
        <rect x={0} y={0} width={RW} height={RL} className="pf-film" />
        {NL.place.map((p, i) => { const x = 0.2 * 72 + p.x, y = NL.h - p.y - NL.fh; return <g key={i}><rect x={x} y={y} width={NL.fw} height={NL.fh} className={"pf-box" + (NL.fits ? "" : " bad")} /><text x={x + NL.fw / 2} y={y + NL.fh / 2} className="pf-n" fontSize={Math.min(NL.fw, NL.fh) * 0.32}>{i + 1}</text></g>; })}
      </svg>
    );
    return (
      <svg className="pf-roll" width={RW * k + 2} height={RL * k + 2} viewBox={`-1 -1 ${RW + 2 / k} ${RL + 2 / k}`} aria-hidden>
        <rect x={0} y={0} width={RW} height={RL} className="pf-film" />
        {Array.from({ length: n }, (_, i) => {
          const y = i * fh, x = 0.2 * 72;
          return <g key={i}><rect x={x} y={y} width={B.w} height={fh} className={"pf-box" + (B.fits ? "" : " bad")} /><text x={x + B.w / 2} y={y + fh / 2} className="pf-n" fontSize={Math.min(B.w, fh) * 0.32}>{i + 1}</text>
            {i < n - 1 && <line x1={0} x2={RW} y1={y + fh} y2={y + fh} stroke="currentColor" strokeDasharray={`${12 / k} ${8 / k}`} strokeWidth={1 / k} />}</g>;
        })}
      </svg>
    );
  })();
  return (
    <section className="sep-card">
      <div className="pf-head"><h3>Print films</h3><button type="button" className="btn primary" disabled={busy || working || !fits} onClick={() => print()}>{working && again == null ? "Making films…" : "Print Films"}</button></div>
      <div className="pf-lay">
        {pic}
        <div className="pf-txt">
          {nesting ? (NL.fits ? <>
            <b>{n} films nested on one sheet · {total.toFixed(1)}&quot; of film</b>
            <span>{NL.cols === 1 ? "One across" : `${NL.cols} across`}{NL.rows > 1 ? `, ${NL.rows} rows` : ""}{NL.rot ? ", turned sideways" : ""} · not trimmed: cut them apart by hand</span>
            <span className="faint">{NL.widthIn.toFixed(1)}&quot; of the {rollIn}&quot; roll used · saves {Math.max(0, n * B.lengthIn - total).toFixed(1)}&quot; over trimming each</span>
          </> : <span className="pv-err">These films are too wide to nest on the {rollIn}&quot; roll. Turn off nesting.</span>) : B.fits ? <>
            <b>{n} film{n === 1 ? "" : "s"}, one per screen · {total.toFixed(1)}&quot; of film</b>
            <span>{B.why === "saves" ? `Turned -90° to save film (${B.savedIn.toFixed(1)}" less each)` : B.rot ? "Turned sideways (too wide for the roll upright)" : "Upright"}, {B.lengthIn.toFixed(1)}&quot; each, trimmed after each one</span>
            <span className="faint">{B.widthIn.toFixed(1)}&quot; of the {rollIn}&quot; roll used · targets top and bottom, ¾&quot; from the art</span>
          </> : <span className="pv-err">The film is {B.widthIn.toFixed(1)}&quot; across even turned sideways: too big for the {rollIn}&quot; roll. Make the print smaller.</span>}
        </div>
      </div>
      {n > 1 && (
        <label className="pf-nest" title="For small prints (sleeves, napes, pockets): every film on one sheet, side by side, cut apart by hand, instead of FilmMaker trimming after each film">
          <input type="checkbox" checked={nest} onChange={(e) => setNest(e.target.checked)} />
          <span><b>Override: nest instead of trim</b> <span className="faint">(small prints: all films on one sheet)</span></span>
        </label>
      )}
      {B.fits && n > 0 && (
        <div className="pf-again">
          <span className="faint">A film came out wrong or the roll ran out? Print just that one again:</span>
          <ol>
            {Array.from({ length: n }, (_, i) => (
              <li key={i}>
                <span className="pf-again-n">{i + 1}</span>
                <span className="pf-again-ink" data-notranslate>{inks[i] || `Screen ${i + 1}`}</span>
                <button type="button" className="linkbtn" disabled={busy || working} onClick={() => print(i)}>{working && again === i ? "Sending…" : "Reprint"}</button>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="sep-help">Black films, finished: solid and halftone dots made here at {dpi} dpi (Film DPI under Output; set it to the printer&apos;s resolution). FilmMaker just prints black: no separating, no converting colors to black.</p>
      {canFolder && !folder && <div className="pf-folder faint">The first time on the film PC, it asks for FilmMaker&apos;s hot folder.</div>}
      {!canFolder && <div className="pf-folder faint">This browser downloads the file (Chrome or Edge on the film PC sends it straight to FilmMaker).</div>}
      <div className="pf-folder faint">Sends through Dropbox to <b data-notranslate>FILM DIRECT TO PRINT</b>: FilmMaker prints once the film PC syncs.{canFolder && folder ? <> If Dropbox can&apos;t take it, this computer&apos;s folder <b data-notranslate>{folder}</b> · <button type="button" className="linkbtn" onClick={choose}>Change folder</button></> : null}</div>
      {msg && <div className="ok-note">{msg}</div>}
      {err && <div className="pv-err">{err}</div>}
      <details className="pf-setup">
        <summary className="faint">Set up the film PC (once)</summary>
        <ol>
          <li><b>FilmMaker queue for films:</b> the Epson, media = {rollIn || 17}&quot; roll film, black only (composite, no separations), scale 100% (never fit to page), and &quot;Enable application halftoning&quot; on so it keeps our dots. Layout Manager: Layout mode <i>Auto Page</i> with &quot;Remove White Space from Bottom&quot; on, so the Epson trims after every film. Leave rotation off: the portal turns a film -90° itself whenever that saves film (or it&apos;s too wide for the roll).</li>
          <li><b>FilmMaker: hot folder.</b> Queue → Properties → Hot Folders: check &quot;Enable queue hot folder&quot;, type the folder&apos;s full path in the browse box (its folder list can come up blank), and check &quot;Delete file after processed by queue&quot;. The shop uses <code>Dropbox\FILM DIRECT TO PRINT</code> so any computer can send films; on the film PC that folder must be <i>Make available offline</i> (green check) or the browser can&apos;t save into it.</li>
          <li><b>Dot gain:</b> the dots already allow for it (&quot;Dot gain on press&quot;, 15%), so the film template&apos;s Press Calibration curve stays straight. Keep its film Calibration / ink density so blacks come out dense.</li>
          <li><b>Film DPI:</b> set Film DPI (Output, above) to what FilmMaker prints at on the Epson (usually 720 or 1440) so the dots aren&apos;t resized.</li>
          <li><b>Chrome or Edge on the film PC:</b> sign in to the portal, open a separation, click Print films, pick the hot folder, and choose <i>Allow on every visit</i>. From then on Print films sends straight to FilmMaker: no save box, no Illustrator.</li>
          <li><b>Test it:</b> print one job; measure the art on the film against its width here (it should be exact), and check each film has its ink name at the top.</li>
        </ol>
        <p className="sep-help">Another computer (or Safari) downloads the file instead: drop it into the hot folder, or open it in FilmMaker. Want FilmMaker to make the dots with its own per-ink settings instead? Use &quot;FilmMaker / RIP file&quot; under Save (spot colors, one page per screen).</p>
      </details>
    </section>
  );
}

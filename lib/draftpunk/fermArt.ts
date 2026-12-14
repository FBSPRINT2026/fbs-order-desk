/**
 * The dashboard's chamber drawings (Nick, Dec 3 2026), as SVG text: a Fermzilla, a Speidel or a conical, each drawn to
 * the same height on the same floor (the Speidel 12% and the conical 10% larger), filled to its level in the beer's
 * own color, with a krausen cap and bubbles rising halfway while it's busy. Every chamber's card is drawn in one
 * picture so nothing on a page can resize one card on its own. Generic shapes, no makers' names (the repo is public).
 */
export type Vessel = "fermzilla" | "speidel" | "conical";
let u = 0;
const bub = (x0: number, x1: number, yb: number, d: number) => {
  let s = "";
  for (let i = 0; i < 12; i++) {
    const x = x0 + ((x1 - x0) * ((i * 41) % 100)) / 100, r = 1.6 + (i % 3) * 0.9;
    s += `<circle class="dp-bub" cx="${x}" cy="${yb}" r="${r}" fill="#fff" style="--d:-${d}px;--s:${2.4 + (i % 4) * 0.7}s;--w:${(i * 0.43) % 2.8}s"/>`;
  }
  return s;
};
const krausen = (x: number, w: number, y: number) => `<path d="M${x},${y} q${w / 10},-7 ${w / 5},0 t${w / 5},0 t${w / 5},0 t${w / 5},0 t${w / 5},0 v7 h-${w}z" fill="#f6efe0"/>`;
const VW = 200, VH = 200, h = 180, by = VH - 6, cx = VW / 2;

function fermzilla(col: string | null, lev: number, act: boolean) {
  const w = 150, x = cx - w / 2, y = by - h, id = "dpf" + u++;
  const g = `M${x + w * 0.22},${y + h * 0.13} C${x - w * 0.06},${y + h * 0.22} ${x - w * 0.06},${y + h * 0.8} ${x + w * 0.2},${y + h * 0.88} H${x + w * 0.8} C${x + w * 1.06},${y + h * 0.8} ${x + w * 1.06},${y + h * 0.22} ${x + w * 0.78},${y + h * 0.13}Z`;
  const top = y + h * 0.13 + h * 0.75 * (1 - lev);
  return `<defs><clipPath id="${id}"><path d="${g}"/></clipPath></defs>
 <g clip-path="url(#${id})"><rect x="${x - 9}" y="${y}" width="${w + 18}" height="${h}" fill="#eaf2f7"/>${col ? `<rect x="${x - 9}" y="${top}" width="${w + 18}" height="${h}" fill="${col}"/>${act ? krausen(x - 9, w + 18, top) + bub(x + w * 0.12, x + w * 0.88, y + h * 0.85, (y + h * 0.85 - top) / 2) : ""}` : ""}
 <path d="M${x + w * 0.18},${y + h * 0.2} q-${w * 0.1},${h * 0.3} 0,${h * 0.6}" stroke="#fff" stroke-width="${w * 0.05}" opacity=".45" fill="none"/></g>
 <path d="${g}" fill="none" stroke="#9fb0bc" stroke-width="2"/>
 <path d="M${x + w * 0.12},${y + h * 0.86} H${x + w * 0.88} L${x + w * 0.98},${by} H${x + w * 0.02}Z" fill="#1d2127"/>
 ${[0.22, 0.38, 0.54, 0.7].map((p) => `<rect x="${x + w * p}" y="${y + h * 0.9}" width="${w * 0.06}" height="${h * 0.06}" rx="1.5" fill="#fff" opacity=".85"/>`).join("")}
 <rect x="${x + w * 0.2}" y="${y + h * 0.06}" width="${w * 0.6}" height="${h * 0.08}" rx="4" fill="#1d2127"/><rect x="${x - w * 0.02}" y="${y + h * 0.075}" width="${w * 0.24}" height="${h * 0.05}" rx="3" fill="#1d2127"/><rect x="${x + w * 0.78}" y="${y + h * 0.075}" width="${w * 0.24}" height="${h * 0.05}" rx="3" fill="#1d2127"/>
 <rect x="${x + w * 0.34}" y="${y + 2}" width="${w * 0.07}" height="${h * 0.06}" fill="#d63a2c"/><circle cx="${x + w * 0.3}" cy="${y + 6}" r="${w * 0.06}" fill="#d63a2c"/><circle cx="${x + w * 0.3}" cy="${y + 6}" r="${w * 0.032}" fill="#fff"/><rect x="${x + w * 0.58}" y="${y + h * 0.02}" width="${w * 0.08}" height="${h * 0.05}" rx="2" fill="#f08c1a"/>`;
}
function speidel(col: string | null, lev: number, act: boolean) {
  const w = 144, x = cx - w / 2, y = by - h, id = "dps" + u++;
  const b = `M${x + w * 0.1},${y + h * 0.22} Q${x + w * 0.5},${y + h * 0.15} ${x + w * 0.9},${y + h * 0.22} Q${x + w},${y + h * 0.6} ${x + w * 0.9},${y + h * 0.98} Q${x + w * 0.5},${y + h * 1.02} ${x + w * 0.1},${y + h * 0.98} Q${x},${y + h * 0.6} ${x + w * 0.1},${y + h * 0.22}Z`;
  const top = y + h * 0.22 + h * 0.76 * (1 - lev);
  return `<defs><clipPath id="${id}"><path d="${b}"/></clipPath><linearGradient id="${id}g" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset=".35" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient></defs>
 <path d="${b}" fill="#fbfbf8"/>
 <g clip-path="url(#${id})">${col ? `<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="${col}" opacity=".85"/>${act ? `<path d="M${x},${top} q${w / 10},-5 ${w / 5},0 t${w / 5},0 t${w / 5},0 t${w / 5},0 t${w / 5},0 v5 h-${w}z" fill="#f6efe0" opacity=".9"/>` + bub(x + w * 0.2, x + w * 0.8, y + h * 0.95, (y + h * 0.95 - top) / 2) : ""}` : ""}<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id}g)"/></g>
 <path d="${b}" fill="none" stroke="#cfccc4" stroke-width="2"/>
 ${[0.35, 0.52, 0.78, 0.88].map((p) => `<path d="M${x + w * 0.05},${y + h * p} Q${x + w * 0.5},${y + h * (p + 0.03)} ${x + w * 0.95},${y + h * p}" stroke="#fff" stroke-opacity=".7" stroke-width="2" fill="none"/>`).join("")}
 <path d="M${x + w * 0.04},${y + h * 0.36} q-${w * 0.08},${h * 0.07} 0,${h * 0.16} M${x + w * 0.96},${y + h * 0.36} q${w * 0.08},${h * 0.07} 0,${h * 0.16}" stroke="#d8d5cc" stroke-width="5" fill="none"/>
 <rect x="${x + w * 0.26}" y="${y + h * 0.13}" width="${w * 0.48}" height="${h * 0.07}" rx="3" fill="#f08c1a"/><rect x="${x + w * 0.44}" y="${y + h * 0.06}" width="${w * 0.12}" height="${h * 0.08}" fill="#f08c1a"/><rect x="${x + w * 0.4}" y="${y}" width="${w * 0.2}" height="${h * 0.08}" rx="3" fill="#fff" stroke="#f08c1a" stroke-width="1.5"/>
 <circle cx="${x + w * 0.5}" cy="${y + h * 0.9}" r="${w * 0.06}" fill="#f08c1a"/><rect x="${x + w * 0.47}" y="${y + h * 0.92}" width="${w * 0.06}" height="${h * 0.06}" fill="#fff" stroke="#f08c1a"/>`;
}
function conical(col: string | null, lev: number, act: boolean) {
  const w = 118, x = cx - w / 2, y = by - h, id = "dpc" + u++, cyl = y + h * 0.42, tip = y + h * 0.78;
  const b = `M${x + w * 0.08},${y + h * 0.1} H${x + w * 0.92} V${cyl} L${x + w * 0.55},${tip} H${x + w * 0.45} L${x + w * 0.08},${cyl}Z`;
  const top = y + h * 0.1 + (tip - y - h * 0.1) * (1 - lev);
  return `<defs><clipPath id="${id}"><path d="${b}"/></clipPath><linearGradient id="${id}g" x1="0" x2="1"><stop offset="0" stop-color="#8d949c"/><stop offset=".4" stop-color="#eef1f3"/><stop offset=".7" stop-color="#b9bfc5"/><stop offset="1" stop-color="#868d95"/></linearGradient></defs>
 <rect x="${x}" y="${y + h * 0.08}" width="5" height="${h * 0.92}" fill="#a3aab1"/><rect x="${x + w - 5}" y="${y + h * 0.08}" width="5" height="${h * 0.92}" fill="#a3aab1"/><rect x="${x + 3}" y="${y + h * 0.09}" width="${w - 6}" height="4" fill="#a3aab1"/>
 <path d="${b}" fill="url(#${id}g)" stroke="#6e757d" stroke-width="1.5"/>
 <g clip-path="url(#${id})">${col ? `<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="${col}" opacity=".9"/>${act ? krausen(x, w, top) + bub(x + w * 0.3, x + w * 0.7, tip - 4, (tip - 4 - top) / 2) : ""}` : ""}<rect x="${x + w * 0.2}" y="${y}" width="${w * 0.08}" height="${h}" fill="#fff" opacity=".25"/></g>
 <path d="M${x + w * 0.08},${y + h * 0.1} Q${x + w * 0.5},${y + h * 0.03} ${x + w * 0.92},${y + h * 0.1}Z" fill="#d8dce0" stroke="#6e757d"/>
 <rect x="${x + w * 0.62}" y="${y}" width="8" height="${h * 0.07}" rx="3" fill="#fff" stroke="#aaa"/>
 <rect x="${x + w * 0.47}" y="${tip}" width="${w * 0.06}" height="${h * 0.1}" fill="#9aa1a8"/><rect x="${x + w * 0.53}" y="${tip + h * 0.03}" width="${w * 0.12}" height="4" fill="#2b2f36"/>`;
}
const DRAW = { fermzilla, speidel, conical };
const GROW: Record<Vessel, number> = { fermzilla: 1, speidel: 1.12, conical: 1.1 };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
const F = 'font-family="var(--dp-font), sans-serif"';
export const CARD_W = 520, CARD_H = 270, EMPTY_H = 92, GAP = 14;

export type ChamberCard = {
  name: string; temp: number | null; set: number | null; vessel: Vessel;
  /** how big it's drawn against a full-size one (a 12 L Speidel is small: Nick, Dec 13 2026) */
  scale?: number;
  /** the beer in it, or nothing for an empty chamber */
  beer?: { name: string; color: string; day: number; of: number; steps: string[]; stage: number; now: string; nowSub: string; next: string; nextSub: string; level: number; busy: boolean };
};
const t1 = (n: number | null) => (n == null ? "--.-" : n.toFixed(1));

function full(c: ChamberCard) {
  const b = c.beer!, P = 18, W = CARD_W, R = 46, cx0 = 410, cy0 = 182, // centered in the room right of now/next (Nick, Dec 7 2026)
    circ = 2 * Math.PI * R, segs = Math.max(1, b.steps.length), gap = segs > 1 ? 6 : 0;
  const arcs = b.steps.map((_, i) => { const len = circ / segs - gap, off = -(circ / segs) * i; return `<circle cx="${cx0}" cy="${cy0}" r="${R}" fill="none" stroke="${i < b.stage ? "#2f7d5a" : i === b.stage ? "#86c29e" : "#ece8e1"}" stroke-width="10" stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${off}" transform="rotate(-90 ${cx0} ${cy0})"/>`; }).join("");
  const k = GROW[c.vessel] * (c.scale || 1);
  return `<rect x="1" y="1" width="${W - 2}" height="${CARD_H - 2}" rx="16" fill="var(--dp-card,#fff)" stroke="var(--dp-line,#d6dce1)" stroke-width="1.5"/>
 <text x="${P}" y="30" ${F} font-size="13" font-weight="800" letter-spacing="1.4" fill="currentColor">${esc(c.name.toUpperCase())}</text>
 <text x="${W - P}" y="38" ${F} text-anchor="end" font-size="30" font-weight="800" fill="${c.temp != null && c.set != null && Math.abs(c.temp - c.set) > 2 ? "#d93025" : "currentColor"}">${t1(c.temp)}°</text>
 ${c.set != null ? `<g data-set="1" style="cursor:pointer"><rect x="${W - P - 72}" y="45" width="72" height="22" rx="11" fill="#f0ede8"/><text x="${W - P - 36}" y="60" ${F} text-anchor="middle" font-size="11.5" font-weight="800" fill="#6f685e">SET ${Math.round(c.set)}° ✎</text></g>` : ""}
 <g transform="translate(12 62) scale(.9)"><g transform="translate(${cx} ${by}) scale(${k}) translate(${-cx} ${-by})">${DRAW[c.vessel](b.color, b.level, b.busy)}</g></g>
 <g transform="translate(212 90)"><rect x="0" y="-14" width="14" height="14" rx="4" fill="${b.color}" stroke="#0002"/>
 <text x="22" y="0" ${F} font-size="26" font-weight="800" fill="currentColor">${esc(b.name.length > 15 ? b.name.slice(0, 14) + "…" : b.name)}</text>
 <text x="0" y="22" ${F} font-size="13" fill="#6f685e">Day ${b.day} of ${b.of}</text></g>
 ${arcs}
 <text x="${cx0}" y="${cy0 - 4}" ${F} text-anchor="middle" font-size="9.5" font-weight="800" letter-spacing="1" fill="#6f685e">STAGE ${b.stage + 1}/${segs}</text>
 <text x="${cx0}" y="${cy0 + 13}" ${F} text-anchor="middle" font-size="12" font-weight="800" fill="currentColor">${esc(b.now.length > 13 ? b.now.slice(0, 12) + "…" : b.now)}</text>
 <g transform="translate(212 150)">
 <text x="0" y="0" ${F} font-size="10.5" font-weight="800" letter-spacing="1.2" fill="#2f7d5a">NOW</text>
 <text x="0" y="18" ${F} font-size="13" fill="currentColor">${esc(b.nowSub.length > 19 ? b.nowSub.slice(0, 18) + "…" : b.nowSub)}</text>
 <text x="0" y="46" ${F} font-size="10.5" font-weight="800" letter-spacing="1.2" fill="#c9690a">NEXT</text>
 <text x="0" y="64" ${F} font-size="13" font-weight="800" fill="currentColor">${esc(b.next)}</text>
 <text x="0" y="81" ${F} font-size="12" fill="#6f685e">${esc(b.nextSub)}</text></g>`;
}
function empty(c: ChamberCard) {
  const P = 18, W = CARD_W;
  return `<rect x="1" y="1" width="${W - 2}" height="${EMPTY_H - 2}" rx="16" fill="var(--dp-card,#fff)" stroke="var(--dp-line,#d6dce1)" stroke-width="1.5" stroke-dasharray="6 5"/>
 <text x="${P}" y="36" ${F} font-size="13" font-weight="800" letter-spacing="1.4" fill="currentColor">${esc(c.name.toUpperCase())}</text>
 <text x="${P}" y="62" ${F} font-size="15" font-weight="700" fill="#6f685e">Empty${c.set != null ? " · holding" : c.temp != null ? " · room temp" : ""}</text>
 <a href="/draftpunk/r/new"><rect x="250" y="30" width="118" height="32" rx="9" fill="none" stroke="#c9690a" stroke-width="1.5"/><text x="309" y="51" ${F} text-anchor="middle" font-size="13" font-weight="800" fill="#c9690a">+ Start a brew</text></a>
 <text x="${W - P}" y="46" ${F} text-anchor="end" font-size="30" font-weight="800" fill="#8a8378">${t1(c.temp)}°</text>
 <text x="${W - P}" y="66" ${F} text-anchor="end" font-size="11.5" font-weight="800" fill="#8a8378">${c.set != null ? `SET ${Math.round(c.set)}°` : c.temp == null ? "NO INKBIRD YET" : "CONTROLLER OFF"}</text>`;
}
/** every chamber stacked, one picture */
export function chambersSvg(cards: ChamberCard[]) {
  let y = 0;
  const g = cards.map((c) => { const s = `<g transform="translate(0 ${y})">${c.beer ? full(c) : empty(c)}</g>`; y += (c.beer ? CARD_H : EMPTY_H) + GAP; return s; }).join("");
  return `<svg viewBox="0 0 ${CARD_W} ${Math.max(1, y - GAP)}" width="100%" style="display:block;height:auto">${g}</svg>`;
}

/**
 * One chamber as a tall card (Nick, Dec 6 2026: the computer's dashboard shows every chamber side by side, all the same
 * size, with the same drawings): the name and temperature on top, the fermenter drawn filled in the beer's color (or
 * empty), then the beer, its day and stage ring, now and next. Every tile has the same viewBox, so tiles in one row
 * are always the same size.
 */
export const TILE_W = 300, TILE_H = 470;
export function chamberTileSvg(c: ChamberCard) {
  const P = 18, W = TILE_W, b = c.beer, k = GROW[c.vessel] * (c.scale || 1);
  const off = !!b && c.temp != null && c.set != null && Math.abs(c.temp - c.set) > 2;
  let body = "";
  if (b) {
    const R = 30, cx0 = W - P - R - 4, cy0 = 378, circ = 2 * Math.PI * R, segs = Math.max(1, b.steps.length), gap = segs > 1 ? 5 : 0;
    const arcs = b.steps.map((_, i) => { const len = circ / segs - gap, o = -(circ / segs) * i; return `<circle cx="${cx0}" cy="${cy0}" r="${R}" fill="none" stroke="${i < b.stage ? "#2f7d5a" : i === b.stage ? "#86c29e" : "#ece8e1"}" stroke-width="8" stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${o}" transform="rotate(-90 ${cx0} ${cy0})"/>`; }).join("");
    body = `<rect x="${P}" y="300" width="14" height="14" rx="4" fill="${b.color}" stroke="#0002"/>
 <text x="${P + 22}" y="313" ${F} font-size="21" font-weight="800" fill="currentColor">${esc(b.name.length > 17 ? b.name.slice(0, 16) + "…" : b.name)}</text>
 <text x="${P}" y="336" ${F} font-size="13" fill="#6f685e">Day ${b.day} of ${b.of}</text>
 ${arcs}
 <text x="${cx0}" y="${cy0 + 4}" ${F} text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">${b.stage + 1}/${segs}</text>
 <text x="${P}" y="364" ${F} font-size="10.5" font-weight="800" letter-spacing="1.2" fill="#2f7d5a">NOW</text>
 <text x="${P}" y="381" ${F} font-size="13" fill="currentColor">${esc((b.now + (b.nowSub ? " · " + b.nowSub : "")).slice(0, 26))}</text>
 <text x="${P}" y="409" ${F} font-size="10.5" font-weight="800" letter-spacing="1.2" fill="#c9690a">NEXT</text>
 <text x="${P}" y="426" ${F} font-size="13" font-weight="800" fill="currentColor">${esc(b.next.slice(0, 26))}</text>
 <text x="${P}" y="443" ${F} font-size="12" fill="#6f685e">${esc(b.nextSub.slice(0, 30))}</text>`;
  } else {
    body = `<text x="${W / 2}" y="318" ${F} text-anchor="middle" font-size="19" font-weight="800" fill="#8a8378">Empty</text>
 <text x="${W / 2}" y="340" ${F} text-anchor="middle" font-size="13" fill="#8a8378">${c.set != null ? `Holding ${Math.round(c.set)}°` : c.temp != null ? "Room temp" : "No Inkbird yet"}</text>
 <a href="/draftpunk/r/new"><rect x="${W / 2 - 62}" y="364" width="124" height="34" rx="9" fill="none" stroke="#c9690a" stroke-width="1.5"/><text x="${W / 2}" y="386" ${F} text-anchor="middle" font-size="13" font-weight="800" fill="#c9690a">+ Start a brew</text></a>`;
  }
  return `<svg viewBox="0 0 ${W} ${TILE_H}" width="100%" style="display:block;height:auto">
 <rect x="1" y="1" width="${W - 2}" height="${TILE_H - 2}" rx="16" fill="var(--dp-card,#fff)" stroke="var(--dp-line,#d6dce1)" stroke-width="1.5"${b ? "" : ` stroke-dasharray="6 5"`}/>
 <text x="${P}" y="32" ${F} font-size="13" font-weight="800" letter-spacing="1.4" fill="currentColor">${esc(c.name.toUpperCase().slice(0, 20))}</text>
 <text x="${P}" y="74" ${F} font-size="32" font-weight="800" fill="${off ? "#d93025" : b ? "currentColor" : "#8a8378"}">${t1(c.temp)}°</text>
 ${c.set != null ? `<g data-set="1" style="cursor:pointer"><rect x="${W - P - 80}" y="52" width="80" height="26" rx="13" fill="#f0ede8"/><text x="${W - P - 40}" y="69" ${F} text-anchor="middle" font-size="12" font-weight="800" fill="#6f685e">SET ${Math.round(c.set)}° ✎</text></g>` : ""}
 <g transform="translate(${(W - 200 * 0.95) / 2} 86) scale(.95)" ${b ? "" : `opacity=".55"`}><g transform="translate(${cx} ${by}) scale(${k}) translate(${-cx} ${-by})">${DRAW[c.vessel](b ? b.color : null, b ? b.level : 0, !!b?.busy)}</g></g>
 ${body}</svg>`;
}

/** Just the fermenter drawing, in a 200×200 box, for small chamber cards. */
export function vesselArt(v: Vessel, color: string | null, level = 0, busy = false, scale = 1) {
  return `<g transform="translate(${cx} ${by}) scale(${GROW[v] * scale}) translate(${-cx} ${-by})">${DRAW[v](color, level, busy)}</g>`;
}

/**
 * One chamber as a wide card, the same size full or empty (Nick, Dec 6 2026: the Fermenting page shows the four
 * chambers two to a row): a chamber with beer is the dashboard's drawn card; an empty one keeps its fermenter, faded,
 * with its temperature and + Start a brew.
 */
export function chamberCardSvg(c: ChamberCard) {
  if (c.beer) return `<svg viewBox="0 0 ${CARD_W} ${CARD_H}" width="100%" style="display:block;height:auto">${full(c)}</svg>`;
  const P = 18, W = CARD_W, k = GROW[c.vessel] * (c.scale || 1);
  return `<svg viewBox="0 0 ${W} ${CARD_H}" width="100%" style="display:block;height:auto">
 <rect x="1" y="1" width="${W - 2}" height="${CARD_H - 2}" rx="16" fill="var(--dp-card,#fff)" stroke="var(--dp-line,#d6dce1)" stroke-width="1.5" stroke-dasharray="6 5"/>
 <text x="${P}" y="30" ${F} font-size="13" font-weight="800" letter-spacing="1.4" fill="currentColor">${esc(c.name.toUpperCase())}</text>
 <text x="${W - P}" y="38" ${F} text-anchor="end" font-size="30" font-weight="800" fill="#8a8378">${t1(c.temp)}°</text>
 ${c.set != null ? `<g data-set="1" style="cursor:pointer"><rect x="${W - P - 72}" y="45" width="72" height="22" rx="11" fill="#f0ede8"/><text x="${W - P - 36}" y="60" ${F} text-anchor="middle" font-size="11.5" font-weight="800" fill="#6f685e">SET ${Math.round(c.set)}° ✎</text></g>` : ""}
 <g transform="translate(12 62) scale(.9)" opacity=".5"><g transform="translate(${cx} ${by}) scale(${k}) translate(${-cx} ${-by})">${DRAW[c.vessel](null, 0, false)}</g></g>
 <text x="212" y="110" ${F} font-size="26" font-weight="800" fill="#8a8378">Empty</text>
 <text x="212" y="134" ${F} font-size="13" fill="#6f685e">${c.set != null ? `Holding ${Math.round(c.set)}°` : c.temp != null ? "Room temp" : "No Inkbird yet"}</text>
 <a href="/draftpunk/r/new"><rect x="212" y="160" width="136" height="36" rx="9" fill="none" stroke="#c9690a" stroke-width="1.5"/><text x="280" y="183" ${F} text-anchor="middle" font-size="14" font-weight="800" fill="#c9690a">+ Start a brew</text></a>
</svg>`;
}

/**
 * The fermenter a brew is in, read off its equipment (Nick, Dec 13 2026: "picture should be the small Speidel"): its
 * kind from the fermenter's name, drawn smaller when it holds under about 4 gal, and filled to what went in. A vessel
 * picked by hand on the brew wins.
 */
export function fermenterOf(eq: { fermenterName?: string; fermenterGal?: number } | null | undefined, picked?: Vessel, intoGal?: number) {
  const name = (eq?.fermenterName || "").toLowerCase(), gal = Number(eq?.fermenterGal) || 0;
  const vessel: Vessel | undefined = picked || (/speidel/.test(name) ? "speidel" : /conical|unitank|uni-tank|ss brewtech|chronical/.test(name) ? "conical" : /zilla|keg|corny/.test(name) ? "fermzilla" : undefined);
  const scale = gal > 0 && gal < 4 ? 0.78 : gal > 0 && gal < 6 ? 0.9 : 1;
  const level = gal > 0 && intoGal ? Math.max(0.2, Math.min(0.92, intoGal / gal)) : undefined;
  return { vessel, scale, level };
}

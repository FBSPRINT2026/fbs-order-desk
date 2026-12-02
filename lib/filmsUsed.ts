/**
 * Films used (Nick, Dec 2 2026: "did I use my film? Did I use the separations in the separations tab?… if we go to
 * reorder… last time we used this film and where it is"). What went on press for a screen print, in three kinds:
 *   our separations (printed from the Separations tab), Jose's own film (made by hand: Separo, Illustrator, the film
 *   folder), or a reprint of an old film (from an earlier job). The customer's own films count as their own kind.
 * Kept in `sep_films` (one row per try; the one `used` is what went on press) by the order's print and its logo
 * (imprint_id, design_id), so a reorder of the same logo finds last time's films. One place for the words and colors.
 */
export type FilmKind = "studio" | "own" | "reprint" | "customer";
export const FILM_KINDS: { k: FilmKind; label: string; short: string; tone: string }[] = [
  { k: "studio", label: "System separations", short: "System seps", tone: "blue" },
  { k: "own", label: "Jose made film", short: "Jose made", tone: "amber" },
  { k: "reprint", label: "Reprint of old film", short: "Reprint", tone: "green" },
  // the customer sent their own separations (Tiger Blue; Nick, Dec 2 2026): a print with Customer separations on it
  // (Imprint.custSeps) reads this way by itself until someone marks it otherwise
  { k: "customer", label: "Customer supplied separations", short: "Customer seps", tone: "violet" },
];
/** a films record's maker as one of the kinds (Separo, Illustrator and "other" are films made by hand) */
export const kindOf = (madeBy: string | null | undefined): FilmKind | null =>
  !madeBy ? null : madeBy === "studio" ? "studio" : madeBy === "reprint" ? "reprint" : madeBy === "customer" ? "customer" : "own";
export const kindLabel = (k: FilmKind | null) => (k === "customer" ? "Customer supplied separations" : k === "own" ? "Jose made film" : k === "reprint" ? "Reprint of old film" : k === "studio" ? "System separations" : "Not marked");
/** a link someone pasted, or a folder path: opens Dropbox for a path */
export const filmHref = (where: string) => {
  const w = (where || "").trim(); if (!w) return ""; if (/^https?:\/\//i.test(w)) return w;
  const parts = w.replace(/^\/+/, "").split("/"), enc = (xs: string[]) => xs.map(encodeURIComponent).join("/");
  // a file opens in its folder with the file showing; a folder just opens
  return /\.[a-z0-9]{2,4}$/i.test(w) ? `https://www.dropbox.com/home/${enc(parts.slice(0, -1))}?preview=${encodeURIComponent(parts[parts.length - 1])}` : `https://www.dropbox.com/home/${enc(parts)}`;
};
/** a film's name to show: the file name, not its whole folder path */
export const filmName = (where: string) => (/^https?:/i.test(where) ? "Dropbox link" : (where || "").split("/").filter(Boolean).pop() || "");

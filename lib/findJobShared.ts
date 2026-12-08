/** Find a job's shapes, safe for the browser (lib/findJob.ts is server-only). */
export type FindEv = { src: string; who?: string; at: string; text: string; href?: string };
export type FindRead = { kind: "here" | "way" | "elsewhere" | "none"; say: string; look: string; when?: string; at: string; err?: string };
export type FindRow = {
  id: string; number: number; name: string; customer: string; po: string; status: string; due: string | null; pcs: number; items: string;
  counted: { day: string; got: number; of: number } | null;
  read: FindRead | null; evidence: FindEv[]; checked: string | null;
  mark: { what: "found" | "missing"; by: string; at: string; note?: string } | null;
};
export const FIND_KIND: Record<FindRead["kind"], { label: string; tone: string }> = {
  here: { label: "Probably here", tone: "here" },
  way: { label: "On the way", tone: "way" },
  elsewhere: { label: "Under another job", tone: "else" },
  none: { label: "No trace", tone: "none" },
};

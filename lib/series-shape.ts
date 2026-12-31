/** Series, subjects and "Start here": what a form sends and gets back. Browser safe. */

/** "series" is read in order, "subject" has the newest first, "start" is the one Start here. */
export type SeriesKind = "series" | "subject" | "start";
export type SeriesForm = { name: string; line: string; kind: SeriesKind; essays: string[] };

export const SERIES_MAX = { name: 80, line: 240, essays: 200 };
export const START_NAME = "Start here";

export function cleanSeries(raw: SeriesForm): SeriesForm {
  const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const kind = raw?.kind === "subject" || raw?.kind === "start" ? raw.kind : "series";
  const essays = Array.isArray(raw?.essays) ? raw.essays.filter((e): e is string => typeof e === "string") : [];
  return {
    name: line(raw?.name, SERIES_MAX.name) || (kind === "start" ? START_NAME : ""),
    line: line(raw?.line, SERIES_MAX.line),
    kind,
    essays: [...new Set(essays)].slice(0, SERIES_MAX.essays),
  };
}

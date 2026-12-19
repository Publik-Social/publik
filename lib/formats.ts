/** Content format definitions — pure constants, safe for client bundles. */

export type Kind = "note" | "photo" | "article" | "video" | "story";

export const KINDS: { kind: Kind; label: string }[] = [
  { kind: "note", label: "Notes" },
  { kind: "photo", label: "Photos" },
  { kind: "article", label: "Articles" },
  { kind: "video", label: "Videos" },
  { kind: "story", label: "Stories" },
];

/** Tab rows: stories are rings above the tabs, never a tab (decision 2026-12-18). */
export const TAB_KINDS = KINDS.filter(({ kind }) => kind !== "story");

import type { CSSProperties } from "react";

/**
 * How a story looks (new-post workshop, 2026-12-20). Stored as JSON in
 * posts.story_style and sent along to other Publik servers. Pure data and
 * pure functions: safe for client bundles.
 *
 * Text stories: a look (Paper; Drop cap and List later) on one of six
 * matte tones. Photo and video stories: one of four fixed layouts, plus
 * where the picture is framed (focal point and zoom). The text is never
 * burned into the media; it's drawn over it, live.
 */

export type StoryTone = "paper" | "night" | "blush" | "sage" | "ochre" | "blue";
export type TextLook = "paper" | "drop" | "list";
export type MediaLook = "caption" | "slip" | "cover" | "frame";
export type StoryLook = TextLook | MediaLook;

export type StoryStyle = {
  v: 1;
  look: StoryLook;
  /** text stories: the ground and ink */
  tone?: StoryTone;
  /** media stories: the point of the picture that stays in view, 0..1 each */
  focal?: { x: number; y: number };
  /** media stories: 1 = the picture just covers the frame */
  zoom?: number;
};

/** Paper and ink: the ground, the text, the kicker accent and the rules. */
export const TONES: Record<StoryTone, { label: string; bg: string; ink: string; accent: string; rule: string; soft: string }> = {
  paper: { label: "Paper", bg: "#FAF8F4", ink: "#0F1D36", accent: "#2B55A3", rule: "#0F1D36", soft: "#5F6677" },
  night: { label: "Night", bg: "#0F1D36", ink: "#F4EFE6", accent: "#9DB7EC", rule: "rgba(244,239,230,.7)", soft: "rgba(244,239,230,.7)" },
  blush: { label: "Blush", bg: "#F3C9C2", ink: "#5A1F1A", accent: "#5A1F1A", rule: "rgba(90,31,26,.55)", soft: "rgba(90,31,26,.75)" },
  sage: { label: "Sage", bg: "#CFD8C3", ink: "#23331B", accent: "#23331B", rule: "rgba(35,51,27,.55)", soft: "rgba(35,51,27,.75)" },
  ochre: { label: "Ochre", bg: "#EFD9A6", ink: "#4A3410", accent: "#4A3410", rule: "rgba(74,52,16,.55)", soft: "rgba(74,52,16,.75)" },
  blue: { label: "Blue", bg: "#2B55A3", ink: "#F4EFE6", accent: "#F4EFE6", rule: "rgba(244,239,230,.6)", soft: "rgba(244,239,230,.75)" },
};
export const TONE_ORDER: StoryTone[] = ["paper", "night", "blush", "sage", "ochre", "blue"];

export const TEXT_LOOKS: { look: TextLook; label: string }[] = [
  { look: "paper", label: "Paper" },
  { look: "drop", label: "Drop cap" },
  { look: "list", label: "List" },
];

/** A List story's text: an optional first line as its title, then the numbered lines. */
export function parseListBody(body: string): { title: string | null; items: string[] } {
  const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
  const numbered = (l: string) => /^\d+[.)]\s+/.test(l);
  const title = lines.length > 0 && !numbered(lines[0]) ? lines[0] : null;
  const items = (title ? lines.slice(1) : lines).map((l) => l.replace(/^\d+[.)]\s+/, ""));
  return { title, items };
}
export const MEDIA_LOOKS: { look: MediaLook; label: string }[] = [
  { look: "caption", label: "Caption" },
  { look: "slip", label: "Slip" },
  { look: "cover", label: "Cover line" },
  { look: "frame", label: "Passe-partout" },
];

const TEXT_SET = new Set<string>(["paper", "drop", "list"]);
const MEDIA_SET = new Set<string>(["caption", "slip", "cover", "frame"]);

export const isTextLook = (look: string): look is TextLook => TEXT_SET.has(look);
export const isMediaLook = (look: string): look is MediaLook => MEDIA_SET.has(look);

const clamp = (n: unknown, lo: number, hi: number, dflt: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;

/** Read a stored or submitted style; anything unknown is dropped, never trusted. */
export function parseStoryStyle(raw: unknown): StoryStyle | null {
  let v: unknown = raw;
  if (typeof raw === "string") {
    try {
      v = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const look = typeof o.look === "string" ? o.look : "";
  if (isTextLook(look)) {
    const tone = typeof o.tone === "string" && o.tone in TONES ? (o.tone as StoryTone) : "paper";
    return { v: 1, look, tone };
  }
  if (isMediaLook(look)) {
    const f = (typeof o.focal === "object" && o.focal ? o.focal : {}) as Record<string, unknown>;
    return { v: 1, look, focal: { x: clamp(f.x, 0, 1, 0.5), y: clamp(f.y, 0, 1, 0.5) }, zoom: clamp(o.zoom, 1, 4, 1) };
  }
  return null;
}

/** The look a new story starts with, guessed from what she wrote. */
export function guessTextLook(body: string): TextLook {
  const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.filter((l) => /^\d+[.)]\s/.test(l)).length >= 2 && TEXT_LOOKS.some((t) => t.look === "list")) return "list";
  if (body.trim().length >= 180 && TEXT_LOOKS.some((t) => t.look === "drop")) return "drop";
  return "paper";
}

/** "Story · Sunday 20 December", in her time zone's words (the browser's or the server's). */
export function storyKicker(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : new Date();
  return `Story · ${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}`;
}

/** object-position and zoom for a story's picture or clip */
export function mediaStyle(style: StoryStyle | null | undefined): CSSProperties {
  const f = style?.focal ?? { x: 0.5, y: 0.5 };
  const z = style?.zoom ?? 1;
  return {
    objectFit: "cover",
    objectPosition: `${f.x * 100}% ${f.y * 100}%`,
    transform: z !== 1 ? `scale(${z})` : undefined,
    transformOrigin: `${f.x * 100}% ${f.y * 100}%`,
  };
}

import type { CSSProperties } from "react";

/**
 * How a story looks (new-post workshop, 2026-12-20). Stored as JSON in
 * posts.story_style and sent along to other Publik servers. Pure data and
 * pure functions: safe for client bundles.
 *
 * Text stories: a fixed layout on one of six matte tones. Photo and video
 * stories: a fixed layout, plus where the picture is framed (focal point and
 * zoom). The text is never burned into
 * the media; it's drawn over it, live. Every look has a small line for a
 * place and a time, shown only if they were filled in.
 */

export type StoryTone = "paper" | "night" | "blush" | "sage" | "ochre" | "blue";
export type TextLook = "paper" | "drop" | "page" | "list" | "step" | "versus";
export type MediaLook = "plain" | "title" | "caption" | "cover" | "slip" | "frame" | "print" | "two";
export type StoryLook = TextLook | MediaLook;

/** Two colours, #rrggbb, far enough apart to read (checked in parseStoryStyle). */
export type StoryGround = { bg: string; ink: string };
/**
 * One line of the pen: its colour and its points, x then y, in thousandths
 * of the story's width (so y runs to 1778 on a 9:16 page).
 */
export type PenLine = { c: PenColour; p: number[] };
export type PenColour = "white" | "ink" | "blue" | "red";
export const PEN_COLOURS: Record<PenColour, { label: string; hex: string }> = {
  white: { label: "White", hex: "#FAF8F4" },
  ink: { label: "Ink", hex: "#0F1D36" },
  blue: { label: "Blue", hex: "#2B55A3" },
  red: { label: "Red", hex: "#B3402E" },
};
/** all lines together; the drawing travels inside the story, so it stays small */
export const PEN_MAX_POINTS = 1200;
export const PAGE_HEIGHT = 1778;

/** A line's points as a smooth path: curves through the middles between them. */
export function penPath(p: number[]): string {
  let d = `M${p[0]} ${p[1]}`;
  if (p.length < 6) return `${d}L${p.at(-2)} ${p.at(-1)}`;
  for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  return `${d}L${p.at(-2)} ${p.at(-1)}`;
}

function parsePen(raw: unknown): { pen?: PenLine[] } {
  if (!Array.isArray(raw)) return {};
  const pen: PenLine[] = [];
  let left = PEN_MAX_POINTS;
  for (const line of raw) {
    const c = line?.c;
    if (left <= 0) break;
    if (typeof c !== "string" || !Object.hasOwn(PEN_COLOURS, c) || !Array.isArray(line.p)) continue;
    const p: number[] = line.p.slice(0, left * 2);
    if (p.length < 2 || p.length % 2 || !p.every((n) => typeof n === "number" && Number.isFinite(n))) continue;
    pen.push({ c: c as PenColour, p: p.map((n, i) => Math.round(Math.min(i % 2 ? PAGE_HEIGHT : 1000, Math.max(0, n)))) });
    left -= p.length / 2;
  }
  return pen.length > 0 ? { pen } : {};
}

export type StoryFont = "instrument" | "fraunces" | "dm" | "grotesk" | "caveat";

export type StoryAt = "top" | "middle" | "bottom";
export const STORY_AT: StoryAt[] = ["top", "middle", "bottom"];
/** title: no title; first: nothing on the first side; title2: no title on the second side */
export type StorySkip = "title" | "first" | "title2";

export type StoryStyle = {
  v: 1;
  look: StoryLook;
  /** looks that sit on a ground of their own (hasTone): the ground and ink */
  tone?: StoryTone;
  /** a ground of the writer's own instead of a tone, e.g. from the photo */
  ground?: StoryGround;
  /** absent = Newsreader */
  font?: StoryFont;
  /** lines drawn by hand over the story */
  pen?: PenLine[];
  /** media stories: the point of the picture that stays in view, 0..1 each */
  focal?: { x: number; y: number };
  /** media stories: 1 = the picture just covers the frame */
  zoom?: number;
  /** Two photos: the same for the second one */
  focal2?: { x: number; y: number };
  zoom2?: number;
  /** Title on photo: where the words sit */
  at?: StoryAt;
  /** Step: "1 of 4"; its number is drawn large */
  step?: string;
  /** texts left empty that the body alone wouldn't tell (see finishWords) */
  skip?: StorySkip[];
  /** the small line at the foot, in the writer's own words; absent = not shown */
  place?: string;
  time?: string;
};

export const PLACE_MAX = 60;
export const TIME_MAX = 24;

/** The faint text that says what goes where, until something is written there. */
export function storyPrompts(look: StoryLook): { title: string; text: string; title2: string; text2: string; place: string; time: string; step: string } {
  const title: Partial<Record<StoryLook, string>> = {
    paper: "Write something",
    drop: "Write a paragraph",
    page: "Headline",
    list: "What\u2019s the list?",
    step: "What to do",
    versus: "This",
  };
  const text: Partial<Record<StoryLook, string>> = { page: "One line about it", step: "How to do it", title: "A line under it" };
  return {
    title: title[look] ?? "Your words",
    text: text[look] ?? "One thing per line",
    title2: "Or that",
    text2: "One thing per line",
    place: "A place",
    time: "Time",
    step: "1 of 4",
  };
}

/** Paper and ink: the ground, the text, the kicker accent and the rules. */
export const TONES: Record<StoryTone, { label: string; bg: string; ink: string; accent: string; rule: string; soft: string }> = {
  paper: { label: "Paper", bg: "#FAF8F4", ink: "#0F1D36", accent: "#2B55A3", rule: "#0F1D36", soft: "#5F6677" },
  night: { label: "Night", bg: "#0F1D36", ink: "#F4EFE6", accent: "#9DB7EC", rule: "rgba(244,239,230,.7)", soft: "rgba(244,239,230,.7)" },
  blush: { label: "Blush", bg: "#F3C9C2", ink: "#5A1F1A", accent: "#5A1F1A", rule: "rgba(90,31,26,.55)", soft: "rgba(90,31,26,.75)" },
  sage: { label: "Sage", bg: "#CFD8C3", ink: "#23331B", accent: "#23331B", rule: "rgba(35,51,27,.55)", soft: "rgba(35,51,27,.75)" },
  ochre: { label: "Ochre", bg: "#EFD9A6", ink: "#4A3410", accent: "#4A3410", rule: "rgba(74,52,16,.55)", soft: "rgba(74,52,16,.75)" },
  blue: { label: "Blue", bg: "#2B55A3", ink: "#F4EFE6", accent: "#F4EFE6", rule: "rgba(244,239,230,.6)", soft: "rgba(244,239,230,.75)" },
};
type Palette = (typeof TONES)[StoryTone];

/** The colours a story is drawn in: its own ground if it has one, else its tone. */
export function storyColours(style: Pick<StoryStyle, "tone" | "ground">): Omit<Palette, "label"> {
  if (!style.ground) return TONES[style.tone ?? "paper"];
  const { bg, ink } = style.ground;
  return { bg, ink, accent: ink, rule: `color-mix(in srgb, ${ink} 55%, transparent)`, soft: `color-mix(in srgb, ${ink} 75%, transparent)` };
}

/** WCAG contrast between two #rrggbb colours, 1 to 21 */
export function contrast(a: string, b: string): number {
  const light = (hex: string) =>
    [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** The fonts a story can be written in (self-hosted, see app/globals.css). */
export const STORY_FONTS: { font: StoryFont | null; label: string; family: string }[] = [
  { font: null, label: "Newsreader", family: '"Newsreader", Georgia, serif' },
  { font: "instrument", label: "Instrument Serif", family: '"Instrument Serif", Georgia, serif' },
  { font: "fraunces", label: "Fraunces", family: '"Fraunces", Georgia, serif' },
  { font: "dm", label: "DM Sans", family: '"DM Sans", ui-sans-serif, sans-serif' },
  { font: "grotesk", label: "Space Grotesk", family: '"Space Grotesk", ui-sans-serif, sans-serif' },
  { font: "caveat", label: "Caveat", family: '"Caveat", cursive' },
];

export const TONE_ORDER: StoryTone[] = ["paper", "night", "blush", "sage", "ochre", "blue"];

export const TEXT_LOOKS: { look: TextLook; label: string }[] = [
  { look: "paper", label: "Paper" },
  { look: "drop", label: "Drop cap" },
  { look: "page", label: "Title page" },
  { look: "list", label: "List" },
  { look: "step", label: "Step" },
  { look: "versus", label: "Side by side" },
];

/** A List story's text: an optional first line as its title, then the numbered lines. */
export function parseListBody(body: string): { title: string | null; items: string[] } {
  const lines = body.split("\n").map((l) => l.trim()).filter(Boolean);
  const numbered = (l: string) => /^\d+[.)]\s+/.test(l);
  const title = lines.length > 0 && !body.startsWith("\n") && !numbered(lines[0]) ? lines[0] : null;
  const items = (title ? lines.slice(1) : lines).map((l) => l.replace(/^\d+[.)]\s+/, ""));
  return { title, items };
}

/**
 * The words of a look with more than one text. They are all kept in the
 * story's body, so an app that doesn't know the look still shows every word:
 * the title is the first line, and Side by side's second half follows after
 * an empty line.
 */
export type StoryWords = { title: string; text: string; title2: string; text2: string };

/** Looks whose first line is a title of its own. */
const TITLED = new Set<StoryLook>(["page", "step", "versus", "title"]);

/** One string as the editor keeps it: the first line, and the rest exactly as typed. */
export function splitWords(body: string): { title: string; text: string } {
  const cut = body.indexOf("\n");
  return cut < 0 ? { title: body, text: "" } : { title: body.slice(0, cut), text: body.slice(cut + 1) };
}
export const joinWords = (title: string, text: string) => (text ? `${title}\n${text}` : title);

const lines = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean).join("\n");

/** What is stored for what was written; `skip` says which texts were left empty. */
export function finishWords(look: StoryLook, body: string, second: string): { body: string; skip?: StorySkip[] } {
  const a = splitWords(body);
  if (look === "list") {
    if (a.title.trim()) return { body };
    // a list without a title is numbered, so its first line isn't read as one
    return { body: parseListBody(`\n${a.text}`).items.map((l, i) => `${i + 1}. ${l}`).join("\n") };
  }
  if (!TITLED.has(look)) return { body };
  const skip: StorySkip[] = [];
  if (!a.title.trim() && a.text.trim()) skip.push("title");
  if (look !== "versus") return { body: body.trim(), ...(skip.length ? { skip } : {}) };
  // an empty line parts the two sides, so neither keeps one of its own
  const b = splitWords(second);
  const sides = [lines(body), lines(second)];
  if (!sides[0] && sides[1]) skip.push("first");
  if (!b.title.trim() && b.text.trim()) skip.push("title2");
  return { body: sides.filter(Boolean).join("\n\n"), ...(skip.length ? { skip } : {}) };
}

/** The stored body back into its texts. */
export function readWords(style: StoryStyle, raw: string): StoryWords {
  const body = raw.replace(/\r\n?/g, "\n");
  const none = { title2: "", text2: "" };
  if (!TITLED.has(style.look)) return { title: body, text: "", ...none };
  const has = (s: StorySkip) => style.skip?.includes(s) ?? false;
  const part = (t: string, untitled: boolean) => (untitled ? { title: "", text: t } : splitWords(t));
  if (style.look !== "versus") return { ...part(body, has("title")), ...none };
  const cut = has("first") ? 0 : body.search(/\n[ \t]*\n/);
  const first = has("first") ? "" : cut < 0 ? body : body.slice(0, cut);
  const second = part(cut < 0 ? "" : body.slice(cut).trimStart(), has("title2"));
  return { ...part(first, has("title")), title2: second.title, text2: second.text };
}

export const MEDIA_LOOKS: { look: MediaLook; label: string }[] = [
  { look: "plain", label: "Photo" },
  { look: "title", label: "Title on photo" },
  { look: "caption", label: "Caption" },
  { look: "cover", label: "Cover line" },
  { look: "slip", label: "Slip" },
  { look: "frame", label: "Passe-partout" },
  { look: "print", label: "Print" },
  { look: "two", label: "Two photos" },
];

const TEXT_SET = new Set<string>(TEXT_LOOKS.map((l) => l.look));
const MEDIA_SET = new Set<string>(MEDIA_LOOKS.map((l) => l.look));

export const isTextLook = (look: string): look is TextLook => TEXT_SET.has(look);
export const isMediaLook = (look: string): look is MediaLook => MEDIA_SET.has(look);
/** Looks on a ground of their own, in one of the six colours; in the others the picture is the ground. */
export const hasTone = (look: StoryLook) => isTextLook(look) || look === "frame" || look === "print" || look === "two";

const clamp = (n: unknown, lo: number, hi: number, dflt: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;

/** one line of plain text, or nothing at all */
function smallText(key: "place" | "time" | "step", raw: unknown, max: number): { place?: string; time?: string; step?: string } {
  if (typeof raw !== "string") return {};
  const text = [...raw.replace(/[\s\p{Cc}]+/gu, " ").trim()].slice(0, max).join("").trim();
  return text ? { [key]: text } : {};
}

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
  const small = { ...smallText("place", o.place, PLACE_MAX), ...smallText("time", o.time, TIME_MAX), ...parsePen(o.pen) };
  const tone = typeof o.tone === "string" && Object.hasOwn(TONES, o.tone) ? (o.tone as StoryTone) : "paper";
  const hex = (c: unknown): c is string => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
  const g = (typeof o.ground === "object" && o.ground ? o.ground : {}) as Record<string, unknown>;
  const ground = hasTone(look as StoryLook) && hex(g.bg) && hex(g.ink) && contrast(g.bg, g.ink) >= 4.5 ? { ground: { bg: g.bg, ink: g.ink } } : {};
  const chosen = STORY_FONTS.find((f) => f.font && f.font === o.font)?.font;
  const font = chosen ? { font: chosen } : {};
  const skip = (["title", "first", "title2"] as const).filter((k) => Array.isArray(o.skip) && o.skip.includes(k));
  const skipped = skip.length > 0 ? { skip } : {};
  if (isTextLook(look)) return { v: 1, look, tone, ...ground, ...font, ...small, ...(look === "step" ? smallText("step", o.step, TIME_MAX) : {}), ...skipped };
  if (isMediaLook(look)) {
    const point = (raw: unknown) => {
      const f = (typeof raw === "object" && raw ? raw : {}) as Record<string, unknown>;
      return { x: clamp(f.x, 0, 1, 0.5), y: clamp(f.y, 0, 1, 0.5) };
    };
    return {
      v: 1,
      look,
      ...(hasTone(look) ? { tone } : {}),
      ...ground,
      ...font,
      ...small,
      ...skipped,
      ...(look === "title" ? { at: STORY_AT.find((a) => a === o.at) ?? "middle" } : {}),
      focal: point(o.focal),
      zoom: clamp(o.zoom, 1, 4, 1),
      ...(look === "two" ? { focal2: point(o.focal2), zoom2: clamp(o.zoom2, 1, 4, 1) } : {}),
    };
  }
  return null;
}

/** Two photos: the second picture's framing, for mediaStyle() */
export const secondFrame = (style: StoryStyle | null | undefined) => ({ focal: style?.focal2, zoom: style?.zoom2 });

/** object-position and zoom for a story's picture or clip */
export function mediaStyle(style: Pick<StoryStyle, "focal" | "zoom"> | null | undefined): CSSProperties {
  const f = style?.focal ?? { x: 0.5, y: 0.5 };
  const z = style?.zoom ?? 1;
  return {
    objectFit: "cover",
    objectPosition: `${f.x * 100}% ${f.y * 100}%`,
    transform: z !== 1 ? `scale(${z})` : undefined,
    transformOrigin: `${f.x * 100}% ${f.y * 100}%`,
  };
}

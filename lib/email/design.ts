/**
 * How her essay emails look: one of three designs, or her own HTML around
 * every essay (lib/email/own-html). Plain values and no server code, so the
 * Design page can use them too; reading and saving is in lib/email/saved-design.
 */
export const LOOKS = {
  journal: { name: "Journal", line: "Your name on top, the essay on a framed page." },
  letter: { name: "Letter", line: "Plain and personal. Words first, picture last." },
  cover: { name: "Cover", line: "The title and picture together in a block of colour." },
  own: { name: "Your own HTML", line: "A template you or a designer made, around every essay." },
} as const;
export type Look = keyof typeof LOOKS;

/** light, and what it becomes in a dark inbox */
export const TINTS = {
  paper: { name: "Paper", light: "#F3EEE4", dark: "#34302A" },
  sky: { name: "Sky", light: "#E2EAF6", dark: "#35373B" },
  sage: { name: "Sage", light: "#E3EBDD", dark: "#2E342B" },
  rose: { name: "Rose", light: "#F6E3DD", dark: "#3B2E2B" },
  white: { name: "White", light: "#FFFFFF", dark: "#1A1917" },
} as const;
export type Tint = keyof typeof TINTS;

export const LETTERINGS = { serif: "Newsreader", sans: "Geist" } as const;
export type Lettering = keyof typeof LETTERINGS;

export type EmailDesign = {
  look: Look;
  tint: Tint;
  lettering: Lettering;
  /** her words after every essay; empty = none */
  signOff: string;
  /** Publik's mark at the very bottom of every email; off only counts with Creator (lib/email/credit) */
  credit: boolean;
};

export const SIGN_OFF_MAX = 400;
export const FIRST_DESIGN: EmailDesign = { look: "journal", tint: "paper", lettering: "serif", signOff: "Thank you for reading.", credit: true };

const pick = <T extends string>(from: Record<T, unknown>, value: unknown, otherwise: T): T =>
  typeof value === "string" && Object.hasOwn(from, value) ? (value as T) : otherwise;

/** Whatever was stored or sent, as a design that works. */
export function cleanDesign(raw: unknown): EmailDesign {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    look: pick(LOOKS, d.look, FIRST_DESIGN.look),
    tint: pick(TINTS, d.tint, FIRST_DESIGN.tint),
    lettering: pick(LETTERINGS, d.lettering, FIRST_DESIGN.lettering),
    signOff: typeof d.signOff === "string" ? d.signOff.trim().slice(0, SIGN_OFF_MAX) : FIRST_DESIGN.signOff,
    credit: d.credit !== false,
  };
}

/** What goes where in her own HTML. */
export const MARKERS = ["essay", "picks", "title", "subtitle", "cover", "name", "date", "web_link", "unsubscribe_link"] as const;
export type Marker = (typeof MARKERS)[number];
export const OWN_HTML_MAX = 200_000;

/** ok: fine. fixed: Publik takes care of it. bad: she has to. */
export type Finding = { kind: "ok" | "fixed" | "bad"; text: string };

export const STARTER_HTML = `<style>
  body { margin: 0; background: #E3EBDD; font-family: Georgia, serif; color: #2B2B2B; }
  .page { max-width: 560px; margin: 24px auto; padding: 32px; background: #FFFFFF; border-radius: 20px; }
  h1 { font-size: 34px; line-height: 1.15; font-weight: normal; }
  p { font-size: 18px; line-height: 1.6; }
  img { border-radius: 14px; }
</style>
<div class="page">
  <p>A letter from {{name}}, {{date}}</p>
  <h1>{{title}}</h1>
  {{cover}}
  {{essay}}
  <p>Thank you for reading.<br>{{name}}</p>
  {{picks}}
  <p><a href="{{web_link}}">Read on the web</a> &middot; <a href="{{unsubscribe_link}}">Unsubscribe</a></p>
</div>
`;

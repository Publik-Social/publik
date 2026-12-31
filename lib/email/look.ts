/** What every part of an essay email is made with (lib/email/essay, lib/email/picks). */
import type { EmailDesign } from "@/lib/email/design";
import { SANS, SERIF } from "@/lib/email/letter";

export const LIGHT = { page: "#FFFFFF", card: "#FFFFFF", ink: "#0F1D36", text: "#2E3A52", muted: "#5F6677", soft: "#F2EFE9", line: "#E3DED4", button: "#0F1D36", onButton: "#FFFFFF" };
/** the text's width on a computer: the 612 px column less the card's padding */
export const WIDTH = 532;

export const PICTURE = "display:block;width:100%;max-width:100%;height:auto;border:0;";
export const table = (inside: string, style = "", rest = "") =>
  `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"${rest}${style && ` style="${style}"`}>${inside}</table>`;

export function kit({ lettering }: EmailDesign) {
  const reading = lettering === "serif" ? SERIF : SANS;
  const size = lettering === "serif" ? 19 : 17;
  const display = lettering === "serif" ? `font-family:${SERIF};font-weight:400;letter-spacing:-0.022em;` : `font-family:${SANS};font-weight:600;letter-spacing:-0.028em;`;
  const text = `font-family:${reading};font-size:${size}px;line-height:1.55;color:${LIGHT.text};`;
  return { reading, size, display, text };
}
export type Kit = ReturnType<typeof kit>;

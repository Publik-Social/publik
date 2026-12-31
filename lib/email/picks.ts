/** An essay's picks in its email (lib/email/essay): each as large as she chose, in the design's own letters. */
import { siteOrigin } from "@/lib/email/config";
import { esc, SANS } from "@/lib/email/letter";
import { LIGHT, PICTURE, table, WIDTH, type Kit } from "@/lib/email/look";
import { isList, sizes, type Size } from "@/lib/pick-size";
import { pickView, type Lead, type Pick } from "@/lib/pick-view";

const SMALL = 136;
const br = (text: string) => esc(text).replace(/\n/g, "<br>");
const gap = (px: number) => `<div style="height:${px}px;line-height:${px}px;font-size:0;">&nbsp;</div>`;
const ruled = (inside: string, space: number) => `<div class="n" style="margin:${space}px 0 0;padding:${space}px 0 0;border-top:1px solid ${LIGHT.line};">${inside}</div>`;

export function picksInEmail(items: Pick[], type: Kit): string {
  const origin = siteOrigin();
  const list = isList(items);
  const shown = sizes(items);
  const small = `font-family:${SANS};font-size:14px;line-height:1.55;color:${LIGHT.muted};`;

  const link = (item: Pick, size: Size): string => {
    const to = esc(item.url!);
    const picture = (square: boolean) => `${origin}/api/letter/${item.id}${square ? "?square" : ""}`;
    const { lead, under, credit, by, reader, over, marked } = pickView(item);
    const text = (words: string, px: number) => `<div class="t" style="${type.text}font-size:${px}px;line-height:1.5;word-break:break-word;">${br(words)}</div>`;
    const why = item.why && text(item.why, type.size - 1);
    const px = { quote: list ? 24 : 32, big: list ? 23 : 31, title: size === "large" ? 32 : list ? 21 : 26, text: type.size };
    const said = (l: Lead) =>
      l.as === "text"
        ? `<a href="${to}" style="text-decoration:none;color:${LIGHT.text};">${text(l.text, px.text)}</a>`
        : `<a class="i" href="${to}" style="${type.display}${l.as === "quote" ? "font-style:italic;" : ""}font-size:${px[l.as]}px;line-height:${l.as === "title" ? 1.25 : 1.28};color:${LIGHT.ink};text-decoration:${list && l.as === "title" && size !== "large" ? "underline" : "none"};text-decoration-thickness:1px;text-underline-offset:3px;word-break:break-word;">${br(l.text)}</a>`;
    const space = (html: string) => `<div style="margin:5px 0 0;">${html}</div>`;
    const words = [lead && said(lead), under && !(why && !by) && space(text(under.length > 220 ? `${under.slice(0, 220).trimEnd()}…` : under, type.size - 1)), !by && why && space(why), credit && `<div class="m" style="margin:${lead ? 6 : 0}px 0 0;${small}">${by ? `<a href="${to}" style="color:inherit;">${esc(credit)}</a>` : esc(credit)}</div>`]
      .filter(Boolean)
      .join("");
    const large = `<a href="${to}"><img src="${picture(false)}" width="${WIDTH}" alt="" style="${PICTURE}border-radius:16px;"></a>`;
    const beside = size === "small"
      ? table(
          `<tr><td valign="top">${words}</td><td width="${SMALL}" valign="top" style="padding:4px 0 0 18px;"><a href="${to}"><img src="${picture(true)}" width="${SMALL}" height="${SMALL}" alt="" style="display:block;border:0;width:${SMALL}px;height:${SMALL}px;border-radius:12px;"></a></td></tr>`,
        )
      : words;
    if (!by) return size === "large" ? large + gap(14) + words : beside;
    const label = over && `<div class="m" style="margin:0 0 ${reader === "meet" ? 3 : 11}px;${small}">${esc(over)}</div>`;
    if (reader === "comment")
      return (
        (label ?? "") +
        (marked && `<div style="margin:0 0 10px;"><span class="q" style="${type.text}font-size:${type.size - 2}px;background:#E1E9F7;">${esc(marked)}</span></div>`) +
        (lead && said(lead)) +
        `<div class="i" style="margin:14px 0 0;font-family:${SANS};font-size:15px;font-weight:600;line-height:1.35;color:${LIGHT.ink};">${esc(by!.name)}</div>` +
        (why ? gap(18) + why : "")
      );
    if (reader === "meet") {
      const about =
        label +
        `<a class="i" href="${to}" style="${type.display}font-size:32px;line-height:1.12;color:${LIGHT.ink};text-decoration:none;">${esc(by!.name)}</a>` +
        (by!.from && `<div class="m" style="margin:4px 0 0;${small}">${esc(by!.from)}</div>`) +
        (why ? gap(8) + why : "") +
        `<div class="m" style="margin:7px 0 0;${small}"><a href="${to}" style="color:inherit;">${esc(credit)}</a></div>`;
      return by!.face
        ? table(`<tr><td width="${SMALL}" valign="middle" style="padding:0 22px 0 0;"><img src="${origin}/api/letter/${item.id}?face" width="${SMALL}" height="158" alt="" style="display:block;border:0;width:${SMALL}px;height:158px;border-radius:${SMALL / 2}px ${SMALL / 2}px 6px 6px;"></td><td valign="middle">${about}</td></tr>`)
        : about;
    }
    // her words first, then theirs under their own name and face: nobody has to wonder who is talking
    const face = by.face ? `<td width="36" valign="middle" style="padding:0 12px 0 0;"><img src="${origin}/api/letter/${item.id}?face" width="36" height="42" alt="" style="display:block;border:0;width:36px;height:42px;border-radius:18px 18px 5px 5px;"></td>` : "";
    const person = table(
      `<tr>${face}<td valign="middle"><a class="i" href="${to}" style="font-family:${SANS};font-size:15px;font-weight:600;line-height:1.35;color:${LIGHT.ink};text-decoration:none;">${esc(by.name)}</a>${by.from && `<div class="m" style="${small}font-size:13px;line-height:1.4;">${esc(by.from)}</div>`}</td></tr>`,
    );
    return (why ? why + gap(14) : "") + person + gap(12) + beside + (size === "large" ? gap(14) + large : "");
  };

  return items
    .map((item, n) => {
      const before = items[n - 1];
      if (item.kind === "heading") {
        const heading = `<div class="i" style="${type.display}font-size:24px;line-height:1.2;color:${LIGHT.ink};">${esc(item.title)}</div>`;
        return before ? ruled(heading, 28) : heading;
      }
      const inside = link(item, shown[n]);
      if (!before) return inside;
      if (before.kind === "heading") return gap(16) + inside;
      return list ? gap(22) + inside : ruled(inside, 26);
    })
    .join("\n");
}

/** After an essay and its sign-off: a line across, the heading, the picks. */
export const picksAfter = (heading: string, items: Pick[], type: Kit): string =>
  ruled((heading ? `<h2 class="i" style="margin:0 0 20px;${type.display}font-size:30px;line-height:1.2;color:${LIGHT.ink};">${esc(heading)}</h2>` : "") + picksInEmail(items, type), 36);

export const picksInText = (heading: string, items: Pick[]): string =>
  [heading.toUpperCase(), ...items.map((i) => (i.kind === "heading" ? i.title : inText(i)))].filter(Boolean).join("\n\n");

function inText(item: Pick): string {
  const { lead, by, credit, over, marked, reader } = pickView(item);
  if (reader === "comment") return [over, marked && `“${marked}”`, `${by!.name}:`, lead?.text, item.why, item.url].filter(Boolean).join("\n");
  return (by ? [over, item.why, marked && `“${marked}”`, `${by.name}${by.from && `, ${by.from}`}:`, lead?.text, item.url] : [lead?.text, item.why, item.post && credit, item.url]).filter(Boolean).join("\n");
}

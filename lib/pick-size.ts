/**
 * How large each thing in a letter is shown, and how the letter is laid out.
 * It follows how many things there are, until she chooses. Safe for the
 * browser: the page where she arranges them shows the same.
 */
export type Size = "large" | "small" | "words";
export type Sized = { kind: "link" | "heading"; size: Size | null; picture_width: number | null; quote?: string; post?: { what: string } | null };

/** from this many things on, a letter is a list: closer together, lines only between the headings */
const MANY = 9;
const FEW = 3;
/** narrower than this, a picture would be blurry across the whole letter */
const WIDE_ENOUGH = 600;

export const isList = (items: Sized[]): boolean => items.filter((i) => i.kind === "link").length >= MANY;

/** Each thing's size: hers, or the one Publik suggests. */
export function sizes(items: Sized[]): Size[] {
  const many = items.filter((i) => i.kind === "link").length;
  let led = false;
  return items.map((item) => {
    if (item.kind === "heading" || !item.picture_width) return "words";
    if (item.size) return item.size;
    // a line worth quoting stands on its own
    if (item.quote) return "words";
    const wide = item.picture_width >= WIDE_ENOUGH;
    // a few are all large, and a photo somebody took is the thing itself; of the rest, the first one leads
    if (wide && (many <= FEW || !led || (many < MANY && item.post?.what === "photo"))) {
      led = true;
      return "large";
    }
    return many >= MANY ? "words" : "small";
  });
}

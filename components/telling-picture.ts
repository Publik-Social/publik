/**
 * Draws the "I've moved" picture for a story, 1080 by 1920, on a canvas: what
 * she sees in the preview is the file she saves. The top and bottom stay empty
 * because Instagram puts its own buttons there.
 */
import { codeShape } from "@/components/code-shape";

export type Look = "paper" | "warm" | "photo";
export type Picture = { look: Look; site: string; code: boolean[][]; avatar: string | null; photo: string | null; headline: string; line: string };

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const SAYS = [
  { label: "Come and find me", headline: "Come and find me.", line: "My photos and writing are on my own Publik now." },
  { label: "I’ve moved", headline: "I’ve moved.", line: "My photos and writing now live on my own Publik. Come along?" },
];

const PAPER = "#FAF8F4";
const WARM = "#F7E7DC";
const INK = "#0F1D36";
const BLUE = "#2B55A3";
const INK_2 = "#2E3A52";
const serif = (px: number) => `400 ${px}px Newsreader, Georgia, serif`;
const sans = (px: number) => `430 ${px}px Geist, system-ui, sans-serif`;

type Ctx = CanvasRenderingContext2D;

const loaded = new Map<string, Promise<HTMLImageElement | null>>();

function load(src: string): Promise<HTMLImageElement | null> {
  let image = loaded.get(src);
  if (!image) {
    image = new Promise((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => {
        loaded.delete(src);
        resolve(null);
      };
      el.src = src;
    });
    loaded.set(src, image);
  }
  return image;
}

/** Fill a box with a picture, cropped, `top` of the way down (0 to 1). */
function cover(ctx: Ctx, image: HTMLImageElement, x: number, y: number, w: number, h: number, top: number) {
  const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) * top, sw, sh, x, y, w, h);
}

function wrap(ctx: Ctx, words: string[], width: number): string[] {
  const lines: string[] = [];
  for (const word of words) {
    const last = lines.at(-1);
    if (last != null && ctx.measureText(`${last} ${word}`).width <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Lines of about the same length, so no word is left alone at the end. */
function balanced(ctx: Ctx, text: string, width: number): string[] {
  const words = text.split(" ");
  const lines = wrap(ctx, words, width);
  for (let w = width; w > width / 2; w -= 10) {
    const tighter = wrap(ctx, words, w);
    if (tighter.length > lines.length || tighter.some((l) => ctx.measureText(l).width > w)) break;
    lines.splice(0, lines.length, ...tighter);
  }
  return lines;
}

/** The address, smaller when it is long, and on more lines (broken after a dot or hyphen) when it is very long. */
function address(ctx: Ctx, site: string, width: number, size: number): { size: number; lines: string[] } {
  const smallest = Math.round(size * 0.66);
  for (let px = size; px >= smallest; px -= 2) {
    ctx.font = serif(px);
    if (ctx.measureText(site).width <= width) return { size: px, lines: [site] };
  }
  const lines: string[] = [];
  for (const part of site.split(/(?<=[.-])/)) {
    const last = lines.at(-1);
    if (last != null && ctx.measureText(last + part).width <= width) lines[lines.length - 1] = last + part;
    else lines.push(part);
  }
  return { size: smallest, lines };
}

function drawCode(ctx: Ctx, code: boolean[][], x: number, y: number, size: number) {
  // whole pixels per square, so the edges stay sharp for a camera
  const unit = Math.floor(size / code.length);
  const off = Math.floor((size - unit * code.length) / 2);
  const { ink, dots } = codeShape(code);
  ctx.save();
  ctx.translate(x + off, y + off);
  ctx.scale(unit, unit);
  ctx.fillStyle = INK;
  ctx.fill(new Path2D(ink), "evenodd");
  ctx.fillStyle = BLUE;
  ctx.fill(new Path2D(dots));
  ctx.restore();
}

function write(ctx: Ctx, lines: string[], x: number, top: number, lineHeight: number): number {
  lines.forEach((line, i) => ctx.fillText(line, x, top + lineHeight * (i + 0.5)));
  return top + lineHeight * lines.length;
}

/** The code, with the address and how to use it beside it. */
function drawRow(ctx: Ctx, p: Picture, x: number, y: number, width: number, code: number, size: number) {
  const left = x + code + 46;
  const { size: px, lines } = address(ctx, p.site, width - code - 46, size);
  ctx.font = sans(39);
  const help = balanced(ctx, "Scan it, or type it in your browser", width - code - 46);
  const tall = lines.length * px * 1.1 + 14 + help.length * 52;
  ctx.fillStyle = INK;
  ctx.font = serif(px);
  const end = write(ctx, lines, left, y + (code - tall) / 2, px * 1.1);
  ctx.fillStyle = INK_2;
  ctx.font = sans(39);
  write(ctx, help, left, end + 14, 52);
}

/** False when a picture it needs couldn't be loaded; the rest is drawn all the same. */
export async function drawPicture(canvas: HTMLCanvasElement, p: Picture, current: () => boolean): Promise<boolean> {
  const onPhoto = p.look === "photo";
  const src = onPhoto ? p.photo : p.avatar;
  const [image] = await Promise.all([
    src ? load(src) : null,
    // a canvas doesn't wait for fonts the way a page does
    document.fonts.load(serif(100), p.headline + p.site),
    document.fonts.load(sans(39), "Scan it"),
  ]);
  const ctx = canvas.getContext("2d");
  if (!ctx || !current()) return true;
  ctx.textBaseline = "middle";
  ctx.fillStyle = p.look === "warm" ? WARM : PAPER;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  if (onPhoto) {
    if (image) cover(ctx, image, 0, 0, WIDTH, HEIGHT, 0.5);
    const x = 130;
    const width = WIDTH - 2 * x;
    ctx.font = serif(53);
    const line = balanced(ctx, p.line, width);
    const code = 230;
    const tall = 65 + 119 + 32 + line.length * 70 + 54 + code + 65;
    const top = HEIGHT - 307 - tall;
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.roundRect(65, top, WIDTH - 130, tall, 76);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = serif(p.headline.length > 12 ? 100 : 124);
    write(ctx, [p.headline], x - 4, top + 65, 119);
    ctx.fillStyle = INK_2;
    ctx.font = serif(53);
    const end = write(ctx, line, x, top + 65 + 119 + 32, 70);
    drawCode(ctx, p.code, x, end + 54, code);
    drawRow(ctx, p, x, end + 54, width, code, 65);
  } else {
    const x = 97;
    const width = WIDTH - 2 * x;
    let y = 288;
    if (image) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, 292, 339, [146, 146, 22, 22]);
      ctx.clip();
      cover(ctx, image, x, y, 292, 339, 0.2);
      ctx.restore();
      y += 339 + 65;
    }
    ctx.fillStyle = INK;
    ctx.font = serif(158);
    y = write(ctx, balanced(ctx, p.headline, width), x - 6, y, 152) + 43;
    ctx.fillStyle = INK_2;
    ctx.font = serif(58);
    write(ctx, balanced(ctx, p.line, width), x, y, 77);
    const code = 282;
    const top = HEIGHT - 326 - code;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(x, top, code, code, 43);
    ctx.fill();
    drawCode(ctx, p.code, x + 28, top + 28, code - 56);
    drawRow(ctx, p, x, top, width, code, 72);
  }
  return !src || image != null;
}

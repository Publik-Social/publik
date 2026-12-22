/** Podcast covers, made in the browser: square, 1400 to 3000 pixels, JPEG, as podcast apps ask. */

const MIN = 1400;
const MAX = 2400;

function canvasOf(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can’t make a cover.");
  return [canvas, ctx];
}

async function jpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
  if (!blob) throw new Error("This browser can’t make a cover.");
  return blob;
}

/** Her own artwork, cut to its middle square. */
export async function squareCover(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("This browser can’t read that picture. Try a JPEG or PNG.");
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const size = Math.min(MAX, Math.max(MIN, side));
  const [canvas, ctx] = canvasOf(size);
  // see-through pictures get paper behind them: covers can't be transparent
  ctx.fillStyle = "#FAF8F4";
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  return jpeg(canvas);
}

/** paper tones; which one a show gets follows from its name */
const PAPERS = ["#F1E4D0", "#DDE5D8", "#EED9CE", "#DAE2EC", "#EFE6C8", "#E6DCE6"];

/** A cover set from the show's name, for a show without artwork. */
export async function coverFromName(name: string, author: string): Promise<Blob> {
  const size = MAX;
  const [canvas, ctx] = canvasOf(size);
  const pad = size * 0.08;
  const width = size - 2 * pad;
  const font = (px: number) => `400 ${px}px Newsreader, Georgia, serif`;
  await Promise.all([document.fonts.load(font(100), name), document.fonts.load("500 60px Geist", author)]).catch(() => {});
  const hash = [...name].reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7);
  ctx.fillStyle = PAPERS[hash % PAPERS.length];
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#0F1D36";
  ctx.textBaseline = "alphabetic";

  // the largest size at which every word fits the width and the lines fit the height
  let px = size * 0.2;
  let lines: string[] = [];
  for (; px > size * 0.05; px *= 0.94) {
    ctx.font = font(px);
    ctx.letterSpacing = `${-0.03 * px}px`;
    lines = wrap(ctx, name, width);
    if (lines.length * px <= size * 0.68 && lines.every((l) => ctx.measureText(l).width <= width)) break;
  }
  lines.forEach((line, i) => ctx.fillText(line, pad, pad + px * (0.78 + i)));
  ctx.font = `500 ${size * 0.036}px Geist, sans-serif`;
  ctx.letterSpacing = "0px";
  ctx.fillText(author, pad, size - pad, width);
  return jpeg(canvas);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines.at(-1);
    if (last && ctx.measureText(`${last} ${word}`).width <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/**
 * Smaller copies of her pictures. An imported cover can be a 6 MB camera
 * file, and a page or an email that shows it a few hundred pixels wide would
 * still load all of it. So pages get a copy as wide as what the editor
 * uploads, and emails one at twice the width they show. A copy is made the
 * first time someone asks and kept in the system's temporary folder; after a
 * restart it's made again. The stored file is never changed.
 *
 * JPEG, since not every email app shows WebP or AVIF. A see-through picture
 * stays PNG, and one that moves is sent as it is. The copy says nothing
 * about where or when the picture was taken.
 */
import { mkdtemp, rename, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";

type Picture = { file: string; mime: string };

/** twice the text width in lib/email/essay.ts, for sharp screens */
const EMAIL_WIDTH = 1072;
/** what the composer and the editor shrink a picture to (lib/upload-image) */
export const PAGE_WIDTH = 1600;
/** a file up to this size goes to pages as it is, whatever its measurements */
const LIGHT_BYTES = 700 * 1024;
/** past this, a picture no wider than PAGE_WIDTH gets a lighter copy too */
const HEAVY_BYTES = 1536 * 1024;

let folder: Promise<string> | null = null;
const copies = new Map<string, Promise<Picture>>();
/** one at a time: opening a large picture takes memory, and a small server has little */
let line: Promise<unknown> = Promise.resolve();

/** Cut here, not in the email: many email apps can't. Twice the size they show at; a face is an arch, and sits high in its picture. */
export const CUTS = { wide: [1176, 588], square: [208, 208], face: [224, 260] } as const;
export type Cut = keyof typeof CUTS;

export function emailCopy(id: string, original: Picture, cut?: Cut): Promise<Picture> {
  return copyOf(id, original, EMAIL_WIDTH, cut);
}

/** What a page, a feed or another server gets: the file itself, unless it's a large one. */
export async function pageCopy(id: string, original: Picture): Promise<Picture> {
  if (!original.mime.startsWith("image/") || (await stat(original.file)).size <= LIGHT_BYTES) return original;
  return copyOf(id, original, PAGE_WIDTH);
}

async function copyOf(id: string, original: Picture, width: number, cut?: Cut): Promise<Picture> {
  if (!original.mime.startsWith("image/") || original.mime === "image/gif") return original;
  const key = `${path.basename(id)}-${cut ?? width}`;
  const known = copies.get(key);
  if (known) {
    const copy = await known;
    // the system may have emptied its temporary folder
    if (await stat(copy.file).catch(() => null)) return copy;
    if (copies.get(key) === known) copies.delete(key);
    return copyOf(id, original, width, cut);
  }
  const made = line.then(() => make(key, original, width, cut)).catch((error) => {
    console.error("[pictures] sent at full size:", error);
    return original;
  });
  line = made;
  copies.set(key, made);
  return made;
}

async function make(key: string, original: Picture, width: number, cut?: Cut): Promise<Picture> {
  const picture = sharp(original.file);
  const about = await picture.metadata();
  if ((about.pages ?? 1) > 1) return original;
  const size = (await stat(original.file)).size;
  // sideways in the file: its height is the width people see
  const shown = (about.orientation ?? 1) >= 5 ? about.height : about.width;
  if (width === PAGE_WIDTH && shown <= width && size <= HEAVY_BYTES) return original;
  const seeThrough = about.hasAlpha && !(await picture.stats()).isOpaque;
  const small = cut ? picture.autoOrient().resize({ width: CUTS[cut][0], height: CUTS[cut][1], fit: "cover", position: cut === "face" ? "top" : "centre" }) : picture.autoOrient().resize({ width, withoutEnlargement: true });
  const out = seeThrough ? small.png({ palette: width === EMAIL_WIDTH }) : small.flatten({ background: "#fff" }).jpeg({ quality: 80, mozjpeg: true });
  folder ??= mkdtemp(path.join(tmpdir(), "publik-small-"));
  const file = path.join(await folder, `${key}.${seeThrough ? "png" : "jpg"}`);
  await out.toFile(`${file}.part`);
  await rename(`${file}.part`, file);
  // already small, in a format every app shows
  const readable = original.mime === "image/jpeg" || original.mime === "image/png";
  const upright = (about.orientation ?? 1) === 1;
  if (!cut && readable && upright && size <= (await stat(file)).size) return original;
  return { file, mime: seeThrough ? "image/png" : "image/jpeg" };
}

/** A picture on its way into her uploads, no wider than pages show it. The same bytes when it's small enough already or can't be made smaller. */
export async function shrinkForUpload(data: Buffer): Promise<Buffer> {
  try {
    const picture = sharp(data);
    const about = await picture.metadata();
    const shown = (about.orientation ?? 1) >= 5 ? about.height : about.width;
    if ((about.pages ?? 1) > 1 || shown <= PAGE_WIDTH) return data;
    const seeThrough = about.hasAlpha && !(await picture.stats()).isOpaque;
    const small = picture.autoOrient().resize({ width: PAGE_WIDTH });
    const out = await (seeThrough ? small.png() : small.flatten({ background: "#fff" }).jpeg({ quality: 82, mozjpeg: true })).toBuffer();
    return out.length < data.length ? out : data;
  } catch (error) {
    console.error("[pictures] kept at full size:", error);
    return data;
  }
}

/**
 * Pictures for emails. A cover can be a 6 MB camera file, and an email app
 * loads all of it to show it 536 pixels wide. So emails ask for a copy at
 * twice that width, made the first time someone opens the email and kept in
 * the system's temporary folder; after a restart it's made again.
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

/** twice the text width in lib/email/letter.ts, for sharp screens */
const MAX_WIDTH = 1072;

let folder: Promise<string> | null = null;
const copies = new Map<string, Promise<Picture>>();
/** one at a time: opening a large picture takes memory, and a small server has little */
let line: Promise<unknown> = Promise.resolve();

export async function emailCopy(id: string, original: Picture): Promise<Picture> {
  if (!original.mime.startsWith("image/") || original.mime === "image/gif") return original;
  const known = copies.get(id);
  if (known) {
    const copy = await known;
    // the system may have emptied its temporary folder
    if (await stat(copy.file).catch(() => null)) return copy;
    if (copies.get(id) === known) copies.delete(id);
    return emailCopy(id, original);
  }
  const made = line.then(() => make(id, original)).catch((error) => {
    console.error("[email] picture sent at full size:", error);
    return original;
  });
  line = made;
  copies.set(id, made);
  return made;
}

async function make(id: string, original: Picture): Promise<Picture> {
  const picture = sharp(original.file);
  const about = await picture.metadata();
  if ((about.pages ?? 1) > 1) return original;
  const seeThrough = about.hasAlpha && !(await picture.stats()).isOpaque;
  const small = picture.autoOrient().resize({ width: MAX_WIDTH, withoutEnlargement: true });
  const out = seeThrough ? small.png({ palette: true }) : small.flatten({ background: "#fff" }).jpeg({ quality: 80, mozjpeg: true });
  folder ??= mkdtemp(path.join(tmpdir(), "publik-email-"));
  const file = path.join(await folder, `${path.basename(id)}.${seeThrough ? "png" : "jpg"}`);
  await out.toFile(`${file}.part`);
  await rename(`${file}.part`, file);
  // already small, in a format every email app shows
  const readable = original.mime === "image/jpeg" || original.mime === "image/png";
  const upright = (about.orientation ?? 1) === 1;
  if (readable && upright && (await stat(original.file)).size <= (await stat(file)).size) return original;
  return { file, mime: seeThrough ? "image/png" : "image/jpeg" };
}

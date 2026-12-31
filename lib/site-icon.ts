/**
 * A blog's avatar: its site's own icon, made ready for the arch avatars
 * stand in. The largest icon the site names is used, then the picture its
 * feed carries, then the favicon in the usual place. A full picture fills
 * the arch; a small or see-through mark sits in the middle of a white one.
 */
import sharp, { type Sharp } from "sharp";
import { readPicture, siteIcons } from "@/lib/blog-feed";

/** three times the 40 px avatar of a post (components/actor-avatar) */
const WIDTH = 120;
const HEIGHT = 139;
/** from this size a picture without see-through parts may fill the arch */
const FILLS = 64;
const TRIES = 4;

export async function makeSiteIcon(site: string, feedImage: string | null): Promise<Buffer | null> {
  const { named, usual } = await siteIcons(site);
  for (const [address, fromFeed] of [
    ...named.slice(0, TRIES).map((url) => [url, false] as const),
    ...(feedImage ? [[feedImage, true] as const] : []),
    ...usual.map((url) => [url, false] as const),
  ]) {
    const file = await readPicture(address);
    const icon = file && (await draw(file, fromFeed).catch(() => null));
    if (icon) return icon;
  }
  return null;
}

async function draw(file: Buffer, fromFeed: boolean): Promise<Buffer | null> {
  const ico = icoPicture(file);
  // the density draws an SVG large enough to be sharp; other pictures have their own size
  const open = (): Sharp => (ico && "raw" in ico ? sharp(ico.raw, { raw: { width: ico.width, height: ico.height, channels: 4 } }) : sharp(ico?.file ?? file, { limitInputPixels: 25_000_000, density: 288 }));
  const about = await open().metadata();
  const { width = 0, height = 0 } = about;
  if (width < 8 || height < 8) return null;
  // a feed's picture is often a banner
  const square = Math.max(width, height) / Math.min(width, height) < 1.25;
  if (fromFeed && !square) return null;
  const solid = !about.hasAlpha || (await open().stats()).isOpaque;
  if (solid && square && Math.min(width, height) >= FILLS) {
    return open().autoOrient().resize(WIDTH, HEIGHT, { fit: "cover" }).flatten({ background: "#fff" }).png().toBuffer();
  }
  const side = Math.min(width, height) < 32 ? 60 : 78;
  const mark = await open().autoOrient().resize(side, side, { fit: "contain", background: "#fff0" }).png().toBuffer();
  return sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: "#fff" } })
    .composite([{ input: mark }])
    .png()
    .toBuffer();
}

type FromIco = { file: Buffer } | { raw: Buffer; width: number; height: number };

/** The largest picture in a favicon.ico, which sharp can't open: a PNG, or an old Windows bitmap. Null for any other file. */
function icoPicture(file: Buffer): FromIco | null {
  if (file.length < 22 || file.readUInt32LE(0) !== 0x00010000) return null;
  const entries = Array.from({ length: Math.min(file.readUInt16LE(4), 32) }, (_, i) => 6 + i * 16)
    .filter((at) => at + 16 <= file.length)
    .map((at) => ({ width: file[at] || 256, depth: file.readUInt16LE(at + 6), size: file.readUInt32LE(at + 8), offset: file.readUInt32LE(at + 12) }))
    .sort((a, b) => b.width - a.width || b.depth - a.depth);
  const best = entries[0];
  if (!best) return null;
  const data = file.subarray(best.offset, best.offset + best.size);
  return data.readUInt32BE(0) === 0x89504e47 ? { file: data } : bitmap(data);
}

function bitmap(data: Buffer): FromIco | null {
  const header = data.readUInt32LE(0);
  const width = data.readInt32LE(4);
  // the height counts the mask under the picture too
  const height = Math.abs(data.readInt32LE(8)) / 2;
  const depth = data.readUInt16LE(14);
  if (![1, 4, 8, 24, 32].includes(depth) || data.readUInt32LE(16) !== 0 || width < 1 || width > 256 || height < 1 || height > 256 || !Number.isInteger(height)) return null;
  const colors = depth <= 8 ? data.readUInt32LE(32) || 1 << depth : 0;
  const pixels = header + colors * 4;
  const line = Math.ceil((width * depth) / 32) * 4;
  const maskAt = pixels + line * height;
  const maskLine = Math.ceil(width / 32) * 4;
  const raw = Buffer.alloc(width * height * 4);
  let seen = false;
  for (let y = 0; y < height; y++) {
    // rows are stored from the bottom up
    const row = pixels + (height - 1 - y) * line;
    for (let x = 0; x < width; x++) {
      const to = (y * width + x) * 4;
      const from = depth >= 24 ? row + (x * depth) / 8 : header + ((data[row + ((x * depth) >> 3)] >> (8 - depth - ((x * depth) & 7))) & ((1 << depth) - 1)) * 4;
      raw[to] = data[from + 2];
      raw[to + 1] = data[from + 1];
      raw[to + 2] = data[from];
      const masked = (data[maskAt + (height - 1 - y) * maskLine + (x >> 3)] ?? 0) & (0x80 >> (x & 7));
      raw[to + 3] = depth === 32 ? data[from + 3] : masked ? 0 : 255;
      if (raw[to + 3]) seen = true;
    }
  }
  // some 32-bit icons leave the see-through values empty: then all of it shows
  if (!seen) for (let i = 3; i < raw.length; i += 4) raw[i] = 255;
  return { raw, width, height };
}

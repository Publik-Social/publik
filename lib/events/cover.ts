/**
 * The picture of an event for link previews and emails: her photo cut to
 * 1200 by 630, or without one the day and the month on warm paper, as at the
 * top of the event's page. Small enough for WhatsApp, which skips previews
 * over 600 KB.
 */
import sharp from "sharp";
import type { EventRow } from "@/lib/events/events";
import { DIGITS, LETTERS } from "@/lib/events/glyphs";
import { wall } from "@/lib/events/time";
import { findMedia } from "@/lib/media";

const W = 1200;
const H = 630;

type Picture = { data: Buffer; type: string };

/** The last few that were asked for: a link in a chat is fetched many times at once. */
const made = new Map<string, Picture>();
const KEPT = 12;

export async function eventPicture(event: EventRow): Promise<Picture> {
  const key = `${event.id}:${event.version}`;
  const known = made.get(key);
  if (known) return known;
  const picture = (await photo(event)) ?? { data: await sharp(Buffer.from(dateSvg(event))).png().toBuffer(), type: "image/png" };
  if (made.size >= KEPT) made.delete(made.keys().next().value!);
  made.set(key, picture);
  return picture;
}

async function photo(event: EventRow): Promise<Picture | null> {
  const file = event.cover_media_id && findMedia(event.cover_media_id)?.file;
  if (!file) return null;
  try {
    // cut at the same spot as on the page
    const upright = sharp(await sharp(file).autoOrient().toBuffer());
    const { width = W, height = H } = await upright.metadata();
    const scale = Math.max(W / width, H / height);
    const [w, h] = [Math.max(W, Math.round(width * scale)), Math.max(H, Math.round(height * scale))];
    const data = await upright
      .resize(w, h, { fit: "fill" })
      .extract({ left: Math.floor(((w - W) * event.cover_x) / 100), top: Math.floor(((h - H) * event.cover_y) / 100), width: W, height: H })
      .flatten({ background: "#FFFFFF" })
      .jpeg({ quality: 78, mozjpeg: true })
      .toBuffer();
    return { data, type: "image/jpeg" };
  } catch (error) {
    console.error("[events] couldn't make the preview picture:", error);
    return null;
  }
}

function line(text: string, glyphs: typeof DIGITS, size: number, tracking: number, baseline: number): string {
  const k = size / 1000;
  const step = (c: string) => (glyphs[c]?.[0] ?? 0) + tracking;
  const wide = [...text].reduce((n, c) => n + step(c), -tracking) * k;
  let x = (W - wide) / 2;
  let out = "";
  for (const c of text) {
    out += `<path transform="translate(${x.toFixed(1)} ${baseline}) scale(${k})" d="${glyphs[c]?.[1] ?? ""}"/>`;
    x += step(c) * k;
  }
  return out;
}

function dateSvg(event: EventRow): string {
  const { day, monthName } = wall(event.starts_at, event.zone);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#F7E7DC"/><g fill="#0F1D36">${line(String(day), DIGITS, 430, -50, 392)}${line(monthName, LETTERS, 62, -10, 502)}</g></svg>`;
}

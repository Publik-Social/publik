/**
 * Fetches the pictures of an imported essay to her own uploads. The
 * addresses come from a file, so they could be anything: for Substack only
 * its own picture servers are ever asked. A Ghost site can be anywhere, so
 * there it is any public server, never one on this server's own network.
 * Always over https, and checked again after a redirect.
 */
import { cleanPhoto } from "@/lib/photo-original";
import { uploadMedia } from "@/lib/media";
import { publicHttpsUrl } from "@/lib/remote-follow";
import { shrinkForUpload } from "@/lib/small-copy";

const MAX_BYTES = 20 * 1024 * 1024;
const TIMEOUT_MS = 30_000;
const HOSTS = /^(substackcdn\.com|cdn\.substack\.com|substack-post-media\.s3\.amazonaws\.com|bucketeer-[0-9a-f-]+\.s3\.amazonaws\.com)$/;

export type PictureResult = { id: string } | { problem: "gone" | "full" };

type Allowed = (address: string) => URL | null | Promise<URL | null>;

function fromSubstack(address: string): URL | null {
  try {
    const url = new URL(address);
    return url.protocol === "https:" && !url.port && HOSTS.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

/** What the bytes are, whatever the server called them. */
export function imageType(data: Buffer): string | null {
  const ascii = (from: number, to: number) => data.toString("latin1", from, to);
  if (data[0] === 0xff && data[1] === 0xd8) return "image/jpeg";
  if (ascii(1, 4) === "PNG") return "image/png";
  if (ascii(0, 4) === "GIF8") return "image/gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp" && /^avi[fs]/.test(ascii(8, 12))) return "image/avif";
  return null;
}

async function download(address: string, allowed: Allowed): Promise<Buffer | null> {
  let url = await allowed(address);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  for (let hop = 0; url && hop < 4; hop++) {
    const res = await fetch(url, { redirect: "manual", signal, headers: { accept: "image/jpeg,image/png,image/webp,image/gif" } });
    if (res.status >= 300 && res.status < 400) {
      url = await allowed(new URL(res.headers.get("location") ?? "", url).href);
      continue;
    }
    if (res.status === 429 || res.status >= 500) throw new Error(`answered ${res.status}`);
    if (!res.ok || !res.body) return null;
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += part.length;
      if (size > MAX_BYTES) return null;
      parts.push(part);
    }
    return Buffer.concat(parts);
  }
  return null;
}

/** Whether there is a site at this address at all, before a whole import's pictures are asked for there. */
export async function siteAnswers(site: string): Promise<boolean> {
  const url = await publicHttpsUrl(`https://${site}/`);
  if (!url) return false;
  try {
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    await res.body?.cancel();
    return res.status < 400;
  } catch {
    return false;
  }
}

/** Keep a picture's bytes as an upload of hers, without where and when it was taken, and no wider than the editor keeps one. */
export async function keepPicture(data: Buffer): Promise<PictureResult> {
  if (!imageType(data)) return { problem: "gone" };
  const small = await shrinkForUpload(data);
  const clean = cleanPhoto(small)?.data ?? small;
  const type = imageType(clean) ?? "image/jpeg";
  const saved = await uploadMedia(new File([new Uint8Array(clean)], "picture", { type }));
  return "id" in saved ? { id: saved.id } : { problem: saved.status === 507 ? "full" : "gone" };
}

export async function fetchPicture(address: string, from: "substack" | "anywhere" = "substack"): Promise<PictureResult> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const data = await download(address, from === "anywhere" ? publicHttpsUrl : fromSubstack);
      return data ? await keepPicture(data) : { problem: "gone" };
    } catch {
      if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 1500));
    }
  }
  return { problem: "gone" };
}

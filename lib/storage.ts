/**
 * How much space her uploads take, and the limit whoever runs this Publik may
 * set. Only uploads count, not the database: her writing always has room.
 */
import { readdirSync, statfsSync, statSync } from "node:fs";
import path from "node:path";
import { UPLOAD_DIR } from "@/db/client";
import { planLimits } from "@/lib/plan";

const GB = 1024 ** 3;
const VIDEO = /\.(mp4|webm|mov)$/;
const AUDIO = /\.(mp3|m4a)(\.part)?$/;
const ORIGINAL = /-original\.[a-z]+$/; // lib/photo-original.ts

export const storageEnv = {
  /** in bytes; the plan decides on a hosted copy; null = Publik sets no limit */
  get limit(): number | null {
    const gb = planLimits()?.storageGb ?? Number(process.env.STORAGE_LIMIT_GB?.trim() || NaN);
    return Number.isFinite(gb) && gb > 0 ? Math.round(gb * GB) : null;
  },
  /** where "Add more" goes, when whoever runs this Publik sells more */
  get moreUrl(): string | null {
    const url = process.env.STORAGE_MORE_URL?.trim();
    return url && /^https:\/\//.test(url) ? url : null;
  },
};

export type StorageUse = { photos: number; originals: number; videos: number; audio: number; total: number };

/** Bytes on disk, read from the files themselves so it is never out of step. */
export function storageUsed(): StorageUse {
  const use: StorageUse = { photos: 0, originals: 0, videos: 0, audio: 0, total: 0 };
  let names: string[];
  try {
    names = readdirSync(UPLOAD_DIR);
  } catch {
    return use; // no uploads yet
  }
  for (const name of names) {
    let size: number;
    try {
      size = statSync(path.join(UPLOAD_DIR, name)).size;
    } catch {
      continue; // deleted meanwhile
    }
    use[VIDEO.test(name) ? "videos" : AUDIO.test(name) ? "audio" : ORIGINAL.test(name) ? "originals" : "photos"] += size;
    use.total += size;
  }
  return use;
}

/**
 * What's free on the disk, less a part uploads never take: a full disk stops
 * the database from saving, for this Publik and any other on the same disk.
 */
function freeForUploads(): number {
  try {
    const disk = statfsSync(path.dirname(UPLOAD_DIR));
    return disk.bavail * disk.bsize - Math.min(2 * GB, disk.blocks * disk.bsize * 0.05);
  } catch {
    return Infinity; // can't tell: let the upload itself find out
  }
}

/** How many bytes of uploads still fit. */
export function roomLeft(): number {
  return Math.max(0, Math.min((storageEnv.limit ?? Infinity) - storageUsed().total, freeForUploads()));
}

/** Whether a new upload of this many bytes still fits. */
export function hasRoomFor(bytes: number): boolean {
  const limit = storageEnv.limit;
  return (limit == null || storageUsed().total + bytes <= limit) && bytes <= freeForUploads();
}

/** How large a download may be to start from it: unpacking takes its size again, and the database comes on top of the limit. */
export function largestImport(): number {
  return Math.max(0, Math.min((storageEnv.limit ?? Infinity) + GB, freeForUploads() / 2));
}

/** "340 MB", "3.2 GB" */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 MB";
  const mb = bytes / 1024 ** 2;
  if (mb < 1) return "under 1 MB";
  // 1023.6 MB would round to "1,024 MB"
  if (Math.round(mb) < 1024) return `${Math.round(mb)} MB`;
  return `${(bytes / GB).toLocaleString("en-GB", { maximumFractionDigits: 1 })} GB`;
}

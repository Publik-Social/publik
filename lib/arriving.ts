/**
 * Bringing followers along from Mastodon (or any server that can move an
 * account). Two accounts have to agree: here she names her old address,
 * which puts it in her actor's alsoKnownAs; there she presses Move, and the
 * old server asks her followers' servers to follow her here instead.
 *
 * They arrive as ordinary Follows, by the hundred, so she can open the doors
 * for a week: new followers come in without asking, then approval is back.
 */
import { db } from "@/db/client";
import { getSetting, setSetting } from "@/lib/settings";

const ADDRESSES = "moved_from";
const DOORS = "doors_open_until";
const DOORS_DAYS = 7;

export type OldAddress = { uri: string; handle: string; added_at: string };

const now = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");

export function oldAddresses(): OldAddress[] {
  try {
    const list = JSON.parse(getSetting(ADDRESSES) ?? "[]") as OldAddress[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function addOldAddress(uri: string, handle: string): void {
  const list = oldAddresses();
  if (list.some((a) => a.uri === uri)) return;
  setSetting(ADDRESSES, JSON.stringify([...list, { uri, handle, added_at: now() }]));
}

export function removeOldAddress(uri: string): void {
  const left = oldAddresses().filter((a) => a.uri !== uri);
  setSetting(ADDRESSES, JSON.stringify(left));
  if (left.length === 0) closeDoors();
}

/** When approval comes back, or null when the doors aren't open. */
export function doorsOpenUntil(): string | null {
  const until = getSetting(DOORS);
  return until && until > now() ? until : null;
}

export const doorsOpen = () => doorsOpenUntil() != null;

export function openDoors(): void {
  setSetting(DOORS, new Date(Date.now() + DOORS_DAYS * 86_400_000).toISOString().replace(/\.\d+Z$/, "Z"));
}

export function closeDoors(): void {
  setSetting(DOORS, "");
}

export function followersSince(at: string): number {
  return Number((db.prepare("SELECT COUNT(*) AS n FROM followers WHERE created_at >= ?").get(at) as { n: number }).n);
}

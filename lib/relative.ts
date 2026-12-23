/** Impure-clock helper — kept out of components so they stay pure. */
export function relative(iso: string, now: number): string {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  // "12 min", "1 h", "3 d": set like a newspaper timestamp (design round 3)
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h`;
  return `${Math.round(minutes / (60 * 24))} d`;
}

/** When a post is from: "3 d", and the date itself once it is older than a month. */
export function postTime(iso: string, now: number): string {
  const at = new Date(iso);
  if (now - at.getTime() < 30 * 24 * 60 * 60_000) return relative(iso, now);
  return at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function requestClock(): number {
  return Date.now();
}

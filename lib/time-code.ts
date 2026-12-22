/** Moments in an episode, as people write them: "12:40", "1:02:10". Safe for client bundles. */

const TIME = String.raw`(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)`;

/** "12:40" is 760; null when it isn't a time */
export function parseTime(text: string): number | null {
  const m = new RegExp(`^${TIME}$`).exec(text.trim());
  if (!m || (m[1] && Number(m[2]) > 59)) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** 760 is "12:40", 3730 is "1:02:10" */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

/** "38 min", "1 h 12 min" */
export function formatLength(seconds: number): string {
  const min = Math.max(1, Math.round(seconds / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}

/** A reply that opens with a time is about that moment: "12:40 My grandmother…" */
export function leadingTime(text: string): { at: number; rest: string } | null {
  const m = /^\s*(\d[\d:]*:\d\d)(?=\s|$)[\s]*/.exec(text);
  const at = m && parseTime(m[1]);
  return m && at != null ? { at, rest: text.slice(m[0].length) } : null;
}

/** Text cut at the times written in it, so each can become a button. */
export function splitTimes(text: string): (string | { label: string; at: number })[] {
  const out: (string | { label: string; at: number })[] = [];
  let last = 0;
  for (const m of text.matchAll(/(?<![\w:./])\d[\d:]*:\d\d(?![\w:]|\.\d)/g)) {
    const at = parseTime(m[0]);
    if (at == null) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push({ label: m[0], at });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

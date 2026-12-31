/** Times of day as the browser's time fields write them: "19:00". */

/** Minutes since midnight, or null for no time. */
export function minutesOf(time: string): number | null {
  const m = time.match(/^(\d{2}):(\d{2})$/);
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Past midnight it starts again. */
export function clockOf(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** As people type it: "19", "19.30", "1930", "7:30 pm". Null when it isn't a time. */
export function readTime(typed: string): string | null {
  const m = typed.trim().toLowerCase().match(/^(\d{1,2})(?:[:. ]?(\d{2}))?\s*(?:([ap])\.?m?\.?)?$/);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2] ?? 0);
  if (m[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (m[3] === "p" ? 12 : 0);
  }
  return hour < 24 && minute < 60 ? clockOf(hour * 60 + minute) : null;
}

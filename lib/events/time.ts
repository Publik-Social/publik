/**
 * Dates and times of an event. An event happens on the clock where it's held:
 * "18:30" is typed and shown in the event's own time zone, wherever the
 * server or the guest is. Safe for the browser.
 */

export type When = { startsAt: string; endsAt: string | null; zone: string };

const DAY = 86_400_000;

export function isZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return zone.length > 0 && zone.length < 64;
  } catch {
    return false;
  }
}

type Parts = { year: number; month: number; day: number; hour: number; minute: number; weekday: string; monthName: string };

/** The clock on the wall in `zone` at that moment. */
export function wall(at: string | number, zone: string): Parts {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(at));
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const name = (option: "weekday" | "month") => new Intl.DateTimeFormat("en-GB", { timeZone: zone, [option]: "long" }).format(new Date(at));
  return { year: n("year"), month: n("month"), day: n("day"), hour: n("hour"), minute: n("minute"), weekday: name("weekday"), monthName: name("month") };
}

/** "2027-01-21" and "18:30" on the wall in `zone`, as a moment. Null when it isn't a date and a time. */
export function momentOf(date: string, time: string, zone: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!d || !t) return null;
  const asUtc = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
  // 31 February turns into March: not a date
  if (new Date(asUtc).getUTCDate() !== +d[3]) return null;
  const offset = (at: number) => {
    const w = wall(at, zone);
    return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute) - at;
  };
  // the offset at the guess can be the one before a clock change: ask once more
  const guess = asUtc - offset(asUtc);
  return asUtc - offset(guess);
}

/** From the form's fields. An end before the start is after midnight. */
export function whenFrom(date: string, start: string, end: string, zone: string): When | null {
  const from = momentOf(date, start, zone);
  if (from == null) return null;
  let until: number | null = null;
  if (end) {
    until = momentOf(date, end, zone);
    if (until == null) return null;
    if (until <= from) until = momentOf(nextDay(date), end, zone);
  }
  return { startsAt: new Date(from).toISOString(), endsAt: until == null ? null : new Date(until).toISOString(), zone };
}

const nextDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + DAY).toISOString().slice(0, 10);

const two = (n: number) => String(n).padStart(2, "0");

/** For the date and time fields. */
export function fieldsOf(when: When): { date: string; start: string; end: string } {
  const s = wall(when.startsAt, when.zone);
  return { date: `${s.year}-${two(s.month)}-${two(s.day)}`, start: clock(when.startsAt, when.zone), end: when.endsAt ? clock(when.endsAt, when.zone) : "" };
}

/** "18:30" */
export function clock(at: string, zone: string): string {
  const w = wall(at, zone);
  return `${two(w.hour)}:${two(w.minute)}`;
}

/** "Thursday 21 January"; with the year once it's more than half a year from now. */
export function day(at: string, zone: string, now: number): string {
  const w = wall(at, zone);
  const far = Math.abs(Date.parse(at) - now) > 183 * DAY && w.year !== wall(now, zone).year;
  return `${w.weekday} ${w.day} ${w.monthName}${far ? ` ${w.year}` : ""}`;
}

/** "21 January", for what has been; the year as in `day`. */
export const whenOver = (at: string, zone: string, now: number): string => day(at, zone, now).replace(/^\S+ /, "");

/** "18:30 to 20:30" */
export const hours = (when: When): string => (when.endsAt ? `${clock(when.startsAt, when.zone)} to ${clock(when.endsAt, when.zone)}` : clock(when.startsAt, when.zone));

/** "Thursday 21 January, 18:30" */
export const dayAndTime = (when: When, now: number): string => `${day(when.startsAt, when.zone, now)}, ${clock(when.startsAt, when.zone)}`;

/** "Stockholm time": for events online, where guests are in other places. */
export const zoneName = (zone: string): string => (zone.includes("/") ? `${zone.split("/").pop()!.replace(/_/g, " ")} time` : zone);

/** Over at its end; without one, at midnight where it's held. */
export function overAt(when: When): number {
  if (when.endsAt) return Date.parse(when.endsAt);
  const { date } = fieldsOf(when);
  return momentOf(nextDay(date), "00:00", when.zone)!;
}

/** The reminder goes the day before, at ten in the morning where it's held. */
export function reminderAt(when: When): number {
  const { date } = fieldsOf(when);
  const before = new Date(Date.parse(`${date}T00:00:00Z`) - DAY).toISOString().slice(0, 10);
  return momentOf(before, "10:00", when.zone)!;
}

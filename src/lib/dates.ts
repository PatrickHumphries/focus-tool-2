/** Calendar-date helpers. A "day" is a local calendar date string `YYYY-MM-DD`. */

export type Day = string;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDay(v: unknown): v is Day {
  if (typeof v !== "string" || !DAY_RE.test(v)) return false;
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Local calendar day of an instant, in the runtime's timezone (or `timeZone`). */
export function dayOf(date: Date, timeZone?: string): Day {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function today(timeZone?: string): Day {
  return dayOf(new Date(), timeZone);
}

/** Pure date arithmetic on day strings (no timezone involved). */
export function addDays(day: Day, n: number): Day {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

export function compareDays(a: Day, b: Day) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function monthStart(day: Day): Day {
  return day.slice(0, 8) + "01";
}

export function addMonths(day: Day, n: number): Day {
  const [y, m] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + n, 1));
  return dt.toISOString().slice(0, 10);
}

/** Weekday 0=Sunday for a day string. */
export function weekday(day: Day): number {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** 6x7 grid of days covering the month containing `day`, weeks starting Monday. */
export function monthGrid(day: Day): Day[] {
  const first = monthStart(day);
  const offset = (weekday(first) + 6) % 7;
  const start = addDays(first, -offset);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function formatDayLong(day: Day, locale?: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatDayShort(day: Day, locale?: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatMonth(day: Day, locale?: string) {
  const [y, m] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
}

/** Instant at local midnight starting `day` in the runtime timezone. */
export function localMidnight(day: Day): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
}

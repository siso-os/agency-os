// Calendar dates as "YYYY-MM-DD" text and months as "YYYY-MM", computed in UTC so no machine's own zone moves a day.
// "Today" is always asked for in the block's time zone. A renewal schedule is a period (month or year) and an anchor:
// any one renewal date, whose day of the month (or day of the year) every renewal falls on, clamped to the month's end.

export const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export type Period = "month" | "year";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** A real calendar date in YYYY-MM-DD form. */
export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const [y, m, d] = parts(value);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m);
}

export function parts(date: string): [number, number, number] {
  return [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))];
}

export function daysIn(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function ymd(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toISOString().slice(0, 10);
}

/** The date `n` days after (or before) a date. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = parts(date);
  return ymd(y, m, d + n);
}

/** How many days `to` is after `from` (negative when before). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Today in a time zone, e.g. today("Asia/Bangkok"). */
export function today(timeZone: string, now: Date = new Date()): string {
  return dayIn(now, timeZone);
}

/** The calendar day an instant falls on in a time zone. */
export function dayIn(instant: Date | string | number, timeZone: string): string {
  const at = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(at.getTime())) throw new Error("SPEND_BAD_TIME");
  const f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const get = (type: string) => f.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** A month's first day, last day and the first day of the next month. */
export function monthBounds(month: string): { first: string; last: string; next: string } {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return { first: ymd(y, m, 1), last: ymd(y, m, daysIn(y, m)), next: ymd(y, m + 1, 1) };
}

export function addMonths(month: string, n: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return ymd(y, m + n, 1).slice(0, 7);
}

/** "November", or "November 2025" when it is not the year of `current`. */
export function monthLabel(month: string, current?: string): string {
  const name = MONTH_NAMES[Number(month.slice(5, 7)) - 1]!;
  return current && current.slice(0, 4) !== month.slice(0, 4) ? `${name} ${month.slice(0, 4)}` : name;
}

/** "Nov", the month's short name. */
export function monthShort(month: string): string {
  return MONTH_NAMES[Number(month.slice(5, 7)) - 1]!.slice(0, 3);
}

/** "3 Dec" or, with weekday, "Tue 3 Dec"; the year is added when it differs from `current`'s. */
export function dayLabel(date: string, options: { weekday?: boolean; current?: string } = {}): string {
  const [y, m, d] = parts(date);
  const wd = options.weekday ? DAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] + " " : "";
  const year = options.current && options.current.slice(0, 4) !== String(y) ? ` ${y}` : "";
  return `${wd}${d} ${MONTH_NAMES[m - 1]!.slice(0, 3)}${year}`;
}

/** The renewal date of a schedule in one month (period month) or one year (period year: pass the year's month as anchor's). */
function renewalIn(period: Period, anchor: string, year: number, month: number): string {
  const [, am, ad] = parts(anchor);
  const m = period === "year" ? am : month;
  return ymd(year, m, Math.min(ad, daysIn(year, m)));
}

/** Every renewal date of a schedule in [from, to], oldest first. */
export function renewalsBetween(schedule: { period: Period; anchor_on: string }, from: string, to: string): string[] {
  if (to < from) return [];
  const out: string[] = [];
  const [fy, fm] = parts(from);
  const [ty, tm] = parts(to);
  if (schedule.period === "year") {
    for (let y = fy; y <= ty; y++) {
      const date = renewalIn("year", schedule.anchor_on, y, 1);
      if (date >= from && date <= to) out.push(date);
    }
  } else {
    for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y++, (m = 1)) : m++) {
      const date = renewalIn("month", schedule.anchor_on, y, m);
      if (date >= from && date <= to) out.push(date);
    }
  }
  return out;
}

/** The first renewal date strictly after `after`. */
export function nextRenewal(schedule: { period: Period; anchor_on: string }, after: string): string {
  const [y, m] = parts(after);
  const span = schedule.period === "year" ? 2 : 0;
  const to = schedule.period === "year" ? ymd(y + span, 12, 31) : ymd(y, m + 2, 0);
  return renewalsBetween(schedule, addDays(after, 1), to)[0]!;
}

export type Commitmentish = { period: Period; anchor_on: string; started_on: string; state: string; ended_on: string | null };

/**
 * The dates a commitment has been charged by `on`: each renewal from its start up to `on`, before its end. A trial is
 * charged nothing; active and cancelling ones are charged each due date; an ended one keeps the dates before it ended.
 */
export function dueDates(c: Commitmentish, on: string): string[] {
  if (c.state === "trial") return [];
  const lastDay = c.ended_on ? (addDays(c.ended_on, -1) < on ? addDays(c.ended_on, -1) : on) : on;
  return renewalsBetween(c, c.started_on, lastDay);
}

/**
 * Booking slots (Prompt 12.1). Pure, shared by the booking form, the slots API and the submissions API.
 * Times are wall-clock times in the business's time zone (Asia/Karachi by default): "10:00" on "2026-12-24"
 * means 10:00 in Karachi whatever the visitor's or the server's zone is.
 */

export const BOOKING_TZ = "Asia/Karachi";
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
export type DayHours = { open: string; close: string } | null;
export type OpeningHours = Record<Weekday, DayHours>;
/** How far ahead visitors can book. */
export const BOOKING_DAYS_AHEAD = 30;

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const isTime = (v: string) => TIME.test(v);

export function minutesOf(time: string): number {
  const m = TIME.exec(time);
  if (!m) throw new Error(`Bad time ${time}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

export const timeOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** A real calendar date "YYYY-MM-DD" (rejects 2026-02-30). */
export function isDate(value: string): boolean {
  const m = DATE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/** Weekday of a calendar date (the date itself has no zone). */
export function weekdayOf(date: string): Weekday {
  const [y, mo, d] = date.split("-").map(Number);
  return WEEKDAYS[(new Date(Date.UTC(y, mo - 1, d)).getUTCDay() + 6) % 7];
}

/** Offset of `tz` from UTC at instant `ms`, in minutes (Karachi: +300). */
function offsetMinutes(ms: number, tz: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(ms)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute));
  return Math.round((asUtc - Math.floor(ms / 60_000) * 60_000) / 60_000);
}

/** The instant (ms) of wall-clock `time` on `date` in `tz`. */
export function zonedInstant(date: string, time: string, tz = BOOKING_TZ): number {
  const [y, mo, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, mo - 1, d) + minutesOf(time) * 60_000;
  return guess - offsetMinutes(guess, tz) * 60_000;
}

/** Today's date in `tz` as "YYYY-MM-DD". */
export function todayIn(now: number, tz = BOOKING_TZ): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The next `days` dates starting today (in `tz`). */
export function upcomingDates(now: number, days = BOOKING_DAYS_AHEAD, tz = BOOKING_TZ): string[] {
  const [y, m, d] = todayIn(now, tz).split("-").map(Number);
  return Array.from({ length: days }, (_, i) => new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10));
}

/**
 * Start times on `date` for a service of `durationMin`: every `slotMinutes` from opening, the service must end
 * by closing, and the start must be in the future. Closed day → [].
 */
export function generateSlots({
  hours,
  date,
  slotMinutes,
  durationMin,
  now,
  tz = BOOKING_TZ,
}: {
  hours: OpeningHours;
  date: string;
  slotMinutes: number;
  durationMin: number;
  now: number;
  tz?: string;
}): string[] {
  if (!isDate(date) || slotMinutes < 5 || durationMin < 5) return [];
  const day = hours[weekdayOf(date)];
  if (!day) return [];
  const open = minutesOf(day.open);
  const close = minutesOf(day.close);
  const slots: string[] = [];
  for (let start = open; start + durationMin <= close; start += slotMinutes) {
    const time = timeOf(start);
    if (zonedInstant(date, time, tz) > now) slots.push(time);
  }
  return slots;
}

export type TakenSlot = { time: string; durationMin: number };

/** Remove starts that would overlap an existing booking ([start, start + duration) intervals). */
export function freeSlots(slots: string[], taken: TakenSlot[], durationMin: number): string[] {
  const busy = taken.filter((t) => isTime(t.time)).map((t) => [minutesOf(t.time), minutesOf(t.time) + Math.max(5, t.durationMin)] as const);
  return slots.filter((s) => {
    const a = minutesOf(s);
    const b = a + durationMin;
    return busy.every(([x, y]) => b <= x || a >= y);
  });
}

/** Is `date` bookable: a real date from today up to BOOKING_DAYS_AHEAD days ahead. */
export function isBookableDate(date: string, now: number, tz = BOOKING_TZ): boolean {
  return isDate(date) && upcomingDates(now, BOOKING_DAYS_AHEAD, tz).includes(date);
}

import type { Day, Place } from "../contract";

export const TZ = "America/New_York";

const DAYS: Day[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export interface LocalParts {
  year: number;
  month: number;
  /** Day of the month. */
  dom: number;
  hour: number;
  minute: number;
  /** 0 is Sunday. */
  dow: number;
  dayName: Day;
  /** Minutes after local midnight. */
  minutes: number;
  /** YYYY-MM-DD in New York time. */
  dayKey: string;
}

export function localParts(d: Date, tz = TZ): LocalParts {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
  });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  const hour = Number(o.hour) % 24;
  const minute = Number(o.minute);
  const dow = WEEKDAY[o.weekday ?? "Sun"] ?? 0;
  const year = Number(o.year);
  const month = Number(o.month);
  const dom = Number(o.day);
  return {
    year,
    month,
    dom,
    hour,
    minute,
    dow,
    dayName: DAYS[dow] as Day,
    minutes: hour * 60 + minute,
    dayKey: `${year}-${String(month).padStart(2, "0")}-${String(dom).padStart(2, "0")}`,
  };
}

function tzOffsetMs(date: Date, tz: string): number {
  const p = localParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.dom, p.hour, p.minute);
  return asUtc - Math.floor(date.getTime() / 60000) * 60000;
}

/** A Date from a local calendar day and minutes after local midnight. */
export function makeLocalDate(year: number, month: number, dom: number, minutes: number, tz = TZ): Date {
  const guess = Date.UTC(year, month - 1, dom, 0, 0) + minutes * 60000;
  return new Date(guess - tzOffsetMs(new Date(guess), tz));
}

/** "14:30" to 870. */
export function clockToMinutes(clock: string): number {
  const [h, m] = clock.split(":");
  return Number(h) * 60 + Number(m);
}

/** 870 to "14:30". */
export function minutesToClock(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "17:00" to "5 PM". "17:30" to "5:30 PM". */
export function formatClock(clock: string): string {
  const min = clockToMinutes(clock);
  const h24 = Math.floor(min / 60) % 24;
  const m = min % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h24 >= 12 ? "PM" : "AM"}`;
}

/** Unknown hours count as open, so missing data never blocks an offer. */
export function isPlaceOpen(hours: Place["hours"], now: Date): boolean {
  if (!hours) return true;
  const p = localParts(now);
  const slots = hours[p.dayName];
  if (!slots || slots.length === 0) return false;
  return slots.some((s) => {
    const open = clockToMinutes(s.open);
    const close = clockToMinutes(s.close);
    return close > open ? p.minutes >= open && p.minutes < close : p.minutes >= open || p.minutes < close;
  });
}

export const DAY_MS = 86_400_000;

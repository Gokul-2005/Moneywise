/**
 * Calendar-date helpers. Dates are DATEs, not instants: everything here is UTC
 * midnight so a `Date` round-trips through Postgres `DATE` columns unchanged.
 */

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface YearMonth {
  year: number;
  /** 1–12 */
  month: number;
}

/** Parse "YYYY-MM". Throws RangeError when malformed. */
export function parseMonth(value: string): YearMonth {
  const m = MONTH_RE.exec(value);
  if (!m) throw new RangeError(`Invalid month (expected YYYY-MM): ${value}`);
  return { year: Number(m[1]), month: Number(m[2]) };
}

/** First day of the month as a UTC-midnight Date. Accepts "YYYY-MM", "YYYY-MM-DD" or a Date. */
export function monthStart(input: string | Date): Date {
  const { year, month } = toYearMonth(input);
  return new Date(Date.UTC(year, month - 1, 1));
}

/** First day of the FOLLOWING month. Month range is [monthStart, nextMonthStart). */
export function nextMonthStart(input: string | Date): Date {
  const { year, month } = toYearMonth(input);
  return new Date(Date.UTC(year, month, 1));
}

/** Format a Date as "YYYY-MM-DD" using its UTC calendar day. */
export function formatDate(date: Date): string {
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid date');
  return date.toISOString().slice(0, 10);
}

/** Format a Date as "YYYY-MM" using its UTC calendar day. */
export function formatMonth(date: Date): string {
  return formatDate(date).slice(0, 7);
}

/** Parse a strict "YYYY-MM-DD" into a UTC-midnight Date. Rejects impossible dates (2026-02-30). */
export function parseDate(value: string): Date {
  const m = DATE_RE.exec(value);
  if (!m) throw new RangeError(`Invalid date (expected YYYY-MM-DD): ${value}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    throw new RangeError(`Invalid calendar date: ${value}`);
  }
  return date;
}

function toYearMonth(input: string | Date): YearMonth {
  if (input instanceof Date) {
    return { year: input.getUTCFullYear(), month: input.getUTCMonth() + 1 };
  }
  return parseMonth(input.length === 10 ? input.slice(0, 7) : input);
}

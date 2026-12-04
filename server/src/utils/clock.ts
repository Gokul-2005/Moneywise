import { parseDate } from '@moneywise/shared';

/**
 * The ONLY place "now" is read (CLAUDE.md rule 3). Services must call these,
 * never `new Date()`.
 */

const KOLKATA_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Today's calendar date as a UTC-midnight Date.
 * Production: the current date in Asia/Kolkata. Non-production: `APP_TODAY`
 * (YYYY-MM-DD) when set, so tests and demos can pin the date.
 * Env is read at call time so tests can change it.
 */
export function today(now: Date = new Date()): Date {
  const pinned = process.env.APP_TODAY?.trim();
  if (process.env.NODE_ENV !== 'production' && pinned) {
    return parseDate(pinned);
  }
  const parts = Object.fromEntries(KOLKATA_DATE.formatToParts(now).map((p) => [p.type, p.value]));
  return parseDate(`${parts.year}-${parts.month}-${parts.day}`);
}

/**
 * The real current instant (for token expiry, timestamps). Never pinned by
 * APP_TODAY — that only affects calendar-day logic via `today()`.
 */
export function nowInstant(): Date {
  return new Date();
}

/** An instant `days` days after `from` (default: now). */
export function addDaysToInstant(days: number, from: Date = nowInstant()): Date {
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}

/** An ISO-8601 instant from outside (e.g. a backup file's `completedAt`) as a Date. */
export function parseInstant(iso: string): Date {
  return new Date(iso);
}

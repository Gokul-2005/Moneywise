import { parseMonth } from '@moneywise/shared';

const NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "2026-12" + 1 → "2027-01". Calendar navigation only; never used to decide "current month" (D2). */
export function shiftMonth(month: string, delta: number): string {
  const { year, month: m } = parseMonth(month);
  const index = year * 12 + (m - 1) + delta;
  const y = Math.floor(index / 12);
  return `${y}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** "2026-09" → "September 2026". */
export function formatMonthLabel(month: string): string {
  const { year, month: m } = parseMonth(month);
  return `${NAMES[m - 1]} ${year}`;
}

/** "2026-09" → "Sep 2026". */
export function formatShortMonth(month: string): string {
  return formatMonthLabel(month).replace(/^(\w{3})\w*/, '$1');
}

import { formatINR, toPaise } from '@moneywise/shared';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-09-13" → "Sep 13, 2026". Pure string maths: calendar dates have no timezone. */
export function formatDisplayDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  const month = MONTHS[Number(m) - 1];
  if (!y || !month || !d) return iso;
  return `${month} ${Number(d)}, ${y}`;
}

/** Rupees (as the API returns them) → "₹1,20,481". */
export function formatRupees(rupees: number): string {
  return formatINR(toPaise(rupees));
}

const ONE_DECIMAL = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
/** 63 → "63.0" (savings rate, docs/02 Formatting). */
export function formatOneDecimal(n: number): string {
  return ONE_DECIMAL.format(n);
}

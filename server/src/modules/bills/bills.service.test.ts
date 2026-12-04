import { addMonths, parseDate } from '@moneywise/shared';
import { describe, expect, it } from 'vitest';
import { billStatus, daysBetween, nextDueDate } from './service';

const d = parseDate;
const fmt = (x: Date | null) => (x ? x.toISOString().slice(0, 10) : null);

describe('nextDueDate (R9)', () => {
  it('month-end edge: 2026-01-31 MONTHLY → 2026-02-28 (date-fns addMonths clamp)', () => {
    expect(fmt(nextDueDate(d('2026-01-31'), 'MONTHLY'))).toBe('2026-02-28');
  });
  it('leap year clamps to 29 Feb; 30 Nov + 3 months = 28 Feb', () => {
    expect(fmt(nextDueDate(d('2028-01-31'), 'MONTHLY'))).toBe('2028-02-29');
    expect(fmt(nextDueDate(d('2026-11-30'), 'QUARTERLY'))).toBe('2027-02-28');
  });
  it('advances one step per frequency', () => {
    expect(fmt(nextDueDate(d('2026-10-17'), 'MONTHLY'))).toBe('2026-11-17');
    expect(fmt(nextDueDate(d('2026-12-25'), 'MONTHLY'))).toBe('2027-01-25');
    expect(fmt(nextDueDate(d('2026-10-17'), 'WEEKLY'))).toBe('2026-10-24');
    expect(fmt(nextDueDate(d('2026-10-17'), 'QUARTERLY'))).toBe('2027-01-17');
    expect(fmt(nextDueDate(d('2028-02-29'), 'YEARLY'))).toBe('2029-02-28');
  });
  it('ONE_TIME has no next cycle', () => {
    expect(nextDueDate(d('2026-10-17'), 'ONE_TIME')).toBeNull();
  });
  it('addMonths handles negative months across years', () => {
    expect(fmt(addMonths(d('2026-01-15'), -2))).toBe('2025-11-15');
  });
});

describe('billStatus (R8)', () => {
  const today = d('2026-11-11');
  const bill = (due: string, reminderDays = 3, isActive = true) => ({
    nextDueDate: d(due),
    reminderDays,
    isActive,
  });
  it('TC-BILL-01 due in 2 days → DUE_SOON', () => {
    expect(billStatus(bill('2026-11-13'), today)).toBe('DUE_SOON');
  });
  it('boundaries: d=-1 OVERDUE, d=0 and d=reminderDays DUE_SOON, d=reminderDays+1 UPCOMING', () => {
    expect(billStatus(bill('2026-11-10'), today)).toBe('OVERDUE');
    expect(billStatus(bill('2026-11-11'), today)).toBe('DUE_SOON');
    expect(billStatus(bill('2026-11-14'), today)).toBe('DUE_SOON');
    expect(billStatus(bill('2026-11-15'), today)).toBe('UPCOMING');
  });
  it('D1 / TC-BILL-02 a cycle due 2026-10-17 is OVERDUE on 2026-11-11, never "paid" by month', () => {
    expect(billStatus(bill('2026-10-17'), today)).toBe('OVERDUE');
    expect(daysBetween(today, d('2026-10-17'))).toBe(-25);
  });
  it('TC-BILL-05 inactive (paid one-time) → PAID', () => {
    expect(billStatus(bill('2026-10-17', 3, false), today)).toBe('PAID');
  });
});

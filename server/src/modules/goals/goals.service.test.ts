import { parseDate } from '@moneywise/shared';
import { describe, expect, it } from 'vitest';
import { goalPace, goalStatus, progressPct, remainingPaise } from './service';

const d = parseDate;
const today = d('2026-11-11');

describe('goal progress (R10)', () => {
  it('progress and remaining', () => {
    expect(progressPct(1_000_000, 10_000_000)).toBe(10);
    expect(progressPct(0, 10_000_000)).toBe(0);
    expect(remainingPaise(12_000_000, 10_000_000)).toBe(0);
  });
});

describe('goal pace (R11)', () => {
  it('TC-GOAL-01 Bike Down Payment: 50 days left, ₹60,000 per month', () => {
    const p = goalPace(0, 10_000_000, d('2026-12-31'), today);
    expect(p.daysLeft).toBe(50);
    expect(p.requiredPerMonthPaise).toBe(6_000_000);
  });
  it('no time left → whole remainder; nothing remaining → 0', () => {
    expect(goalPace(0, 100, d('2026-11-11'), today).requiredPerMonthPaise).toBe(100);
    expect(goalPace(100, 100, d('2026-12-31'), today).requiredPerMonthPaise).toBe(0);
  });
});

describe('goalStatus (R12)', () => {
  const base = { targetPaise: 10_000_000, avgMonthlySavingsPaise: 2_529_533 };
  it('D4 / TC-GOAL-02 0% saved, ₹60k/mo needed vs ₹25,295.33 saved → AT_RISK, not ON_TRACK', () => {
    expect(
      goalStatus({ ...base, savedPaise: 0, daysLeft: 50, requiredPerMonthPaise: 6_000_000 }),
    ).toBe('AT_RISK');
  });
  it('ON_TRACK when the user already saves at least the required pace', () => {
    expect(
      goalStatus({ ...base, savedPaise: 0, daysLeft: 90, requiredPerMonthPaise: 2_000_000 }),
    ).toBe('ON_TRACK');
  });
  it('precedence: COMPLETED > OVERDUE > DUE_SOON > AT_RISK', () => {
    const o = { ...base, requiredPerMonthPaise: 9_999_999 };
    expect(goalStatus({ ...o, savedPaise: 10_000_000, daysLeft: -5 })).toBe('COMPLETED');
    expect(goalStatus({ ...o, savedPaise: 0, daysLeft: -1 })).toBe('OVERDUE');
    expect(goalStatus({ ...o, savedPaise: 0, daysLeft: 0 })).toBe('DUE_SOON');
    expect(goalStatus({ ...o, savedPaise: 0, daysLeft: 30 })).toBe('DUE_SOON');
    expect(goalStatus({ ...o, savedPaise: 0, daysLeft: 31 })).toBe('AT_RISK');
  });
});

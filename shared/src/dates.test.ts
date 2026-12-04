import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatMonth,
  monthStart,
  nextMonthStart,
  parseDate,
  parseMonth,
} from './dates';

describe('parseMonth', () => {
  it('parses YYYY-MM', () => {
    expect(parseMonth('2026-11')).toEqual({ year: 2026, month: 11 });
  });

  it('rejects malformed months', () => {
    for (const bad of ['2026-13', '2026-00', '2026-1', '26-11', '2026-11-01', '', 'nov']) {
      expect(() => parseMonth(bad)).toThrow(RangeError);
    }
  });
});

describe('monthStart / nextMonthStart', () => {
  it('returns [first day, first day of next month) as UTC midnight', () => {
    expect(formatDate(monthStart('2026-09'))).toBe('2026-09-01');
    expect(formatDate(nextMonthStart('2026-09'))).toBe('2026-10-01');
  });

  it('rolls over the year boundary', () => {
    expect(formatDate(nextMonthStart('2026-12'))).toBe('2027-01-01');
  });

  it('accepts a Date or a full date string', () => {
    expect(formatDate(monthStart(new Date(Date.UTC(2026, 10, 11))))).toBe('2026-11-01');
    expect(formatDate(monthStart('2026-11-11'))).toBe('2026-11-01');
  });
});

describe('parseDate / formatDate', () => {
  it('round-trips a calendar date', () => {
    expect(formatDate(parseDate('2026-11-11'))).toBe('2026-11-11');
    expect(parseDate('2026-11-11').toISOString()).toBe('2026-11-11T00:00:00.000Z');
  });

  it('rejects impossible dates', () => {
    expect(() => parseDate('2026-02-30')).toThrow(RangeError);
    expect(() => parseDate('2026-13-01')).toThrow(RangeError);
    expect(() => parseDate('11/11/2026')).toThrow(RangeError);
  });

  it('accepts leap days only in leap years', () => {
    expect(formatDate(parseDate('2028-02-29'))).toBe('2028-02-29');
    expect(() => parseDate('2026-02-29')).toThrow(RangeError);
  });

  it('formatMonth gives YYYY-MM', () => {
    expect(formatMonth(parseDate('2026-11-11'))).toBe('2026-11');
  });
});

import { describe, expect, it } from 'vitest';
import { formatINR, toPaise, toRupees } from './money';

describe('toPaise', () => {
  it('converts 1234.56 to 123456 paise', () => {
    expect(toPaise(1234.56)).toBe(123456);
  });

  it('is exact for classic float traps', () => {
    expect(toPaise(0.1 + 0.2 - 0.2)).toBe(10);
    expect(toPaise(19.99)).toBe(1999);
    expect(toPaise(1.15)).toBe(115);
    expect(toPaise(8.2)).toBe(820);
  });

  it('handles whole rupees and zero', () => {
    expect(toPaise(505)).toBe(50500);
    expect(toPaise(0)).toBe(0);
    expect(Object.is(toPaise(-0), 0)).toBe(true);
  });

  it('handles negatives (goal contributions may be negative)', () => {
    expect(toPaise(-250.5)).toBe(-25050);
  });

  it('rejects more than 2 decimals and non-finite values', () => {
    expect(() => toPaise(1.005)).toThrow(RangeError);
    expect(() => toPaise(Number.NaN)).toThrow(RangeError);
    expect(() => toPaise(Infinity)).toThrow(RangeError);
  });
});

describe('toRupees', () => {
  it('converts paise to rupees', () => {
    expect(toRupees(123456)).toBe(1234.56);
    expect(toRupees(0)).toBe(0);
  });

  it('rejects non-integer paise', () => {
    expect(() => toRupees(10.5)).toThrow(RangeError);
  });
});

describe('formatINR', () => {
  it('formats 12048100 paise as ₹1,20,481 (Indian grouping)', () => {
    expect(formatINR(12048100)).toBe('₹1,20,481');
  });

  it('shows paise only when present', () => {
    expect(formatINR(123456)).toBe('₹1,234.56');
    expect(formatINR(100000)).toBe('₹1,000');
    expect(formatINR(5)).toBe('₹0.05');
    expect(formatINR(50)).toBe('₹0.50');
  });

  it('groups lakhs and crores', () => {
    expect(formatINR(0)).toBe('₹0');
    expect(formatINR(99900)).toBe('₹999');
    expect(formatINR(10000000)).toBe('₹1,00,000');
    // 100000000000 paise = ₹100 crore = ₹1,00,00,00,000
    expect(formatINR(100000000000)).toBe('₹1,00,00,00,000');
  });

  it('formats negatives with a leading minus', () => {
    expect(formatINR(-121600)).toBe('-₹1,216');
  });

  it('round-trips with toPaise', () => {
    expect(formatINR(toPaise(75886))).toBe('₹75,886');
  });
});

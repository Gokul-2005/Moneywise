import { describe, expect, it } from 'vitest';
import { budgetStatus, budgetSummary, buildInsights, usedPct } from './service';

const env = (category: string, limit: number, spent: number) => ({
  category,
  limitPaise: limit * 100,
  spentPaise: spent * 100,
});
const SEP = [
  env('Food Orders', 3000, 4216),
  env('Groceries', 3000, 2483),
  env('Entertainment', 3000, 1100),
  env('Instamart', 1500, 175),
];

describe('budgetStatus (R5)', () => {
  it('TC-BUD-02 79% is ON_TRACK, 80% NEAR, 100% NEAR, 101% OVER', () => {
    expect(budgetStatus(7900, 10000)).toBe('ON_TRACK');
    expect(budgetStatus(8000, 10000)).toBe('NEAR');
    expect(budgetStatus(10000, 10000)).toBe('NEAR');
    expect(budgetStatus(10100, 10000)).toBe('OVER');
  });
  it('TC-BUD-02 one paise either side of each boundary', () => {
    expect(budgetStatus(7999, 10000)).toBe('ON_TRACK');
    expect(budgetStatus(10001, 10000)).toBe('OVER');
    expect(budgetStatus(0, 10000)).toBe('ON_TRACK');
  });
  it('TC-BUD-02 usedPct has one decimal', () => {
    expect(usedPct(421600, 300000)).toBe(140.5);
    expect(usedPct(797400, 1050000)).toBe(75.9);
    expect(usedPct(100, 0)).toBe(0);
  });
});

describe('budgetSummary (R6)', () => {
  it('D6 / TC-BUD-03 reports unspent and overspent separately, never netted', () => {
    const s = budgetSummary(SEP);
    expect(s).toEqual({
      budgetedPaise: 1050000,
      spentPaise: 797400,
      unspentPaise: 374200,
      overspentPaise: 121600,
      usedPct: 75.9,
    });
    expect(Object.keys(s)).not.toContain('leftPaise');
  });
  it('an exactly-at-limit envelope is neither unspent nor overspent', () => {
    const s = budgetSummary([env('A', 100, 100)]);
    expect(s.unspentPaise).toBe(0);
    expect(s.overspentPaise).toBe(0);
  });
  it('empty month is all zeros', () => {
    expect(budgetSummary([])).toEqual({
      budgetedPaise: 0,
      spentPaise: 0,
      unspentPaise: 0,
      overspentPaise: 0,
      usedPct: 0,
    });
  });
});

describe('buildInsights (R7)', () => {
  it('D5 / TC-BUD-05 INFO names the most-left category in rupees and counts every under-limit envelope', () => {
    const info = buildInsights(SEP).find((i) => i.level === 'info');
    expect(info?.text).toContain('₹3,742 unspent across 3 categories');
    expect(info?.text).toContain('Most left in rupees: Entertainment (₹1,900)');
  });
  it('TC-BUD-06 DANGER for the over envelope and no praise while any envelope is over', () => {
    const insights = buildInsights(SEP);
    expect(insights.filter((i) => i.level === 'danger').map((i) => i.text)).toEqual([
      'Food Orders is over by ₹1,216',
    ]);
    expect(insights.some((i) => i.level === 'success')).toBe(false);
  });
  it('one DANGER per over envelope', () => {
    const d = buildInsights([env('A', 100, 150), env('B', 100, 120), env('C', 100, 10)]);
    expect(d.filter((i) => i.level === 'danger')).toHaveLength(2);
  });
  it('praise appears only when nothing is over', () => {
    const insights = buildInsights([env('A', 100, 10), env('B', 100, 100)]);
    expect(insights.some((i) => i.level === 'success')).toBe(true);
    expect(insights.some((i) => i.level === 'danger')).toBe(false);
  });
  it('no INFO when no envelope is under its limit; no insights for an empty month', () => {
    expect(buildInsights([env('A', 100, 100)]).some((i) => i.level === 'info')).toBe(false);
    expect(buildInsights([])).toEqual([]);
  });
  it('singular wording for one category', () => {
    const info = buildInsights([env('A', 100, 10)]).find((i) => i.level === 'info');
    expect(info?.text).toContain('across 1 category');
  });
});

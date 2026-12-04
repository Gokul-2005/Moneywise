import { describe, expect, it } from 'vitest';
import {
  budgetsQuerySchema,
  copyBudgetSchema,
  createBudgetSchema,
  updateBudgetSchema,
} from './budget';
import { dashboardQuerySchema } from './dashboard';

const CAT = '00000000-0000-4000-8000-000000000001';

describe('budget schemas', () => {
  it('accepts a valid envelope and rejects bad month, limit and category', () => {
    expect(
      createBudgetSchema.safeParse({ categoryId: CAT, month: '2026-09', limit: 3000 }).success,
    ).toBe(true);
    expect(
      createBudgetSchema.safeParse({ categoryId: CAT, month: '2026-13', limit: 3000 }).success,
    ).toBe(false);
    expect(
      createBudgetSchema.safeParse({ categoryId: CAT, month: '2026-09', limit: 0 }).success,
    ).toBe(false);
    expect(
      createBudgetSchema.safeParse({ categoryId: CAT, month: '2026-09', limit: 1.234 }).success,
    ).toBe(false);
    expect(
      createBudgetSchema.safeParse({ categoryId: 'x', month: '2026-09', limit: 5 }).success,
    ).toBe(false);
  });
  it('update needs a positive limit', () => {
    expect(updateBudgetSchema.safeParse({ limit: 10.5 }).success).toBe(true);
    expect(updateBudgetSchema.safeParse({ limit: -1 }).success).toBe(false);
  });
  it('copy rejects identical months', () => {
    expect(copyBudgetSchema.safeParse({ fromMonth: '2026-09', toMonth: '2026-10' }).success).toBe(
      true,
    );
    expect(copyBudgetSchema.safeParse({ fromMonth: '2026-09', toMonth: '2026-09' }).success).toBe(
      false,
    );
  });
  it('month query is optional and an empty string means "default"', () => {
    expect(budgetsQuerySchema.parse({})).toEqual({});
    expect(budgetsQuerySchema.parse({ month: '' })).toEqual({ month: undefined });
    expect(dashboardQuerySchema.safeParse({ month: '2026-9' }).success).toBe(false);
    expect(dashboardQuerySchema.parse({ month: '2026-09' })).toEqual({ month: '2026-09' });
  });
});

import { describe, expect, it } from 'vitest';
import { CATEGORY_PALETTE, CATEGORY_ICONS, RESERVED_COLORS } from '../palette';
import { createCategorySchema } from './category';
import { csvRowSchema, transactionInputSchema, transactionQuerySchema } from './transaction';

// Icons of the docs/03 default categories (+ seed extras): the allow-list must cover them.
const DEFAULT_ICONS = [
  'home',
  'utensils',
  'bike',
  'shopping-basket',
  'car',
  'heart-pulse',
  'shopping-bag',
  'zap',
  'graduation-cap',
  'clapperboard',
  'repeat',
  'tag',
  'briefcase',
  'laptop',
  'trending-up',
  'gift',
  'circle-plus',
  'heart',
  'package',
];

const uuid = '11111111-1111-4111-8111-111111111111';
const base = { type: 'EXPENSE', title: 'Tea', amount: 10, categoryId: uuid, txnDate: '2026-11-11' };

describe('palette', () => {
  it('has 24 unique colours, none reserved', () => {
    expect(CATEGORY_PALETTE).toHaveLength(24);
    expect(new Set(CATEGORY_PALETTE).size).toBe(24);
    for (const r of RESERVED_COLORS) expect(CATEGORY_PALETTE).not.toContain(r);
  });
  it('allows every default category icon', () => {
    for (const i of DEFAULT_ICONS) expect(CATEGORY_ICONS).toContain(i);
  });
});

describe('createCategorySchema', () => {
  it('defaults icon to tag and upper-cases the colour', () => {
    const r = createCategorySchema.parse({ type: 'EXPENSE', name: ' Pets ', color: '#f43f5e' });
    expect(r).toEqual({ type: 'EXPENSE', name: 'Pets', color: '#F43F5E', icon: 'tag' });
  });
  it('rejects bad colour, unknown icon and empty name', () => {
    expect(
      createCategorySchema.safeParse({ type: 'EXPENSE', name: '', color: 'red' }).success,
    ).toBe(false);
    expect(
      createCategorySchema.safeParse({ type: 'EXPENSE', name: 'x', color: '#000000', icon: 'nope' })
        .success,
    ).toBe(false);
  });
});

describe('transactionInputSchema', () => {
  it('TC-TXN-02 rejects 0 and negative amounts', () => {
    for (const amount of [0, -5]) {
      const r = transactionInputSchema.safeParse({ ...base, amount });
      expect(r.success).toBe(false);
      if (!r.success) expect(r.error.issues[0]?.message).toBe('Must be greater than 0');
    }
  });
  it('TC-TXN-03 requires a category', () => {
    const r = transactionInputSchema.safeParse({ ...base, categoryId: '' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toBe('Category is required');
  });
  it('TC-TXN-14 accepts 1234.56 and rejects 3 decimals', () => {
    expect(transactionInputSchema.parse({ ...base, amount: 1234.56 }).amount).toBe(1234.56);
    expect(transactionInputSchema.safeParse({ ...base, amount: 1.234 }).success).toBe(false);
  });
  it('rejects impossible dates', () => {
    expect(transactionInputSchema.safeParse({ ...base, txnDate: '2026-02-30' }).success).toBe(
      false,
    );
  });
});

describe('transactionQuerySchema', () => {
  it('applies defaults and drops empty strings', () => {
    const q = transactionQuerySchema.parse({ type: '', search: '  ', from: '' });
    expect(q).toMatchObject({ page: 1, limit: 25 });
    expect(q.type).toBeUndefined();
    expect(q.search).toBeUndefined();
  });
  it('caps limit at 100 and rejects from > to', () => {
    expect(transactionQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(transactionQuerySchema.safeParse({ from: '2026-09-15', to: '2026-09-01' }).success).toBe(
      false,
    );
  });
});

describe('csvRowSchema', () => {
  const row = {
    date: '2026-09-01',
    type: 'expense',
    category: 'Groceries',
    title: 'Milk',
    amount: '60.50',
    note: '',
  };
  it('parses a valid row', () => {
    expect(csvRowSchema.parse(row)).toMatchObject({
      type: 'EXPENSE',
      amount: 60.5,
      note: undefined,
    });
  });
  it('rejects bad amount, type and date', () => {
    expect(csvRowSchema.safeParse({ ...row, amount: '-5' }).success).toBe(false);
    expect(csvRowSchema.safeParse({ ...row, amount: '1,200' }).success).toBe(false);
    expect(csvRowSchema.safeParse({ ...row, type: 'transfer' }).success).toBe(false);
    expect(csvRowSchema.safeParse({ ...row, date: '01/09/2026' }).success).toBe(false);
  });
});

describe('createCategorySchema icon placeholder', () => {
  it('treats an empty icon (placeholder) as the default "tag"', () => {
    expect(
      createCategorySchema.parse({ type: 'EXPENSE', name: 'x', color: '#0D9488', icon: '' }).icon,
    ).toBe('tag');
  });
});

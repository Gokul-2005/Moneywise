import type { CategoryDto, TransactionDto, TransactionListResponse } from '@moneywise/shared';

export const cat = (over: Partial<CategoryDto> & { id: string; name: string }): CategoryDto => ({
  type: 'EXPENSE',
  color: '#0D9488',
  icon: 'tag',
  isDefault: false,
  transactionCount: 0,
  ...over,
});

export const CATS: CategoryDto[] = [
  cat({
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Food Orders',
    color: '#D946EF',
    icon: 'bike',
    transactionCount: 2,
  }),
  cat({
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Groceries',
    color: '#84CC16',
    icon: 'shopping-basket',
  }),
  cat({
    id: '00000000-0000-4000-8000-000000000003',
    name: 'Salary',
    type: 'INCOME',
    color: '#16A34A',
    icon: 'briefcase',
    transactionCount: 1,
  }),
];

export const txn = (over: Partial<TransactionDto> = {}): TransactionDto => ({
  id: '10000000-0000-4000-8000-000000000001',
  type: 'EXPENSE',
  title: 'Merry World snacks',
  amount: 505,
  txnDate: '2026-09-13',
  note: null,
  source: 'MANUAL',
  category: { id: CATS[0]!.id, name: 'Food Orders', color: '#D946EF', icon: 'bike' },
  ...over,
});

export const listOf = (
  data: TransactionDto[],
  extra: Partial<TransactionListResponse> = {},
): TransactionListResponse => ({
  data,
  meta: { total: data.length, page: 1, limit: 25 },
  sums: { income: 0, expenses: data.reduce((s, t) => s + t.amount, 0) },
  ...extra,
});

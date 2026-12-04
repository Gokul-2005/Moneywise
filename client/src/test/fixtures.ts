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

// ---- Sprint 3: budgets + dashboard (rupees, as the API returns them) ----
import type { BudgetsResponse, DashboardSummaryDto, EnvelopeDto } from '@moneywise/shared';

export const envelope = (
  over: Partial<EnvelopeDto> & { category: string; limit: number; spent: number },
): EnvelopeDto => {
  const usedPct = Math.round((over.spent * 1000) / over.limit) / 10;
  return {
    id: `env-${over.category}`,
    categoryId: `cat-${over.category}`,
    color: '#0D9488',
    icon: 'tag',
    remaining: over.limit - over.spent,
    usedPct,
    status: usedPct > 100 ? 'OVER' : usedPct >= 80 ? 'NEAR' : 'ON_TRACK',
    ...over,
  };
};

export const SEP_BUDGET: BudgetsResponse = {
  month: '2026-09',
  isCurrentMonth: false,
  summary: { budgeted: 10500, spent: 7974, unspent: 3742, overspent: 1216, usedPct: 75.9 },
  envelopes: [
    envelope({ category: 'Food Orders', limit: 3000, spent: 4216, color: '#D946EF' }),
    envelope({ category: 'Groceries', limit: 3000, spent: 2483, color: '#84CC16' }),
    envelope({ category: 'Entertainment', limit: 3000, spent: 1100, color: '#8B5CF6' }),
    envelope({ category: 'Instamart', limit: 1500, spent: 175, color: '#EF4444' }),
  ],
  insights: [
    { level: 'danger', text: 'Food Orders is over by ₹1,216' },
    {
      level: 'info',
      text: '₹3,742 unspent across 3 categories. Most left in rupees: Entertainment (₹1,900)',
    },
  ],
  unbudgetedCategories: [
    { id: '00000000-0000-4000-8000-0000000000a1', name: 'Housing', color: '#0D9488', icon: 'home' },
    { id: '00000000-0000-4000-8000-0000000000a2', name: 'Amma', color: '#EC4899', icon: 'heart' },
  ],
};

export const NOV_BUDGET: BudgetsResponse = {
  month: '2026-11',
  isCurrentMonth: true,
  summary: { budgeted: 0, spent: 0, unspent: 0, overspent: 0, usedPct: 0 },
  envelopes: [],
  insights: [],
  unbudgetedCategories: SEP_BUDGET.unbudgetedCategories,
};

export const dashboard = (over: Partial<DashboardSummaryDto> = {}): DashboardSummaryDto => ({
  month: '2026-11',
  isCurrentMonth: true,
  totals: {
    income: 120481,
    expenses: 44595,
    net: 75886,
    savingsRate: 63,
    transactionCount: 39,
    categoryCount: 19,
  },
  monthTotals: { income: 0, expenses: 0, net: 0 },
  budget: NOV_BUDGET,
  monthlyOverview: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map(
    (month) => ({
      month,
      income: month === '2026-10' ? 61600 : 0,
      expenses: 0,
      net: month === '2026-10' ? 61600 : 0,
    }),
  ),
  expenseBreakdown: [
    { name: 'Amma', color: '#EC4899', count: 1, amount: 20000, pct: 44.8 },
    { name: 'Others', color: '#94A3B8', count: 4, amount: 1955, pct: 4.4 },
  ],
  incomeBreakdown: [{ name: 'Salary', color: '#16A34A', count: 2, amount: 120481, pct: 100 }],
  recentTransactions: [txn()],
  goals: { totalSaved: 0, totalTarget: 0, items: [] },
  bills: { nextDue: [], totalUnpaid: 0, overdueCount: 0 },
  ...over,
});

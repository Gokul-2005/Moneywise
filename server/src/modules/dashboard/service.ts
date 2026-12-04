import { formatMonth, monthStart, nextMonthStart, parseMonth } from '@moneywise/shared';
import type { Prisma, TxnType } from '@prisma/client';
import { today } from '../../utils/clock';
import { prisma } from '../../utils/prisma';
import { getBudgets, type BudgetsResult } from '../budgets/service';

/** All amounts INTEGER PAISE; the controller converts to rupees. */
export interface BreakdownRow {
  name: string;
  color: string;
  count: number;
  amountPaise: number;
  pct: number;
}
export interface MonthFigures {
  incomePaise: number;
  expensesPaise: number;
  netPaise: number;
}
export interface Totals extends MonthFigures {
  savingsRate: number;
  transactionCount: number;
  categoryCount: number;
}

export const OTHERS_COLOR = '#94A3B8';
export const BREAKDOWN_TOP = 6;
const OVERVIEW_MONTHS = 6;
const RECENT_LIMIT = 10;

const withCategory = {
  category: { select: { id: true, name: true, color: true, icon: true } },
} satisfies Prisma.TransactionInclude;
export type RecentRow = Prisma.TransactionGetPayload<{ include: typeof withCategory }>;

/** R2: net ÷ income × 100, one decimal, 0 when there is no income. Integer maths. */
export function savingsRate(incomePaise: number, netPaise: number): number {
  if (incomePaise <= 0) return 0;
  return Math.round((netPaise * 1000) / incomePaise) / 10;
}

/**
 * R13: top 6 categories by amount plus one "Others" row (omitted when empty).
 * Percentages are of the grand total at one decimal and always sum to 100.0 (D8).
 */
export function buildBreakdown(
  rows: { name: string; color: string; count: number; amountPaise: number }[],
): BreakdownRow[] {
  const positive = rows
    .filter((r) => r.amountPaise > 0)
    .sort((a, b) => b.amountPaise - a.amountPaise || a.name.localeCompare(b.name));
  const total = positive.reduce((s, r) => s + r.amountPaise, 0);
  if (total === 0) return [];

  const top = positive.slice(0, BREAKDOWN_TOP);
  const rest = positive.slice(BREAKDOWN_TOP);
  const out = top.map((r) => ({ ...r }));
  if (rest.length > 0) {
    out.push({
      name: 'Others',
      color: OTHERS_COLOR,
      count: rest.reduce((s, r) => s + r.count, 0),
      amountPaise: rest.reduce((s, r) => s + r.amountPaise, 0),
    });
  }

  // Tenths of a percent as integers; any rounding drift lands on the largest row.
  const tenths = out.map((r) => Math.round((r.amountPaise * 1000) / total));
  const drift = 1000 - tenths.reduce((s, t) => s + t, 0);
  tenths[0] = (tenths[0] ?? 0) + drift;
  return out.map((r, i) => ({ ...r, pct: (tenths[i] ?? 0) / 10 }));
}

/** The `count` months ending at `month` (inclusive), oldest first, as "YYYY-MM". Integer month maths. */
export function monthsEndingAt(month: string, count: number): string[] {
  const { year, month: m } = parseMonth(month);
  const endIndex = year * 12 + (m - 1);
  return Array.from({ length: count }, (_, i) => {
    const index = endIndex - (count - 1 - i);
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
  });
}

function figures(rows: { type: TxnType; sum: number }[]): MonthFigures {
  const incomePaise = rows.filter((r) => r.type === 'INCOME').reduce((s, r) => s + r.sum, 0);
  const expensesPaise = rows.filter((r) => r.type === 'EXPENSE').reduce((s, r) => s + r.sum, 0);
  return { incomePaise, expensesPaise, netPaise: incomePaise - expensesPaise };
}

export interface DashboardResult {
  month: string;
  isCurrentMonth: boolean;
  totals: Totals;
  monthTotals: MonthFigures;
  budget: BudgetsResult;
  monthlyOverview: (MonthFigures & { month: string })[];
  expenseBreakdown: BreakdownRow[];
  incomeBreakdown: BreakdownRow[];
  recent: RecentRow[];
  // TODO(Sprint 4): real goal and bill summaries (R8–R12). Placeholders keep the contract stable.
  goals: { totalSavedPaise: number; totalTargetPaise: number };
  bills: { totalUnpaidPaise: number; overdueCount: number };
}

export async function getSummary(userId: string, month?: string): Promise<DashboardResult> {
  const key = month ?? formatMonth(today());
  const from = monthStart(key);
  const to = nextMonthStart(key);
  const months = monthsEndingAt(key, OVERVIEW_MONTHS);
  const overviewFrom = monthStart(months[0] as string);

  const [allTime, monthRows, overviewTxns, byCategory, categories, counts, recent, budget] =
    await Promise.all([
      prisma.transaction.groupBy({
        by: ['type'],
        where: { userId },
        _sum: { amountPaise: true },
        _count: { _all: true },
      }),
      prisma.transaction.groupBy({
        by: ['type'],
        where: { userId, txnDate: { gte: from, lt: to } },
        _sum: { amountPaise: true },
      }),
      prisma.transaction.findMany({
        where: { userId, txnDate: { gte: overviewFrom, lt: to } },
        select: { txnDate: true, type: true, amountPaise: true },
      }),
      prisma.transaction.groupBy({
        by: ['categoryId', 'type'],
        where: { userId },
        _sum: { amountPaise: true },
        _count: { _all: true },
      }),
      prisma.category.findMany({
        where: { userId },
        select: { id: true, name: true, color: true },
      }),
      prisma.category.count({ where: { userId } }),
      prisma.transaction.findMany({
        where: { userId },
        include: withCategory,
        orderBy: [{ txnDate: 'desc' }, { createdAt: 'desc' }],
        take: RECENT_LIMIT,
      }),
      getBudgets(userId, key),
    ]);

  const totalsFig = figures(allTime.map((r) => ({ type: r.type, sum: r._sum.amountPaise ?? 0 })));
  const transactionCount = allTime.reduce((s, r) => s + r._count._all, 0);

  const overview = new Map<string, TxnTally>(months.map((m) => [m, { INCOME: 0, EXPENSE: 0 }]));
  for (const t of overviewTxns) {
    const bucket = overview.get(formatMonth(t.txnDate));
    if (bucket) bucket[t.type] += t.amountPaise;
  }

  const catById = new Map(categories.map((c) => [c.id, c]));
  const breakdownFor = (type: TxnType) =>
    buildBreakdown(
      byCategory
        .filter((r) => r.type === type)
        .map((r) => {
          const c = catById.get(r.categoryId);
          return {
            name: c?.name ?? 'Unknown',
            color: c?.color ?? OTHERS_COLOR,
            count: r._count._all,
            amountPaise: r._sum.amountPaise ?? 0,
          };
        }),
    );

  return {
    month: key,
    isCurrentMonth: key === formatMonth(today()),
    totals: {
      ...totalsFig,
      savingsRate: savingsRate(totalsFig.incomePaise, totalsFig.netPaise),
      transactionCount,
      categoryCount: counts,
    },
    monthTotals: figures(monthRows.map((r) => ({ type: r.type, sum: r._sum.amountPaise ?? 0 }))),
    budget,
    monthlyOverview: months.map((m) => {
      const b = overview.get(m) as TxnTally;
      return {
        month: m,
        incomePaise: b.INCOME,
        expensesPaise: b.EXPENSE,
        netPaise: b.INCOME - b.EXPENSE,
      };
    }),
    expenseBreakdown: breakdownFor('EXPENSE'),
    incomeBreakdown: breakdownFor('INCOME'),
    recent,
    goals: { totalSavedPaise: 0, totalTargetPaise: 0 },
    bills: { totalUnpaidPaise: 0, overdueCount: 0 },
  };
}

type TxnTally = Record<TxnType, number>;

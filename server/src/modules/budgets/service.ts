import { formatINR, formatMonth, monthStart, nextMonthStart } from '@moneywise/shared';
import { today } from '../../utils/clock';
import { AppError } from '../../utils/errors';
import { prisma } from '../../utils/prisma';

export type BudgetStatus = 'ON_TRACK' | 'NEAR' | 'OVER';

/** Everything below is INTEGER PAISE (CLAUDE.md rule 1). */
export interface Envelope {
  id: string;
  categoryId: string;
  category: string;
  color: string;
  icon: string;
  limitPaise: number;
  spentPaise: number;
  remainingPaise: number;
  /** One decimal, e.g. 140.5 */
  usedPct: number;
  status: BudgetStatus;
}
export interface BudgetSummary {
  budgetedPaise: number;
  spentPaise: number;
  unspentPaise: number;
  overspentPaise: number;
  usedPct: number;
}
export interface Insight {
  level: 'danger' | 'info' | 'success';
  text: string;
}
export interface BudgetsResult {
  month: string;
  isCurrentMonth: boolean;
  summary: BudgetSummary;
  envelopes: Envelope[];
  insights: Insight[];
  unbudgetedCategories: { id: string; name: string; color: string; icon: string }[];
}

/** spent ÷ limit × 100 rounded to one decimal, integer maths only. 0 when limit is 0. */
export function usedPct(spentPaise: number, limitPaise: number): number {
  if (limitPaise <= 0) return 0;
  return Math.round((spentPaise * 1000) / limitPaise) / 10;
}

/** R5. Boundaries compared as integers so 80% and 100% exactly never drift: <80 / 80–100 / >100. */
export function budgetStatus(spentPaise: number, limitPaise: number): BudgetStatus {
  if (spentPaise > limitPaise) return 'OVER';
  if (spentPaise * 100 >= limitPaise * 80) return 'NEAR';
  return 'ON_TRACK';
}

type EnvelopeInput = Pick<Envelope, 'limitPaise' | 'spentPaise'>;

/** R6. Never a single netted "left" (D6): unspent and overspent are separate. */
export function budgetSummary(envelopes: EnvelopeInput[]): BudgetSummary {
  let budgetedPaise = 0;
  let spentPaise = 0;
  let unspentPaise = 0;
  let overspentPaise = 0;
  for (const e of envelopes) {
    budgetedPaise += e.limitPaise;
    spentPaise += e.spentPaise;
    if (e.spentPaise < e.limitPaise) unspentPaise += e.limitPaise - e.spentPaise;
    else if (e.spentPaise > e.limitPaise) overspentPaise += e.spentPaise - e.limitPaise;
  }
  return {
    budgetedPaise,
    spentPaise,
    unspentPaise,
    overspentPaise,
    usedPct: usedPct(spentPaise, budgetedPaise),
  };
}

/** R7. Built only from R5/R6 results; amounts are always rupees, never mixed with percentages (D5). */
export function buildInsights(
  envelopes: Pick<Envelope, 'category' | 'limitPaise' | 'spentPaise'>[],
): Insight[] {
  const insights: Insight[] = [];
  const over = envelopes
    .filter((e) => e.spentPaise > e.limitPaise)
    .sort((a, b) => b.spentPaise - b.limitPaise - (a.spentPaise - a.limitPaise));
  for (const e of over) {
    insights.push({
      level: 'danger',
      text: `${e.category} is over by ${formatINR(e.spentPaise - e.limitPaise)}`,
    });
  }

  // Every envelope under its limit counts, including ones the user has barely touched.
  const under = envelopes.filter((e) => e.spentPaise < e.limitPaise);
  if (under.length > 0) {
    const unspent = under.reduce((s, e) => s + (e.limitPaise - e.spentPaise), 0);
    const most = under.reduce((best, e) =>
      e.limitPaise - e.spentPaise > best.limitPaise - best.spentPaise ? e : best,
    );
    const n = under.length;
    insights.push({
      level: 'info',
      text:
        `${formatINR(unspent)} unspent across ${n} ${n === 1 ? 'category' : 'categories'}. ` +
        `Most left in rupees: ${most.category} (${formatINR(most.limitPaise - most.spentPaise)})`,
    });
  }

  // Praise only when nothing is over (TC-BUD-06).
  if (over.length === 0 && envelopes.length > 0) {
    const { budgetedPaise, unspentPaise } = budgetSummary(envelopes);
    const unspentPct = budgetedPaise > 0 ? Math.round((unspentPaise * 100) / budgetedPaise) : 0;
    insights.push({
      level: 'success',
      text: `Great discipline — ${unspentPct}% of your budget is unspent. Keep it up!`,
    });
  }
  return insights;
}

const monthKey = (month?: string): string => month ?? formatMonth(today());

/** Budget view for one month (R4–R7). `isCurrentMonth` is computed here from today() (D2). */
export async function getBudgets(userId: string, month?: string): Promise<BudgetsResult> {
  const key = monthKey(month);
  const from = monthStart(key);
  const to = nextMonthStart(key);

  const [budgets, spend, expenseCategories] = await Promise.all([
    prisma.budget.findMany({
      where: { userId, month: from },
      include: { category: { select: { name: true, color: true, icon: true } } },
    }),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { userId, type: 'EXPENSE', txnDate: { gte: from, lt: to } },
      _sum: { amountPaise: true },
    }),
    prisma.category.findMany({
      where: { userId, type: 'EXPENSE' },
      select: { id: true, name: true, color: true, icon: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  const spentBy = new Map(spend.map((s) => [s.categoryId, s._sum.amountPaise ?? 0]));
  const envelopes: Envelope[] = budgets
    .map((b) => {
      const spentPaise = spentBy.get(b.categoryId) ?? 0;
      return {
        id: b.id,
        categoryId: b.categoryId,
        category: b.category.name,
        color: b.category.color,
        icon: b.category.icon,
        limitPaise: b.limitPaise,
        spentPaise,
        remainingPaise: b.limitPaise - spentPaise,
        usedPct: usedPct(spentPaise, b.limitPaise),
        status: budgetStatus(spentPaise, b.limitPaise),
      };
    })
    .sort((a, b) => b.usedPct - a.usedPct || a.category.localeCompare(b.category));

  const budgeted = new Set(budgets.map((b) => b.categoryId));
  return {
    month: key,
    isCurrentMonth: key === formatMonth(today()),
    summary: budgetSummary(envelopes),
    envelopes,
    insights: buildInsights(envelopes),
    unbudgetedCategories: expenseCategories.filter((c) => !budgeted.has(c.id)),
  };
}

export interface BudgetRow {
  id: string;
  categoryId: string;
  month: string;
  limitPaise: number;
}

export async function createBudget(
  userId: string,
  input: { categoryId: string; month: string; limitPaise: number },
): Promise<BudgetRow> {
  const category = await prisma.category.findFirst({
    where: { id: input.categoryId, userId },
    select: { type: true },
  });
  if (!category) throw new AppError(404, 'NOT_FOUND', 'Category not found');
  if (category.type !== 'EXPENSE') {
    throw new AppError(422, 'CATEGORY_TYPE_MISMATCH', 'Budgets can only use expense categories');
  }
  const month = monthStart(input.month);
  const dup = await prisma.budget.findFirst({
    where: { userId, categoryId: input.categoryId, month },
    select: { id: true },
  });
  if (dup) throw new AppError(409, 'DUPLICATE', 'This category already has a budget this month');
  const row = await prisma.budget.create({
    data: { userId, categoryId: input.categoryId, month, limitPaise: input.limitPaise },
  });
  return { id: row.id, categoryId: row.categoryId, month: input.month, limitPaise: row.limitPaise };
}

async function findOwned(userId: string, id: string) {
  const row = await prisma.budget.findFirst({ where: { id, userId } });
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Budget not found');
  return row;
}

export async function updateBudget(
  userId: string,
  id: string,
  limitPaise: number,
): Promise<BudgetRow> {
  const existing = await findOwned(userId, id);
  const row = await prisma.budget.update({ where: { id: existing.id }, data: { limitPaise } });
  return {
    id: row.id,
    categoryId: row.categoryId,
    month: formatMonth(row.month),
    limitPaise: row.limitPaise,
  };
}

export async function deleteBudget(userId: string, id: string): Promise<void> {
  const existing = await findOwned(userId, id);
  await prisma.budget.delete({ where: { id: existing.id } });
}

/** Copies only categories not yet budgeted in `toMonth`; never overwrites (TC-BUD-07). */
export async function copyBudgets(
  userId: string,
  fromMonth: string,
  toMonth: string,
): Promise<{ created: number }> {
  const from = monthStart(fromMonth);
  const to = monthStart(toMonth);
  return prisma.$transaction(async (tx) => {
    const [source, existing] = await Promise.all([
      tx.budget.findMany({ where: { userId, month: from } }),
      tx.budget.findMany({ where: { userId, month: to }, select: { categoryId: true } }),
    ]);
    const taken = new Set(existing.map((b) => b.categoryId));
    const data = source
      .filter((b) => !taken.has(b.categoryId))
      .map((b) => ({ userId, categoryId: b.categoryId, month: to, limitPaise: b.limitPaise }));
    if (data.length === 0) return { created: 0 };
    const res = await tx.budget.createMany({ data, skipDuplicates: true });
    return { created: res.count };
  });
}

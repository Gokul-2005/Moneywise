import type { Prisma } from '@prisma/client';
import {
  addMonths,
  monthStart,
  parseDate,
  type GoalInput,
  type GoalStatus,
} from '@moneywise/shared';
import { nowInstant, today } from '../../utils/clock';
import { AppError } from '../../utils/errors';
import { prisma } from '../../utils/prisma';
import { daysBetween } from '../bills/service';

/** Everything below is INTEGER PAISE (CLAUDE.md rule 1). */

/** R10. progressPct = saved ÷ target × 100, one decimal, integer maths. Not clamped (110% is real). */
export function progressPct(savedPaise: number, targetPaise: number): number {
  if (targetPaise <= 0) return 0;
  return Math.round((Math.max(savedPaise, 0) * 1000) / targetPaise) / 10;
}

export function remainingPaise(savedPaise: number, targetPaise: number): number {
  return Math.max(targetPaise - savedPaise, 0);
}

export interface Pace {
  daysLeft: number;
  /** Paise per month still needed; 0 once the goal is met. */
  requiredPerMonthPaise: number;
}

/**
 * R11. monthsLeft = daysLeft ÷ 30; required = remaining ÷ monthsLeft = remaining × 30 ÷ daysLeft.
 * With no time left (daysLeft ≤ 0) the whole remainder is "needed now".
 */
export function goalPace(
  savedPaise: number,
  targetPaise: number,
  targetDate: Date,
  todayDate: Date,
): Pace {
  const daysLeft = daysBetween(todayDate, targetDate);
  const remaining = remainingPaise(savedPaise, targetPaise);
  if (remaining === 0) return { daysLeft, requiredPerMonthPaise: 0 };
  if (daysLeft <= 0) return { daysLeft, requiredPerMonthPaise: remaining };
  return { daysLeft, requiredPerMonthPaise: Math.round((remaining * 30) / daysLeft) };
}

/**
 * R12, in order: COMPLETED → OVERDUE → DUE_SOON (≤ 30 days) → AT_RISK (needs more per month than
 * the user has been saving) → ON_TRACK. A 0% goal needing ₹60k/month is never "on track" (D4).
 */
export function goalStatus(args: {
  savedPaise: number;
  targetPaise: number;
  daysLeft: number;
  requiredPerMonthPaise: number;
  avgMonthlySavingsPaise: number;
}): GoalStatus {
  if (args.savedPaise >= args.targetPaise) return 'COMPLETED';
  if (args.daysLeft < 0) return 'OVERDUE';
  if (args.daysLeft <= 30) return 'DUE_SOON';
  if (args.requiredPerMonthPaise > args.avgMonthlySavingsPaise) return 'AT_RISK';
  return 'ON_TRACK';
}

export const NEEDS_ATTENTION: readonly GoalStatus[] = ['AT_RISK', 'DUE_SOON', 'OVERDUE'];

/**
 * R11. Mean of (income − expense) over the 3 COMPLETED calendar months before today's month.
 * Months without transactions count as 0, so it is simply (window net) ÷ 3. Rounded to whole paise.
 */
export async function avgMonthlySavings(userId: string, todayDate: Date): Promise<number> {
  const to = monthStart(todayDate);
  const from = addMonths(to, -3);
  const rows = await prisma.transaction.groupBy({
    by: ['type'],
    where: { userId, txnDate: { gte: from, lt: to } },
    _sum: { amountPaise: true },
  });
  let net = 0;
  for (const r of rows) net += (r.type === 'INCOME' ? 1 : -1) * (r._sum.amountPaise ?? 0);
  return Math.round(net / 3);
}

export type GoalRow = Prisma.GoalGetPayload<object>;
export type ContributionRow = Prisma.GoalContributionGetPayload<object>;

export interface GoalView {
  goal: GoalRow;
  savedPaise: number;
  remainingPaise: number;
  progressPct: number;
  daysLeft: number;
  requiredPerMonthPaise: number;
  status: GoalStatus;
  contributionCount: number;
}

export interface GoalsResult {
  items: GoalView[];
  counts: { all: number } & Record<GoalStatus, number>;
  summary: {
    totalSavedPaise: number;
    totalTargetPaise: number;
    active: number;
    completed: number;
    needsAttention: number;
    avgMonthlySavingsPaise: number;
  };
}

function buildView(goal: GoalRow, saved: number, count: number, avg: number, t: Date): GoalView {
  const pace = goalPace(saved, goal.targetPaise, goal.targetDate, t);
  return {
    goal,
    savedPaise: saved,
    remainingPaise: remainingPaise(saved, goal.targetPaise),
    progressPct: progressPct(saved, goal.targetPaise),
    daysLeft: pace.daysLeft,
    requiredPerMonthPaise: pace.requiredPerMonthPaise,
    status: goalStatus({
      savedPaise: saved,
      targetPaise: goal.targetPaise,
      daysLeft: pace.daysLeft,
      requiredPerMonthPaise: pace.requiredPerMonthPaise,
      avgMonthlySavingsPaise: avg,
    }),
    contributionCount: count,
  };
}

async function loadViews(userId: string, t: Date) {
  const [goals, avg] = await Promise.all([
    prisma.goal.findMany({ where: { userId }, orderBy: [{ targetDate: 'asc' }, { name: 'asc' }] }),
    avgMonthlySavings(userId, t),
  ]);
  const sums = goals.length
    ? await prisma.goalContribution.groupBy({
        by: ['goalId'],
        where: { goalId: { in: goals.map((g) => g.id) } },
        _sum: { amountPaise: true },
        _count: { _all: true },
      })
    : [];
  const byGoal = new Map(sums.map((s) => [s.goalId, s]));
  const views = goals.map((g) => {
    const s = byGoal.get(g.id);
    return buildView(g, s?._sum.amountPaise ?? 0, s?._count._all ?? 0, avg, t);
  });
  return { views, avg };
}

export async function listGoals(userId: string, status?: GoalStatus): Promise<GoalsResult> {
  const { views, avg } = await loadViews(userId, today());
  const counts = {
    all: views.length,
    COMPLETED: 0,
    OVERDUE: 0,
    DUE_SOON: 0,
    AT_RISK: 0,
    ON_TRACK: 0,
  };
  let totalSavedPaise = 0;
  let totalTargetPaise = 0;
  for (const v of views) {
    counts[v.status] += 1;
    totalSavedPaise += v.savedPaise;
    totalTargetPaise += v.goal.targetPaise;
  }
  return {
    items: status ? views.filter((v) => v.status === status) : views,
    counts,
    summary: {
      totalSavedPaise,
      totalTargetPaise,
      active: views.length - counts.COMPLETED,
      completed: counts.COMPLETED,
      needsAttention: counts.AT_RISK + counts.DUE_SOON + counts.OVERDUE,
      avgMonthlySavingsPaise: avg,
    },
  };
}

/** Dashboard widget. */
export async function getGoalsSummary(userId: string, todayDate: Date) {
  const { views } = await loadViews(userId, todayDate);
  return {
    totalSavedPaise: views.reduce((s, v) => s + v.savedPaise, 0),
    totalTargetPaise: views.reduce((s, v) => s + v.goal.targetPaise, 0),
    items: views,
  };
}

async function findOwned(userId: string, id: string): Promise<GoalRow> {
  const goal = await prisma.goal.findFirst({ where: { id, userId } });
  if (!goal) throw new AppError(404, 'NOT_FOUND', 'Goal not found');
  return goal;
}

export async function getGoal(userId: string, id: string): Promise<GoalView> {
  const goal = await findOwned(userId, id);
  const t = today();
  const [agg, avg] = await Promise.all([
    prisma.goalContribution.aggregate({
      where: { goalId: id },
      _sum: { amountPaise: true },
      _count: { _all: true },
    }),
    avgMonthlySavings(userId, t),
  ]);
  return buildView(goal, agg._sum.amountPaise ?? 0, agg._count._all, avg, t);
}

type GoalWrite = Omit<GoalInput, 'target'> & { targetPaise: number };

export async function createGoal(userId: string, input: GoalWrite): Promise<GoalView> {
  const row = await prisma.goal.create({
    data: {
      userId,
      name: input.name,
      goalType: input.goalType ?? null,
      icon: input.icon ?? null,
      targetPaise: input.targetPaise,
      targetDate: parseDate(input.targetDate),
    },
  });
  return getGoal(userId, row.id);
}

export async function updateGoal(userId: string, id: string, input: GoalWrite): Promise<GoalView> {
  await findOwned(userId, id);
  await prisma.$transaction(async (tx) => {
    await tx.goal.update({
      where: { id },
      data: {
        name: input.name,
        goalType: input.goalType ?? null,
        icon: input.icon ?? null,
        targetPaise: input.targetPaise,
        targetDate: parseDate(input.targetDate),
      },
    });
    await syncCompletedAt(tx, id);
  });
  return getGoal(userId, id);
}

export async function deleteGoal(userId: string, id: string): Promise<void> {
  await findOwned(userId, id);
  await prisma.goal.delete({ where: { id } });
}

/** Set `completed_at` when saved crosses the target, clear it when it drops back below. */
async function syncCompletedAt(tx: Prisma.TransactionClient, goalId: string): Promise<number> {
  const goal = await tx.goal.findUniqueOrThrow({ where: { id: goalId } });
  const agg = await tx.goalContribution.aggregate({
    where: { goalId },
    _sum: { amountPaise: true },
  });
  const saved = agg._sum.amountPaise ?? 0;
  const done = saved >= goal.targetPaise;
  if (done && !goal.completedAt) {
    await tx.goal.update({ where: { id: goalId }, data: { completedAt: nowInstant() } });
  } else if (!done && goal.completedAt) {
    await tx.goal.update({ where: { id: goalId }, data: { completedAt: null } });
  }
  return saved;
}

export async function listContributions(userId: string, id: string): Promise<ContributionRow[]> {
  await findOwned(userId, id);
  return prisma.goalContribution.findMany({
    where: { goalId: id },
    orderBy: [{ contributedOn: 'desc' }, { id: 'desc' }],
  });
}

const belowZero = () =>
  new AppError(422, 'VALIDATION_ERROR', 'Savings cannot go below ₹0', [
    { field: 'amount', message: 'Cannot withdraw more than has been saved' },
  ]);

export async function addContribution(
  userId: string,
  id: string,
  input: { amountPaise: number; contributedOn: string; note?: string },
): Promise<{ contribution: ContributionRow; goal: GoalView }> {
  await findOwned(userId, id);
  const contribution = await prisma.$transaction(async (tx) => {
    const row = await tx.goalContribution.create({
      data: {
        goalId: id,
        amountPaise: input.amountPaise,
        contributedOn: parseDate(input.contributedOn),
        note: input.note ?? null,
      },
    });
    if ((await syncCompletedAt(tx, id)) < 0) throw belowZero();
    return row;
  });
  return { contribution, goal: await getGoal(userId, id) };
}

export async function removeContribution(
  userId: string,
  id: string,
  contributionId: string,
): Promise<GoalView> {
  await findOwned(userId, id);
  await prisma.$transaction(async (tx) => {
    const found = await tx.goalContribution.findFirst({
      where: { id: contributionId, goalId: id },
      select: { id: true },
    });
    if (!found) throw new AppError(404, 'NOT_FOUND', 'Contribution not found');
    await tx.goalContribution.delete({ where: { id: contributionId } });
    if ((await syncCompletedAt(tx, id)) < 0) throw belowZero();
  });
  return getGoal(userId, id);
}

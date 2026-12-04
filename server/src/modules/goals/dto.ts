import {
  formatDate,
  toRupees,
  type ContributionDto,
  type GoalDto,
  type GoalsResponse,
} from '@moneywise/shared';
import type * as service from './service';

/** Whole paise → rupees with two decimals, without float drift (e.g. 2529533 → 25295.33). */
export const roundedRupees = (paise: number): number => toRupees(Math.round(paise));

export const goalDto = (v: service.GoalView): GoalDto => ({
  id: v.goal.id,
  name: v.goal.name,
  goalType: v.goal.goalType,
  icon: v.goal.icon,
  target: toRupees(v.goal.targetPaise),
  saved: toRupees(v.savedPaise),
  remaining: toRupees(v.remainingPaise),
  progressPct: v.progressPct,
  targetDate: formatDate(v.goal.targetDate),
  daysLeft: v.daysLeft,
  requiredPerMonth: toRupees(v.requiredPerMonthPaise),
  status: v.status,
  contributionCount: v.contributionCount,
  completedAt: v.goal.completedAt ? v.goal.completedAt.toISOString() : null,
});

export const contributionDto = (c: service.ContributionRow): ContributionDto => ({
  id: c.id,
  goalId: c.goalId,
  amount: toRupees(c.amountPaise),
  contributedOn: formatDate(c.contributedOn),
  note: c.note,
});

export const goalsDto = (r: service.GoalsResult): GoalsResponse => ({
  items: r.items.map(goalDto),
  counts: r.counts,
  summary: {
    totalSaved: toRupees(r.summary.totalSavedPaise),
    totalTarget: toRupees(r.summary.totalTargetPaise),
    active: r.summary.active,
    completed: r.summary.completed,
    needsAttention: r.summary.needsAttention,
    avgMonthlySavings: roundedRupees(r.summary.avgMonthlySavingsPaise),
  },
});

import { toRupees, type BudgetsResponse } from '@moneywise/shared';
import type { BudgetsResult } from './service';

/** Paise → rupees at the API boundary (CLAUDE.md rule 1). Shared by budgets and dashboard. */
export function budgetsToDto(r: BudgetsResult): BudgetsResponse {
  return {
    month: r.month,
    isCurrentMonth: r.isCurrentMonth,
    summary: {
      budgeted: toRupees(r.summary.budgetedPaise),
      spent: toRupees(r.summary.spentPaise),
      unspent: toRupees(r.summary.unspentPaise),
      overspent: toRupees(r.summary.overspentPaise),
      usedPct: r.summary.usedPct,
    },
    envelopes: r.envelopes.map((e) => ({
      id: e.id,
      categoryId: e.categoryId,
      category: e.category,
      color: e.color,
      icon: e.icon,
      limit: toRupees(e.limitPaise),
      spent: toRupees(e.spentPaise),
      remaining: toRupees(e.remainingPaise),
      usedPct: e.usedPct,
      status: e.status,
    })),
    insights: r.insights,
    unbudgetedCategories: r.unbudgetedCategories,
  };
}

import {
  formatDate,
  toRupees,
  type DashboardQuery,
  type DashboardSummaryDto,
} from '@moneywise/shared';
import type { RequestHandler } from 'express';
import { userIdOf } from '../../middleware/requireAuth';
import { budgetsToDto } from '../budgets/dto';
import { toDto as transactionToDto } from '../transactions/controller';
import * as service from './service';

const breakdownDto = (rows: service.BreakdownRow[]) =>
  rows.map((r) => ({
    name: r.name,
    color: r.color,
    count: r.count,
    amount: toRupees(r.amountPaise),
    pct: r.pct,
  }));

function toDto(r: service.DashboardResult): DashboardSummaryDto {
  return {
    month: r.month,
    isCurrentMonth: r.isCurrentMonth,
    totals: {
      income: toRupees(r.totals.incomePaise),
      expenses: toRupees(r.totals.expensesPaise),
      net: toRupees(r.totals.netPaise),
      savingsRate: r.totals.savingsRate,
      transactionCount: r.totals.transactionCount,
      categoryCount: r.totals.categoryCount,
    },
    monthTotals: {
      income: toRupees(r.monthTotals.incomePaise),
      expenses: toRupees(r.monthTotals.expensesPaise),
      net: toRupees(r.monthTotals.netPaise),
    },
    budget: budgetsToDto(r.budget),
    monthlyOverview: r.monthlyOverview.map((m) => ({
      month: m.month,
      income: toRupees(m.incomePaise),
      expenses: toRupees(m.expensesPaise),
      net: toRupees(m.netPaise),
    })),
    expenseBreakdown: breakdownDto(r.expenseBreakdown),
    incomeBreakdown: breakdownDto(r.incomeBreakdown),
    recentTransactions: r.recent.map(transactionToDto),
    goals: {
      totalSaved: toRupees(r.goals.totalSavedPaise),
      totalTarget: toRupees(r.goals.totalTargetPaise),
      items: r.goals.items.map((v) => ({
        id: v.goal.id,
        name: v.goal.name,
        progressPct: v.progressPct,
        status: v.status,
      })),
    },
    bills: {
      nextDue: r.bills.nextDue.map((v) => ({
        id: v.bill.id,
        name: v.bill.name,
        amount: toRupees(v.bill.amountPaise),
        nextDueDate: formatDate(v.bill.nextDueDate),
        status: v.status,
        daysToDue: v.daysToDue,
      })),
      totalUnpaid: toRupees(r.bills.totalUnpaidPaise),
      overdueCount: r.bills.overdueCount,
    },
  };
}

export const summary: RequestHandler = async (req, res, next) => {
  try {
    const { month } = req.query as unknown as DashboardQuery;
    res.json(toDto(await service.getSummary(userIdOf(req), month)));
  } catch (err) {
    next(err);
  }
};

import { z } from 'zod';
import type { BillStatus } from './bills';
import type { BudgetsResponse } from './budget';
import type { GoalStatus } from './goals';
import { monthString, type TransactionDto } from './transaction';

export const dashboardQuerySchema = z.object({
  month: z.preprocess((v) => (v === '' ? undefined : v), monthString.optional()),
});
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

export interface BreakdownRowDto {
  name: string;
  color: string;
  count: number;
  amount: number;
  pct: number;
}
export interface MonthlyOverviewDto {
  month: string;
  income: number;
  expenses: number;
  net: number;
}
/** Amounts are rupees. */
export interface DashboardSummaryDto {
  month: string;
  isCurrentMonth: boolean;
  totals: {
    income: number;
    expenses: number;
    net: number;
    savingsRate: number;
    transactionCount: number;
    categoryCount: number;
  };
  monthTotals: { income: number; expenses: number; net: number };
  budget: BudgetsResponse;
  monthlyOverview: MonthlyOverviewDto[];
  expenseBreakdown: BreakdownRowDto[];
  incomeBreakdown: BreakdownRowDto[];
  recentTransactions: TransactionDto[];
  goals: {
    totalSaved: number;
    totalTarget: number;
    items: { id: string; name: string; progressPct: number; status: GoalStatus }[];
  };
  bills: {
    nextDue: {
      id: string;
      name: string;
      amount: number;
      nextDueDate: string;
      status: BillStatus;
      daysToDue: number;
    }[];
    totalUnpaid: number;
    overdueCount: number;
  };
}

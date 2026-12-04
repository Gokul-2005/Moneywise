import { z } from 'zod';
import { amountSchema, dateString } from './transaction';

export const GOAL_STATUSES = ['COMPLETED', 'OVERDUE', 'DUE_SOON', 'AT_RISK', 'ON_TRACK'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const goalInputSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(1, 'Name is required')
    .max(80, 'Name must be at most 80 characters'),
  goalType: z
    .string()
    .trim()
    .max(40, 'Type must be at most 40 characters')
    .optional()
    .transform((v) => (v ? v : undefined)),
  target: amountSchema,
  targetDate: dateString('Target date'),
  icon: z
    .string()
    .trim()
    .max(40, 'Icon must be at most 40 characters')
    .optional()
    .transform((v) => (v ? v : undefined)),
});
export type GoalInput = z.infer<typeof goalInputSchema>;

export const goalsQuerySchema = z.object({
  status: z.preprocess((v) => (v === '' ? undefined : v), z.enum(GOAL_STATUSES).optional()),
});
export type GoalsQuery = z.infer<typeof goalsQuerySchema>;

/** Amount may be negative (a withdrawal) but never zero. */
const contributionAmount = z
  .number({ required_error: 'Amount is required', invalid_type_error: 'Amount is required' })
  .refine((n) => Number.isFinite(n) && n !== 0, 'Amount cannot be 0')
  .refine((n) => Math.abs(n) <= 21_474_836.47, 'Amount is too large')
  .refine((n) => Math.abs(Math.round(n * 100) / 100 - n) < 1e-9, 'Use at most 2 decimal places');

export const contributionInputSchema = z.object({
  amount: contributionAmount,
  contributedOn: dateString('Date'),
  note: z
    .string()
    .trim()
    .max(200, 'Note must be at most 200 characters')
    .optional()
    .transform((v) => (v ? v : undefined)),
});
export type ContributionInput = z.infer<typeof contributionInputSchema>;

export interface ContributionDto {
  id: string;
  goalId: string;
  amount: number;
  contributedOn: string;
  note: string | null;
}
export interface GoalDto {
  id: string;
  name: string;
  goalType: string | null;
  icon: string | null;
  target: number;
  saved: number;
  remaining: number;
  progressPct: number;
  targetDate: string;
  daysLeft: number;
  requiredPerMonth: number;
  status: GoalStatus;
  contributionCount: number;
  completedAt: string | null;
}
export interface GoalsSummaryDto {
  totalSaved: number;
  totalTarget: number;
  active: number;
  completed: number;
  needsAttention: number;
  /** Rupees, 2 decimals (e.g. 25295.33). */
  avgMonthlySavings: number;
}
export interface GoalsResponse {
  items: GoalDto[];
  counts: { all: number } & Record<GoalStatus, number>;
  summary: GoalsSummaryDto;
}

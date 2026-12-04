import { z } from 'zod';
import { amountSchema, monthString } from './transaction';

export const budgetsQuerySchema = z.object({
  month: z.preprocess((v) => (v === '' ? undefined : v), monthString.optional()),
});
export type BudgetsQuery = z.infer<typeof budgetsQuerySchema>;

export const createBudgetSchema = z.object({
  categoryId: z
    .string({ required_error: 'Category is required' })
    .min(1, 'Category is required')
    .uuid('Category is required'),
  month: monthString,
  limit: amountSchema,
});
export type CreateBudgetInput = z.infer<typeof createBudgetSchema>;

export const updateBudgetSchema = z.object({ limit: amountSchema });
export type UpdateBudgetInput = z.infer<typeof updateBudgetSchema>;

export const copyBudgetSchema = z
  .object({ fromMonth: monthString, toMonth: monthString })
  .refine((v) => v.fromMonth !== v.toMonth, {
    message: 'Source and target months must differ',
    path: ['toMonth'],
  });
export type CopyBudgetInput = z.infer<typeof copyBudgetSchema>;

export type BudgetStatus = 'ON_TRACK' | 'NEAR' | 'OVER';

/** Response amounts are rupees (docs/04). */
export interface BudgetSummaryDto {
  budgeted: number;
  spent: number;
  unspent: number;
  overspent: number;
  usedPct: number;
}
export interface EnvelopeDto {
  id: string;
  categoryId: string;
  category: string;
  color: string;
  icon: string;
  limit: number;
  spent: number;
  remaining: number;
  usedPct: number;
  status: BudgetStatus;
}
export interface InsightDto {
  level: 'danger' | 'info' | 'success';
  text: string;
}
export interface BudgetsResponse {
  month: string;
  isCurrentMonth: boolean;
  summary: BudgetSummaryDto;
  envelopes: EnvelopeDto[];
  insights: InsightDto[];
  unbudgetedCategories: { id: string; name: string; color: string; icon: string }[];
}

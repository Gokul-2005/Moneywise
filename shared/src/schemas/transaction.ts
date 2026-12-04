import { z } from 'zod';
import { parseDate, parseMonth } from '../dates';
import { toPaise } from '../money';
import { txnTypeSchema } from './category';

export const dateString = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .trim()
    .refine((v) => {
      try {
        parseDate(v);
        return true;
      } catch {
        return false;
      }
    }, 'Enter a valid date (YYYY-MM-DD)');

/** Rupees with at most two decimals, strictly positive. */
export const amountSchema = z
  .number({ required_error: 'Amount is required', invalid_type_error: 'Amount is required' })
  .refine((n) => Number.isFinite(n), 'Amount is required')
  .refine((n) => n > 0, 'Must be greater than 0')
  .refine((n) => {
    try {
      toPaise(n);
      return true;
    } catch {
      return false;
    }
  }, 'Use at most 2 decimal places')
  .refine((n) => n <= 21_474_836.47, 'Amount is too large');

export const transactionInputSchema = z.object({
  type: txnTypeSchema,
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(1, 'Title is required')
    .max(120, 'Title must be at most 120 characters'),
  amount: amountSchema,
  categoryId: z
    .string({ required_error: 'Category is required' })
    .min(1, 'Category is required')
    .uuid('Category is required'),
  txnDate: dateString('Date'),
  note: z
    .string()
    .trim()
    .max(1000, 'Note must be at most 1000 characters')
    .optional()
    .transform((n) => (n ? n : undefined)),
});
export type TransactionInput = z.infer<typeof transactionInputSchema>;

const optionalText = z
  .string()
  .trim()
  .transform((v) => (v === '' ? undefined : v))
  .optional();

export const transactionQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    search: optionalText,
    type: z.preprocess((v) => (v === '' ? undefined : v), txnTypeSchema.optional()),
    categoryId: z.preprocess((v) => (v === '' ? undefined : v), z.string().uuid().optional()),
    from: z.preprocess((v) => (v === '' ? undefined : v), dateString('From').optional()),
    to: z.preprocess((v) => (v === '' ? undefined : v), dateString('To').optional()),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: '"From" must not be after "To"',
    path: ['from'],
  });
export type TransactionQuery = z.infer<typeof transactionQuerySchema>;

export const importQuerySchema = z.object({
  createMissingCategories: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

/** One CSV data row (all cells are strings). Columns: date,type,category,title,amount,note */
export const csvRowSchema = z.object({
  date: dateString('Date'),
  type: z
    .string({ required_error: 'Type is required' })
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(
      z.enum(['INCOME', 'EXPENSE'], {
        errorMap: () => ({ message: 'Type must be income or expense' }),
      }),
    ),
  category: z
    .string({ required_error: 'Category is required' })
    .trim()
    .min(1, 'Category is required')
    .max(50),
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(1, 'Title is required')
    .max(120, 'Title is too long (max 120)'),
  amount: z
    .string({ required_error: 'Amount is required' })
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, 'Amount must be a positive number with at most 2 decimals')
    .transform(Number)
    .pipe(amountSchema),
  note: z
    .string()
    .optional()
    .transform((n) => {
      const t = n?.trim();
      return t ? t : undefined;
    })
    .pipe(z.string().max(1000, 'Note is too long').optional()),
});
export const CSV_COLUMNS = ['date', 'type', 'category', 'title', 'amount', 'note'] as const;

// month helper re-export keeps month validation reusable in later sprints
export const monthString = z.string().refine((m) => {
  try {
    parseMonth(m);
    return true;
  } catch {
    return false;
  }
}, 'Month must be YYYY-MM');

export interface TransactionDto {
  id: string;
  type: 'INCOME' | 'EXPENSE';
  title: string;
  amount: number;
  txnDate: string;
  note: string | null;
  source: 'MANUAL' | 'CSV' | 'BILL';
  category: { id: string; name: string; color: string; icon: string };
}
export interface TransactionListResponse {
  data: TransactionDto[];
  meta: { total: number; page: number; limit: number };
  sums: { income: number; expenses: number };
}
export interface ImportResult {
  imported: number;
  skipped: number;
  failed: { row: number; reason: string }[];
}

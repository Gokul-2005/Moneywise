import { z } from 'zod';
import { amountSchema, dateString, type TransactionDto } from './transaction';

export const FREQUENCIES = ['WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY', 'ONE_TIME'] as const;
export const frequencySchema = z.enum(FREQUENCIES, {
  errorMap: () => ({ message: 'Choose a frequency' }),
});
export type FrequencyValue = (typeof FREQUENCIES)[number];

export const BILL_STATUSES = ['OVERDUE', 'DUE_SOON', 'UPCOMING', 'PAID'] as const;
export type BillStatus = (typeof BILL_STATUSES)[number];

const billFields = {
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(1, 'Name is required')
    .max(80, 'Name must be at most 80 characters'),
  amount: amountSchema,
  categoryId: z
    .string({ required_error: 'Category is required' })
    .min(1, 'Category is required')
    .uuid('Category is required'),
  frequency: frequencySchema,
  nextDueDate: dateString('Due date'),
  reminderDays: z
    .number({ invalid_type_error: 'Enter a number of days' })
    .int('Whole days only')
    .min(0, 'Must be 0 or more')
    .max(30, 'At most 30 days')
    .optional(),
};

export const billInputSchema = z.object(billFields);
export type BillInput = z.infer<typeof billInputSchema>;

export const billsQuerySchema = z.object({
  status: z.preprocess((v) => (v === '' ? undefined : v), z.enum(BILL_STATUSES).optional()),
});
export type BillsQuery = z.infer<typeof billsQuerySchema>;

export const billPaySchema = z.object({
  paidOn: dateString('Paid on').optional(),
  amount: amountSchema.optional(),
});
export type BillPayInput = z.infer<typeof billPaySchema>;

export interface BillPaymentDto {
  id: string;
  billId: string;
  transactionId: string;
  cycleDueDate: string;
  paidOn: string;
  amount: number;
}
export interface BillDto {
  id: string;
  name: string;
  category: { id: string; name: string; color: string; icon: string };
  amount: number;
  frequency: FrequencyValue;
  nextDueDate: string;
  reminderDays: number;
  isActive: boolean;
  status: BillStatus;
  daysToDue: number;
  lastPayment: BillPaymentDto | null;
  /** In the Paid tab: inactive, or its latest payment is in the current calendar month. */
  isPaid: boolean;
}
export interface BillsSummaryDto {
  overdue: number;
  dueSoon: number;
  paidThisMonth: number;
  totalUnpaid: number;
}
export interface BillsResponse {
  items: BillDto[];
  /** Tab counts, always for the whole list regardless of the `status` filter. */
  counts: { all: number } & Record<BillStatus, number>;
  summary: BillsSummaryDto;
}
export interface BillPayResponse {
  bill: BillDto;
  payment: BillPaymentDto;
  transaction: TransactionDto;
}

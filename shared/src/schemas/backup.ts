import { z } from 'zod';
import { FREQUENCIES } from './bills';
import { txnTypeSchema } from './category';
import { amountSchema, dateString, monthString } from './transaction';

/** Backup format v3 (docs/04): rupees, ids are only used to link rows inside the file. */
export const BACKUP_VERSION = 3;
const MAX_ROWS = 100_000;

const id = z.string().min(1).max(64);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid colour');
const optText = (max: number) => z.string().max(max).nullish();
const arr = <T extends z.ZodTypeAny>(item: T) => z.array(item).max(MAX_ROWS);

const contributionAmount = z
  .number()
  .refine((n) => Number.isFinite(n) && n !== 0, 'Amount cannot be 0')
  .refine((n) => Math.abs(n) <= 21_474_836.47, 'Amount is too large')
  .refine((n) => Math.abs(Math.round(n * 100) / 100 - n) < 1e-9, 'Use at most 2 decimal places');

const categoryRow = z.object({
  id,
  type: txnTypeSchema,
  name: z.string().trim().min(1).max(50),
  color: hex,
  icon: z.string().trim().min(1).max(40),
  isDefault: z.boolean().default(false),
});
const transactionRow = z.object({
  id,
  categoryId: id,
  type: txnTypeSchema,
  title: z.string().trim().min(1).max(120),
  amount: amountSchema,
  txnDate: dateString('txnDate'),
  note: optText(1000),
  source: z.enum(['MANUAL', 'CSV', 'BILL']).default('MANUAL'),
});
const budgetRow = z.object({ id, categoryId: id, month: monthString, limit: amountSchema });
const billRow = z.object({
  id,
  categoryId: id,
  name: z.string().trim().min(1).max(80),
  amount: amountSchema,
  frequency: z.enum(FREQUENCIES),
  nextDueDate: dateString('nextDueDate'),
  reminderDays: z.number().int().min(0).max(30).default(3),
  isActive: z.boolean().default(true),
});
const billPaymentRow = z.object({
  id,
  billId: id,
  transactionId: id,
  cycleDueDate: dateString('cycleDueDate'),
  paidOn: dateString('paidOn'),
  amount: amountSchema,
});
const goalRow = z.object({
  id,
  name: z.string().trim().min(1).max(80),
  goalType: optText(40),
  target: amountSchema,
  targetDate: dateString('targetDate'),
  icon: optText(40),
  completedAt: z.string().datetime({ offset: true }).nullish(),
});
const contributionRow = z.object({
  id,
  goalId: id,
  amount: contributionAmount,
  contributedOn: dateString('contributedOn'),
  note: optText(200),
});

export const backupSchema = z
  .object({
    app: z.literal('moneywise'),
    backupVersion: z.literal(BACKUP_VERSION),
    exportedAt: z.string().optional(),
    categories: arr(categoryRow),
    transactions: arr(transactionRow),
    budgets: arr(budgetRow),
    bills: arr(billRow),
    billPayments: arr(billPaymentRow),
    goals: arr(goalRow),
    goalContributions: arr(contributionRow),
  })
  .superRefine((b, ctx) => {
    const bad = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
    const unique = (key: string, rows: { id: string }[]) => {
      const seen = new Set<string>();
      rows.forEach((r, i) => {
        if (seen.has(r.id)) bad([key, i, 'id'], 'Duplicate id');
        seen.add(r.id);
      });
      return seen;
    };
    const cats = new Map(b.categories.map((c) => [c.id, c]));
    unique('categories', b.categories);
    const names = new Set<string>();
    b.categories.forEach((c, i) => {
      const k = `${c.type}:${c.name}`;
      if (names.has(k)) bad(['categories', i, 'name'], 'Duplicate category');
      names.add(k);
    });
    const txns = unique('transactions', b.transactions);
    b.transactions.forEach((t, i) => {
      const c = cats.get(t.categoryId);
      if (!c) bad(['transactions', i, 'categoryId'], 'Unknown category');
      else if (c.type !== t.type) bad(['transactions', i, 'type'], 'Type differs from category');
    });
    unique('budgets', b.budgets);
    const bm = new Set<string>();
    b.budgets.forEach((r, i) => {
      if (cats.get(r.categoryId)?.type !== 'EXPENSE')
        bad(['budgets', i, 'categoryId'], 'Budget needs an expense category');
      const k = `${r.categoryId}:${r.month}`;
      if (bm.has(k)) bad(['budgets', i, 'month'], 'Duplicate budget');
      bm.add(k);
    });
    const bills = unique('bills', b.bills);
    b.bills.forEach((r, i) => {
      if (!cats.has(r.categoryId)) bad(['bills', i, 'categoryId'], 'Unknown category');
    });
    unique('billPayments', b.billPayments);
    const usedTxn = new Set<string>();
    const cycles = new Set<string>();
    b.billPayments.forEach((p, i) => {
      if (!bills.has(p.billId)) bad(['billPayments', i, 'billId'], 'Unknown bill');
      if (!txns.has(p.transactionId))
        bad(['billPayments', i, 'transactionId'], 'Unknown transaction');
      if (usedTxn.has(p.transactionId)) bad(['billPayments', i, 'transactionId'], 'Duplicate');
      usedTxn.add(p.transactionId);
      const k = `${p.billId}:${p.cycleDueDate}`;
      if (cycles.has(k)) bad(['billPayments', i, 'cycleDueDate'], 'Duplicate payment cycle');
      cycles.add(k);
    });
    const goals = unique('goals', b.goals);
    unique('goalContributions', b.goalContributions);
    b.goalContributions.forEach((c, i) => {
      if (!goals.has(c.goalId)) bad(['goalContributions', i, 'goalId'], 'Unknown goal');
    });
  });
export type Backup = z.infer<typeof backupSchema>;

export const confirmDeleteSchema = z.object({ confirm: z.literal('DELETE') });
export const confirmResetSchema = z.object({ confirm: z.literal('RESET') });

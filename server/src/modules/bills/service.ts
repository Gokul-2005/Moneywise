import { Prisma, type Frequency } from '@prisma/client';
import {
  addDays,
  addMonths,
  monthStart,
  parseDate,
  type BillInput,
  type BillStatus,
} from '@moneywise/shared';
import { today } from '../../utils/clock';
import { AppError } from '../../utils/errors';
import { prisma } from '../../utils/prisma';

const DAY_MS = 86_400_000;

/** Whole calendar days from `from` to `to` (both UTC-midnight DATEs). Negative when `to` is earlier. */
export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

/** One frequency step after `due` (R9). ONE_TIME has no next cycle → null. */
export function nextDueDate(due: Date, frequency: Frequency): Date | null {
  switch (frequency) {
    case 'WEEKLY':
      return addDays(due, 7);
    case 'MONTHLY':
      return addMonths(due, 1);
    case 'QUARTERLY':
      return addMonths(due, 3);
    case 'YEARLY':
      return addMonths(due, 12);
    case 'ONE_TIME':
      return null;
  }
}

export interface BillStatusInput {
  nextDueDate: Date;
  reminderDays: number;
  isActive: boolean;
}

/**
 * R8. Status is always derived from `next_due_date` vs today (D1) — never stored.
 * d < 0 OVERDUE; 0 ≤ d ≤ reminderDays DUE_SOON; else UPCOMING. Inactive (paid one-time) → PAID.
 */
export function billStatus(bill: BillStatusInput, todayDate: Date): BillStatus {
  if (!bill.isActive) return 'PAID';
  const d = daysBetween(todayDate, bill.nextDueDate);
  if (d < 0) return 'OVERDUE';
  if (d <= bill.reminderDays) return 'DUE_SOON';
  return 'UPCOMING';
}

const withCategory = {
  category: { select: { id: true, name: true, color: true, icon: true } },
} satisfies Prisma.BillInclude;

export type BillRow = Prisma.BillGetPayload<{ include: typeof withCategory }>;
export type PaymentRow = Prisma.BillPaymentGetPayload<object>;

export interface BillView {
  bill: BillRow;
  status: BillStatus;
  daysToDue: number;
  lastPayment: PaymentRow | null;
  /** Shown in the Paid tab: inactive, or most recent payment is in today's calendar month. */
  isPaid: boolean;
}

export interface BillsResult {
  items: BillView[];
  counts: { all: number } & Record<BillStatus, number>;
  summary: { overdue: number; dueSoon: number; paidThisMonth: number; totalUnpaidPaise: number };
}

function buildView(bill: BillRow, last: PaymentRow | null, todayDate: Date): BillView {
  const status = billStatus(bill, todayDate);
  const thisMonth = monthStart(todayDate).getTime();
  const paidThisMonth = last !== null && monthStart(last.paidOn).getTime() === thisMonth;
  return {
    bill,
    status,
    daysToDue: daysBetween(todayDate, bill.nextDueDate),
    lastPayment: last,
    isPaid: status === 'PAID' || paidThisMonth,
  };
}

async function loadViews(userId: string, todayDate: Date): Promise<BillView[]> {
  const bills = await prisma.bill.findMany({
    where: { userId },
    include: withCategory,
    orderBy: [{ nextDueDate: 'asc' }, { name: 'asc' }],
  });
  if (bills.length === 0) return [];
  // Most recent payment per bill, in one query.
  const payments = await prisma.billPayment.findMany({
    where: { billId: { in: bills.map((b) => b.id) } },
    orderBy: [{ paidOn: 'desc' }, { cycleDueDate: 'desc' }],
  });
  const lastByBill = new Map<string, PaymentRow>();
  for (const p of payments) if (!lastByBill.has(p.billId)) lastByBill.set(p.billId, p);
  return bills.map((b) => buildView(b, lastByBill.get(b.id) ?? null, todayDate));
}

/** Sum of active bills that are due now or overdue (decision: OVERDUE + DUE_SOON). */
function summarise(views: BillView[]) {
  let overdue = 0;
  let dueSoon = 0;
  let paidThisMonth = 0;
  let totalUnpaidPaise = 0;
  for (const v of views) {
    if (v.status === 'OVERDUE') overdue += 1;
    if (v.status === 'DUE_SOON') dueSoon += 1;
    if (v.status === 'OVERDUE' || v.status === 'DUE_SOON') totalUnpaidPaise += v.bill.amountPaise;
    if (v.isPaid) paidThisMonth += 1;
  }
  return { overdue, dueSoon, paidThisMonth, totalUnpaidPaise };
}

export async function listBills(userId: string, status?: BillStatus): Promise<BillsResult> {
  const views = await loadViews(userId, today());
  const counts = { all: views.length, OVERDUE: 0, DUE_SOON: 0, UPCOMING: 0, PAID: 0 };
  for (const v of views) {
    if (v.status === 'OVERDUE' || v.status === 'DUE_SOON' || v.status === 'UPCOMING') {
      counts[v.status] += 1;
    }
    if (v.isPaid) counts.PAID += 1;
  }
  const items = status
    ? views.filter((v) => (status === 'PAID' ? v.isPaid : v.status === status))
    : views;
  return { items, counts, summary: summarise(views) };
}

/** Dashboard widget (R8): up to 3 active bills by due date, plus the unpaid total and overdue count. */
export async function getBillsSummary(userId: string, todayDate: Date) {
  const views = await loadViews(userId, todayDate);
  const s = summarise(views);
  return {
    nextDue: views.filter((v) => v.bill.isActive).slice(0, 3),
    totalUnpaidPaise: s.totalUnpaidPaise,
    overdueCount: s.overdue,
  };
}

async function assertExpenseCategory(userId: string, categoryId: string): Promise<void> {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
    select: { type: true },
  });
  if (!category) throw new AppError(404, 'NOT_FOUND', 'Category not found');
  if (category.type !== 'EXPENSE') {
    throw new AppError(422, 'CATEGORY_TYPE_MISMATCH', 'Bills can only use expense categories');
  }
}

async function findOwned(userId: string, id: string): Promise<BillRow> {
  const bill = await prisma.bill.findFirst({ where: { id, userId }, include: withCategory });
  if (!bill) throw new AppError(404, 'NOT_FOUND', 'Bill not found');
  return bill;
}

type BillWrite = Omit<BillInput, 'amount'> & { amountPaise: number };

export async function getBill(userId: string, id: string): Promise<BillView> {
  const bill = await findOwned(userId, id);
  const last = await prisma.billPayment.findFirst({
    where: { billId: id },
    orderBy: [{ paidOn: 'desc' }, { cycleDueDate: 'desc' }],
  });
  return buildView(bill, last, today());
}

export async function createBill(userId: string, input: BillWrite): Promise<BillView> {
  await assertExpenseCategory(userId, input.categoryId);
  const row = await prisma.bill.create({
    data: {
      userId,
      categoryId: input.categoryId,
      name: input.name,
      amountPaise: input.amountPaise,
      frequency: input.frequency,
      nextDueDate: parseDate(input.nextDueDate),
      reminderDays: input.reminderDays ?? 3,
    },
  });
  return getBill(userId, row.id);
}

export async function updateBill(userId: string, id: string, input: BillWrite): Promise<BillView> {
  await findOwned(userId, id);
  await assertExpenseCategory(userId, input.categoryId);
  await prisma.bill.update({
    where: { id },
    data: {
      categoryId: input.categoryId,
      name: input.name,
      amountPaise: input.amountPaise,
      frequency: input.frequency,
      nextDueDate: parseDate(input.nextDueDate),
      reminderDays: input.reminderDays ?? 3,
      // Moving a paid one-time bill to a new date puts it back in play.
      isActive: true,
    },
  });
  return getBill(userId, id);
}

export async function deleteBill(userId: string, id: string): Promise<void> {
  await findOwned(userId, id);
  await prisma.bill.delete({ where: { id } });
}

export async function listPayments(userId: string, id: string): Promise<PaymentRow[]> {
  await findOwned(userId, id);
  return prisma.billPayment.findMany({
    where: { billId: id },
    orderBy: [{ paidOn: 'desc' }, { cycleDueDate: 'desc' }],
  });
}

const alreadyPaid = () =>
  new AppError(409, 'ALREADY_PAID', 'This bill cycle has already been paid');

/**
 * R9. One DB transaction: BILL expense → BillPayment(cycle = current due date) → advance the due
 * date (ONE_TIME → inactive). A second payment for the same cycle is 409 ALREADY_PAID; the
 * `(billId, cycleDueDate)` unique index settles concurrent requests.
 */
export async function payBill(
  userId: string,
  id: string,
  input: { paidOn?: string; amountPaise?: number },
) {
  const paidOn = input.paidOn ? parseDate(input.paidOn) : today();
  try {
    const { bill, payment, transaction } = await prisma.$transaction(async (tx) => {
      const current = await tx.bill.findFirst({ where: { id, userId }, include: withCategory });
      if (!current) throw new AppError(404, 'NOT_FOUND', 'Bill not found');
      if (!current.isActive) throw alreadyPaid();
      const existing = await tx.billPayment.findUnique({
        where: { billId_cycleDueDate: { billId: id, cycleDueDate: current.nextDueDate } },
        select: { id: true },
      });
      if (existing) throw alreadyPaid();

      const amountPaise = input.amountPaise ?? current.amountPaise;
      const txn = await tx.transaction.create({
        data: {
          userId,
          categoryId: current.categoryId,
          type: 'EXPENSE',
          title: current.name,
          amountPaise,
          txnDate: paidOn,
          source: 'BILL',
        },
        include: { category: { select: { id: true, name: true, color: true, icon: true } } },
      });
      const pay = await tx.billPayment.create({
        data: {
          billId: id,
          transactionId: txn.id,
          cycleDueDate: current.nextDueDate,
          paidOn,
          amountPaise,
        },
      });
      const next = nextDueDate(current.nextDueDate, current.frequency);
      const updated = await tx.bill.update({
        where: { id },
        data: next ? { nextDueDate: next } : { isActive: false },
        include: withCategory,
      });
      return { bill: updated, payment: pay, transaction: txn };
    });
    return { view: buildView(bill, payment, today()), payment, transaction };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw alreadyPaid();
    }
    throw err;
  }
}

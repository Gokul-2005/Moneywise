import {
  formatDate,
  formatMonth,
  parseDate,
  toPaise,
  toRupees,
  BACKUP_VERSION,
  type Backup,
} from '@moneywise/shared';
import { randomUUID } from 'node:crypto';
import { nowInstant, parseInstant } from '../../utils/clock';
import { prisma } from '../../utils/prisma';
import { DEFAULT_CATEGORIES, seedDefaultCategories } from '../categories/defaultCategories';
import { insertReferenceData, wipeUserData } from './referenceData';

export interface DataCounts {
  categories: number;
  transactions: number;
  budgets: number;
  bills: number;
  billPayments: number;
  goals: number;
  goalContributions: number;
}

/** GET /settings/backup — everything the user owns, in rupees (backup v3). */
export async function exportBackup(userId: string): Promise<Backup & { exportedAt: string }> {
  const [categories, transactions, budgets, bills, goals] = await Promise.all([
    prisma.category.findMany({ where: { userId }, orderBy: [{ type: 'asc' }, { name: 'asc' }] }),
    prisma.transaction.findMany({
      where: { userId },
      orderBy: [{ txnDate: 'asc' }, { createdAt: 'asc' }],
    }),
    prisma.budget.findMany({ where: { userId }, orderBy: [{ month: 'asc' }] }),
    prisma.bill.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: { payments: true },
    }),
    prisma.goal.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: { contributions: true },
    }),
  ]);
  return {
    app: 'moneywise',
    backupVersion: BACKUP_VERSION,
    exportedAt: nowInstant().toISOString(),
    categories: categories.map((c) => ({
      id: c.id,
      type: c.type,
      name: c.name,
      color: c.color,
      icon: c.icon,
      isDefault: c.isDefault,
    })),
    transactions: transactions.map((t) => ({
      id: t.id,
      categoryId: t.categoryId,
      type: t.type,
      title: t.title,
      amount: toRupees(t.amountPaise),
      txnDate: formatDate(t.txnDate),
      note: t.note,
      source: t.source,
    })),
    budgets: budgets.map((b) => ({
      id: b.id,
      categoryId: b.categoryId,
      month: formatMonth(b.month),
      limit: toRupees(b.limitPaise),
    })),
    bills: bills.map((b) => ({
      id: b.id,
      categoryId: b.categoryId,
      name: b.name,
      amount: toRupees(b.amountPaise),
      frequency: b.frequency,
      nextDueDate: formatDate(b.nextDueDate),
      reminderDays: b.reminderDays,
      isActive: b.isActive,
    })),
    billPayments: bills.flatMap((b) =>
      b.payments.map((p) => ({
        id: p.id,
        billId: p.billId,
        transactionId: p.transactionId,
        cycleDueDate: formatDate(p.cycleDueDate),
        paidOn: formatDate(p.paidOn),
        amount: toRupees(p.amountPaise),
      })),
    ),
    goals: goals.map((g) => ({
      id: g.id,
      name: g.name,
      goalType: g.goalType,
      target: toRupees(g.targetPaise),
      targetDate: formatDate(g.targetDate),
      icon: g.icon,
      completedAt: g.completedAt ? g.completedAt.toISOString() : null,
    })),
    goalContributions: goals.flatMap((g) =>
      g.contributions.map((c) => ({
        id: c.id,
        goalId: c.goalId,
        amount: toRupees(c.amountPaise),
        contributedOn: formatDate(c.contributedOn),
        note: c.note,
      })),
    ),
  };
}

async function wipeAll(tx: Parameters<typeof wipeUserData>[0], userId: string): Promise<void> {
  await wipeUserData(tx, userId);
  await tx.category.deleteMany({ where: { userId } });
}

/**
 * POST /settings/restore — replace ALL of the user's data with an already-validated backup in one
 * transaction. Ids in the file only link rows to each other; fresh UUIDs are generated.
 * `ensureDefaults` (prototype files) tops up any default category the file does not contain.
 */
export async function restoreBackup(
  userId: string,
  b: Backup,
  opts: { ensureDefaults?: boolean } = {},
): Promise<DataCounts> {
  const cat = new Map<string, string>();
  const txn = new Map<string, string>();
  const bill = new Map<string, string>();
  const goal = new Map<string, string>();
  const fresh = (m: Map<string, string>, old: string): string => {
    const id = randomUUID();
    m.set(old, id);
    return id;
  };

  return prisma.$transaction(
    async (tx) => {
      await wipeAll(tx, userId);

      const categories = b.categories.map((c) => ({
        id: fresh(cat, c.id),
        userId,
        type: c.type,
        name: c.name,
        color: c.color,
        icon: c.icon,
        isDefault: c.isDefault,
      }));
      if (opts.ensureDefaults) {
        for (const d of DEFAULT_CATEGORIES) {
          if (!categories.some((c) => c.type === d.type && c.name === d.name)) {
            categories.push({ ...d, id: randomUUID(), userId, isDefault: true });
          }
        }
      }
      await tx.category.createMany({ data: categories });

      await tx.transaction.createMany({
        data: b.transactions.map((t) => ({
          id: fresh(txn, t.id),
          userId,
          categoryId: cat.get(t.categoryId) as string,
          type: t.type,
          title: t.title,
          amountPaise: toPaise(t.amount),
          txnDate: parseDate(t.txnDate),
          note: t.note ?? null,
          source: t.source,
        })),
      });
      await tx.budget.createMany({
        data: b.budgets.map((r) => ({
          userId,
          categoryId: cat.get(r.categoryId) as string,
          month: parseDate(`${r.month}-01`),
          limitPaise: toPaise(r.limit),
        })),
      });
      await tx.bill.createMany({
        data: b.bills.map((r) => ({
          id: fresh(bill, r.id),
          userId,
          categoryId: cat.get(r.categoryId) as string,
          name: r.name,
          amountPaise: toPaise(r.amount),
          frequency: r.frequency,
          nextDueDate: parseDate(r.nextDueDate),
          reminderDays: r.reminderDays,
          isActive: r.isActive,
        })),
      });
      await tx.billPayment.createMany({
        data: b.billPayments.map((p) => ({
          billId: bill.get(p.billId) as string,
          transactionId: txn.get(p.transactionId) as string,
          cycleDueDate: parseDate(p.cycleDueDate),
          paidOn: parseDate(p.paidOn),
          amountPaise: toPaise(p.amount),
        })),
      });
      await tx.goal.createMany({
        data: b.goals.map((g) => ({
          id: fresh(goal, g.id),
          userId,
          name: g.name,
          goalType: g.goalType ?? null,
          targetPaise: toPaise(g.target),
          targetDate: parseDate(g.targetDate),
          icon: g.icon ?? null,
          completedAt: g.completedAt ? parseInstant(g.completedAt) : null,
        })),
      });
      await tx.goalContribution.createMany({
        data: b.goalContributions.map((c) => ({
          goalId: goal.get(c.goalId) as string,
          amountPaise: toPaise(c.amount),
          contributedOn: parseDate(c.contributedOn),
          note: c.note ?? null,
        })),
      });

      return {
        categories: categories.length,
        transactions: b.transactions.length,
        budgets: b.budgets.length,
        bills: b.bills.length,
        billPayments: b.billPayments.length,
        goals: b.goals.length,
        goalContributions: b.goalContributions.length,
      };
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
}

/** DELETE /settings/finance-data — everything except categories. */
export async function clearFinanceData(userId: string): Promise<void> {
  await prisma.$transaction((tx) => wipeUserData(tx, userId));
}

/** POST /settings/reset-demo — default categories + docs/02 reference dataset for THIS user. */
export async function resetToDemo(userId: string): Promise<DataCounts> {
  return prisma.$transaction(
    async (tx) => {
      await wipeAll(tx, userId);
      await seedDefaultCategories(tx, userId);
      const { categories } = await insertReferenceData(tx, userId);
      const [transactions, budgets, bills, goals, goalContributions] = await Promise.all([
        tx.transaction.count({ where: { userId } }),
        tx.budget.count({ where: { userId } }),
        tx.bill.count({ where: { userId } }),
        tx.goal.count({ where: { userId } }),
        tx.goalContribution.count({ where: { goal: { userId } } }),
      ]);
      return {
        categories: categories.length,
        transactions,
        budgets,
        bills,
        billPayments: 0,
        goals,
        goalContributions,
      };
    },
    { timeout: 30_000 },
  );
}

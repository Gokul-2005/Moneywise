import type { Prisma, PrismaClient, TxnType } from '@prisma/client';
import { parseDate, toPaise } from '@moneywise/shared';
import bcrypt from 'bcrypt';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from '../../config/env';
import { prisma } from '../../utils/prisma';
import { seedDefaultCategories } from '../categories/defaultCategories';

/** seed/reference-dataset.json (rupees). Shared by `db:seed:reference` and, in Sprint 5, reset-demo. */
export interface ReferenceDataset {
  user: { name: string; email: string; password: string };
  extraCategories: { type: TxnType; name: string; color: string; icon: string }[];
  transactions: {
    txnDate: string;
    type: TxnType;
    category: string;
    title: string;
    amount: number;
  }[];
  budgets: { category: string; month: string; limit: number }[];
  bills: {
    name: string;
    category: string;
    amount: number;
    frequency: 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY' | 'ONE_TIME';
    nextDueDate: string;
    reminderDays: number;
  }[];
  goals: {
    name: string;
    goalType?: string;
    icon?: string;
    target: number;
    targetDate: string;
    contributions: { amount: number; contributedOn: string; note?: string }[];
  }[];
}

export function readReferenceDataset(): ReferenceDataset {
  const path = fileURLToPath(new URL('../../../../seed/reference-dataset.json', import.meta.url));
  return JSON.parse(readFileSync(path, 'utf8')) as ReferenceDataset;
}

export interface ReferenceSummary {
  userId: string;
  email: string;
  categories: number;
  transactions: number;
  budgets: number;
  bills: number;
  goals: number;
}

/** Remove every row a user owns. Explicit order: category FKs are RESTRICT, so children go first. */
export async function wipeUserData(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.billPayment.deleteMany({ where: { bill: { userId } } });
  await tx.transaction.deleteMany({ where: { userId } });
  await tx.bill.deleteMany({ where: { userId } });
  await tx.budget.deleteMany({ where: { userId } });
  await tx.goal.deleteMany({ where: { userId } }); // contributions cascade
}

/**
 * Insert extra categories + all reference rows for a user who already has the default categories.
 * Shared by `loadReferenceData` and `POST /settings/reset-demo`.
 */
export async function insertReferenceData(
  tx: Prisma.TransactionClient,
  userId: string,
  dataset: ReferenceDataset = readReferenceDataset(),
): Promise<{ categories: { id: string }[] }> {
  await tx.category.createMany({
    data: dataset.extraCategories.map((c) => ({ ...c, userId })),
  });
  const categories = await tx.category.findMany({ where: { userId } });
  const idOf = (type: TxnType, catName: string): string => {
    const found = categories.find((c) => c.type === type && c.name === catName);
    if (!found) throw new Error(`Reference dataset: unknown ${type} category "${catName}"`);
    return found.id;
  };

  await tx.transaction.createMany({
    data: dataset.transactions.map((t) => ({
      userId,
      categoryId: idOf(t.type, t.category),
      type: t.type,
      title: t.title,
      amountPaise: toPaise(t.amount),
      txnDate: parseDate(t.txnDate),
    })),
  });
  await tx.budget.createMany({
    data: dataset.budgets.map((b) => ({
      userId,
      categoryId: idOf('EXPENSE', b.category),
      month: parseDate(`${b.month}-01`),
      limitPaise: toPaise(b.limit),
    })),
  });
  await tx.bill.createMany({
    data: dataset.bills.map((b) => ({
      userId,
      categoryId: idOf('EXPENSE', b.category),
      name: b.name,
      amountPaise: toPaise(b.amount),
      frequency: b.frequency,
      nextDueDate: parseDate(b.nextDueDate),
      reminderDays: b.reminderDays,
    })),
  });
  for (const g of dataset.goals) {
    await tx.goal.create({
      data: {
        userId,
        name: g.name,
        goalType: g.goalType ?? null,
        icon: g.icon ?? null,
        targetPaise: toPaise(g.target),
        targetDate: parseDate(g.targetDate),
        contributions: {
          create: g.contributions.map((c) => ({
            amountPaise: toPaise(c.amount),
            contributedOn: parseDate(c.contributedOn),
            note: c.note ?? null,
          })),
        },
      },
    });
  }
  return { categories };
}

/**
 * (Re)create the demo user from the reference dataset: deletes the existing demo user, then inserts
 * default + extra categories, transactions, budgets, bills and goals in one DB transaction.
 */
export async function loadReferenceData(
  db: PrismaClient = prisma,
  dataset: ReferenceDataset = readReferenceDataset(),
): Promise<ReferenceSummary> {
  const { name, email, password } = dataset.user;
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_COST);

  return db.$transaction(
    async (tx) => {
      const existing = await tx.user.findUnique({ where: { email }, select: { id: true } });
      if (existing) {
        await wipeUserData(tx, existing.id);
        await tx.category.deleteMany({ where: { userId: existing.id } });
        await tx.user.delete({ where: { id: existing.id } }); // refresh tokens cascade
      }

      const user = await tx.user.create({ data: { name, email, passwordHash } });
      await seedDefaultCategories(tx, user.id);
      const { categories } = await insertReferenceData(tx, user.id, dataset);

      return {
        userId: user.id,
        email,
        categories: categories.length,
        transactions: dataset.transactions.length,
        budgets: dataset.budgets.length,
        bills: dataset.bills.length,
        goals: dataset.goals.length,
      };
    },
    { timeout: 30_000 },
  );
}

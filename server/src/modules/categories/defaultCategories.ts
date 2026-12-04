import type { Prisma, TxnType } from '@prisma/client';

export interface DefaultCategory {
  type: TxnType;
  name: string;
  color: string;
  icon: string;
}

/** docs/03 "Default categories" — seeded for every new user with is_default = true. */
export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { type: 'EXPENSE', name: 'Housing', color: '#0D9488', icon: 'home' },
  { type: 'EXPENSE', name: 'Food & Dining', color: '#F97316', icon: 'utensils' },
  { type: 'EXPENSE', name: 'Food Orders', color: '#D946EF', icon: 'bike' },
  { type: 'EXPENSE', name: 'Groceries', color: '#84CC16', icon: 'shopping-basket' },
  { type: 'EXPENSE', name: 'Transportation', color: '#EAB308', icon: 'car' },
  { type: 'EXPENSE', name: 'Healthcare', color: '#06B6D4', icon: 'heart-pulse' },
  { type: 'EXPENSE', name: 'Shopping', color: '#EC4899', icon: 'shopping-bag' },
  { type: 'EXPENSE', name: 'Utilities', color: '#64748B', icon: 'zap' },
  { type: 'EXPENSE', name: 'Education', color: '#3B82F6', icon: 'graduation-cap' },
  { type: 'EXPENSE', name: 'Entertainment', color: '#8B5CF6', icon: 'clapperboard' },
  { type: 'EXPENSE', name: 'Subscriptions', color: '#0EA5E9', icon: 'repeat' },
  { type: 'EXPENSE', name: 'Miscellaneous', color: '#A8A29E', icon: 'tag' },
  { type: 'INCOME', name: 'Salary', color: '#16A34A', icon: 'briefcase' },
  { type: 'INCOME', name: 'Freelance', color: '#22C55E', icon: 'laptop' },
  { type: 'INCOME', name: 'Investments', color: '#10B981', icon: 'trending-up' },
  { type: 'INCOME', name: 'Gifts', color: '#14B8A6', icon: 'gift' },
  { type: 'INCOME', name: 'Other Income', color: '#4ADE80', icon: 'circle-plus' },
];

/**
 * Create the default categories for a user. Takes a transaction client so
 * register can run it in the same `prisma.$transaction` as the user insert.
 */
export async function seedDefaultCategories(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<number> {
  const result = await tx.category.createMany({
    data: DEFAULT_CATEGORIES.map((c) => ({ ...c, userId, isDefault: true })),
    skipDuplicates: true,
  });
  return result.count;
}

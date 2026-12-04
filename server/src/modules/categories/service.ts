import { Prisma, type TxnType } from '@prisma/client';
import {
  CATEGORY_PALETTE,
  type CategoryDto,
  type CreateCategoryInput,
  type PaletteResponse,
  type ReassignCategoryInput,
  type ReassignResult,
  type UpdateCategoryInput,
} from '@moneywise/shared';
import { AppError } from '../../utils/errors';
import { prisma } from '../../utils/prisma';

const withCount = { _count: { select: { transactions: true } } } satisfies Prisma.CategoryInclude;
type CategoryRow = Prisma.CategoryGetPayload<{ include: typeof withCount }>;

function toDto(c: CategoryRow): CategoryDto {
  return {
    id: c.id,
    type: c.type,
    name: c.name,
    color: c.color,
    icon: c.icon,
    isDefault: c.isDefault,
    transactionCount: c._count.transactions,
  };
}

async function findOwned(userId: string, id: string): Promise<CategoryRow> {
  const found = await prisma.category.findFirst({ where: { id, userId }, include: withCount });
  if (!found) throw new AppError(404, 'NOT_FOUND', 'Category not found');
  return found;
}

export async function list(userId: string, type?: TxnType): Promise<CategoryDto[]> {
  const rows = await prisma.category.findMany({
    where: { userId, ...(type ? { type } : {}) },
    include: withCount,
    orderBy: [{ type: 'asc' }, { name: 'asc' }],
  });
  return rows.map(toDto);
}

async function assertNameFree(userId: string, type: TxnType, name: string, exceptId?: string) {
  const dup = await prisma.category.findFirst({
    where: {
      userId,
      type,
      name: { equals: name, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (dup)
    throw new AppError(
      409,
      'DUPLICATE',
      `A ${type.toLowerCase()} category named "${name}" already exists`,
    );
}

export async function create(userId: string, input: CreateCategoryInput): Promise<CategoryDto> {
  await assertNameFree(userId, input.type, input.name);
  const created = await prisma.category.create({ data: { ...input, userId }, include: withCount });
  return toDto(created);
}

/** How many records reference the category (what blocks delete / type change). */
async function usage(
  id: string,
): Promise<{ transactions: number; budgets: number; bills: number }> {
  const [transactions, budgets, bills] = await Promise.all([
    prisma.transaction.count({ where: { categoryId: id } }),
    prisma.budget.count({ where: { categoryId: id } }),
    prisma.bill.count({ where: { categoryId: id } }),
  ]);
  return { transactions, budgets, bills };
}

function inUse(
  u: { transactions: number; budgets: number; bills: number },
  action: string,
): AppError {
  const parts = [
    u.transactions && `${u.transactions} transaction${u.transactions === 1 ? '' : 's'}`,
    u.budgets && `${u.budgets} budget${u.budgets === 1 ? '' : 's'}`,
    u.bills && `${u.bills} bill${u.bills === 1 ? '' : 's'}`,
  ].filter(Boolean);
  return new AppError(
    409,
    'CATEGORY_IN_USE',
    `Cannot ${action}: used by ${parts.join(', ')}. Reassign them first.`,
  );
}

export async function update(
  userId: string,
  id: string,
  input: UpdateCategoryInput,
): Promise<CategoryDto> {
  const existing = await findOwned(userId, id);
  if (input.type !== existing.type) {
    const u = await usage(id);
    if (u.transactions + u.budgets + u.bills > 0) throw inUse(u, 'change the type');
  }
  if (input.type !== existing.type || input.name.toLowerCase() !== existing.name.toLowerCase()) {
    await assertNameFree(userId, input.type, input.name, id);
  }
  const updated = await prisma.category.update({ where: { id }, data: input, include: withCount });
  return toDto(updated);
}

export async function remove(userId: string, id: string): Promise<void> {
  await findOwned(userId, id);
  const u = await usage(id);
  if (u.transactions + u.budgets + u.bills > 0) throw inUse(u, 'delete this category');
  try {
    await prisma.category.delete({ where: { id } });
  } catch (err) {
    // A reference appeared between the check and the delete (FK Restrict).
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      throw inUse(await usage(id), 'delete this category');
    }
    throw err;
  }
}

/**
 * Move every transaction, budget and bill from `id` to `input.toCategoryId` in ONE transaction
 * (optionally deleting the source). Both must be the caller's and of the same type. A budget the
 * target already has for the same month is merged: the two limits are added.
 */
export async function reassign(
  userId: string,
  id: string,
  input: ReassignCategoryInput,
): Promise<ReassignResult> {
  const from = await findOwned(userId, id);
  const to = await findOwned(userId, input.toCategoryId);
  if (from.id === to.id)
    throw new AppError(422, 'VALIDATION_ERROR', 'Choose a different category', [
      { field: 'toCategoryId', message: 'Choose a different category' },
    ]);
  if (from.type !== to.type)
    throw new AppError(409, 'CATEGORY_TYPE_MISMATCH', 'Pick a category of the same type', [
      { field: 'toCategoryId', message: 'Pick a category of the same type' },
    ]);

  return prisma.$transaction(async (tx) => {
    const transactions = (
      await tx.transaction.updateMany({
        where: { userId, categoryId: from.id },
        data: { categoryId: to.id },
      })
    ).count;
    const bills = (
      await tx.bill.updateMany({
        where: { userId, categoryId: from.id },
        data: { categoryId: to.id },
      })
    ).count;

    const budgets = await tx.budget.findMany({ where: { userId, categoryId: from.id } });
    for (const b of budgets) {
      const existing = await tx.budget.findUnique({
        where: { userId_categoryId_month: { userId, categoryId: to.id, month: b.month } },
      });
      if (existing) {
        await tx.budget.update({
          where: { id: existing.id },
          data: { limitPaise: existing.limitPaise + b.limitPaise },
        });
        await tx.budget.delete({ where: { id: b.id } });
      } else {
        await tx.budget.update({ where: { id: b.id }, data: { categoryId: to.id } });
      }
    }
    if (input.deleteSource) await tx.category.delete({ where: { id: from.id } });
    return {
      moved: { transactions, budgets: budgets.length, bills },
      deleted: input.deleteSource,
    };
  });
}

/** The 24-colour palette with the ones this user's categories already use flagged. */
export async function palette(userId: string): Promise<PaletteResponse> {
  const rows = await prisma.category.findMany({ where: { userId }, select: { color: true } });
  const used = new Set(rows.map((r) => r.color.toUpperCase()));
  return { colors: CATEGORY_PALETTE.map((hex) => ({ hex, used: used.has(hex) })) };
}

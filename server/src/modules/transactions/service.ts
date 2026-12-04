import { Prisma, type TxnType } from '@prisma/client';
import {
  CATEGORY_PALETTE,
  csvRowSchema,
  parseDate,
  toPaise,
  type ImportResult,
  type TransactionInput,
  type TransactionQuery,
} from '@moneywise/shared';
import { AppError } from '../../utils/errors';
import { isBlank, parseCsv } from '../../utils/csv';
import { prisma } from '../../utils/prisma';

export const MAX_IMPORT_ROWS = 5000;
const REQUIRED_COLUMNS = ['date', 'type', 'category', 'title', 'amount'];
const EXPORT_BATCH = 500;

const withCategory = {
  category: { select: { id: true, name: true, color: true, icon: true } },
} satisfies Prisma.TransactionInclude;
export type TransactionRow = Prisma.TransactionGetPayload<{ include: typeof withCategory }>;

type Filters = Pick<TransactionQuery, 'search' | 'type' | 'categoryId' | 'from' | 'to'>;

/** Every query is scoped by userId (CLAUDE.md rule 4). Search is a parameterised ILIKE. */
function whereFor(userId: string, f: Filters): Prisma.TransactionWhereInput {
  return {
    userId,
    ...(f.type ? { type: f.type } : {}),
    ...(f.categoryId ? { categoryId: f.categoryId } : {}),
    ...(f.from || f.to
      ? {
          txnDate: {
            ...(f.from ? { gte: parseDate(f.from) } : {}),
            ...(f.to ? { lte: parseDate(f.to) } : {}),
          },
        }
      : {}),
    ...(f.search
      ? {
          OR: [
            { title: { contains: f.search, mode: 'insensitive' } },
            { note: { contains: f.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

const ORDER: Prisma.TransactionOrderByWithRelationInput[] = [
  { txnDate: 'desc' },
  { createdAt: 'desc' },
  { id: 'desc' },
];

export async function list(userId: string, q: TransactionQuery) {
  const where = whereFor(userId, q);
  const [rows, total, grouped] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: withCategory,
      orderBy: ORDER,
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.transaction.count({ where }),
    prisma.transaction.groupBy({ by: ['type'], where, _sum: { amountPaise: true } }),
  ]);
  const sum = (t: TxnType) => grouped.find((g) => g.type === t)?._sum.amountPaise ?? 0;
  return {
    rows,
    meta: { total, page: q.page, limit: q.limit },
    sums: { income: sum('INCOME'), expenses: sum('EXPENSE') },
  };
}

async function ownedCategory(userId: string, categoryId: string, type: TxnType) {
  const category = await prisma.category.findFirst({ where: { id: categoryId, userId } });
  if (!category) throw new AppError(404, 'NOT_FOUND', 'Category not found');
  if (category.type !== type) {
    throw new AppError(
      422,
      'CATEGORY_TYPE_MISMATCH',
      `Category "${category.name}" is not a ${type.toLowerCase()} category`,
    );
  }
}

export async function get(userId: string, id: string): Promise<TransactionRow> {
  const row = await prisma.transaction.findFirst({ where: { id, userId }, include: withCategory });
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Transaction not found');
  return row;
}

/** `amountPaise` is already converted at the API boundary (controller). */
export interface TxnWrite extends Omit<TransactionInput, 'amount'> {
  amountPaise: number;
}

export async function create(userId: string, input: TxnWrite): Promise<TransactionRow> {
  await ownedCategory(userId, input.categoryId, input.type);
  return prisma.transaction.create({
    data: {
      userId,
      type: input.type,
      title: input.title,
      amountPaise: input.amountPaise,
      categoryId: input.categoryId,
      txnDate: parseDate(input.txnDate),
      note: input.note ?? null,
    },
    include: withCategory,
  });
}

export async function update(userId: string, id: string, input: TxnWrite): Promise<TransactionRow> {
  await get(userId, id);
  await ownedCategory(userId, input.categoryId, input.type);
  return prisma.transaction.update({
    where: { id },
    data: {
      type: input.type,
      title: input.title,
      amountPaise: input.amountPaise,
      categoryId: input.categoryId,
      txnDate: parseDate(input.txnDate),
      note: input.note ?? null,
    },
    include: withCategory,
  });
}

export async function remove(userId: string, id: string): Promise<void> {
  await get(userId, id);
  const linked = await prisma.billPayment.findUnique({
    where: { transactionId: id },
    select: { id: true },
  });
  if (linked) {
    throw new AppError(
      409,
      'LINKED_TO_BILL_PAYMENT',
      'This transaction is a bill payment. Delete or edit the bill instead.',
    );
  }
  try {
    await prisma.transaction.delete({ where: { id } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      throw new AppError(409, 'LINKED_TO_BILL_PAYMENT', 'This transaction is a bill payment.');
    }
    throw err;
  }
}

/** Streams the filtered set in batches so memory stays flat for large accounts. */
export async function* exportBatches(userId: string, f: Filters): AsyncGenerator<TransactionRow[]> {
  const where = whereFor(userId, f);
  for (let skip = 0; ; skip += EXPORT_BATCH) {
    const rows = await prisma.transaction.findMany({
      where,
      include: withCategory,
      orderBy: ORDER,
      skip,
      take: EXPORT_BATCH,
    });
    if (rows.length === 0) return;
    yield rows;
    if (rows.length < EXPORT_BATCH) return;
  }
}

const key = (type: TxnType, name: string) => `${type}|${name.trim().toLowerCase()}`;

export async function importCsv(
  userId: string,
  text: string,
  createMissingCategories: boolean,
): Promise<ImportResult> {
  const parsed = parseCsv(text);
  const missingCols = REQUIRED_COLUMNS.filter((c) => !parsed.fields.includes(c));
  if (missingCols.length > 0) {
    throw new AppError(422, 'VALIDATION_ERROR', 'CSV header is invalid', [
      {
        field: 'file',
        message: `Missing column(s): ${missingCols.join(', ')}. Expected: date,type,category,title,amount,note`,
      },
    ]);
  }
  if (parsed.rows.length > MAX_IMPORT_ROWS) {
    throw new AppError(422, 'VALIDATION_ERROR', 'CSV has too many rows', [
      { field: 'file', message: `At most ${MAX_IMPORT_ROWS} rows can be imported at once` },
    ]);
  }

  const categories = await prisma.category.findMany({ where: { userId } });
  const known = new Map(categories.map((c) => [key(c.type, c.name), c.id]));
  const usedColors = new Set(categories.map((c) => c.color.toUpperCase()));
  const toCreate = new Map<string, { type: TxnType; name: string; color: string }>();

  const nextColor = (): string => {
    const free =
      CATEGORY_PALETTE.find((c) => !usedColors.has(c)) ??
      CATEGORY_PALETTE[toCreate.size % CATEGORY_PALETTE.length]!;
    usedColors.add(free);
    return free;
  };

  const failed: ImportResult['failed'] = [];
  let skipped = 0;
  const valid: {
    type: TxnType;
    categoryKey: string;
    title: string;
    amountPaise: number;
    txnDate: Date;
    note?: string;
  }[] = [];

  parsed.rows.forEach((r, i) => {
    const row = i + 2; // spreadsheet row number: the header is row 1
    if (isBlank(r.values)) {
      skipped += 1;
      return;
    }
    if (r.broken) {
      failed.push({ row, reason: 'Row has the wrong number of columns' });
      return;
    }
    const result = csvRowSchema.safeParse(r.values);
    if (!result.success) {
      failed.push({
        row,
        reason: result.error.issues
          .map((e) => `${e.path.join('.') || 'row'}: ${e.message}`)
          .join('; '),
      });
      return;
    }
    const d = result.data;
    const k = key(d.type, d.category);
    if (!known.has(k) && !toCreate.has(k)) {
      if (!createMissingCategories) {
        failed.push({ row, reason: `Unknown category "${d.category}"` });
        return;
      }
      toCreate.set(k, { type: d.type, name: d.category, color: nextColor() });
    }
    valid.push({
      type: d.type,
      categoryKey: k,
      title: d.title,
      amountPaise: toPaise(d.amount),
      txnDate: parseDate(d.date),
      note: d.note,
    });
  });

  if (valid.length > 0) {
    // One transaction: new categories + every valid row, or nothing.
    await prisma.$transaction(async (tx) => {
      for (const [k, c] of toCreate) {
        const created = await tx.category.create({ data: { userId, ...c, icon: 'tag' } });
        known.set(k, created.id);
      }
      await tx.transaction.createMany({
        data: valid.map((v) => ({
          userId,
          type: v.type,
          title: v.title,
          amountPaise: v.amountPaise,
          txnDate: v.txnDate,
          note: v.note ?? null,
          categoryId: known.get(v.categoryKey)!,
          source: 'CSV' as const,
        })),
      });
    });
  }
  return { imported: valid.length, skipped, failed };
}

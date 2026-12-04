import {
  formatDate,
  toPaise,
  toRupees,
  type TransactionDto,
  type TransactionInput,
  type TransactionQuery,
} from '@moneywise/shared';
import type { RequestHandler } from 'express';
import { userIdOf } from '../../middleware/requireAuth';
import { today } from '../../utils/clock';
import { csvHeaderLine, csvRows } from '../../utils/csv';
import { AppError } from '../../utils/errors';
import * as service from './service';

const idOf = (p: Record<string, string | undefined>): string => p.id as string;

/** Rupees ↔ paise happens here, at the API boundary (CLAUDE.md rule 1). */
export function toDto(r: service.TransactionRow): TransactionDto {
  return {
    id: r.id,
    type: r.type,
    title: r.title,
    amount: toRupees(r.amountPaise),
    txnDate: formatDate(r.txnDate),
    note: r.note,
    source: r.source,
    category: r.category,
  };
}

function toWrite(input: TransactionInput): service.TxnWrite {
  const { amount, ...rest } = input;
  return { ...rest, amountPaise: toPaise(amount) };
}

export const list: RequestHandler = async (req, res, next) => {
  try {
    const { rows, meta, sums } = await service.list(
      userIdOf(req),
      req.query as unknown as TransactionQuery,
    );
    res.json({
      data: rows.map(toDto),
      meta,
      sums: { income: toRupees(sums.income), expenses: toRupees(sums.expenses) },
    });
  } catch (err) {
    next(err);
  }
};

export const get: RequestHandler = async (req, res, next) => {
  try {
    res.json(toDto(await service.get(userIdOf(req), idOf(req.params))));
  } catch (err) {
    next(err);
  }
};

export const create: RequestHandler = async (req, res, next) => {
  try {
    const row = await service.create(userIdOf(req), toWrite(req.body as TransactionInput));
    res.status(201).json(toDto(row));
  } catch (err) {
    next(err);
  }
};

export const update: RequestHandler = async (req, res, next) => {
  try {
    const row = await service.update(
      userIdOf(req),
      idOf(req.params),
      toWrite(req.body as TransactionInput),
    );
    res.json(toDto(row));
  } catch (err) {
    next(err);
  }
};

export const remove: RequestHandler = async (req, res, next) => {
  try {
    await service.remove(userIdOf(req), idOf(req.params));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

export const exportCsv: RequestHandler = async (req, res, next) => {
  try {
    const batches = service.exportBatches(userIdOf(req), req.query as unknown as TransactionQuery);
    // Pull the first batch before sending headers so a DB failure can still be a clean 500.
    const first = await batches.next();
    res.status(200);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="moneywise-transactions-${formatDate(today())}.csv"`,
    );
    res.write(csvHeaderLine());
    const write = (rows: service.TransactionRow[]) =>
      res.write(
        csvRows(
          rows.map((r) => [
            formatDate(r.txnDate),
            r.type.toLowerCase(),
            r.category.name,
            r.title,
            toRupees(r.amountPaise),
            r.note ?? '',
          ]),
        ),
      );
    try {
      if (!first.done) {
        write(first.value);
        for await (const rows of batches) write(rows);
      }
      res.end();
    } catch (err) {
      res.destroy(err as Error); // headers already sent: abort instead of a truncated "success"
    }
  } catch (err) {
    next(err);
  }
};

export const importCsv: RequestHandler = async (req, res, next) => {
  try {
    if (!req.file) throw new AppError(400, 'BAD_REQUEST', 'Attach a CSV file in the "file" field');
    const { createMissingCategories } = req.query as unknown as {
      createMissingCategories: boolean;
    };
    const result = await service.importCsv(
      userIdOf(req),
      req.file.buffer.toString('utf8'),
      createMissingCategories,
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

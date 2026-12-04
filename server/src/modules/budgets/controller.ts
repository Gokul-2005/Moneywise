import {
  toPaise,
  toRupees,
  type BudgetsQuery,
  type CopyBudgetInput,
  type CreateBudgetInput,
  type UpdateBudgetInput,
} from '@moneywise/shared';
import type { RequestHandler } from 'express';
import { userIdOf } from '../../middleware/requireAuth';
import { budgetsToDto } from './dto';
import * as service from './service';

const idOf = (p: Record<string, string | undefined>): string => p.id as string;
const rowDto = (r: service.BudgetRow) => ({
  id: r.id,
  categoryId: r.categoryId,
  month: r.month,
  limit: toRupees(r.limitPaise),
});

export const get: RequestHandler = async (req, res, next) => {
  try {
    const { month } = req.query as unknown as BudgetsQuery;
    res.json(budgetsToDto(await service.getBudgets(userIdOf(req), month)));
  } catch (err) {
    next(err);
  }
};

export const create: RequestHandler = async (req, res, next) => {
  try {
    const { limit, ...rest } = req.body as CreateBudgetInput;
    res
      .status(201)
      .json(
        rowDto(await service.createBudget(userIdOf(req), { ...rest, limitPaise: toPaise(limit) })),
      );
  } catch (err) {
    next(err);
  }
};

export const update: RequestHandler = async (req, res, next) => {
  try {
    const { limit } = req.body as UpdateBudgetInput;
    res.json(rowDto(await service.updateBudget(userIdOf(req), idOf(req.params), toPaise(limit))));
  } catch (err) {
    next(err);
  }
};

export const remove: RequestHandler = async (req, res, next) => {
  try {
    await service.deleteBudget(userIdOf(req), idOf(req.params));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

export const copy: RequestHandler = async (req, res, next) => {
  try {
    const { fromMonth, toMonth } = req.body as CopyBudgetInput;
    res.json(await service.copyBudgets(userIdOf(req), fromMonth, toMonth));
  } catch (err) {
    next(err);
  }
};

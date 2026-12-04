import type {
  CreateCategoryInput,
  ReassignCategoryInput,
  UpdateCategoryInput,
} from '@moneywise/shared';
import type { RequestHandler } from 'express';
import { userIdOf } from '../../middleware/requireAuth';
import * as service from './service';

const idOf = (p: Record<string, string | undefined>): string => p.id as string;

export const list: RequestHandler = async (req, res, next) => {
  try {
    const { type } = req.query as { type?: 'INCOME' | 'EXPENSE' };
    res.json({ data: await service.list(userIdOf(req), type) });
  } catch (err) {
    next(err);
  }
};

export const palette: RequestHandler = async (req, res, next) => {
  try {
    res.json(await service.palette(userIdOf(req)));
  } catch (err) {
    next(err);
  }
};

export const create: RequestHandler = async (req, res, next) => {
  try {
    res.status(201).json(await service.create(userIdOf(req), req.body as CreateCategoryInput));
  } catch (err) {
    next(err);
  }
};

export const update: RequestHandler = async (req, res, next) => {
  try {
    res.json(
      await service.update(userIdOf(req), idOf(req.params), req.body as UpdateCategoryInput),
    );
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

export const reassign: RequestHandler = async (req, res, next) => {
  try {
    res.json(
      await service.reassign(userIdOf(req), idOf(req.params), req.body as ReassignCategoryInput),
    );
  } catch (err) {
    next(err);
  }
};

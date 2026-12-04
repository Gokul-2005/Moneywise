import { backupSchema } from '@moneywise/shared';
import type { RequestHandler } from 'express';
import { userIdOf } from '../../middleware/requireAuth';
import { zodDetails } from '../../middleware/errorHandler';
import { AppError } from '../../utils/errors';
import { adaptPrototypeBackup, isPrototypeBackup } from './prototypeAdapter';
import * as service from './service';

export const backup: RequestHandler = async (req, res, next) => {
  try {
    const data = await service.exportBackup(userIdOf(req));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="moneywise-backup-${data.exportedAt.slice(0, 10)}.json"`,
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
};

/** Detect v3 / prototype v2, validate completely, and only then write (nothing changes on 422). */
export const restore: RequestHandler = async (req, res, next) => {
  try {
    const body: unknown = req.body;
    const prototype = isPrototypeBackup(body);
    const candidate = prototype ? adaptPrototypeBackup(body) : body;
    const parsed = backupSchema.safeParse(candidate);
    if (!parsed.success) {
      const hint = prototype ? 'Prototype backup is invalid' : 'Backup file is invalid';
      throw new AppError(422, 'INVALID_BACKUP', hint, zodDetails(parsed.error).slice(0, 20));
    }
    const restored = await service.restoreBackup(userIdOf(req), parsed.data, {
      ensureDefaults: prototype,
    });
    res.json({ restored, source: prototype ? 'prototype-v2' : 'v3' });
  } catch (err) {
    next(err);
  }
};

export const clearFinance: RequestHandler = async (req, res, next) => {
  try {
    await service.clearFinanceData(userIdOf(req));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

export const resetDemo: RequestHandler = async (req, res, next) => {
  try {
    res.json({ restored: await service.resetToDemo(userIdOf(req)) });
  } catch (err) {
    next(err);
  }
};

import { confirmDeleteSchema, confirmResetSchema } from '@moneywise/shared';
import express, { Router, type ErrorRequestHandler } from 'express';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import { AppError } from '../../utils/errors';
import * as controller from './controller';

/** Backups can be large; this route has its own limit and reports unreadable JSON as 422. */
export const RESTORE_LIMIT = '20mb';
const restoreParseError: ErrorRequestHandler = (err, _req, _res, next) => {
  const type = (err as { type?: string } | null)?.type;
  if (type === 'entity.parse.failed')
    return next(new AppError(422, 'INVALID_BACKUP', 'Backup file is not valid JSON'));
  if (type === 'entity.too.large')
    return next(new AppError(422, 'INVALID_BACKUP', 'Backup file is too large'));
  next(err);
};

export function settingsRoutes(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get('/backup', controller.backup);
  router.post(
    '/restore',
    express.json({ limit: RESTORE_LIMIT }),
    restoreParseError,
    controller.restore,
  );
  router.delete('/finance-data', validate(confirmDeleteSchema), controller.clearFinance);
  router.post('/reset-demo', validate(confirmResetSchema), controller.resetDemo);
  return router;
}

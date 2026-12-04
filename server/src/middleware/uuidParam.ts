import type { RequestHandler } from 'express';
import { AppError } from '../utils/errors';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A malformed `:id` is simply "not found" (404) — never a Prisma error leaking as 500. */
export const uuidParam: RequestHandler = (req, _res, next) => {
  const id = req.params.id;
  if (!id || !UUID_RE.test(id)) return next(new AppError(404, 'NOT_FOUND', 'Record not found'));
  next();
};

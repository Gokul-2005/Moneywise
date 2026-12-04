import { Prisma } from '@prisma/client';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError, type ErrorDetail } from '../utils/errors';
import { logger } from '../utils/logger';

export function zodDetails(error: ZodError): ErrorDetail[] {
  return error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
}

function body(code: string, message: string, details?: ErrorDetail[]) {
  return { error: { code, message, ...(details ? { details } : {}) } };
}

/** Unknown route → 404 in the standard error format. */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'Route not found'));
};

/** Central error formatter (docs/04). Never leaks stack traces or internals. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) return;

  if (err instanceof AppError) {
    res.status(err.status).json(body(err.code, err.message, err.details));
    return;
  }
  if (err instanceof ZodError) {
    res.status(422).json(body('VALIDATION_ERROR', 'Invalid request', zodDetails(err)));
    return;
  }
  // body-parser failures: malformed JSON / payload too large.
  const bodyParserType = (err as { type?: string } | null)?.type;
  if (bodyParserType === 'entity.parse.failed') {
    res.status(400).json(body('BAD_REQUEST', 'Malformed JSON body'));
    return;
  }
  if (bodyParserType === 'entity.too.large') {
    res.status(400).json(body('BAD_REQUEST', 'Request body too large'));
    return;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json(body('DUPLICATE', 'A record with these values already exists'));
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json(body('NOT_FOUND', 'Record not found'));
      return;
    }
  }

  (req.log ?? logger).error({ err }, 'Unhandled error');
  res.status(500).json(body('INTERNAL', 'Something went wrong'));
};

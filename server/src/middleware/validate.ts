import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { AppError } from '../utils/errors';
import { zodDetails } from './errorHandler';

type Source = 'body' | 'query' | 'params';

/**
 * Validate and replace `req[source]` with the parsed (trimmed/normalised) data.
 * Failure → 422 VALIDATION_ERROR with field-level details (docs/04).
 */
export function validate(schema: ZodTypeAny, source: Source = 'body'): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return next(
        new AppError(422, 'VALIDATION_ERROR', 'Invalid request', zodDetails(result.error)),
      );
    }
    // Express 4 req.query/params are plain writable properties.
    (req as unknown as Record<Source, unknown>)[source] = result.data;
    next();
  };
}

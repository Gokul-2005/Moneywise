import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { AppError } from '../utils/errors';

/**
 * Login limiter: 5 failed attempts per 15 minutes per IP → 429 RATE_LIMITED.
 * Successful logins are not counted. Create one per app instance
 * (createApp) so tests never share counters.
 */
export function createLoginLimiter(): RequestHandler {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', 'Too many login attempts. Please try again later.'));
    },
  });
}

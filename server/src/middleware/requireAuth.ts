import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/errors';

/**
 * Verifies `Authorization: Bearer <accessToken>` and sets `req.user.id`.
 * 401 TOKEN_EXPIRED lets the client refresh silently; 401 UNAUTHENTICATED otherwise.
 */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.header('authorization');
  const match = header ? /^Bearer\s+(\S+)$/i.exec(header) : null;
  if (!match?.[1]) {
    return next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
  }
  try {
    const payload = jwt.verify(match[1], env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
    const sub = typeof payload === 'object' ? payload.sub : undefined;
    if (!sub) throw new Error('missing sub');
    req.user = { id: sub };
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      return next(new AppError(401, 'TOKEN_EXPIRED', 'Access token expired'));
    }
    next(new AppError(401, 'UNAUTHENTICATED', 'Invalid access token'));
  }
};

/** Convenience for controllers behind requireAuth. */
export function userIdOf(req: { user?: { id: string } }): string {
  if (!req.user) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
  return req.user.id;
}

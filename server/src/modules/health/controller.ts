import { formatDate } from '@moneywise/shared';
import type { RequestHandler } from 'express';
import { env } from '../../config/env';
import { today } from '../../utils/clock';
import { prisma } from '../../utils/prisma';

/** Public. The client uses `today` as the server's notion of the current date. */
export const health: RequestHandler = async (_req, res) => {
  let db: 'ok' | 'down' = 'ok';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    db = 'down';
  }
  res.json({ api: 'ok', db, today: formatDate(today()), version: env.APP_VERSION });
};

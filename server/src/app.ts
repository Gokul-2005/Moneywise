import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { authRoutes } from './modules/auth/routes';
import { billRoutes } from './modules/bills/routes';
import { budgetRoutes } from './modules/budgets/routes';
import { categoryRoutes } from './modules/categories/routes';
import { dashboardRoutes } from './modules/dashboard/routes';
import { transactionRoutes } from './modules/transactions/routes';
import { goalRoutes } from './modules/goals/routes';
import { settingsRoutes } from './modules/settings/routes';
import { healthRoutes } from './modules/health/routes';
import { AppError } from './utils/errors';
import { logger } from './utils/logger';

/** Build the Express app. A factory so tests get isolated instances (e.g. rate-limit stores). */
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  // Behind Render/Railway's proxy the client IP comes from X-Forwarded-For (needed for rate limiting).
  if (env.NODE_ENV === 'production') app.set('trust proxy', 1);

  // Order per docs/01: helmet → cors → json → cookieParser → pino-http → routes → 404 → errorHandler
  app.use(helmet());
  app.use(
    cors({
      // Requests that carry an Origin other than CLIENT_ORIGIN are rejected outright (403),
      // not merely left without CORS headers. No Origin (curl, server-to-server) is allowed.
      origin: (origin, callback) => {
        if (!origin || origin === env.CLIENT_ORIGIN) return callback(null, true);
        callback(new AppError(403, 'ORIGIN_NOT_ALLOWED', 'Origin not allowed'));
      },
      credentials: true,
      // The client reads the server-chosen CSV filename from Content-Disposition.
      exposedHeaders: ['Content-Disposition'],
    }),
  );
  // The restore route parses its own (larger) body; see modules/settings/routes.ts.
  const json = express.json({ limit: '1mb' });
  app.use((req, res, next) =>
    req.path === '/api/v1/settings/restore' ? next() : json(req, res, next),
  );
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));

  const api = express.Router();
  api.use('/health', healthRoutes());
  api.use('/auth', authRoutes());
  api.use('/categories', categoryRoutes());
  api.use('/transactions', transactionRoutes());
  api.use('/budgets', budgetRoutes());
  api.use('/bills', billRoutes());
  api.use('/goals', goalRoutes());
  api.use('/settings', settingsRoutes());
  api.use('/dashboard', dashboardRoutes());
  app.use('/api/v1', api);

  // Single-origin deployment: the SPA is served by the API so the SameSite=Strict refresh cookie
  // is first-party. Unknown non-API GETs get index.html (client-side routing).
  if (env.CLIENT_DIST && existsSync(join(env.CLIENT_DIST, 'index.html'))) {
    const dist = env.CLIENT_DIST;
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    // Paths with a file extension are real assets: a miss stays a 404, never index.html.
    app.get(/^\/(?!api(\/|$))[^.]*$/, (_req, res) => res.sendFile(join(dist, 'index.html')));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

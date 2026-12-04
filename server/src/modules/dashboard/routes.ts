import { dashboardQuerySchema } from '@moneywise/shared';
import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import * as controller from './controller';

export function dashboardRoutes(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get('/summary', validate(dashboardQuerySchema, 'query'), controller.summary);
  return router;
}

import {
  budgetsQuerySchema,
  copyBudgetSchema,
  createBudgetSchema,
  updateBudgetSchema,
} from '@moneywise/shared';
import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import { uuidParam } from '../../middleware/uuidParam';
import * as controller from './controller';

export function budgetRoutes(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get('/', validate(budgetsQuerySchema, 'query'), controller.get);
  router.post('/', validate(createBudgetSchema), controller.create);
  // Registered before '/:id' so "copy" is never read as an id.
  router.post('/copy', validate(copyBudgetSchema), controller.copy);
  router.put('/:id', uuidParam, validate(updateBudgetSchema), controller.update);
  router.delete('/:id', uuidParam, controller.remove);
  return router;
}

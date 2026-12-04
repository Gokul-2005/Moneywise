import {
  categoryQuerySchema,
  createCategorySchema,
  reassignCategorySchema,
  updateCategorySchema,
} from '@moneywise/shared';
import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import { uuidParam } from '../../middleware/uuidParam';
import * as controller from './controller';

export function categoryRoutes(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get('/', validate(categoryQuerySchema, 'query'), controller.list);
  // Registered before '/:id' so "palette" is never read as an id.
  router.get('/palette', controller.palette);
  router.post('/', validate(createCategorySchema), controller.create);
  router.put('/:id', uuidParam, validate(updateCategorySchema), controller.update);
  router.post('/:id/reassign', uuidParam, validate(reassignCategorySchema), controller.reassign);
  router.delete('/:id', uuidParam, controller.remove);
  return router;
}

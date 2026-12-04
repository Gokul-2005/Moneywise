import { billInputSchema, billPaySchema, billsQuerySchema } from '@moneywise/shared';
import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import { uuidParam } from '../../middleware/uuidParam';
import * as controller from './controller';

export function billRoutes(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get('/', validate(billsQuerySchema, 'query'), controller.list);
  router.post('/', validate(billInputSchema), controller.create);
  router.put('/:id', uuidParam, validate(billInputSchema), controller.update);
  router.delete('/:id', uuidParam, controller.remove);
  router.post('/:id/pay', uuidParam, validate(billPaySchema), controller.pay);
  router.get('/:id/payments', uuidParam, controller.payments);
  return router;
}

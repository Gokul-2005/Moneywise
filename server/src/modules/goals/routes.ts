import { contributionInputSchema, goalInputSchema, goalsQuerySchema } from '@moneywise/shared';
import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import { uuidParam } from '../../middleware/uuidParam';
import * as controller from './controller';

export function goalRoutes(): Router {
  const router = Router();
  router.use(requireAuth);
  router.get('/', validate(goalsQuerySchema, 'query'), controller.list);
  router.post('/', validate(goalInputSchema), controller.create);
  router.put('/:id', uuidParam, validate(goalInputSchema), controller.update);
  router.delete('/:id', uuidParam, controller.remove);
  router.get('/:id/contributions', uuidParam, controller.contributions);
  router.post(
    '/:id/contributions',
    uuidParam,
    validate(contributionInputSchema),
    controller.contribute,
  );
  router.delete('/:id/contributions/:cid', uuidParam, controller.removeContribution);
  return router;
}

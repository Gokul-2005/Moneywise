import { Router } from 'express';
import { health } from './controller';

export function healthRoutes(): Router {
  const router = Router();
  router.get('/', health);
  return router;
}

import { changePasswordSchema, loginSchema, registerSchema } from '@moneywise/shared';
import { Router } from 'express';
import { createLoginLimiter } from '../../middleware/rateLimit';
import { requireAuth } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import * as controller from './controller';

/** Built per app instance so each createApp() gets its own login rate-limit store. */
export function authRoutes(): Router {
  const router = Router();
  const loginLimiter = createLoginLimiter();

  router.post('/register', validate(registerSchema), controller.register);
  router.post('/login', loginLimiter, validate(loginSchema), controller.login);
  router.post('/refresh', controller.refresh);
  // Authenticated by the refresh cookie itself (SameSite=Strict, path-scoped), not a bearer
  // token, so an expired access token can never block signing out.
  router.post('/logout', controller.logout);
  router.get('/me', requireAuth, controller.me);
  // requireAuth runs before validate so unauthenticated callers always get 401 (TC-SEC-02).
  router.put('/password', requireAuth, validate(changePasswordSchema), controller.changePassword);

  return router;
}

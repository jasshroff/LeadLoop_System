import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authController } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ApiError } from '../utils/errors.js';
import { loginSchema, registerSchema } from '../validation/authSchemas.js';

export function authRoutes(config) {
  const router = Router();
  const controller = authController(config);
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.authRateLimit,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Too many attempts. Please wait 15 minutes and try again.');
    },
  });

  router.post('/register', limiter, validateBody(registerSchema), controller.register);
  router.post('/login', limiter, validateBody(loginSchema), controller.login);
  router.post('/logout', controller.logout);
  router.get('/me', requireAuth(config), controller.me);
  return router;
}

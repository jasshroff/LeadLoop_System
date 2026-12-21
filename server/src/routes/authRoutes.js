import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { accountLimiter, authLimiter } from '../middleware/authLimiter.js';
import { validateBody } from '../middleware/validate.js';
import {
  forgotSchema,
  joinSchema,
  loginSchema,
  registerSchema,
  resetSchema,
  tokenSchema,
} from '../validation/authSchemas.js';

export function authRoutes(config) {
  const router = Router();
  const controller = authController(config);
  const limiter = authLimiter(config, 'auth');
  const linkLimiter = authLimiter(config, 'links');
  const mailLimiter = authLimiter(config, 'mail', { countAll: true });

  router.get('/options', controller.options);
  // Every attempt counts: a successful registration creates an account and sends an email.
  const registerLimiter = authLimiter(config, 'register', { countAll: true });
  router.post('/register', registerLimiter, validateBody(registerSchema), controller.register);
  router.post('/login', limiter, validateBody(loginSchema), accountLimiter(config), controller.login);
  router.post('/logout', controller.logout);
  router.get('/me', requireAuth(config), controller.me);

  router.post('/forgot', controller.requireMail, mailLimiter, validateBody(forgotSchema), controller.forgot);
  router.post('/reset', linkLimiter, validateBody(resetSchema), controller.reset);
  router.post('/verify', linkLimiter, validateBody(tokenSchema), controller.verify);
  router.post('/verify/resend', requireAuth(config), controller.requireMail, mailLimiter, controller.resendVerification);

  router.post('/invitation', linkLimiter, validateBody(tokenSchema), controller.invitation);
  router.post('/join', linkLimiter, validateBody(joinSchema), controller.join);
  return router;
}

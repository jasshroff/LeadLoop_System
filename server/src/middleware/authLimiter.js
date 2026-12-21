import { rateLimit } from 'express-rate-limit';
import { MongoRateLimitStore } from '../services/rateLimitStore.js';
import { hashEmail, knownBrowser } from '../services/sessionService.js';
import { ApiError } from '../utils/errors.js';

/**
 * Slows down guessing. By default only failures count; `countAll` is for actions that cost
 * something even when they succeed, such as sending an email.
 */
export const authLimiter = (
  config,
  name,
  { countAll = false, message = 'Too many attempts. Please wait 15 minutes and try again.', ...options } = {},
) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.authRateLimit,
    skipSuccessfulRequests: !countAll,
    store: new MongoRateLimitStore(name),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new ApiError(429, 'TOO_MANY_ATTEMPTS', message);
    },
    ...options,
  });

/**
 * Limits wrong passwords for one account, however many addresses they come from. Browsers
 * that have signed in to it before are counted one by one, so strangers cannot lock the owner
 * out and a stolen cookie gains only a few guesses. Runs after validation. Unknown emails are
 * counted too, so being blocked does not reveal who has an account.
 */
export const accountLimiter = (config) =>
  authLimiter(config, 'account', {
    keyGenerator: (req) => {
      const { email } = req.validated;
      const device = knownBrowser(req, email, config);
      return device ? `device:${device}` : hashEmail(email);
    },
    standardHeaders: false,
    message:
      'Too many wrong passwords for this account. Wait 15 minutes, use a browser you have signed in with before, reset your password, or sign in with Google.',
  });

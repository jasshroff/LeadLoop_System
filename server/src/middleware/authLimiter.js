import { rateLimit } from 'express-rate-limit';
import { MongoRateLimitStore } from '../services/rateLimitStore.js';
import { ApiError } from '../utils/errors.js';

/**
 * Slows down guessing. By default only failures count; `countAll` is for actions that cost
 * something even when they succeed, such as sending an email.
 */
export const authLimiter = (config, name, { countAll = false } = {}) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.authRateLimit,
    skipSuccessfulRequests: !countAll,
    store: new MongoRateLimitStore(name),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: () => {
      throw new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Too many attempts. Please wait 15 minutes and try again.');
    },
  });

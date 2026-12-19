import { ApiError } from '../utils/errors.js';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

const sameHost = (origin, host) => {
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
};

/**
 * CSRF defence: browsers attach Origin to state-changing requests, so anything from a
 * site we do not know is refused, even when COOKIE_SAMESITE=none.
 */
export const checkOrigin = (allowedOrigins) => (req, _res, next) => {
  const origin = req.get('origin');
  if (
    SAFE_METHODS.includes(req.method) ||
    !origin ||
    allowedOrigins.includes(origin) ||
    sameHost(origin, req.get('host'))
  ) {
    return next();
  }
  throw new ApiError(403, 'FORBIDDEN_ORIGIN', 'This request came from an origin that is not allowed.');
};

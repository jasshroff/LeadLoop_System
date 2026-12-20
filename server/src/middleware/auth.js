import { SESSION_COOKIE, findSession } from '../services/sessionService.js';
import { ApiError, unauthorized } from '../utils/errors.js';

/** Sets req.user to the account that owns the data, and req.actor to the person signed in. */
export const requireAuth = (config) => async (req, _res, next) => {
  const session = await findSession(req.cookies?.[SESSION_COOKIE], config);
  if (!session) throw unauthorized();
  req.user = session.owner;
  req.actor = session.actor;
  req.signedInAt = session.signedInAt;
  next();
};

/** For business settings and connections, which team members cannot change. */
export function requireOwner(req, _res, next) {
  if (!req.actor.memberOf) return next();
  throw new ApiError(403, 'OWNER_ONLY', 'Only the account owner can do this.');
}

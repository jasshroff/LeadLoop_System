import { User } from '../models/User.js';
import { SESSION_COOKIE, readSession } from '../services/sessionService.js';
import { unauthorized } from '../utils/errors.js';

export const requireAuth = (config) => async (req, _res, next) => {
  const userId = readSession(req.cookies?.[SESSION_COOKIE], config);
  const user = userId && (await User.findById(userId));
  if (!user) throw unauthorized();
  req.user = user;
  next();
};

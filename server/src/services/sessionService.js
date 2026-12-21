import jwt from 'jsonwebtoken';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';

export const SESSION_COOKIE = 'leadloop_session';
const DAY_MS = 24 * 60 * 60 * 1000;

const cookieOptions = (config) => ({
  httpOnly: true,
  secure: config.isProduction,
  sameSite: config.cookieSameSite,
  path: '/',
});

export async function startSession(res, user, config) {
  const maxAge = config.sessionDays * DAY_MS;
  const session = await Session.create({ userId: user._id, expiresAt: new Date(Date.now() + maxAge) });
  const token = jwt.sign({ sid: String(session._id) }, config.jwtSecret, {
    algorithm: 'HS256',
    subject: String(user._id),
    expiresIn: `${config.sessionDays}d`,
  });
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(config), maxAge });
}

function readToken(token, config) {
  try {
    const { sid, sub } = jwt.verify(token ?? '', config.jwtSecret, { algorithms: ['HS256'] });
    return sid && sub ? { _id: sid, userId: sub } : null;
  } catch {
    return null;
  }
}

export async function endSession(req, res, config) {
  const filter = readToken(req.cookies?.[SESSION_COOKIE], config);
  if (filter) await Session.deleteOne(filter);
  res.clearCookie(SESSION_COOKIE, cookieOptions(config));
}

export const endAllSessions = (userId) => Session.deleteMany({ userId });

/**
 * Returns null for a missing, expired, tampered or ended session, and for a paused team
 * member. Otherwise `actor` is the person signed in, and `owner` is the account whose data they work with: their own, or for
 * a team member, the owner who invited them.
 */
export async function findSession(token, config) {
  const filter = readToken(token, config);
  const session = filter && (await Session.findOne({ ...filter, expiresAt: { $gt: new Date() } }));
  const actor = session && (await User.findById(session.userId));
  if (!actor || actor.pausedAt) return null;
  const owner = actor.memberOf ? await User.findById(actor.memberOf) : actor;
  return owner && { actor, owner, signedInAt: session.createdAt.getTime() };
}

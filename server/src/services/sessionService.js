import { createHash, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';

export const SESSION_COOKIE = 'leadloop_session';
const DEVICE_COOKIE = 'leadloop_device';
const DEVICE_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Secure whenever the visit is over HTTPS, even if NODE_ENV was left unset on a live server.
 * `req.secure` relies on TRUST_PROXY to see HTTPS that a host's proxy ended.
 */
export const isSecureRequest = (req, config) => config.secureCookies || Boolean(req?.secure);

const cookieOptions = (config, req) => ({
  httpOnly: true,
  secure: isSecureRequest(req, config),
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
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(config, res.req), maxAge });
  rememberBrowser(res, user.email, config);
}

export const hashEmail = (email) => createHash('sha256').update(email).digest('hex');

/**
 * Marks a browser that has proved it belongs to an account, so guesses made elsewhere cannot
 * lock it out; see accountLimiter. It gives no access, and signing out leaves it in place.
 */
export function rememberBrowser(res, email, config) {
  const token = jwt.sign({ purpose: 'device', account: hashEmail(email) }, config.jwtSecret, {
    algorithm: 'HS256',
    jwtid: randomUUID(),
    expiresIn: `${DEVICE_DAYS}d`,
  });
  res.cookie(DEVICE_COOKIE, token, { ...cookieOptions(config, res.req), path: '/api/auth', maxAge: DEVICE_DAYS * DAY_MS });
}

/** The ID of a browser that has signed in to this account before, or null. */
export function knownBrowser(req, email, config) {
  try {
    const device = jwt.verify(req.cookies?.[DEVICE_COOKIE] ?? '', config.jwtSecret, { algorithms: ['HS256'] });
    return device.purpose === 'device' && device.account === hashEmail(email) ? device.jti : null;
  } catch {
    return null;
  }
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
  res.clearCookie(SESSION_COOKIE, cookieOptions(config, req));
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

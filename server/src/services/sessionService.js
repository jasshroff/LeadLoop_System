import jwt from 'jsonwebtoken';

export const SESSION_COOKIE = 'leadloop_session';
const DAY_MS = 24 * 60 * 60 * 1000;

const cookieOptions = (config) => ({
  httpOnly: true,
  secure: config.isProduction,
  sameSite: config.cookieSameSite,
  path: '/',
});

export function startSession(res, userId, config) {
  const token = jwt.sign({}, config.jwtSecret, {
    algorithm: 'HS256',
    subject: String(userId),
    expiresIn: `${config.sessionDays}d`,
  });
  res.cookie(SESSION_COOKIE, token, {
    ...cookieOptions(config),
    maxAge: config.sessionDays * DAY_MS,
  });
}

export function endSession(res, config) {
  res.clearCookie(SESSION_COOKIE, cookieOptions(config));
}

/** Returns the user ID, or null for a missing, expired or tampered token. */
export function readSession(token, config) {
  if (!token) return null;
  try {
    return jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }).sub;
  } catch {
    return null;
  }
}

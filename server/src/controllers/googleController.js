import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { GoogleError } from '../services/googleApi.js';
import {
  GoogleSignInError,
  chooseLocation,
  connectGoogle,
  disconnectGoogle,
  listLocations,
  registerWithGoogle,
  signInWithGoogle,
} from '../services/googleService.js';
import { getFeed, markSeen, syncReviews } from '../services/reviewService.js';
import { SESSION_COOKIE, readSession, startSession } from '../services/sessionService.js';
import { User } from '../models/User.js';
import { isTimeZone } from '../utils/dates.js';
import { ApiError } from '../utils/errors.js';

const STATE_COOKIE = 'leadloop_google';
const STATE_MINUTES = 10;
const PAGES = { signin: '/sign-in', register: '/register', connect: '/google' };

const same = (a, b) =>
  typeof a === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function googleController(config, google) {
  const deps = { google, secret: config.jwtSecret };
  const stateCookie = {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax', // must survive the top-level redirect back from Google
    path: '/api/google',
  };
  const toClient = (path) => `${config.google.appUrl}${path}`;

  return {
    status(_req, res) {
      res.json({ data: { enabled: Boolean(google), appUrl: config.google?.appUrl ?? null } });
    },

    requireGoogle(_req, _res, next) {
      if (google) return next();
      throw new ApiError(503, 'GOOGLE_NOT_CONFIGURED', 'Google is not set up on this server yet.');
    },

    start(req, res) {
      const mode = Object.hasOwn(PAGES, req.query.mode) ? req.query.mode : 'signin';
      const state = randomBytes(24).toString('base64url');
      const verifier = randomBytes(32).toString('base64url');
      const timeZone = String(req.query.timeZone ?? '');
      const pending = {
        purpose: 'google',
        mode,
        state,
        verifier,
        timeZone: isTimeZone(timeZone) ? timeZone : 'Asia/Kolkata',
        userId: mode === 'connect' ? readSession(req.cookies[SESSION_COOKIE], config) : null,
      };
      if (mode === 'connect' && !pending.userId) return res.redirect(toClient('/sign-in'));

      const token = jwt.sign(pending, config.jwtSecret, { expiresIn: `${STATE_MINUTES}m` });
      res.cookie(STATE_COOKIE, token, { ...stateCookie, maxAge: STATE_MINUTES * 60 * 1000 });
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      res.redirect(google.authorizeUrl({ state, challenge, withBusiness: mode !== 'signin' }));
    },

    /** A browser navigation, so every outcome is a redirect rather than JSON. */
    async callback(req, res) {
      res.clearCookie(STATE_COOKIE, stateCookie);
      let pending;
      try {
        pending = jwt.verify(req.cookies[STATE_COOKIE] ?? '', config.jwtSecret, { algorithms: ['HS256'] });
      } catch {
        // Missing or expired; handled below.
      }
      if (pending?.purpose !== 'google' || !same(req.query.state, pending.state)) {
        return res.redirect(toClient('/sign-in?google=expired'));
      }
      const fail = (code) => res.redirect(toClient(`${PAGES[pending.mode]}?google=${code}`));
      if (typeof req.query.code !== 'string') return fail('cancelled');

      try {
        const tokens = await google.exchangeCode(req.query.code, pending.verifier);
        const profile = await google.profile(tokens.accessToken);
        if (!profile.sub || !profile.email || profile.email_verified !== true) return fail('unverified_email');
        profile.email = profile.email.toLowerCase();

        if (pending.mode === 'connect') {
          // The same person must still be signed in as when they left for Google.
          const user = await User.findById(pending.userId);
          if (!user || readSession(req.cookies[SESSION_COOKIE], config) !== pending.userId) {
            return res.redirect(toClient('/sign-in?google=expired'));
          }
          await connectGoogle(user, { profile, tokens }, config.jwtSecret);
          return res.redirect(toClient('/google'));
        }
        const user =
          pending.mode === 'register'
            ? await registerWithGoogle({ profile, tokens, timeZone: pending.timeZone }, config.jwtSecret)
            : await signInWithGoogle({ profile });
        startSession(res, user._id, config);
        return res.redirect(toClient(pending.mode === 'register' ? '/google' : '/'));
      } catch (err) {
        if (err instanceof GoogleSignInError) {
          return err.code === 'no_account' ? res.redirect(toClient('/register?google=no_account')) : fail(err.code);
        }
        console.error(err instanceof GoogleError ? err.message : err);
        return fail('failed');
      }
    },

    async locations(req, res) {
      const locations = await listLocations(req.user, deps);
      res.json({ data: locations, meta: { count: locations.length } });
    },

    async choose(req, res) {
      await chooseLocation(req.user, req.validated.name, deps);
      res.json({ data: await getFeed(req.user._id) });
    },

    async disconnect(req, res) {
      await disconnectGoogle(req.user, deps);
      res.status(204).end();
    },

    async feed(req, res) {
      if (google) await syncReviews(req.user._id, deps);
      res.json({ data: await getFeed(req.user._id) });
    },

    async sync(req, res) {
      await syncReviews(req.user._id, deps, { manual: true });
      res.json({ data: await getFeed(req.user._id) });
    },

    async seen(req, res) {
      await markSeen(req.user._id, req.validated.ids);
      res.json({ data: await getFeed(req.user._id) });
    },
  };
}

import { resetPassword, sendPasswordReset, sendVerification, verifyEmail } from '../services/accountLinks.js';
import { registerUser, toPublicUser, verifyCredentials } from '../services/authService.js';
import { endSession, rememberBrowser, startSession } from '../services/sessionService.js';
import { getInvitation, joinTeam } from '../services/teamService.js';
import { ApiError } from '../utils/errors.js';

const logMailError = (err) => console.error(`Account email failed: ${err.code ?? err.name} ${err.responseCode ?? ''}`);

export const authController = (config) => ({
  options(req, res) {
    res.json({ data: { accountEmail: Boolean(req.app.locals.accountMail.mailer) } });
  },
  async register(req, res) {
    const user = await registerUser(req.validated);
    await startSession(res, user, config);
    res.status(201).json({ data: await toPublicUser(user) });
    sendVerification(user, req.app.locals.accountMail).catch(logMailError);
  },
  async login(req, res) {
    const user = await verifyCredentials(req.validated);
    await startSession(res, user, config);
    res.json({ data: await toPublicUser(user) });
  },
  async logout(req, res) {
    await endSession(req, res, config);
    res.status(204).end();
  },
  async me(req, res) {
    res.json({ data: await toPublicUser(req.actor) });
  },

  requireMail(req, _res, next) {
    if (req.app.locals.accountMail.mailer) return next();
    throw new ApiError(503, 'EMAIL_NOT_CONFIGURED', 'This server is not set up to send account emails yet.');
  },
  forgot(req, res) {
    // Answered before looking, so neither the reply nor its timing reveals who has an account.
    res.status(202).json({ data: { sent: true } });
    sendPasswordReset(req.validated.email, req.app.locals.accountMail).catch(logMailError);
  },
  async reset(req, res) {
    const email = await resetPassword(req.validated.token, req.validated.password);
    // They proved the address is theirs, so guesses made elsewhere must not keep them out.
    if (email) rememberBrowser(res, email, config);
    res.status(204).end();
  },
  async resendVerification(req, res) {
    try {
      await sendVerification(req.actor, req.app.locals.accountMail);
    } catch (err) {
      logMailError(err);
      throw new ApiError(502, 'EMAIL_FAILED', 'The email could not be sent. Please try again later.');
    }
    res.status(202).json({ data: { sent: true } });
  },
  async verify(req, res) {
    await verifyEmail(req.validated.token);
    res.status(204).end();
  },

  async invitation(req, res) {
    res.json({ data: await getInvitation(req.validated.token) });
  },
  async join(req, res) {
    const user = await joinTeam(req.validated);
    await startSession(res, user, config);
    res.status(201).json({ data: await toPublicUser(user) });
    sendVerification(user, req.app.locals.accountMail).catch(logMailError);
  },
});

import { parse } from '../middleware/validate.js';
import { changePassword, deleteAccount, hasPassword, updateName, updateProfile } from '../services/accountService.js';
import { toPublicUser } from '../services/authService.js';
import { endSession, startSession } from '../services/sessionService.js';
import { memberProfileSchema, profileSchema } from '../validation/settingsSchemas.js';

// These change the person signed in (req.actor), never the owner on a member's behalf.
export const settingsController = (config) => ({
  async readAccount(req, res) {
    res.json({ data: { hasPassword: await hasPassword(req.actor) } });
  },
  async updateProfile(req, res) {
    const user = req.actor.memberOf
      ? await updateName(req.actor, parse(memberProfileSchema, req.body).name)
      : await updateProfile(req.actor, parse(profileSchema, req.body));
    res.json({ data: await toPublicUser(user) });
  },
  async deleteAccount(req, res) {
    const { currentPassword } = req.validated;
    await deleteAccount(req.actor, currentPassword, req.signedInAt, req.app.locals.googleDeps);
    await endSession(req, res, config);
    res.status(204).end();
  },
  async changePassword(req, res) {
    await changePassword(req.actor, req.validated, req.signedInAt);
    await startSession(res, req.actor, config); // keeps this device signed in
    res.json({ data: { hasPassword: true } });
  },
});

import { Router } from 'express';
import { disconnect, readSettings, updateSettings } from '../controllers/emailController.js';
import * as enquiry from '../controllers/enquiryController.js';
import { settingsController } from '../controllers/settingsController.js';
import * as team from '../controllers/teamController.js';
import { requireOwner } from '../middleware/auth.js';
import { authLimiter } from '../middleware/authLimiter.js';
import { validateBody, validateId } from '../middleware/validate.js';
import { emailSettingsSchema } from '../validation/emailSchemas.js';
import { deleteAccountSchema, enquirySettingsSchema, inviteSchema, passwordSchema } from '../validation/settingsSchemas.js';

export function settingsRoutes(config) {
  const router = Router();
  const controller = settingsController(config);
  // The same name in googleRoutes.js, so guesses are counted together.
  const passwordLimiter = authLimiter(config, 'password');
  router.param('id', validateId);

  router.get('/account', controller.readAccount);
  router.put('/profile', controller.updateProfile);
  router.put('/password', passwordLimiter, validateBody(passwordSchema), controller.changePassword);
  router.get('/email', readSettings);
  router.delete('/account', passwordLimiter, validateBody(deleteAccountSchema), controller.deleteAccount);

  router.use(requireOwner);
  router.put('/email', validateBody(emailSettingsSchema), updateSettings);
  router.delete('/email/connection', disconnect);
  router.get('/enquiry', enquiry.readSettings);
  router.put('/enquiry', validateBody(enquirySettingsSchema), enquiry.updateSettings);
  router.post('/enquiry/link', enquiry.replaceLink);
  router.get('/team', team.read);
  router.post('/team/invitations', passwordLimiter, validateBody(inviteSchema), team.invite);
  router.delete('/team/invitations/:id', team.cancelInvitation);
  router.delete('/team/members/:id', team.removeMember);
  router.post('/team/members/:id/restore', team.restoreMember);
  return router;
}

import { Router } from 'express';
import { googleController } from '../controllers/googleController.js';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import { authLimiter } from '../middleware/authLimiter.js';
import { validateBody, validateId, validateQuery } from '../middleware/validate.js';
import { chooseLocationSchema, olderSchema, replySchema, reviewSettingsSchema, seenSchema } from '../validation/googleSchemas.js';
import { confirmSchema } from '../validation/settingsSchemas.js';

export function googleRoutes(config, deps) {
  const controller = googleController(config, deps);
  const owner = [requireAuth(config), requireOwner];

  const google = Router();
  google.get('/status', controller.status);
  google.delete('/connection', owner, controller.disconnect);
  google.use(controller.requireGoogle);
  google.get('/start', controller.start);
  google.post('/connect', owner, authLimiter(config, 'password'), validateBody(confirmSchema), controller.connect);
  google.get('/callback', controller.callback);
  google.get('/locations', owner, controller.locations);
  google.put('/location', owner, validateBody(chooseLocationSchema), controller.choose);

  const reviews = Router();
  reviews.use(requireAuth(config));
  reviews.param('id', validateId);
  reviews.get('/', controller.feed);
  reviews.post('/sync', controller.requireGoogle, controller.sync);
  reviews.post('/seen', validateBody(seenSchema), controller.seen);
  reviews.put('/settings', requireOwner, validateBody(reviewSettingsSchema), controller.updateReviewSettings);
  reviews.get('/older', controller.requireGoogle, validateQuery(olderSchema), controller.older);
  reviews.post('/:id/lead', controller.addLead);
  reviews.post('/:id/auto-reply', controller.requireGoogle, controller.autoReply);
  reviews.post('/:id/reply', controller.requireGoogle, validateBody(replySchema), controller.reply);

  return { google, reviews };
}

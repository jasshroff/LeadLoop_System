import { Router } from 'express';
import { googleController } from '../controllers/googleController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { googleApi } from '../services/googleApi.js';
import { chooseLocationSchema, seenSchema } from '../validation/googleSchemas.js';

export function googleRoutes(config) {
  const controller = googleController(config, config.google && googleApi(config.google));
  const signedIn = requireAuth(config);

  const google = Router();
  google.get('/status', controller.status);
  google.delete('/connection', signedIn, controller.disconnect);
  google.use(controller.requireGoogle);
  google.get('/start', controller.start);
  google.get('/callback', controller.callback);
  google.get('/locations', signedIn, controller.locations);
  google.put('/location', signedIn, validateBody(chooseLocationSchema), controller.choose);

  const reviews = Router();
  reviews.use(signedIn);
  reviews.get('/', controller.feed);
  reviews.post('/sync', controller.requireGoogle, controller.sync);
  reviews.post('/seen', validateBody(seenSchema), controller.seen);

  return { google, reviews };
}

import { Router } from 'express';
import { readForm, submit } from '../controllers/enquiryController.js';
import { authLimiter } from '../middleware/authLimiter.js';
import { validateBody } from '../middleware/validate.js';
import { enquirySchema } from '../validation/leadSchemas.js';

/** Public: customers use these without an account. */
export function enquiryRoutes(config) {
  const router = Router();
  router.get('/:slug', readForm);
  router.post('/:slug', authLimiter(config, 'enquiry', { countAll: true }), validateBody(enquirySchema), submit);
  return router;
}

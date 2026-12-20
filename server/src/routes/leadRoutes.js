import { Router } from 'express';
import * as controller from '../controllers/leadController.js';
import { emailLead, thankLead } from '../controllers/emailController.js';
import { validateBody, validateLeadId, validateQuery } from '../middleware/validate.js';
import { leadEmailSchema } from '../validation/emailSchemas.js';
import {
  activitySchema,
  createLeadSchema,
  listLeadsSchema,
  stageSchema,
  updateLeadSchema,
} from '../validation/leadSchemas.js';

export const leadRoutes = Router();

leadRoutes.param('id', validateLeadId);

leadRoutes.get('/', validateQuery(listLeadsSchema), controller.list);
leadRoutes.post('/', validateBody(createLeadSchema), controller.create);
leadRoutes.get('/:id', controller.read);
leadRoutes.patch('/:id', validateBody(updateLeadSchema), controller.update);
leadRoutes.delete('/:id', controller.remove);
leadRoutes.patch('/:id/stage', validateBody(stageSchema), controller.changeStage);
leadRoutes.post('/:id/thank-you', thankLead);
leadRoutes.post('/:id/emails', validateBody(leadEmailSchema), emailLead);
leadRoutes.post('/:id/activities', validateBody(activitySchema), controller.addActivity);

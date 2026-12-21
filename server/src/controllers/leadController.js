import { sendAutomaticThankYou } from '../services/emailService.js';
import * as leadService from '../services/leadService.js';

export async function summary(req, res) {
  res.json({ data: await leadService.getDashboard(req.user) });
}

export async function list(req, res) {
  const { leads, ...meta } = await leadService.listLeads(req.user, req.validated);
  res.json({ data: leads, meta });
}

export async function create(req, res) {
  const { sendThankYou, ...fields } = req.validated;
  const lead = await leadService.createLead(req.user, fields);
  await sendAutomaticThankYou(req.user, lead, sendThankYou, req.app.locals.googleDeps);
  // Read again, because sending updates the lead's status and timeline.
  res.status(201).json({ data: await leadService.getLead(req.user, lead.id) });
}

export async function read(req, res) {
  res.json({ data: await leadService.getLead(req.user, req.params.id) });
}

export async function update(req, res) {
  const { sendThankYou, ...fields } = req.validated;
  const { id } = req.params;
  // Google never shares reviewers' addresses, so their thank-you waits until one is added.
  const before = fields.email ? await leadService.getLead(req.user, id) : null;
  const lead = await leadService.updateLead(req.user, id, fields);
  if (!before?.fromGoogleReview || before.email) return res.json({ data: lead });
  await sendAutomaticThankYou(req.user, lead, sendThankYou, req.app.locals.googleDeps);
  res.json({ data: await leadService.getLead(req.user, id) });
}

export async function changeStage(req, res) {
  res.json({ data: await leadService.changeStage(req.user, req.params.id, req.validated.stage) });
}

export async function addActivity(req, res) {
  res.status(201).json({ data: await leadService.addActivity(req.user, req.params.id, req.validated) });
}

export async function remove(req, res) {
  await leadService.deleteLead(req.user, req.params.id);
  res.status(204).end();
}

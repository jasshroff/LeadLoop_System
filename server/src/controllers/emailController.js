import { getEmailSettings, saveEmailSettings, sendThankYou, sendToLead } from '../services/emailService.js';
import { disconnectGmail } from '../services/googleService.js';
import { getLead } from '../services/leadService.js';

export async function readSettings(req, res) {
  res.json({ data: await getEmailSettings(req.user, req.app.locals.googleDeps) });
}

export async function updateSettings(req, res) {
  const user = await saveEmailSettings(req.user, req.validated);
  res.json({ data: await getEmailSettings(user, req.app.locals.googleDeps) });
}

export async function disconnect(req, res) {
  await disconnectGmail(req.user, req.app.locals.googleDeps);
  res.json({ data: await getEmailSettings(req.user, req.app.locals.googleDeps) });
}

export async function thankLead(req, res) {
  await sendThankYou(req.user, req.params.id, req.app.locals.googleDeps);
  res.json({ data: await getLead(req.user, req.params.id) });
}

export async function emailLead(req, res) {
  await sendToLead(req.user, req.params.id, req.validated, req.app.locals.googleDeps);
  res.status(201).json({ data: await getLead(req.user, req.params.id) });
}

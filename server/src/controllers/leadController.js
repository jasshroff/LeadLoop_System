import * as leadService from '../services/leadService.js';

export async function summary(req, res) {
  res.json({ data: await leadService.getDashboard(req.user) });
}

export async function list(req, res) {
  const leads = await leadService.listLeads(req.user, req.validated);
  res.json({ data: leads, meta: { count: leads.length } });
}

export async function create(req, res) {
  res.status(201).json({ data: await leadService.createLead(req.user, req.validated) });
}

export async function read(req, res) {
  res.json({ data: await leadService.getLead(req.user, req.params.id) });
}

export async function update(req, res) {
  res.json({ data: await leadService.updateLead(req.user, req.params.id, req.validated) });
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

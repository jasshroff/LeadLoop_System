import * as teamService from '../services/teamService.js';

export async function read(req, res) {
  res.json({ data: await teamService.getTeam(req.user) });
}

export async function invite(req, res) {
  const { googleDeps: deps, accountMail } = req.app.locals;
  const invitation = await teamService.inviteMember(req.user, req.validated.email, { deps, appUrl: accountMail.appUrl });
  res.status(201).json({ data: { ...invitation, team: await teamService.getTeam(req.user) } });
}

export async function removeMember(req, res) {
  await teamService.removeMember(req.user, req.params.id);
  res.json({ data: await teamService.getTeam(req.user) });
}

export async function cancelInvitation(req, res) {
  await teamService.cancelInvitation(req.user, req.params.id);
  res.json({ data: await teamService.getTeam(req.user) });
}

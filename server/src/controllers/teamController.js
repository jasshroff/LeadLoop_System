import { confirmIdentity } from '../services/accountService.js';
import * as teamService from '../services/teamService.js';

export async function read(req, res) {
  res.json({ data: await teamService.getTeam(req.user) });
}

export async function invite(req, res) {
  const { googleDeps: deps, accountMail } = req.app.locals;
  const { email, currentPassword } = req.validated;
  // First, so nobody else can use this to find out which addresses have accounts.
  await confirmIdentity(req.user, currentPassword, req.signedInAt);
  const invitation = await teamService.inviteMember(req.user, email, { deps, appUrl: accountMail.appUrl });
  res.status(201).json({ data: { ...invitation, team: await teamService.getTeam(req.user) } });
}

export async function removeMember(req, res) {
  await teamService.removeMember(req.user, req.params.id);
  res.json({ data: await teamService.getTeam(req.user) });
}

export async function restoreMember(req, res) {
  await teamService.restoreMember(req.user, req.params.id);
  res.json({ data: await teamService.getTeam(req.user) });
}

export async function cancelInvitation(req, res) {
  await teamService.cancelInvitation(req.user, req.params.id);
  res.json({ data: await teamService.getTeam(req.user) });
}

import { AccountToken } from '../models/AccountToken.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/errors.js';
import { createToken, findToken, useToken } from './accountLinks.js';
import { hashPassword } from './authService.js';
import { sendFromOwner } from './emailService.js';
import { endAllSessions } from './sessionService.js';

export const TEAM_LIMIT = 10;

const emailTaken = () => {
  const message = 'An account with this email already exists.';
  return new ApiError(409, 'EMAIL_TAKEN', message, { email: message });
};

export async function getTeam(owner) {
  const [members, invites] = await Promise.all([
    User.find({ memberOf: owner._id }).sort({ createdAt: 1 }),
    AccountToken.find({ purpose: 'invite', userId: owner._id, expiresAt: { $gt: new Date() } }).sort({ createdAt: 1 }),
  ]);
  return {
    owner: { name: owner.name, email: owner.email },
    limit: TEAM_LIMIT,
    members: members.map((member) => ({
      id: String(member._id),
      name: member.name,
      email: member.email,
      paused: Boolean(member.pausedAt),
    })),
    invites: invites.map((invite) => ({ id: String(invite._id), email: invite.email, expiresAt: invite.expiresAt })),
  };
}

/** Returns the link's secret once, so the owner can pass it on even if no email was sent. */
export async function inviteMember(owner, email, { deps, appUrl }) {
  if (await User.exists({ email })) throw emailTaken();
  const { members, invites } = await getTeam(owner);
  if (members.length + invites.filter((invite) => invite.email !== email).length >= TEAM_LIMIT) {
    throw new ApiError(409, 'TEAM_FULL', `A team can have up to ${TEAM_LIMIT} members, including invitations.`);
  }
  const token = await createToken('invite', owner._id, email);

  let emailed = false;
  if (appUrl) {
    try {
      await sendFromOwner(
        owner,
        {
          toName: email,
          toAddress: email,
          subject: `Join ${owner.businessName} on LeadLoop`,
          text: `${owner.name} has invited you to work on leads for ${owner.businessName}.\n\nOpen this link to create your sign-in:\n${appUrl}/join#${token}\n\nIt works once, for 7 days.`,
        },
        deps,
      );
      emailed = true;
    } catch (err) {
      // The owner can still copy the link, so a failed email is not a failed invitation.
      if (!(err instanceof ApiError)) throw err;
    }
  }
  return { token, emailed };
}

export async function getInvitation(token) {
  const { email, userId } = await findToken('invite', token);
  const owner = await User.findById(userId);
  return { email, businessName: owner?.businessName ?? '' };
}

export async function joinTeam({ token, name, password }) {
  const { email, userId } = await findToken('invite', token);
  const owner = await User.findById(userId);
  const passwordHash = await hashPassword(password);
  if (!owner || (await User.exists({ email }))) throw emailTaken();
  await useToken('invite', token);
  return User.create({
    name,
    email,
    passwordHash,
    memberOf: owner._id,
    // Required on every account. Members always see the owner's values; see toPublicUser.
    businessName: owner.businessName,
    currencyCode: owner.currencyCode,
    timeZone: owner.timeZone,
  });
}

const memberNotFound = () => new ApiError(404, 'NOT_FOUND', 'That team member could not be found.');

export async function removeMember(owner, id) {
  const { deletedCount } = await User.deleteOne({ _id: id, memberOf: owner._id });
  if (!deletedCount) throw memberNotFound();
  await endAllSessions(id);
}

/** Lets a member paused by a password reset sign in again. */
export async function restoreMember(owner, id) {
  const { matchedCount } = await User.updateOne({ _id: id, memberOf: owner._id }, { $set: { pausedAt: null } });
  if (!matchedCount) throw memberNotFound();
}

export const cancelInvitation = (owner, id) =>
  AccountToken.deleteOne({ _id: id, purpose: 'invite', userId: owner._id });

import { createHash, randomBytes } from 'node:crypto';
import { AccountToken } from '../models/AccountToken.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/errors.js';
import { hashPassword } from './authService.js';
import { endAllSessions } from './sessionService.js';

const HOUR_MS = 60 * 60 * 1000;
const RESET_INTERVAL_MS = 5 * 60 * 1000;
const LIFETIME_MS = { reset: HOUR_MS, verify: 24 * HOUR_MS, invite: 7 * 24 * HOUR_MS };

const hash = (token) => createHash('sha256').update(token).digest('hex');
const current = (purpose, token) => ({
  purpose,
  tokenHash: hash(token),
  expiresAt: { $gt: new Date() },
});
const expiredLink = () => new ApiError(400, 'LINK_EXPIRED', 'This link has expired or was already used. Please ask for a new one.');

export async function createToken(purpose, userId, email = '') {
  // Asking again replaces the earlier link. Not for resets: anyone can ask for those, and
  // could keep cancelling the link that the owner is about to open.
  if (purpose !== 'reset') await AccountToken.deleteMany({ purpose, userId, email });
  const token = randomBytes(32).toString('base64url');
  await AccountToken.create({
    purpose,
    userId,
    email,
    tokenHash: hash(token),
    expiresAt: new Date(Date.now() + LIFETIME_MS[purpose]),
  });
  return token;
}

export async function findToken(purpose, token) {
  const record = await AccountToken.findOne(current(purpose, token));
  if (!record) throw expiredLink();
  return record;
}

/** Deleting while reading makes each link work exactly once. */
export async function useToken(purpose, token) {
  const record = await AccountToken.findOneAndDelete(current(purpose, token));
  if (!record) throw expiredLink();
  return record;
}

// The secret goes after #, which browsers never send to servers, so it stays out of logs.
export async function sendVerification(user, { mailer, appUrl }) {
  if (!mailer || user.emailVerified) return;
  const token = await createToken('verify', user._id);
  await mailer.send({
    to: user.email,
    subject: 'Confirm your email for LeadLoop',
    text: `Hi ${user.name},\n\nOpen this link to confirm your email address:\n${appUrl}/verify-email#${token}\n\nIt works once, for 24 hours. If you did not register for LeadLoop, you can ignore this email.`,
  });
}

/** Sends at most one email per person in each interval, however many people ask for it. */
export async function sendPasswordReset(email, { mailer, appUrl }) {
  const now = new Date();
  // Claimed in one step, so requests arriving together cannot each send one.
  const user = await User.findOneAndUpdate(
    { email, $or: [{ resetSentAt: null }, { resetSentAt: { $lt: new Date(now - RESET_INTERVAL_MS) } }] },
    { $set: { resetSentAt: now } },
    { timestamps: false },
  );
  if (!user) return;
  try {
    const token = await createToken('reset', user._id);
    await mailer.send({
      to: user.email,
      subject: 'Reset your LeadLoop password',
      text: `Hi ${user.name},\n\nOpen this link to choose a new password:\n${appUrl}/reset-password#${token}\n\nIt works once, for one hour. If you did not ask for this, you can ignore this email. Your password has not changed.`,
    });
  } catch (err) {
    // Nothing arrived, so let them ask again straight away.
    await User.updateOne({ _id: user._id, resetSentAt: now }, { $set: { resetSentAt: null } }, { timestamps: false });
    throw err;
  }
}

/**
 * Closes every way into the account, not just the old password: someone else may have linked
 * their own Google sign-in or added a team member while they had access. Returns the
 * account's email.
 */
export async function resetPassword(token, newPassword) {
  const passwordHash = await hashPassword(newPassword);
  const { userId } = await useToken('reset', token);
  const user = await User.findOneAndUpdate(
    { _id: userId },
    // Opening the link also proves that the address belongs to them.
    { $set: { passwordHash, emailVerified: true }, $unset: { googleSub: 1 } },
  );
  await endAllSessions(userId);
  await AccountToken.deleteMany({ purpose: { $in: ['reset', 'invite'] }, userId });
  // A team member has no members of their own, so their reset pauses nobody.
  await User.updateMany({ memberOf: userId }, { $set: { pausedAt: new Date() } });
  await endAllSessions({ $in: await User.distinct('_id', { memberOf: userId }) });
  return user?.email;
}

export async function verifyEmail(token) {
  const { userId } = await useToken('verify', token);
  await User.updateOne({ _id: userId }, { $set: { emailVerified: true } });
}

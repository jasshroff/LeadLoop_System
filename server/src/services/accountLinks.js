import { createHash, randomBytes } from 'node:crypto';
import { AccountToken } from '../models/AccountToken.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/errors.js';
import { hashPassword } from './authService.js';
import { endAllSessions } from './sessionService.js';

const HOUR_MS = 60 * 60 * 1000;
const LIFETIME_MS = { reset: HOUR_MS, verify: 24 * HOUR_MS, invite: 7 * 24 * HOUR_MS };

const hash = (token) => createHash('sha256').update(token).digest('hex');
const current = (purpose, token) => ({
  purpose,
  tokenHash: hash(token),
  expiresAt: { $gt: new Date() },
});
const expiredLink = () => new ApiError(400, 'LINK_EXPIRED', 'This link has expired or was already used. Please ask for a new one.');

export async function createToken(purpose, userId, email = '') {
  // Asking again replaces the earlier link.
  await AccountToken.deleteMany({ purpose, userId, email });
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

export async function sendPasswordReset(email, { mailer, appUrl }) {
  const user = await User.findOne({ email });
  if (!user) return;
  const token = await createToken('reset', user._id);
  await mailer.send({
    to: user.email,
    subject: 'Reset your LeadLoop password',
    text: `Hi ${user.name},\n\nOpen this link to choose a new password:\n${appUrl}/reset-password#${token}\n\nIt works once, for one hour. If you did not ask for this, you can ignore this email. Your password has not changed.`,
  });
}

export async function resetPassword(token, newPassword) {
  const passwordHash = await hashPassword(newPassword);
  const { userId } = await useToken('reset', token);
  // Opening the link also proves that the address belongs to them.
  await User.updateOne({ _id: userId }, { $set: { passwordHash, emailVerified: true } });
  await endAllSessions(userId);
}

export async function verifyEmail(token) {
  const { userId } = await useToken('verify', token);
  await User.updateOne({ _id: userId }, { $set: { emailVerified: true } });
}

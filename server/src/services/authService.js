import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ApiError, unauthorized } from '../utils/errors.js';

const HASH_ROUNDS = 12;
// Compared against when the email is unknown, so both failures take similar time.
const placeholderHash = bcrypt.hash('no-such-account', HASH_ROUNDS);

export const hashPassword = (password) => bcrypt.hash(password, HASH_ROUNDS);

export async function registerUser({ password, ...profile }) {
  const passwordHash = await hashPassword(password);
  // The unique index decides duplicates, so simultaneous sign-ups cannot both succeed.
  return User.create({ ...profile, passwordHash });
}

export async function verifyCredentials({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? (await placeholderHash));
  // Google-only accounts have no password, and must not match the placeholder's.
  if (!user?.passwordHash || !matches) throw unauthorized('That email and password do not match.');
  // Checked last, so only someone who knows the password learns this.
  if (user.pausedAt) {
    throw new ApiError(403, 'MEMBER_PAUSED', 'Your access is paused. Ask the account owner to allow it again in Settings.');
  }
  return user;
}

/** Team members see their own name and email, with the owner's business details. */
export async function toPublicUser(user) {
  const business = user.memberOf ? ((await User.findById(user.memberOf)) ?? user) : user;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified,
    isOwner: !user.memberOf,
    businessName: business.businessName,
    currencyCode: business.currencyCode,
    timeZone: business.timeZone,
  };
}

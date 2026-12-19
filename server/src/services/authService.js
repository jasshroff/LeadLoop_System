import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { unauthorized } from '../utils/errors.js';

const HASH_ROUNDS = 12;
// Compared against when the email is unknown, so both failures take similar time.
const placeholderHash = bcrypt.hash('no-such-account', HASH_ROUNDS);

export async function registerUser({ password, ...profile }) {
  const passwordHash = await bcrypt.hash(password, HASH_ROUNDS);
  // The unique index decides duplicates, so simultaneous sign-ups cannot both succeed.
  return User.create({ ...profile, passwordHash });
}

export async function verifyCredentials({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? (await placeholderHash));
  // Google-only accounts have no password, and must not match the placeholder's.
  if (!user?.passwordHash || !matches) throw unauthorized('That email and password do not match.');
  return user;
}

export const toPublicUser = (user) => ({
  id: String(user._id),
  name: user.name,
  businessName: user.businessName,
  email: user.email,
  currencyCode: user.currencyCode,
  timeZone: user.timeZone,
});

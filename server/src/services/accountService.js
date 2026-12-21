import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MAX_ESTIMATED_VALUE } from '../constants.js';
import { AccountToken } from '../models/AccountToken.js';
import { Lead } from '../models/Lead.js';
import { Review } from '../models/Review.js';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { ApiError, validationError } from '../utils/errors.js';
import { hashPassword } from './authService.js';
import { disconnectGmail, disconnectGoogle } from './googleService.js';
import { endAllSessions } from './sessionService.js';

// How recently a Google-only owner must have signed in to pass confirmIdentity, so an
// unattended session cannot be turned into permanent access.
const RECENT_SIGN_IN_MS = 10 * 60 * 1000;

export async function hasPassword(user) {
  return Boolean(await User.exists({ _id: user._id, passwordHash: { $type: 'string' } }));
}

const update = (user, fields, options) =>
  User.findOneAndUpdate({ _id: user._id }, { $set: fields }, { returnDocument: 'after', runValidators: true, ...options });

export const updateName = (user, name) => update(user, { name });

/** With `exchangeRate`, every estimate is converted; without it, amounts keep their numbers. */
export async function updateProfile(user, { exchangeRate, ...profile }) {
  if (!exchangeRate || profile.currencyCode === user.currencyCode) return update(user, profile);

  const convert = async (session) => {
    const { matchedCount } = await User.updateOne(
      // Matching the old currency stops a repeated request from converting twice.
      { _id: user._id, currencyCode: user.currencyCode },
      { $set: profile },
      { session, runValidators: true },
    );
    if (!matchedCount) throw new ApiError(409, 'CONFLICT', 'Your currency was just changed elsewhere. Please check it and try again.');
    await Lead.updateMany(
      { ownerId: user._id, estimatedValue: { $type: 'number' } },
      [{ $set: { estimatedValue: { $min: [MAX_ESTIMATED_VALUE, { $round: [{ $multiply: ['$estimatedValue', exchangeRate] }, 2] }] } } }],
      { session, timestamps: false, updatePipeline: true },
    );
  };
  await atomically(convert);
  return User.findById(user._id);
}

/** Transactions need a replica set, which MongoDB Cloud always is and a local server may not be. */
async function atomically(action) {
  const { setName } = await mongoose.connection.db.command({ hello: 1 });
  if (setName) await mongoose.connection.transaction(action);
  else await action();
}

/**
 * An owner's deletion removes the business: its leads, reviews, Google access, links and every
 * team member. A team member's removes only their own sign-in; the owner's leads stay.
 */
export async function deleteAccount(actor, currentPassword, signedInAt, deps) {
  await confirmIdentity(actor, currentPassword, signedInAt);
  const isOwner = !actor.memberOf;

  // Google cannot take part in a transaction, so its access is revoked first. If anything
  // below fails, the account is still there and deleting again finishes the job.
  if (isOwner) {
    await disconnectGmail(actor, deps);
    await disconnectGoogle(actor, deps);
  }
  const members = isOwner ? await User.find({ memberOf: actor._id }).select('_id') : [];
  const people = [actor._id, ...members.map((member) => member._id)];

  await atomically(async (session) => {
    const options = { session };
    // Sessions first, so nobody can act on data that is halfway through being removed.
    await Session.deleteMany({ userId: { $in: people } }, options);
    await AccountToken.deleteMany({ userId: { $in: people } }, options);
    if (isOwner) {
      await Lead.deleteMany({ ownerId: actor._id }, options);
      await Review.deleteMany({ ownerId: actor._id }, options);
    }
    // The account itself goes last.
    await User.deleteMany({ _id: { $in: people } }, options);
  });
}

/**
 * Checks that the owner themselves is present before anything that gives lasting access.
 * Returns the current password hash, if there is one.
 */
export async function confirmIdentity(user, currentPassword, signedInAt) {
  const { passwordHash } = await User.findById(user._id).select('+passwordHash');
  if (passwordHash) {
    // A field error rather than a 401, which the client treats as being signed out.
    if (!currentPassword) throw validationError({ currentPassword: 'Enter your current password.' });
    if (!(await bcrypt.compare(currentPassword, passwordHash))) {
      throw validationError({ currentPassword: 'That is not your current password.' });
    }
  } else if (Date.now() - signedInAt > RECENT_SIGN_IN_MS) {
    throw new ApiError(403, 'RECENT_SIGN_IN_REQUIRED', 'For your security, sign out, sign in with Google again, then try again.');
  }
  return passwordHash;
}

/** Ends every session; the caller then starts a new one for this device. */
export async function changePassword(user, { currentPassword, newPassword }, signedInAt) {
  const passwordHash = await confirmIdentity(user, currentPassword, signedInAt);
  if (passwordHash && currentPassword === newPassword) {
    throw validationError({ newPassword: 'Choose a password you are not already using.' });
  }

  const { matchedCount } = await User.updateOne(
    // Matching the old hash stops two simultaneous changes from both succeeding.
    { _id: user._id, passwordHash: passwordHash ?? null },
    { $set: { passwordHash: await hashPassword(newPassword) } },
  );
  if (!matchedCount) throw new ApiError(409, 'CONFLICT', 'Your password was just changed elsewhere. Please try again.');
  await endAllSessions(user._id);
}

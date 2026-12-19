import { GoogleConnection } from '../models/GoogleConnection.js';
import { Review } from '../models/Review.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/errors.js';
import { open, seal } from '../utils/secretBox.js';
import { GoogleError } from './googleApi.js';
import { syncReviews, withAccessToken } from './reviewService.js';

/** Ends the Google redirect with a code that the client turns into a message. */
export class GoogleSignInError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

async function saveConnection(user, profile, refreshToken, secret, namesBusiness = false) {
  await GoogleConnection.updateOne(
    { ownerId: user._id },
    {
      $set: {
        googleEmail: profile.email,
        refreshToken: seal(refreshToken, secret),
        problem: null,
        syncStartedAt: null,
      },
      $setOnInsert: { namesBusiness },
    },
    { upsert: true, runValidators: true },
  );
}

export async function connectGoogle(user, { profile, tokens }, secret) {
  if (!tokens.hasBusinessScope || !tokens.refreshToken) throw new GoogleSignInError('no_permission');
  await saveConnection(user, profile, tokens.refreshToken, secret);

  const { passwordHash } = await User.findById(user._id).select('+passwordHash');
  if (!passwordHash) return; // Google is this owner's only way in, so never relink it.
  try {
    await User.updateOne({ _id: user._id }, { $set: { googleSub: profile.sub } });
  } catch (err) {
    // That Google account already signs in to another LeadLoop account; reviews still work.
    if (err.code !== 11000) throw err;
  }
}

export async function signInWithGoogle({ profile }) {
  const user = await User.findOne({ googleSub: profile.sub });
  if (user) return user;
  throw new GoogleSignInError((await User.exists({ email: profile.email })) ? 'email_exists' : 'no_account');
}

export async function registerWithGoogle({ profile, tokens, timeZone }, secret) {
  let user = await User.findOne({ googleSub: profile.sub });
  const isNew = !user;
  if (isNew) {
    // Never attach to a password account by email alone: whoever made that account may not
    // own the address. They can sign in with the password and connect Google instead.
    if (await User.exists({ email: profile.email })) throw new GoogleSignInError('email_exists');
    if (!tokens.hasBusinessScope) throw new GoogleSignInError('no_permission');
    const name = (profile.name || profile.email.split('@')[0]).slice(0, 80);
    try {
      user = await User.create({
        name,
        businessName: name,
        email: profile.email,
        googleSub: profile.sub,
        currencyCode: 'INR',
        timeZone,
      });
    } catch (err) {
      if (err.code === 11000) throw new GoogleSignInError('email_exists');
      throw err;
    }
  }
  if (tokens.hasBusinessScope && tokens.refreshToken) {
    await saveConnection(user, profile, tokens.refreshToken, secret, isNew);
  }
  return user;
}

const PROBLEM_RESPONSES = {
  reconnect: [409, 'GOOGLE_RECONNECT', 'Google access has ended. Please connect Google again.'],
  'no-access': [
    502,
    'GOOGLE_NO_ACCESS',
    'Google refused access. LeadLoop’s Google project may still be waiting for Business Profile API approval.',
  ],
  unavailable: [502, 'GOOGLE_UNAVAILABLE', 'Google did not respond. Please try again shortly.'],
};

export async function listLocations(user, deps) {
  const connection = await GoogleConnection.findOne({ ownerId: user._id }).select('+refreshToken');
  if (!connection) throw new ApiError(409, 'GOOGLE_NOT_CONNECTED', 'Connect Google first.');
  try {
    return await withAccessToken(connection, deps, (token) => deps.google.locations(token));
  } catch (err) {
    if (err instanceof GoogleError) throw new ApiError(...PROBLEM_RESPONSES[err.problem]);
    throw err;
  }
}

export async function chooseLocation(user, name, deps) {
  // Ask Google again rather than trusting the browser about which locations are theirs.
  const location = (await listLocations(user, deps)).find((item) => item.name === name);
  if (!location) throw new ApiError(404, 'NOT_FOUND', 'That business location could not be found.');
  if (!location.verified) {
    throw new ApiError(409, 'LOCATION_NOT_VERIFIED', 'Verify this business with Google before connecting it.');
  }

  const previous = await GoogleConnection.findOneAndUpdate(
    { ownerId: user._id },
    {
      $set: {
        locationName: location.name,
        locationTitle: location.title,
        mapsUri: location.mapsUri,
        namesBusiness: false,
        problem: null,
        syncStartedAt: null,
        lastSyncedAt: null,
        averageRating: null,
        totalReviews: null,
      },
    },
    { returnDocument: 'before' },
  );
  if (previous?.locationName !== location.name) await Review.deleteMany({ ownerId: user._id });
  if (previous?.namesBusiness && location.title) {
    await User.updateOne({ _id: user._id }, { $set: { businessName: location.title.slice(0, 100) } });
  }
  await syncReviews(user._id, deps);
}

/** Removes Google's access and everything fetched through it. */
export async function disconnectGoogle(user, { google, secret }) {
  const connection = await GoogleConnection.findOneAndDelete({ ownerId: user._id }).select('+refreshToken');
  await Review.deleteMany({ ownerId: user._id });
  await User.updateOne(
    { _id: user._id, passwordHash: { $type: 'string' } },
    { $unset: { googleSub: 1 } },
  );
  const token = connection && open(connection.refreshToken, secret);
  if (token && google) {
    await google.revoke(token).catch((err) => console.error(`Google revoke failed: ${err.name}`));
  }
}

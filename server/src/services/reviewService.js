import { GoogleConnection } from '../models/GoogleConnection.js';
import { REVIEW_RETENTION_DAYS, Review } from '../models/Review.js';
import { open } from '../utils/secretBox.js';
import { GoogleError } from './googleApi.js';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const AUTO_SYNC_MS = 5 * MINUTE_MS;
const MANUAL_SYNC_MS = 30 * 1000;
const REVIEWS_SHOWN = 20;

/** Also records why a Google call failed, so the interface can say what to do about it. */
export async function withAccessToken(connection, { google, secret }, action) {
  try {
    const refreshToken = open(connection.refreshToken, secret);
    if (!refreshToken) throw new GoogleError('reconnect', 'stored token cannot be read');
    return await action(await google.refresh(refreshToken));
  } catch (err) {
    if (err instanceof GoogleError) {
      console.error(err.message);
      await GoogleConnection.updateOne({ _id: connection._id }, { $set: { problem: err.problem } });
    }
    throw err;
  }
}

async function saveReviews(connection, reviews, isComplete) {
  const { ownerId } = connection;
  const now = new Date();
  const known = new Map(
    (await Review.find({ ownerId }).lean()).map((review) => [review.googleReviewId, review]),
  );
  // Older reviews arrive already seen, so connecting does not announce years of history.
  const newSince = (connection.lastSyncedAt?.getTime() ?? now.getTime()) - 7 * DAY_MS;

  const updates = reviews.map((review) => {
    const before = known.get(review.googleReviewId);
    const changed =
      before && (before.comment !== review.comment || before.starRating !== review.starRating);
    const isNew = before ? changed : review.reviewedAt.getTime() >= newSince;
    const seenAt = isNew ? null : (before ? before.seenAt : now);
    return {
      updateOne: {
        filter: { ownerId, googleReviewId: review.googleReviewId },
        update: { $set: { ...review, seenAt, fetchedAt: now } },
        upsert: true,
      },
    };
  });
  if (updates.length) await Review.bulkWrite(updates);

  // Anything missing from the period this response covers was deleted on Google.
  const oldest = Math.min(...reviews.map((review) => review.googleUpdatedAt.getTime()));
  await Review.deleteMany({
    ownerId,
    googleReviewId: { $nin: reviews.map((review) => review.googleReviewId) },
    ...(!isComplete && { googleUpdatedAt: { $gt: new Date(oldest) } }),
  });
}

/**
 * Syncs when someone is looking, at most once per interval. Claiming the sync in the
 * database stops several tabs or servers from calling Google together.
 */
export async function syncReviews(ownerId, deps, { manual = false } = {}) {
  const before = new Date(Date.now() - (manual ? MANUAL_SYNC_MS : AUTO_SYNC_MS));
  const connection = await GoogleConnection.findOneAndUpdate(
    {
      ownerId,
      locationName: { $ne: null },
      problem: { $ne: 'reconnect' },
      $or: [{ syncStartedAt: null }, { syncStartedAt: { $lt: before } }],
    },
    { $set: { syncStartedAt: new Date() } },
    { returnDocument: 'after' },
  ).select('+refreshToken');
  if (!connection) return;

  try {
    const result = await withAccessToken(connection, deps, (token) =>
      deps.google.recentReviews(connection.locationName, token),
    );
    // Skip saving if the owner disconnected or switched location while Google was answering.
    const current = await GoogleConnection.exists({
      _id: connection._id,
      locationName: connection.locationName,
    });
    if (!current) return;
    await saveReviews(connection, result.reviews, result.isComplete);
    await GoogleConnection.updateOne(
      { _id: connection._id, locationName: connection.locationName },
      {
        $set: {
          averageRating: result.averageRating,
          totalReviews: result.totalReviews,
          lastSyncedAt: new Date(),
          problem: null,
        },
      },
    );
  } catch (err) {
    // The problem is stored on the connection; saved reviews are still worth showing.
    if (!(err instanceof GoogleError)) throw err;
  }
}

export function toPublicConnection(connection) {
  if (!connection) return null;
  const isFresh =
    connection.lastSyncedAt && Date.now() - connection.lastSyncedAt < REVIEW_RETENTION_DAYS * DAY_MS;
  return {
    googleEmail: connection.googleEmail,
    hasLocation: Boolean(connection.locationName),
    locationTitle: connection.locationTitle,
    mapsUri: connection.mapsUri,
    averageRating: isFresh ? connection.averageRating : null,
    totalReviews: isFresh ? connection.totalReviews : null,
    lastSyncedAt: connection.lastSyncedAt,
    problem: connection.problem,
  };
}

export async function getFeed(ownerId) {
  const [connection, newCount, reviews] = await Promise.all([
    GoogleConnection.findOne({ ownerId }),
    Review.countDocuments({ ownerId, seenAt: null }),
    Review.aggregate([
      { $match: { ownerId } },
      { $addFields: { isNew: { $eq: ['$seenAt', null] } } },
      { $sort: { isNew: -1, reviewedAt: -1, _id: 1 } },
      { $limit: REVIEWS_SHOWN },
    ]),
  ]);
  return {
    connection: toPublicConnection(connection),
    newCount,
    reviews: reviews.map((review) => ({
      id: String(review._id),
      reviewerName: review.reviewerName,
      starRating: review.starRating,
      comment: review.comment,
      hasReply: review.hasReply,
      isNew: review.isNew,
      reviewedAt: review.reviewedAt,
    })),
  };
}

export async function markSeen(ownerId, ids) {
  await Review.updateMany({ ownerId, _id: { $in: ids }, seenAt: null }, { $set: { seenAt: new Date() } });
}

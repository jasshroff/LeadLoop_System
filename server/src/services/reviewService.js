import { GoogleConnection } from '../models/GoogleConnection.js';
import { Lead } from '../models/Lead.js';
import { REVIEW_RETENTION_DAYS, Review } from '../models/Review.js';
import { User } from '../models/User.js';
import { todayIn } from '../utils/dates.js';
import { ApiError } from '../utils/errors.js';
import { withAccessToken } from './googleAccess.js';
import { autoReplyText } from '../utils/autoReply.js';
import { GoogleError, googleProblem } from './googleApi.js';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const AUTO_SYNC_MS = 5 * MINUTE_MS;
const MANUAL_SYNC_MS = 30 * 1000;
const NO_ACCESS_RETRY_MS = 60 * MINUTE_MS;
const REVIEWS_SHOWN = 50;

/** Each new review becomes a lead, due today. Repeating this never creates a second one. */
async function createLeads(ownerId, reviews) {
  const owner = reviews.length && (await User.findById(ownerId));
  if (!owner) return;
  for (const review of reviews) {
    await Lead.updateOne(
      { ownerId, googleReviewId: review.googleReviewId },
      {
        $setOnInsert: {
          contactName: (review.reviewerName || 'Google reviewer').slice(0, 100),
          serviceRequested: 'Google review',
          source: 'google-review',
          nextFollowUpOn: todayIn(owner.timeZone),
          expiresAt: new Date(Date.now() + REVIEW_RETENTION_DAYS * DAY_MS),
        },
      },
      { upsert: true, setDefaultsOnInsert: true },
    );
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

  const fresh = [];
  const updates = reviews.map((review) => {
    const before = known.get(review.googleReviewId);
    const changed =
      before && (before.comment !== review.comment || before.starRating !== review.starRating);
    const isNew = before ? changed : review.reviewedAt.getTime() >= newSince;
    if (isNew && !before) fresh.push(review);
    const seenAt = isNew ? null : (before ? before.seenAt : now);
    return {
      updateOne: {
        filter: { ownerId, googleReviewId: review.googleReviewId },
        update: { $set: { ...review, seenAt, fetchedAt: now } },
        upsert: true,
      },
    };
  });
  // Leads first: if this stops halfway, the reviews still count as new next time.
  if (connection.autoLead) await createLeads(ownerId, fresh);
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
      $or: [
        { syncStartedAt: null },
        { syncStartedAt: { $lt: before }, ...(!manual && { problem: { $nin: ['reconnect', 'no-access'] } }) },
        // Google has refused this project, so asking every few minutes is pointless.
        { syncStartedAt: { $lt: new Date(Date.now() - NO_ACCESS_RETRY_MS) } },
      ],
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
    await saveReviews(connection, result.reviews, !result.nextPageToken);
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
    autoLead: connection.autoLead,
    averageRating: isFresh ? connection.averageRating : null,
    totalReviews: isFresh ? connection.totalReviews : null,
    lastSyncedAt: connection.lastSyncedAt,
    problem: connection.problem,
  };
}

export async function getFeed(ownerId) {
  const [owner, connection, newCount, reviews] = await Promise.all([
    User.findById(ownerId).select('businessName'),
    GoogleConnection.findOne({ ownerId }),
    Review.countDocuments({ ownerId, seenAt: null }),
    Review.aggregate([
      { $match: { ownerId } },
      { $addFields: { isNew: { $eq: ['$seenAt', null] } } },
      { $sort: { isNew: -1, reviewedAt: -1, _id: 1 } },
      { $limit: REVIEWS_SHOWN },
    ]),
  ]);
  const leads = await Lead.find({
    ownerId,
    googleReviewId: { $in: reviews.map((review) => review.googleReviewId) },
  }).select('googleReviewId');
  const leadIds = new Map(leads.map((lead) => [lead.googleReviewId, String(lead._id)]));
  return {
    connection: toPublicConnection(connection),
    newCount,
    reviews: reviews.map((review) => ({
      id: String(review._id),
      leadId: leadIds.get(review.googleReviewId) ?? null,
      reviewerName: review.reviewerName,
      starRating: review.starRating,
      comment: review.comment,
      hasReply: review.hasReply,
      autoReply: review.hasReply ? null : autoReplyText(review, owner.businessName),
      isNew: review.isNew,
      reviewedAt: review.reviewedAt,
    })),
  };
}

export async function markSeen(ownerId, ids) {
  await Review.updateMany({ ownerId, _id: { $in: ids }, seenAt: null }, { $set: { seenAt: new Date() } });
}

const reviewNotFound = () => new ApiError(404, 'NOT_FOUND', 'That review could not be found.');

async function findConnection(ownerId) {
  const connection = await GoogleConnection.findOne({ ownerId, locationName: { $ne: null } }).select('+refreshToken');
  if (!connection) throw new ApiError(409, 'GOOGLE_NOT_CONNECTED', 'Connect Google first.');
  return connection;
}

const callGoogle = async (connection, deps, action) => {
  try {
    return await withAccessToken(connection, deps, action);
  } catch (err) {
    if (err instanceof GoogleError) throw googleProblem(err);
    throw err;
  }
};

export async function replyToReview(ownerId, id, comment, deps) {
  const review = await Review.findOne({ _id: id, ownerId });
  if (!review) throw reviewNotFound();
  const connection = await findConnection(ownerId);
  await callGoogle(connection, deps, (token) =>
    deps.google.replyToReview(connection.locationName, review.googleReviewId, comment, token),
  );
  await Review.updateOne({ _id: id, ownerId }, { $set: { hasReply: true, seenAt: review.seenAt ?? new Date() } });
  await Lead.updateOne(
    { ownerId, googleReviewId: review.googleReviewId },
    {
      $push: { activities: { type: 'message', summary: 'Replied publicly to their Google review.', occurredAt: new Date() } },
      $unset: { expiresAt: 1 },
    },
  );
}

/** One click, for one review. Never replaces a reply that is already there. */
export async function autoReplyToReview(owner, id, deps) {
  const review = await Review.findOne({ _id: id, ownerId: owner._id });
  if (!review) throw reviewNotFound();
  if (review.hasReply) throw new ApiError(409, 'ALREADY_REPLIED', 'This review already has a reply.');
  await replyToReview(owner._id, id, autoReplyText(review, owner.businessName), deps);
}

/** For a review that did not become a lead by itself, such as an older one. */
export async function addReviewAsLead(ownerId, id) {
  const review = await Review.findOne({ _id: id, ownerId });
  if (!review) throw reviewNotFound();
  await createLeads(ownerId, [review]);
  await markSeen(ownerId, [id]);
  const lead = await Lead.findOne({ ownerId, googleReviewId: review.googleReviewId }).select('_id');
  return { leadId: String(lead._id) };
}

/** Older reviews come straight from Google each time, because they may not be stored. */
export async function olderReviews(ownerId, pageToken, deps) {
  const connection = await findConnection(ownerId);
  return callGoogle(connection, deps, async (token) => {
    const from = pageToken ?? (await deps.google.recentReviews(connection.locationName, token)).nextPageToken;
    if (!from) return { reviews: [], nextPageToken: null };
    const page = await deps.google.recentReviews(connection.locationName, token, from);
    return {
      nextPageToken: page.nextPageToken,
      reviews: page.reviews.map(({ googleReviewId, googleUpdatedAt, ...review }) => ({ id: googleReviewId, ...review })),
    };
  });
}

export const setAutoLead = (ownerId, autoLead) =>
  GoogleConnection.updateOne({ ownerId }, { $set: { autoLead } });

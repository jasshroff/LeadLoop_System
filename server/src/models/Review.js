import mongoose from 'mongoose';

/** Google's policy allows Business Profile content to be kept for at most 30 days. */
export const REVIEW_RETENTION_DAYS = 30;

const reviewSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  googleReviewId: { type: String, required: true },
  reviewerName: { type: String, default: '' },
  starRating: { type: Number, default: null },
  comment: { type: String, default: '' },
  hasReply: { type: Boolean, default: false },
  reviewedAt: { type: Date, required: true },
  googleUpdatedAt: { type: Date, required: true },
  seenAt: { type: Date, default: null },
  fetchedAt: { type: Date, required: true },
});

reviewSchema.index({ ownerId: 1, googleReviewId: 1 }, { unique: true });
reviewSchema.index({ ownerId: 1, reviewedAt: -1 });
// Each sync renews fetchedAt. Reviews that stop being fetched are deleted by MongoDB.
reviewSchema.index({ fetchedAt: 1 }, { expireAfterSeconds: REVIEW_RETENTION_DAYS * 24 * 60 * 60 });

export const Review = mongoose.model('Review', reviewSchema);

import mongoose from 'mongoose';
import { ACTIVITY_TYPES, MAX_ESTIMATED_VALUE, SOURCES, STAGES } from '../constants.js';

const activitySchema = new mongoose.Schema({
  type: { type: String, enum: ACTIVITY_TYPES, required: true },
  summary: { type: String, trim: true, required: true, maxlength: 500 },
  occurredAt: { type: Date, required: true, default: Date.now },
});

const leadSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    contactName: { type: String, trim: true, required: true, maxlength: 100 },
    phone: { type: String, trim: true, default: '', maxlength: 30 },
    email: { type: String, trim: true, lowercase: true, default: '', maxlength: 254 },
    serviceRequested: { type: String, trim: true, required: true, maxlength: 160 },
    source: { type: String, enum: SOURCES, required: true },
    estimatedValue: { type: Number, default: null, min: 0, max: MAX_ESTIMATED_VALUE },
    stage: { type: String, enum: STAGES, required: true, default: 'new' },
    // A calendar date (YYYY-MM-DD), not a timestamp. See utils/dates.js.
    nextFollowUpOn: { type: String, default: null },
    notes: { type: String, default: '', maxlength: 2000 },
    thankYou: {
      status: { type: String, enum: ['sending', 'sent', 'failed', null], default: null },
      at: { type: Date, default: null },
    },
    // Sent by a customer through the public enquiry form.
    viaForm: { type: Boolean, default: false },
    // Set when the lead came from a Google review. An untouched one is removed after 30 days,
    // because Google does not allow its content to be kept longer; any edit clears expiresAt.
    googleReviewId: { type: String },
    expiresAt: { type: Date },
    activities: { type: [activitySchema], default: [] },
  },
  { timestamps: true },
);

leadSchema.index({ ownerId: 1, stage: 1, nextFollowUpOn: 1 });
leadSchema.index({ ownerId: 1, updatedAt: -1 });

leadSchema.index(
  { ownerId: 1, googleReviewId: 1 },
  { unique: true, partialFilterExpression: { googleReviewId: { $type: 'string' } } },
);
leadSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Lead = mongoose.model('Lead', leadSchema);

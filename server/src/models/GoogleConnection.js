import mongoose from 'mongoose';

/** One account's link to the Google Business Profile location it manages. */
const googleConnectionSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    googleEmail: { type: String, required: true },
    // Encrypted; see utils/secretBox.js.
    refreshToken: { type: String, required: true, select: false },
    // accounts/{id}/locations/{id}. Null until the owner picks a location.
    locationName: { type: String, default: null },
    locationTitle: { type: String, default: null },
    mapsUri: { type: String, default: null },
    // A new Google sign-up takes its business name from the first chosen location.
    namesBusiness: { type: Boolean, default: false },
    // Turn each new review into a lead.
    autoLead: { type: Boolean, default: true },
    averageRating: { type: Number, default: null },
    totalReviews: { type: Number, default: null },
    syncStartedAt: { type: Date, default: null },
    lastSyncedAt: { type: Date, default: null },
    problem: { type: String, enum: ['reconnect', 'no-access', 'api-disabled', 'unavailable', null], default: null },
  },
  { timestamps: true },
);

googleConnectionSchema.index({ ownerId: 1 }, { unique: true });

export const GoogleConnection = mongoose.model('GoogleConnection', googleConnectionSchema);

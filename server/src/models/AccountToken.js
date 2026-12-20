import mongoose from 'mongoose';

/** A single-use emailed link or team invitation. Only a hash of its secret is stored. */
const accountTokenSchema = new mongoose.Schema({
  purpose: { type: String, enum: ['reset', 'verify', 'invite'], required: true },
  // The account it belongs to; for an invitation, the owner who sent it.
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // The invited address. Empty for the other purposes.
  email: { type: String, default: '' },
  tokenHash: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
});
accountTokenSchema.index({ tokenHash: 1 }, { unique: true });
accountTokenSchema.index({ userId: 1, purpose: 1 });
accountTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AccountToken = mongoose.model('AccountToken', accountTokenSchema);

import mongoose from 'mongoose';

/** Permission to send email as an owner, from the same address they registered with. */
const gmailConnectionSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    googleEmail: { type: String, required: true },
    // Encrypted; see utils/secretBox.js.
    refreshToken: { type: String, required: true, select: false },
    problem: { type: String, enum: ['reconnect', 'no-access', 'api-disabled', 'unavailable', null], default: null },
  },
  { timestamps: true },
);

gmailConnectionSchema.index({ ownerId: 1 }, { unique: true });

export const GmailConnection = mongoose.model('GmailConnection', gmailConnectionSchema);

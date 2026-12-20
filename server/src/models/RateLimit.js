import mongoose from 'mongoose';

const rateLimitSchema = new mongoose.Schema({
  _id: String,
  hits: { type: Number, default: 0 },
  resetAt: { type: Date, required: true },
});
rateLimitSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimit = mongoose.model('RateLimit', rateLimitSchema);

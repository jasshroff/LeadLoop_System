import mongoose from 'mongoose';
import { CURRENCIES } from '../constants.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, maxlength: 80 },
    businessName: { type: String, trim: true, required: true, maxlength: 100 },
    email: { type: String, trim: true, lowercase: true, required: true, maxlength: 254 },
    // Absent for owners who registered with Google.
    passwordHash: { type: String, select: false },
    googleSub: { type: String, select: false },
    currencyCode: { type: String, enum: CURRENCIES, required: true },
    timeZone: { type: String, required: true },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { googleSub: 1 },
  { unique: true, partialFilterExpression: { googleSub: { $type: 'string' } } },
);

export const User = mongoose.model('User', userSchema);

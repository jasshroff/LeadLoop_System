import mongoose from 'mongoose';
import { CURRENCIES, DEFAULT_THANK_YOU } from '../constants.js';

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
    thankYouEmail: {
      enabled: { type: Boolean, default: true },
      subject: { type: String, default: DEFAULT_THANK_YOU.subject, maxlength: 150 },
      message: { type: String, default: DEFAULT_THANK_YOU.message, maxlength: 2000 },
    },
    // The public enquiry form. Its slug is the last part of the link.
    enquiryForm: {
      enabled: { type: Boolean, default: false },
      slug: { type: String },
    },
    emailVerified: { type: Boolean, default: false },
    // When a password-reset email was last sent, so nobody can flood this person with them.
    resetSentAt: { type: Date, default: null },
    // Set for team members: the owner whose leads they work on.
    memberOf: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // Set on team members when their owner resets a forgotten password. They cannot sign in
    // until the owner allows it, because an intruder may have added them.
    pausedAt: { type: Date, default: null },
    // Daily follow-up reminder by email, and the last day it was handled.
    reminders: { type: Boolean, default: true },
    remindedOn: { type: String, default: null },
    // Daily sending limit; see services/emailService.js.
    emailDay: { type: String, default: null },
    emailsToday: { type: Number, default: 0 },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { googleSub: 1 },
  { unique: true, partialFilterExpression: { googleSub: { $type: 'string' } } },
);

userSchema.index({ memberOf: 1 });
userSchema.index(
  { 'enquiryForm.slug': 1 },
  { unique: true, partialFilterExpression: { 'enquiryForm.slug': { $type: 'string' } } },
);

export const User = mongoose.model('User', userSchema);

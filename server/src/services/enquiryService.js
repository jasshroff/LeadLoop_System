import { randomBytes } from 'node:crypto';
import { Lead } from '../models/Lead.js';
import { User } from '../models/User.js';
import { todayIn } from '../utils/dates.js';
import { ApiError } from '../utils/errors.js';
import { sendAutomaticThankYou } from './emailService.js';

const DAY_MS = 24 * 60 * 60 * 1000;
export const DAILY_ENQUIRIES = 100;
// Half the account's email limit, so the public form can never use up the owner's own.
export const DAILY_FORM_EMAILS = 25;

const toSettings = (user) => ({ enabled: user.enquiryForm.enabled, slug: user.enquiryForm.slug ?? null });

/** A readable start, then a random part so links cannot be guessed. */
function newSlug(businessName) {
  const name = businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return [name, randomBytes(5).toString('hex')].filter(Boolean).join('-');
}

export const getEnquirySettings = toSettings;

export async function saveEnquirySettings(user, { enabled }) {
  const slug = user.enquiryForm.slug ?? newSlug(user.businessName);
  const updated = await User.findOneAndUpdate(
    { _id: user._id },
    { $set: { enquiryForm: { enabled, slug } } },
    { returnDocument: 'after' },
  );
  return toSettings(updated);
}

/** For a link that attracts spam: the old address stops working at once. */
export async function replaceEnquiryLink(user) {
  const updated = await User.findOneAndUpdate(
    { _id: user._id },
    { $set: { 'enquiryForm.slug': newSlug(user.businessName) } },
    { returnDocument: 'after' },
  );
  return toSettings(updated);
}

export async function findFormOwner(slug) {
  const owner = await User.findOne({ 'enquiryForm.slug': slug, 'enquiryForm.enabled': true });
  if (!owner) throw new ApiError(404, 'NOT_FOUND', 'This enquiry form is not available.');
  return owner;
}

/** Saves the enquiry and returns the new lead, or null if it joined a recent one. */
export async function receiveEnquiry(owner, { message = '', ...contact }) {
  const since = new Date(Date.now() - DAY_MS);
  const recent = { ownerId: owner._id, viaForm: true, createdAt: { $gte: since } };

  // Someone pressing send twice, or adding a detail, should not become two leads.
  const samePerson = ['email', 'phone'].filter((key) => contact[key]).map((key) => ({ [key]: contact[key] }));
  const repeat = await Lead.findOneAndUpdate(
    { ...recent, $or: samePerson, 'activities.19': { $exists: false } },
    {
      $push: {
        activities: {
          type: 'message',
          summary: `Sent the enquiry form again: ${contact.serviceRequested}. ${message}`.trim().slice(0, 500),
          occurredAt: new Date(),
        },
      },
    },
  );
  if (repeat) return null;

  if ((await Lead.countDocuments(recent)) >= DAILY_ENQUIRIES) {
    throw new ApiError(429, 'FORM_BUSY', 'This form has received too many enquiries today. Please contact the business directly.');
  }
  return Lead.create({
    ...contact,
    ownerId: owner._id,
    notes: message,
    source: 'enquiry-form',
    viaForm: true,
    nextFollowUpOn: todayIn(owner.timeZone),
  });
}

export async function thankEnquirer(owner, lead, deps) {
  const sentToday = await Lead.countDocuments({
    ownerId: owner._id,
    viaForm: true,
    'thankYou.at': { $gte: new Date(Date.now() - DAY_MS) },
  });
  if (sentToday < DAILY_FORM_EMAILS) await sendAutomaticThankYou(owner, lead, undefined, deps);
}

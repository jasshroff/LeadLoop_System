import { z } from 'zod';
import {
  ACTIVITY_TYPES,
  FOLLOW_UP_FILTERS,
  LEAD_SORTS,
  MAX_ESTIMATED_VALUE,
  SOURCES,
  STAGES,
} from '../constants.js';
import { isCalendarDate } from '../utils/dates.js';
import { emailAddress, requiredText } from './common.js';

export const CONTACT_REQUIRED = 'Enter a phone number or an email address.';

const blank = z.string().trim().length(0);

const phone = z
  .string({ error: 'Enter a valid phone number.' })
  .trim()
  .transform((value) => value.replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .max(30, 'Use 30 characters or fewer.')
      .refine(
        (value) =>
          value === '' ||
          (/^\+?[\d\s().-]+$/.test(value) && value.replace(/\D/g, '').length >= 5),
        'Enter a valid phone number, using digits, spaces, +, -, . or ().',
      ),
  );

const calendarDate = z
  .string({ error: 'Enter a valid date.' })
  .refine(isCalendarDate, 'Enter a valid date.')
  .nullable();

const estimatedValue = z
  .number({ error: 'Enter an amount, such as 1200 or 1200.50.' })
  .min(0, 'The amount cannot be negative.')
  .max(MAX_ESTIMATED_VALUE, 'That amount is too large.')
  .refine((value) => Math.round(value * 100) / 100 === value, 'Use at most two decimal places.')
  .nullable();

const leadFields = {
  contactName: requiredText('Enter a contact name.', 100),
  phone: phone.optional(),
  email: z.union([blank, emailAddress], { error: 'Enter a valid email address.' }).optional(),
  serviceRequested: requiredText('Enter the service they need.', 160),
  source: z.enum(SOURCES, { error: 'Choose where this lead came from.' }),
  estimatedValue: estimatedValue.optional(),
  nextFollowUpOn: calendarDate.optional(),
  notes: z.string({ error: 'Notes must be text.' }).trim().max(2000, 'Use 2,000 characters or fewer.').optional(),
};

const sendThankYou = z.boolean({ error: 'Choose yes or no.' }).optional();

const contactIssue = (ctx) => {
  for (const path of ['phone', 'email']) {
    ctx.addIssue({ code: 'custom', path: [path], message: CONTACT_REQUIRED });
  }
};

// `when` runs the contact check even if other fields failed, so all errors show at once.
const always = { when: () => true };

// Stage is deliberately absent from both: new leads start as `new`, and changes go
// through PATCH /leads/:id/stage.
export const createLeadSchema = z.strictObject({
  ...leadFields,
  // Leaving this out follows the account's thank-you setting.
  sendThankYou,
}).check(
  z.superRefine((lead, ctx) => {
    if (!lead?.phone && !lead?.email) contactIssue(ctx);
  }, always),
);

// These two appear in the automatic thank-you, which goes out in the owner's name to an
// address a stranger typed. Refusing links stops the form from being used to send spam.
// A domain counts as a link when followed by a path, query, port, punctuation or the end,
// so `evil.com?x` and `evil.com.` are refused while `Dr. A.P. Rao` is still accepted.
const LOOKS_LIKE_LINK = /:\/\/|www\.|@|[a-z0-9-]\.[a-z]{2,}(?=[/?#:.,;!)]|\s|$)/i;
const plainText = (message, max) =>
  requiredText(message, max).refine((value) => !LOOKS_LIKE_LINK.test(value), 'Please leave out links and email addresses.');

export const enquirySchema = z
  .strictObject({
    contactName: plainText('Enter your name.', 80),
    phone: leadFields.phone,
    email: leadFields.email,
    serviceRequested: plainText('Tell us what you need.', 120),
    message: z.string({ error: 'The message must be text.' }).trim().max(1000, 'Use 1,000 characters or fewer.').optional(),
    website: z.string().max(200).optional(),
  })
  .check(
    z.superRefine((enquiry, ctx) => {
      if (!enquiry?.phone && !enquiry?.email) contactIssue(ctx);
    }, always),
  );

export const updateLeadSchema = z
  .strictObject({ ...leadFields, sendThankYou })
  .partial()
  .superRefine((patch, ctx) => {
    if (Object.keys(patch).every((key) => key === 'sendThankYou')) {
      ctx.addIssue({ code: 'custom', path: [], message: 'Nothing to update.' });
    }
  });

export const stageSchema = z.strictObject({
  stage: z.enum(STAGES, { error: 'Choose a valid stage.' }),
});

export const activitySchema = z.strictObject({
  type: z.enum(ACTIVITY_TYPES, { error: 'Choose an interaction type.' }),
  summary: requiredText('Describe what happened.', 500),
  // Optional, so that logging a call and rescheduling either both succeed or both fail.
  nextFollowUpOn: calendarDate.optional(),
});

export const listLeadsSchema = z.strictObject({
  stage: z.enum([...STAGES, 'open', 'closed'], { error: 'Unknown stage filter.' }).optional(),
  source: z.enum(SOURCES, { error: 'Unknown source filter.' }).optional(),
  search: z.string({ error: 'Search must be text.' }).trim().max(100, 'Use 100 characters or fewer.').optional(),
  followUp: z.enum(FOLLOW_UP_FILTERS, { error: 'Unknown follow-up filter.' }).optional(),
  sort: z.enum(LEAD_SORTS, { error: 'Unknown sort.' }).default('updated'),
  page: z.coerce.number({ error: 'Unknown page.' }).int('Unknown page.').min(1, 'Unknown page.').max(100_000, 'Unknown page.').default(1),
});

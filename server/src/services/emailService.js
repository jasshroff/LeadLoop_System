import { DEFAULT_THANK_YOU, REVIEW_THANK_YOU } from '../constants.js';
import { GmailConnection } from '../models/GmailConnection.js';
import { Lead } from '../models/Lead.js';
import { User } from '../models/User.js';
import { hourIn, todayIn } from '../utils/dates.js';
import { ApiError, leadNotFound } from '../utils/errors.js';
import { GoogleError } from './googleApi.js';
import { withAccessToken } from './googleAccess.js';
import { findDueLeads } from './leadService.js';
import { buildEmail } from './mailer.js';

export const DAILY_EMAIL_LIMIT = 50;
const REMINDER_HOUR = 8;
const STUCK_AFTER_MS = 2 * 60 * 1000;
// Reserved for documentation and testing, so mail to them can only bounce.
const SAMPLE_ADDRESS = /@(.+\.)?(example\.(com|org|net)|example|test|invalid|localhost)$/i;

export function renderThankYou(template, user, lead) {
  const values = {
    leadName: lead.contactName,
    businessName: user.businessName,
    service: lead.serviceRequested,
    reason: lead.googleReviewId ? 'reviewing' : lead.source === 'walk-in' ? 'visiting' : 'contacting',
  };
  // One pass, so braces inside a lead's own details are never treated as placeholders.
  return template.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);
}

function thankYouWording({ thankYouEmail: { subject, message } }, lead) {
  const isStandard = subject === DEFAULT_THANK_YOU.subject && message === DEFAULT_THANK_YOU.message;
  return lead.googleReviewId && isStandard ? REVIEW_THANK_YOU : { subject, message };
}

export async function getEmailSettings(user, { google }) {
  const connection = await GmailConnection.findOne({ ownerId: user._id });
  return {
    isAvailable: Boolean(google),
    connection: connection && { email: connection.googleEmail, problem: connection.problem },
    ownerEmail: user.email,
    dailyLimit: DAILY_EMAIL_LIMIT,
    enabled: user.thankYouEmail.enabled,
    subject: user.thankYouEmail.subject,
    message: user.thankYouEmail.message,
    reminders: user.reminders,
  };
}

export async function saveEmailSettings(user, { reminders = user.reminders, ...thankYouEmail }) {
  return User.findOneAndUpdate(
    { _id: user._id },
    { $set: { thankYouEmail, reminders } },
    { returnDocument: 'after', runValidators: true },
  );
}

/** Counts on the account, not its leads, so deleting leads does not reset the limit. */
async function takeFromDailyLimit(user) {
  const today = new Date().toISOString().slice(0, 10);
  return User.findOneAndUpdate(
    { _id: user._id, $or: [{ emailDay: { $ne: today } }, { emailsToday: { $lt: DAILY_EMAIL_LIMIT } }] },
    [
      {
        $set: {
          emailsToday: { $cond: [{ $eq: ['$emailDay', today] }, { $add: ['$emailsToday', 1] }, 1] },
          emailDay: today,
        },
      },
    ],
    { updatePipeline: true },
  );
}

const FAILURES = {
  reconnect: 'Gmail access has ended. Connect Gmail again on the Emails page.',
  'no-access':
    'Google refused to send this email. The Gmail API may be switched off for this app, or your Gmail sending limit reached.',
  'api-disabled': 'The Gmail API is switched off in this app’s Google Cloud project.',
  unavailable: 'Gmail could not be reached. Please try again later.',
};

async function requireGmail(user, deps) {
  const connection = await GmailConnection.findOne({ ownerId: user._id }).select('+refreshToken');
  if (connection && deps.google) return connection;
  throw new ApiError(409, 'GMAIL_NOT_CONNECTED', 'Connect your Gmail on the Emails page first.');
}

/** Sends one email from the owner's own Gmail, within their daily limit. */
export async function sendFromOwner(user, { toName, toAddress, subject, text }, deps) {
  const connection = await requireGmail(user, deps);
  if (!(await takeFromDailyLimit(user))) {
    throw new ApiError(429, 'EMAIL_LIMIT', `You have reached today’s limit of ${DAILY_EMAIL_LIMIT} emails. Try again tomorrow.`);
  }
  const email = await buildEmail({
    fromName: user.businessName,
    fromAddress: connection.googleEmail,
    toName,
    toAddress,
    subject: subject.replace(/\s+/g, ' '),
    text,
  });
  try {
    await withAccessToken(connection, deps, (token) => deps.google.sendEmail(email, token));
  } catch (err) {
    if (err instanceof GoogleError) throw new ApiError(502, 'EMAIL_FAILED', FAILURES[err.problem]);
    throw err;
  }
  if (connection.problem) await connection.updateOne({ $set: { problem: null } });
}

async function findEmailableLead(user, leadId) {
  const lead = await Lead.findOne({ _id: leadId, ownerId: user._id });
  if (!lead) throw leadNotFound();
  if (!lead.email) throw new ApiError(409, 'NO_EMAIL', 'Add an email address to this lead first.');
  if (SAMPLE_ADDRESS.test(lead.email)) {
    throw new ApiError(409, 'SAMPLE_ADDRESS', 'This is a sample address, so no email was sent.');
  }
  return lead;
}

const logEmail = (summary) => ({ type: 'message', summary, occurredAt: new Date() });

/** Sends at most one thank-you per lead, even if it is requested twice at once. */
export async function sendThankYou(user, leadId, deps) {
  await findEmailableLead(user, leadId);
  await requireGmail(user, deps);

  const owned = { _id: leadId, ownerId: user._id };
  const lead = await Lead.findOneAndUpdate(
    {
      ...owned,
      $or: [
        { 'thankYou.status': { $nin: ['sending', 'sent'] } },
        { 'thankYou.status': 'sending', 'thankYou.at': { $lt: new Date(Date.now() - STUCK_AFTER_MS) } },
      ],
    },
    { $set: { thankYou: { status: 'sending', at: new Date() } } },
    { returnDocument: 'after', timestamps: false },
  );
  if (!lead) throw new ApiError(409, 'ALREADY_SENT', 'This lead has already been sent a thank-you email.');

  const { subject, message } = thankYouWording(user, lead);
  try {
    await sendFromOwner(
      user,
      {
        toName: lead.contactName,
        toAddress: lead.email,
        subject: renderThankYou(subject, user, lead),
        text: renderThankYou(message, user, lead),
      },
      deps,
    );
  } catch (err) {
    await Lead.updateOne(owned, { $set: { thankYou: { status: 'failed', at: new Date() } } }, { timestamps: false });
    throw err;
  }
  await Lead.updateOne(owned, {
    $set: { thankYou: { status: 'sent', at: new Date() } },
    $push: { activities: logEmail(`Thank-you email sent to ${lead.email}.`) },
    $unset: { expiresAt: 1 },
  });
}

/** For new leads, and reviewers whose address was just added: an email problem must never look like the lead was not saved. */
export async function sendAutomaticThankYou(user, lead, choice, deps) {
  if (!lead.email || !(choice ?? user.thankYouEmail.enabled)) return;
  if (!(await GmailConnection.exists({ ownerId: user._id }))) return;
  try {
    await sendThankYou(user, lead.id, deps);
  } catch (err) {
    if (!(err instanceof ApiError)) console.error('Thank-you email failed unexpectedly', err);
  }
}

/** An email the owner wrote themselves. The full text stays in their Gmail Sent folder. */
export async function sendToLead(user, leadId, { subject, message }, deps) {
  const lead = await findEmailableLead(user, leadId);
  await sendFromOwner(user, { toName: lead.contactName, toAddress: lead.email, subject, text: message }, deps);
  await Lead.updateOne(
    { _id: leadId, ownerId: user._id },
    { $push: { activities: logEmail(`Email sent to ${lead.email}: “${subject}”`) }, $unset: { expiresAt: 1 } },
  );
}

/** Once a day, from 8 am in the account's timezone, if any follow-ups are due. */
export async function sendReminderIfDue(ownerId, deps, appUrl) {
  const user = await User.findById(ownerId);
  if (!user?.reminders || hourIn(user.timeZone) < REMINDER_HOUR) return;
  const today = todayIn(user.timeZone);
  // Claimed before checking, so each day is decided once whatever is added later.
  const { matchedCount } = await User.updateOne(
    { _id: ownerId, reminders: true, remindedOn: { $ne: today } },
    { $set: { remindedOn: today } },
  );
  if (!matchedCount) return;

  const { count, leads } = await findDueLeads(user, 20);
  if (!count) return;
  const lines = leads.map((lead) => `- ${lead.contactName}: ${lead.serviceRequested} (${lead.nextFollowUpOn < today ? `overdue since ${lead.nextFollowUpOn}` : 'today'})`);
  if (count > leads.length) lines.push(`- and ${count - leads.length} more`);
  try {
    await sendFromOwner(
      user,
      {
        toName: user.name,
        toAddress: user.email,
        subject: `${count} follow-up${count === 1 ? '' : 's'} due today`,
        text: `Hi ${user.name},\n\nThese leads need a follow-up:\n\n${lines.join('\n')}\n\nOpen your follow-ups: ${appUrl}/follow-ups\n\nYou can turn this reminder off on the Emails page.`,
      },
      deps,
    );
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
  }
}

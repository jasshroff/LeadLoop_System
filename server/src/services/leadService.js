import { OPEN_STAGES } from '../constants.js';
import { Lead } from '../models/Lead.js';
import { Review } from '../models/Review.js';
import { autoReplyText } from '../utils/autoReply.js';
import { followUpCondition, followUpStatus, todayIn } from '../utils/dates.js';
import { leadNotFound, validationError } from '../utils/errors.js';
import { CONTACT_REQUIRED } from '../validation/leadSchemas.js';

// Every function takes the signed-in user first, and every query includes their ID.

const DUE_LEADS_ON_DASHBOARD = 8;
export const LEADS_PER_PAGE = 25;
const CLOSED_STAGES = ['won', 'lost'];

const SORTS = {
  updated: { updatedAt: -1, _id: 1 },
  followUp: { hasNoDate: 1, nextFollowUpOn: 1, _id: 1 },
  value: { estimatedValue: -1, _id: 1 },
  name: { nameKey: 1, _id: 1 },
};

function toSummary(lead, today) {
  return {
    id: String(lead._id),
    contactName: lead.contactName,
    phone: lead.phone,
    email: lead.email,
    serviceRequested: lead.serviceRequested,
    source: lead.source,
    estimatedValue: lead.estimatedValue,
    stage: lead.stage,
    nextFollowUpOn: lead.nextFollowUpOn,
    followUpStatus: followUpStatus(lead, today),
    fromGoogleReview: Boolean(lead.googleReviewId),
    createdAt: lead.createdAt,
    updatedAt: lead.updatedAt,
  };
}

async function toDetail(lead, user) {
  // Read from the review itself, so the text disappears when Google requires it to.
  const review =
    lead.googleReviewId && (await Review.findOne({ ownerId: user._id, googleReviewId: lead.googleReviewId }));
  return {
    ...toSummary(lead, todayIn(user.timeZone)),
    notes: lead.notes,
    thankYou: { status: lead.thankYou.status, at: lead.thankYou.at },
    review: review
      ? {
          id: String(review._id),
          starRating: review.starRating,
          comment: review.comment,
          hasReply: review.hasReply,
          autoReply: review.hasReply ? null : autoReplyText(review, user.businessName),
        }
      : null,
    expiresAt: lead.expiresAt ?? null,
    activities: lead.activities
      .map(({ _id, type, summary, occurredAt }) => ({ id: String(_id), type, summary, occurredAt }))
      .sort((a, b) => b.occurredAt - a.occurredAt),
  };
}

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function searchCondition(search) {
  const text = new RegExp(escapeRegex(search), 'i');
  const conditions = ['contactName', 'phone', 'email', 'serviceRequested', 'notes'].map(
    (field) => ({ [field]: text }),
  );
  // Let "5550142" find "555-0142": ignore punctuation when the search looks like a number.
  const digits = search.replace(/\D/g, '');
  if (digits.length >= 3 && /^[\d\s().+-]+$/.test(search)) {
    conditions.push({ phone: new RegExp([...digits].join('\\D*')) });
  }
  return { $or: conditions };
}

function stageCondition(stage) {
  if (stage === 'open') return { stage: { $in: OPEN_STAGES } };
  if (stage === 'closed') return { stage: { $in: CLOSED_STAGES } };
  return { stage };
}

export async function listLeads(user, { stage, source, search, followUp, sort, page }) {
  const today = todayIn(user.timeZone);
  const filters = [{ ownerId: user._id }];
  if (stage) filters.push(stageCondition(stage));
  if (source) filters.push({ source });
  if (search) filters.push(searchCondition(search));
  if (followUp) {
    filters.push(stageCondition('open'), { nextFollowUpOn: followUpCondition(followUp, today) });
  }

  const matching = { $and: filters };
  const aggregation = Lead.aggregate([
    { $match: matching },
    {
      $addFields: {
        hasNoDate: { $eq: ['$nextFollowUpOn', null] },
        nameKey: { $toLower: '$contactName' },
      },
    },
    { $sort: SORTS[sort] },
    { $skip: (page - 1) * LEADS_PER_PAGE },
    { $limit: LEADS_PER_PAGE },
    { $project: { activities: 0, notes: 0 } },
  ]);
  const [leads, count] = await Promise.all([aggregation, Lead.countDocuments(matching)]);
  return {
    leads: leads.map((lead) => toSummary(lead, today)),
    count,
    page,
    pages: Math.max(1, Math.ceil(count / LEADS_PER_PAGE)),
  };
}

export async function createLead(user, fields) {
  const lead = await Lead.create({ ...fields, ownerId: user._id });
  return toDetail(lead, user);
}

export async function getLead(user, id) {
  const lead = await Lead.findOne({ _id: id, ownerId: user._id });
  if (!lead) throw leadNotFound();
  return toDetail(lead, user);
}

async function updateOwnedLead(user, id, update, extraFilter = {}) {
  // Once someone works on a lead, it is the owner's own record and no longer expires.
  const keeping = { ...update, $unset: { expiresAt: 1 } };
  return Lead.findOneAndUpdate({ ...extraFilter, _id: id, ownerId: user._id }, keeping, {
    returnDocument: 'after',
    runValidators: true,
  });
}

export async function updateLead(user, id, patch) {
  // Clearing one contact method is only valid while the other is on record. Making that
  // part of the query keeps the rule true even when two edits arrive together.
  // Leads from Google reviews are exempt: Google does not share reviewers' contact details.
  const onRecord = (field) => ({ [field]: { $nin: ['', null] } });
  const fromReview = { googleReviewId: { $type: 'string' } };
  let keepsContact = {};
  if (patch.phone === '' && patch.email === '') keepsContact = fromReview;
  else if (patch.phone === '' && !patch.email) keepsContact = { $or: [onRecord('email'), fromReview] };
  else if (patch.email === '' && !patch.phone) keepsContact = { $or: [onRecord('phone'), fromReview] };

  const lead = await updateOwnedLead(user, id, { $set: patch }, keepsContact);
  if (lead) return toDetail(lead, user);

  if (await Lead.exists({ _id: id, ownerId: user._id })) {
    throw validationError({ phone: CONTACT_REQUIRED, email: CONTACT_REQUIRED });
  }
  throw leadNotFound();
}

export async function changeStage(user, id, stage) {
  const lead = await updateOwnedLead(user, id, { $set: { stage } });
  if (!lead) throw leadNotFound();
  return toDetail(lead, user);
}

export async function addActivity(user, id, { type, summary, nextFollowUpOn }) {
  const lead = await updateOwnedLead(user, id, {
    $push: { activities: { type, summary, occurredAt: new Date() } },
    ...(nextFollowUpOn !== undefined && { $set: { nextFollowUpOn } }),
  });
  if (!lead) throw leadNotFound();
  return toDetail(lead, user);
}

export async function deleteLead(user, id) {
  const { deletedCount } = await Lead.deleteOne({ _id: id, ownerId: user._id });
  if (!deletedCount) throw leadNotFound();
}

const dueCondition = (user, today) => ({
  ownerId: user._id,
  stage: { $in: OPEN_STAGES },
  nextFollowUpOn: followUpCondition('due', today),
});

/** The most pressing leads first, with the total number due. */
export async function findDueLeads(user, limit) {
  const filter = dueCondition(user, todayIn(user.timeZone));
  const [count, leads] = await Promise.all([
    Lead.countDocuments(filter),
    Lead.find(filter).sort({ nextFollowUpOn: 1, _id: 1 }).limit(limit).lean(),
  ]);
  return { count, leads };
}

export async function getDashboard(user) {
  const today = todayIn(user.timeZone);
  const [byStage, due, overdueCount] = await Promise.all([
    Lead.aggregate([
      { $match: { ownerId: user._id } },
      { $group: { _id: '$stage', count: { $sum: 1 }, value: { $sum: '$estimatedValue' } } },
    ]),
    findDueLeads(user, DUE_LEADS_ON_DASHBOARD),
    Lead.countDocuments({ ...dueCondition(user, today), nextFollowUpOn: followUpCondition('overdue', today) }),
  ]);

  const total = (stages, key) => {
    const sum = byStage
      .filter((group) => stages.includes(group._id))
      .reduce((acc, group) => acc + group[key], 0);
    return Math.round(sum * 100) / 100;
  };

  return {
    today,
    openCount: total(OPEN_STAGES, 'count'),
    openValue: total(OPEN_STAGES, 'value'),
    dueCount: due.count,
    overdueCount,
    wonCount: total(['won'], 'count'),
    wonValue: total(['won'], 'value'),
    lostCount: total(['lost'], 'count'),
    dueLeads: due.leads.map((lead) => toSummary(lead, today)),
  };
}

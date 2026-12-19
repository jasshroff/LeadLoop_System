import { OPEN_STAGES } from '../constants.js';
import { Lead } from '../models/Lead.js';
import { followUpCondition, followUpStatus, todayIn } from '../utils/dates.js';
import { leadNotFound, validationError } from '../utils/errors.js';
import { CONTACT_REQUIRED } from '../validation/leadSchemas.js';

// Every function takes the signed-in user first, and every query includes their ID.

const DUE_LEADS_ON_DASHBOARD = 8;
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
    createdAt: lead.createdAt,
    updatedAt: lead.updatedAt,
  };
}

function toDetail(lead, user) {
  return {
    ...toSummary(lead, todayIn(user.timeZone)),
    notes: lead.notes,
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

export async function listLeads(user, { stage, source, search, followUp, sort }) {
  const today = todayIn(user.timeZone);
  const filters = [{ ownerId: user._id }];
  if (stage) filters.push(stageCondition(stage));
  if (source) filters.push({ source });
  if (search) filters.push(searchCondition(search));
  if (followUp) {
    filters.push(stageCondition('open'), { nextFollowUpOn: followUpCondition(followUp, today) });
  }

  const leads = await Lead.aggregate([
    { $match: { $and: filters } },
    {
      $addFields: {
        hasNoDate: { $eq: ['$nextFollowUpOn', null] },
        nameKey: { $toLower: '$contactName' },
      },
    },
    { $sort: SORTS[sort] },
    { $project: { activities: 0, notes: 0 } },
  ]);
  return leads.map((lead) => toSummary(lead, today));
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
  return Lead.findOneAndUpdate({ ...extraFilter, _id: id, ownerId: user._id }, update, {
    returnDocument: 'after',
    runValidators: true,
  });
}

export async function updateLead(user, id, patch) {
  // Clearing one contact method is only valid while the other is on record. Making that
  // part of the query keeps the rule true even when two edits arrive together.
  const keepsContact = {};
  if (patch.phone === '' && !patch.email) keepsContact.email = { $nin: ['', null] };
  if (patch.email === '' && !patch.phone) keepsContact.phone = { $nin: ['', null] };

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

export async function getDashboard(user) {
  const today = todayIn(user.timeZone);
  const dueFilter = {
    ownerId: user._id,
    stage: { $in: OPEN_STAGES },
    nextFollowUpOn: followUpCondition('due', today),
  };

  const [byStage, dueCount, overdueCount, dueLeads] = await Promise.all([
    Lead.aggregate([
      { $match: { ownerId: user._id } },
      { $group: { _id: '$stage', count: { $sum: 1 }, value: { $sum: '$estimatedValue' } } },
    ]),
    Lead.countDocuments(dueFilter),
    Lead.countDocuments({ ...dueFilter, nextFollowUpOn: followUpCondition('overdue', today) }),
    Lead.find(dueFilter).sort({ nextFollowUpOn: 1, _id: 1 }).limit(DUE_LEADS_ON_DASHBOARD).lean(),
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
    dueCount,
    overdueCount,
    wonCount: total(['won'], 'count'),
    wonValue: total(['won'], 'value'),
    lostCount: total(['lost'], 'count'),
    dueLeads: dueLeads.map((lead) => toSummary(lead, today)),
  };
}

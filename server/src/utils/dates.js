import { OPEN_STAGES } from '../constants.js';

/** True only for real calendar dates: rejects 2026-02-30 as well as bad formats. */
export function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isTimeZone(value) {
  // Intl also accepts raw offsets such as "+05:30", which are not IANA names.
  if (!/^[A-Za-z]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Today's calendar date, as YYYY-MM-DD, in the account's timezone. */
export function todayIn(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** The current hour, 0 to 23, in the account's timezone. */
export function hourIn(timeZone, now = new Date()) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(now));
}

/**
 * The one rule for due state. YYYY-MM-DD strings sort chronologically, so plain
 * comparison is safe. Closed leads never need a follow-up.
 */
export function followUpStatus({ stage, nextFollowUpOn }, today) {
  if (!nextFollowUpOn || !OPEN_STAGES.includes(stage)) return null;
  if (nextFollowUpOn < today) return 'overdue';
  return nextFollowUpOn === today ? 'today' : 'upcoming';
}

/** The same rule as a MongoDB condition. Always combined with an open-stage match. */
export function followUpCondition(filter, today) {
  return {
    overdue: { $type: 'string', $lt: today },
    today: { $eq: today },
    due: { $type: 'string', $lte: today },
    upcoming: { $type: 'string', $gt: today },
    scheduled: { $type: 'string' },
    none: { $eq: null },
  }[filter];
}

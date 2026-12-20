import { isDbReady } from '../config/db.js';
import { GmailConnection } from '../models/GmailConnection.js';
import { GoogleConnection } from '../models/GoogleConnection.js';
import { sendReminderIfDue } from './emailService.js';
import { syncReviews } from './reviewService.js';

const TICK_MS = 5 * 60 * 1000;

async function forEachOwner(Connection, filter, action) {
  for (const { ownerId } of await Connection.find(filter).select('ownerId').lean()) {
    // One owner's problem must not stop the others.
    await action(ownerId).catch((err) => console.error('Background job failed', err));
  }
}

/** Safe to run on several servers: both jobs claim their work in the database first. */
export async function runJobs(deps, appUrl) {
  if (!deps.google) return;
  const working = { problem: { $ne: 'reconnect' } };
  await forEachOwner(GoogleConnection, { ...working, locationName: { $ne: null } }, (id) => syncReviews(id, deps));
  await forEachOwner(GmailConnection, working, (id) => sendReminderIfDue(id, deps, appUrl));
}

/** Returns a function that stops the schedule. */
export function startJobs(deps, appUrl) {
  let timer;
  let stopped = false;
  const tick = async () => {
    if (isDbReady()) await runJobs(deps, appUrl).catch((err) => console.error('Background jobs failed', err));
    if (!stopped) timer = setTimeout(tick, TICK_MS);
  };
  timer = setTimeout(tick, 30_000);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

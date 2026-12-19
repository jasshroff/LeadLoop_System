// Creates (or resets) one demo account with fictional leads. Other accounts are untouched.
import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { loadConfig } from '../config/env.js';
import { Lead } from '../models/Lead.js';
import { User } from '../models/User.js';
import { registerUser } from '../services/authService.js';
import { todayIn } from '../utils/dates.js';

const EMAIL = 'demo@example.com';
const TIME_ZONE = process.env.DEMO_TIME_ZONE || Intl.DateTimeFormat().resolvedOptions().timeZone;
const DAY_MS = 24 * 60 * 60 * 1000;

const daysFromToday = (days) =>
  new Date(Date.parse(`${todayIn(TIME_ZONE)}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const activity = (type, summary, daysAgo) => ({
  type,
  summary,
  occurredAt: new Date(Date.now() - daysAgo * DAY_MS),
});

const leads = [
  {
    contactName: 'Priya Example', phone: '555-0142', serviceRequested: 'Kitchen tap replacement',
    source: 'phone', estimatedValue: 2500, stage: 'contacted', nextFollowUpOn: daysFromToday(-2),
    notes: 'Prefers calls after 5pm.',
    activities: [activity('call', 'Described the leak. Promised a price by Monday.', 4)],
  },
  {
    contactName: 'Marco Sample', email: 'marco@example.com', serviceRequested: 'Full bathroom refit',
    source: 'referral', estimatedValue: 185000, stage: 'quoted', nextFollowUpOn: daysFromToday(0),
    notes: 'Referred by a previous customer.',
    activities: [
      activity('meeting', 'Site visit. Measured the room and discussed tiles.', 9),
      activity('message', 'Sent the quote; he wants to compare one more.', 3),
    ],
  },
  {
    contactName: 'Dana Placeholder', phone: '555-0117', email: 'dana@example.com',
    serviceRequested: 'Boiler service', source: 'website', estimatedValue: 3500, stage: 'new',
    nextFollowUpOn: daysFromToday(1),
  },
  {
    contactName: 'Oakfield Cafe (demo)', phone: '555-0188', serviceRequested: 'Quarterly maintenance contract',
    source: 'walk-in', estimatedValue: 48000, stage: 'contacted', nextFollowUpOn: daysFromToday(6),
    activities: [activity('note', 'Owner asked for a yearly price as well.', 1)],
  },
  {
    contactName: 'Sam Fictional', email: 'sam@example.com', serviceRequested: 'Outdoor tap installation',
    source: 'social', stage: 'new',
  },
  {
    contactName: 'Lena Invented', phone: '555-0163', serviceRequested: 'Radiator replacement',
    source: 'referral', estimatedValue: 16500, stage: 'won',
    activities: [activity('call', 'Accepted the quote. Booked for next week.', 2)],
  },
  {
    contactName: 'Theo Madeup', phone: '555-0109', serviceRequested: 'Loft tank removal',
    source: 'phone', estimatedValue: 9000, stage: 'lost',
    activities: [activity('message', 'Went with another company on price.', 12)],
  },
];

try {
  const config = loadConfig();
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error('Set DEMO_PASSWORD (8+ characters) before seeding.');
  }
  await connectDb(config.mongoUri);

  const previous = await User.findOne({ email: EMAIL });
  if (previous) {
    await Lead.deleteMany({ ownerId: previous._id });
    await User.deleteOne({ _id: previous._id });
  }
  const user = await registerUser({
    name: 'Alex Demo', businessName: 'Demo Plumbing Co.', email: EMAIL, password,
    currencyCode: 'INR', timeZone: TIME_ZONE,
  });
  await Lead.create(leads.map((lead) => ({ ...lead, ownerId: user._id })));
  console.log(`Seeded ${leads.length} leads. Sign in as ${EMAIL} with your DEMO_PASSWORD.`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connectDb } from '../src/config/db.js';
import { addLead, signedIn } from './helpers.js';

// MongoDB Cloud is a replica set, where currency conversion runs inside a transaction.
let mongo;
beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDb(mongo.getUri('leadloop-test'));
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

it('converts estimates in a transaction', async () => {
  const agent = await signedIn();
  await addLead(agent, { estimatedValue: 10 });
  const res = await agent
    .put('/api/settings/profile')
    .send({ name: 'A', businessName: 'B', currencyCode: 'INR', timeZone: 'UTC', exchangeRate: 80 });
  expect(res.status).toBe(200);
  expect((await agent.get('/api/leads')).body.data[0].estimatedValue).toBe(800);
});

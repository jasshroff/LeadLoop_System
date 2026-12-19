import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDb } from '../src/config/db.js';

export const testConfig = {
  isProduction: false,
  trustProxy: 0,
  clientOrigins: ['http://localhost:5173'],
  cookieSameSite: 'lax',
  jwtSecret: 'test-secret-that-is-long-enough-to-use',
  sessionDays: 7,
  authRateLimit: 1000,
};

export const app = createApp(testConfig);

/** Always an isolated in-memory server, so the suite can never clear a real database. */
export function useDatabase() {
  let mongo;
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await connectDb(mongo.getUri('leadloop-test'));
  });
  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.models).map((model) => model.deleteMany({})));
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongo?.stop();
  });
}

export const account = (overrides) => ({
  name: 'Asha Test',
  businessName: 'Asha Repairs',
  email: 'asha@example.com',
  password: 'correct-horse',
  currencyCode: 'USD',
  timeZone: 'UTC',
  ...overrides,
});

/** Registers an account and returns an agent that carries its session cookie. */
export async function signedIn(overrides) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send(account(overrides));
  if (res.status !== 201) throw new Error(`Registration failed: ${JSON.stringify(res.body)}`);
  return agent;
}

export const leadInput = (overrides) => ({
  contactName: 'Priya Example',
  phone: '555-0142',
  serviceRequested: 'Tap repair',
  source: 'phone',
  ...overrides,
});

export async function addLead(agent, overrides) {
  const res = await agent.post('/api/leads').send(leadInput(overrides));
  if (res.status !== 201) throw new Error(`Lead not created: ${JSON.stringify(res.body)}`);
  return res.body.data;
}

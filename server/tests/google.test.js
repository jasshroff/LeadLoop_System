import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { GoogleConnection } from '../src/models/GoogleConnection.js';
import { Review } from '../src/models/Review.js';
import { BUSINESS_SCOPE, GOOGLE_ENDPOINTS } from '../src/services/googleApi.js';
import { account, app as plainApp, signedIn, testConfig, useDatabase } from './helpers.js';

useDatabase();

const APP_URL = 'http://localhost:5173';
const app = createApp({
  ...testConfig,
  google: {
    clientId: 'client', clientSecret: 'secret', appUrl: APP_URL,
    redirectUri: `${APP_URL}/api/google/callback`, endpoints: GOOGLE_ENDPOINTS,
  },
});
const SHOP = 'accounts/1/locations/10';
const review = (id, overrides) => ({
  reviewId: id, reviewer: { displayName: `Reviewer ${id}` }, starRating: 'FIVE', comment: 'Great',
  createTime: new Date().toISOString(), updateTime: new Date().toISOString(), ...overrides,
});

let google; // what the fake Google answers
beforeEach(() => {
  google = {
    profile: { sub: 'g-1', email: 'Owner@Shop.example', email_verified: true, name: 'Ravi Owner' },
    scope: `openid ${BUSINESS_SCOPE}`,
    reviews: [],
    reviewStatus: 200,
    refreshStatus: 200,
    calls: [],
  };
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (input, options) => {
    const url = new URL(input);
    const path = url.host + url.pathname;
    const form = options.body && Object.fromEntries(options.body);
    google.calls.push({ path, form, query: url.searchParams });
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
    if (path === 'oauth2.googleapis.com/token') {
      if (form.grant_type === 'refresh_token' && google.refreshStatus !== 200) {
        return json({ error: 'invalid_grant' }, 400);
      }
      return json({ access_token: 'access', refresh_token: 'refresh-secret', scope: google.scope });
    }
    if (path === 'oauth2.googleapis.com/revoke') return json({});
    if (path.endsWith('/userinfo')) return json(google.profile);
    if (path.endsWith('/v1/accounts')) return json({ accounts: [{ name: 'accounts/1' }] });
    if (path.endsWith('/accounts/1/locations')) {
      return json({ locations: [
        { name: 'locations/10', title: 'Ravi Repairs', metadata: { hasVoiceOfMerchant: true, mapsUri: 'https://maps.google.com/?cid=1' } },
        { name: 'locations/11', title: 'Unverified', metadata: {} },
      ] });
    }
    if (path.endsWith('/reviews')) {
      return google.reviewStatus === 200
        ? json({ reviews: google.reviews, averageRating: 4.5, totalReviewCount: google.reviews.length })
        : json({ error: { status: 'RESOURCE_EXHAUSTED' } }, google.reviewStatus);
    }
    throw new Error(`Unexpected request to ${path}`);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Follows the redirect to Google and back, as a browser would. */
async function viaGoogle(agent, mode, query = { code: 'code' }) {
  const start = await agent.get(`/api/google/start?mode=${mode}&timeZone=Asia/Kolkata`);
  const url = new URL(start.headers.location);
  const back = await agent.get('/api/google/callback').query({ state: url.searchParams.get('state'), ...query });
  return { url, location: back.headers.location };
}
async function registered() {
  const agent = request.agent(app);
  await viaGoogle(agent, 'register');
  return agent;
}
async function connected() {
  const agent = await registered();
  const res = await agent.put('/api/google/location').send({ name: SHOP });
  if (res.status !== 200) throw new Error(JSON.stringify(res.body));
  return agent;
}
const allowSync = () => GoogleConnection.updateMany({}, { $set: { syncStartedAt: null } });
const feed = async (agent) => (await agent.get('/api/reviews')).body.data;

describe('registering with Google', () => {
  it('creates an INR account named after the verified location', async () => {
    const agent = request.agent(app);
    const { url, location } = await viaGoogle(agent, 'register');
    expect(url.searchParams.get('scope')).toContain(BUSINESS_SCOPE);
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(location).toBe(`${APP_URL}/google`);

    const { body } = await agent.get('/api/google/locations');
    expect(body.data.map((l) => [l.title, l.verified])).toEqual([['Ravi Repairs', true], ['Unverified', false]]);
    expect((await agent.put('/api/google/location').send({ name: 'accounts/1/locations/11' })).status).toBe(409);
    expect((await agent.put('/api/google/location').send({ name: 'accounts/9/locations/99' })).status).toBe(404);
    expect((await agent.put('/api/google/location').send({ name: SHOP })).status).toBe(200);
    expect((await agent.get('/api/auth/me')).body.data).toMatchObject({
      email: 'owner@shop.example', businessName: 'Ravi Repairs', currencyCode: 'INR', timeZone: 'Asia/Kolkata',
    });
  });

  it('signs the same Google account in again, but never creates one at sign-in', async () => {
    const first = await viaGoogle(request.agent(app), 'signin');
    expect(first.location).toBe(`${APP_URL}/register?google=no_account`);
    await registered();
    const agent = request.agent(app);
    expect((await viaGoogle(agent, 'signin')).location).toBe(`${APP_URL}/`);
    expect((await agent.get('/api/auth/me')).status).toBe(200);
  });

  it('refuses to take over a password account that has the same email', async () => {
    await signedIn({ email: 'owner@shop.example' });
    for (const mode of ['register', 'signin']) {
      const agent = request.agent(app);
      expect((await viaGoogle(agent, mode)).location).toMatch(/google=email_exists$/);
      expect((await agent.get('/api/auth/me')).status).toBe(401);
    }
  });

  it('gives a Google-only account no usable password', async () => {
    await registered();
    for (const password of ['no-such-account', 'anything-else']) {
      const res = await request(app).post('/api/auth/login').send({ email: 'owner@shop.example', password });
      expect(res.status).toBe(401);
    }
  });

  it('rejects a forged state, cancellation, unverified email and missing permission', async () => {
    const run = async (query) => {
      const agent = request.agent(app);
      const { location } = await viaGoogle(agent, 'register', query);
      expect((await agent.get('/api/auth/me')).status).toBe(401);
      return location.split('google=')[1];
    };
    expect(await run({ code: 'code', state: 'forged' })).toBe('expired');
    expect(await run({ error: 'access_denied' })).toBe('cancelled');
    google.scope = 'openid';
    expect(await run()).toBe('no_permission');
    google.profile.email_verified = false;
    expect(await run()).toBe('unverified_email');
    const direct = await request(app).get('/api/google/callback?code=x&state=y');
    expect(direct.headers.location).toBe(`${APP_URL}/sign-in?google=expired`);
  });

  it('connects Google to an existing password account', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(account());
    expect((await viaGoogle(agent, 'connect')).location).toBe(`${APP_URL}/google`);
    await agent.put('/api/google/location').send({ name: SHOP });
    expect((await agent.get('/api/auth/me')).body.data.businessName).toBe('Asha Repairs');
    expect((await viaGoogle(request.agent(app), 'signin')).location).toBe(`${APP_URL}/`);
  });
});

describe('review feed', () => {
  const old = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();

  it('announces recent reviews once, and updated ones again', async () => {
    google.reviews = [review('a', { starRating: 'TWO' }), review('b', { createTime: old, updateTime: old })];
    const agent = await connected();
    let data = await feed(agent);
    expect(data.newCount).toBe(1);
    expect(data.reviews.map((r) => [r.reviewerName, r.starRating, r.isNew])).toEqual([
      ['Reviewer a', 2, true], ['Reviewer b', 5, false],
    ]);
    expect(data.connection).toMatchObject({ locationTitle: 'Ravi Repairs', averageRating: 4.5, problem: null });

    const seen = await agent.post('/api/reviews/seen').send({ ids: [data.reviews[0].id] });
    expect(seen.body.data.newCount).toBe(0);
    await allowSync();
    expect((await feed(agent)).newCount).toBe(0);

    google.reviews = [review('a', { starRating: 'ONE' }), review('c', { reviewer: { isAnonymous: true, displayName: 'x' } })];
    await allowSync();
    data = await feed(agent);
    expect(data.newCount).toBe(2);
    expect(data.reviews.map((r) => r.reviewerName).sort()).toEqual(['', 'Reviewer a']); // b was deleted
  });

  it('asks Google at most once per interval', async () => {
    const agent = await connected();
    const count = () => google.calls.filter((c) => c.path.endsWith('/reviews')).length;
    const before = count();
    await Promise.all([feed(agent), feed(agent), agent.post('/api/reviews/sync')]);
    expect(count()).toBe(before);
    await allowSync();
    await Promise.all([feed(agent), feed(agent), feed(agent)]);
    expect(count()).toBe(before + 1);
  });

  it('keeps showing saved reviews when Google fails, and says why', async () => {
    google.reviews = [review('a')];
    const agent = await connected();
    google.reviewStatus = 429;
    await allowSync();
    expect(await feed(agent)).toMatchObject({ connection: { problem: 'no-access' }, newCount: 1 });

    google.refreshStatus = 400;
    await allowSync();
    expect((await feed(agent)).connection.problem).toBe('reconnect');
    expect((await agent.get('/api/google/locations')).body.error.code).toBe('GOOGLE_RECONNECT');

    google.refreshStatus = 200;
    google.reviewStatus = 200;
    await viaGoogle(agent, 'connect');
    expect((await feed(agent)).connection).toMatchObject({ problem: null, locationTitle: 'Ravi Repairs' });
  });

  it('keeps reviews private to their owner', async () => {
    google.reviews = [review('a')];
    const owner = await connected();
    const other = await signedIn({ email: 'other@example.com' });
    const [{ id }] = (await feed(owner)).reviews;
    expect((await other.get('/api/reviews')).body.data).toEqual({ connection: null, newCount: 0, reviews: [] });
    await other.post('/api/reviews/seen').send({ ids: [id] });
    expect((await feed(owner)).newCount).toBe(1);
    expect((await request(app).get('/api/reviews')).status).toBe(401);
  });

  it('encrypts the Google token, and removes everything on disconnect', async () => {
    google.reviews = [review('a')];
    const agent = await connected();
    const stored = await GoogleConnection.findOne().select('+refreshToken').lean();
    expect(JSON.stringify(stored)).not.toContain('refresh-secret');

    expect((await agent.delete('/api/google/connection')).status).toBe(204);
    expect(google.calls.at(-1)).toMatchObject({ path: 'oauth2.googleapis.com/revoke', form: { token: 'refresh-secret' } });
    expect([await GoogleConnection.countDocuments(), await Review.countDocuments()]).toEqual([0, 0]);
    expect((await viaGoogle(request.agent(app), 'signin')).location).toBe(`${APP_URL}/`); // not locked out
  });

  it('expires stored reviews after 30 days', async () => {
    const ttl = (await Review.collection.indexes()).find((index) => index.expireAfterSeconds);
    expect(ttl).toMatchObject({ key: { fetchedAt: 1 }, expireAfterSeconds: 2_592_000 });
  });
});

it('works without Google credentials', async () => {
  const agent = await signedIn();
  expect((await request(plainApp).get('/api/google/status')).body.data.enabled).toBe(false);
  expect((await agent.get('/api/google/start')).body.error.code).toBe('GOOGLE_NOT_CONFIGURED');
  expect((await agent.get('/api/reviews')).body.data.connection).toBeNull();
  const base = { MONGODB_URI: 'mongodb://x', JWT_SECRET: 's'.repeat(32) };
  expect(() => loadConfig({ ...base, GOOGLE_CLIENT_ID: 'id' })).toThrow(/GOOGLE_CLIENT_SECRET[\s\S]*APP_URL/);
});

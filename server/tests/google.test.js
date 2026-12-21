import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { GoogleConnection } from '../src/models/GoogleConnection.js';
import { Review } from '../src/models/Review.js';
import { Lead } from '../src/models/Lead.js';
import { Session } from '../src/models/Session.js';
import { User } from '../src/models/User.js';
import { createToken, resetPassword } from '../src/services/accountLinks.js';
import { runJobs } from '../src/services/jobs.js';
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
    const form = options.body instanceof URLSearchParams ? Object.fromEntries(options.body) : undefined;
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
    if (path.endsWith('/reply')) {
      google.reply = { path, method: options.method, body: JSON.parse(options.body) };
      return json({});
    }
    if (path.endsWith('/reviews') && url.searchParams.get('pageToken') === 'page-2') {
      return json({ reviews: [review('older')], nextPageToken: 'page-3' });
    }
    if (path.endsWith('/reviews')) {
      return google.reviewStatus === 200
        ? json({ reviews: google.reviews, averageRating: 4.5, totalReviewCount: google.reviews.length, nextPageToken: google.nextPageToken })
        : json({ error: google.reviewError ?? { status: 'RESOURCE_EXHAUSTED' } }, google.reviewStatus);
    }
    throw new Error(`Unexpected request to ${path}`);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Follows the redirect to Google and back, as a browser would. */
async function viaGoogle(agent, mode, query = { code: 'code' }, currentPassword = 'correct-horse') {
  const start =
    mode === 'connect'
      ? await agent.post('/api/google/connect').send({ currentPassword })
      : await agent.get(`/api/google/start?mode=${mode}&timeZone=Asia/Kolkata`);
  const url = new URL(start.headers.location ?? start.body.data.url);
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

it('asks for the password before connecting Google', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send(account());
  const connect = (body) => agent.post('/api/google/connect').send(body);
  for (const body of [{}, { currentPassword: 'wrong-one' }]) {
    const res = await connect(body);
    expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, ['currentPassword']]);
    expect(res.headers['set-cookie']).toBeUndefined();
  }
  // The address that needs no password must not start a connection.
  const start = await agent.get('/api/google/start?mode=connect');
  expect([start.headers.location, start.headers['set-cookie']]).toEqual([`${APP_URL}/google`, undefined]);
  expect((await request(app).post('/api/google/connect').send({})).status).toBe(401);

  const googleOnly = await registered();
  expect((await googleOnly.post('/api/google/connect').send({})).status).toBe(200);
  await Session.updateMany({}, { $set: { createdAt: new Date(Date.now() - 11 * 60_000) } });
  expect((await googleOnly.post('/api/google/connect').send({})).body.error.code).toBe('RECENT_SIGN_IN_REQUIRED');
});

it('unlinks a Google sign-in when a forgotten password is reset, until it is connected again', async () => {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send(account());
  await viaGoogle(agent, 'connect');
  expect((await viaGoogle(request.agent(app), 'signin')).location).toBe(`${APP_URL}/`);

  const { _id } = await User.findOne({ email: 'asha@example.com' });
  await resetPassword(await createToken('reset', _id), 'battery-staple');
  expect((await viaGoogle(request.agent(app), 'signin')).location).toBe(`${APP_URL}/register?google=no_account`);

  await agent.post('/api/auth/login').send({ email: 'asha@example.com', password: 'battery-staple' });
  await viaGoogle(agent, 'connect', undefined, 'battery-staple');
  expect((await viaGoogle(request.agent(app), 'signin')).location).toBe(`${APP_URL}/`);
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

  it('turns each new review into one lead, without anyone having the app open', async () => {
    const agent = await connected();
    google.reviews = [
      review('a', { starRating: 'TWO' }),
      review('b', { reviewer: { isAnonymous: true } }),
      review('c', { createTime: old }),
    ];
    for (let i = 0; i < 3; i += 1) {
      await allowSync();
      await runJobs(app.locals.googleDeps, APP_URL);
    }
    const { data } = (await agent.get('/api/leads?sort=name')).body;
    expect(data.map((lead) => lead.contactName)).toEqual(['Google reviewer', 'Reviewer a']);
    expect(data[1]).toMatchObject({ source: 'google-review', stage: 'new', followUpStatus: 'today', fromGoogleReview: true });

    const lead = (await agent.get(`/api/leads/${data[1].id}`)).body.data;
    expect(lead.review).toMatchObject({ starRating: 2, comment: 'Great' });
    expect((await feed(agent)).reviews.find((r) => r.reviewerName === 'Reviewer a').leadId).toBe(lead.id);

    // A deleted lead stays deleted.
    await agent.delete(`/api/leads/${lead.id}`);
    await allowSync();
    await feed(agent);
    expect((await agent.get('/api/leads')).body.meta.count).toBe(1);
  });

  it('can leave new reviews out of the leads, and add one by hand', async () => {
    const agent = await connected();
    await agent.put('/api/reviews/settings').send({ autoLead: false });
    google.reviews = [review('a')];
    await allowSync();
    const [item] = (await feed(agent)).reviews;
    expect(item.leadId).toBeNull();
    const added = await agent.post(`/api/reviews/${item.id}/lead`);
    expect(added.status).toBe(201);
    expect((await agent.post(`/api/reviews/${item.id}/lead`)).body).toEqual(added.body);
  });

  it('keeps a review lead once someone works on it, with or without contact details', async () => {
    const agent = await connected();
    google.reviews = [review('a')];
    await allowSync();
    const { leadId } = (await feed(agent)).reviews[0];
    const read = async () => (await agent.get(`/api/leads/${leadId}`)).body.data;
    const days = (new Date((await read()).expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThanOrEqual(30);

    const patch = (body) => agent.patch(`/api/leads/${leadId}`).send(body);
    expect((await patch({ notes: 'Spoke to them', phone: '', email: '' })).status).toBe(200);
    expect((await read()).expiresAt).toBeNull();
    const indexes = await Lead.collection.indexes();
    expect(indexes.find((index) => index.key.expiresAt)).toMatchObject({ expireAfterSeconds: 0 });
  });

  it('publishes a reply on Google and records it on the lead', async () => {
    const agent = await connected();
    google.reviews = [review('a')];
    await allowSync();
    const [{ id, leadId }] = (await feed(agent)).reviews;
    const res = await agent.post(`/api/reviews/${id}/reply`).send({ comment: 'Thank you!' });
    expect(google.reply).toEqual({
      path: `mybusiness.googleapis.com/v4/${SHOP}/reviews/a/reply`, method: 'PUT', body: { comment: 'Thank you!' },
    });
    expect(res.body.data.reviews[0]).toMatchObject({ hasReply: true, isNew: false });
    expect((await agent.get(`/api/leads/${leadId}`)).body.data.activities[0].summary).toMatch(/Replied publicly/);
    expect((await agent.post(`/api/reviews/${id}/reply`).send({ comment: ' ' })).status).toBe(400);

    const other = await signedIn({ email: 'other@example.com' });
    const path = `/api/reviews/${id}`;
    expect((await other.post(`${path}/lead`)).status).toBe(404);
    const otherGoogle = request.agent(app);
    await otherGoogle.post('/api/auth/register').send(account({ email: 'third@example.com' }));
    expect((await otherGoogle.post(`${path}/reply`).send({ comment: 'Hi' })).status).toBe(404);
  });

  it('auto-replies to one chosen review, suited to its rating, and never twice', async () => {
    const agent = await connected();
    google.reviews = [review('a'), review('b', { starRating: 'ONE' }), review('c', { reviewer: { isAnonymous: true }, starRating: 'THREE' })];
    await allowSync();
    const { reviews } = await feed(agent);
    const find = (name) => reviews.find((item) => item.reviewerName === name);
    const [happy, unhappy, anonymous] = [find('Reviewer a'), find('Reviewer b'), find('')];
    expect(google.reply).toBeUndefined(); // nothing is published until the owner clicks
    expect(happy.autoReply).toMatch(/^Thank you, Reviewer a, for your 5-star review/);
    expect(unhappy.autoReply).toMatch(/We are sorry/);
    expect(anonymous.autoReply).toMatch(/^Thank you for taking the time/);
    expect((await agent.get(`/api/leads/${happy.leadId}`)).body.data.review.autoReply).toBe(happy.autoReply);

    const auto = (by, id) => by.post(`/api/reviews/${id}/auto-reply`);
    const after = (await auto(agent, unhappy.id)).body.data.reviews;
    expect(google.reply.path).toMatch(/\/reviews\/b\/reply$/);
    expect(google.reply.body).toEqual({ comment: unhappy.autoReply });
    expect(after.filter((item) => item.hasReply).map((item) => item.id)).toEqual([unhappy.id]);
    expect(after.find((item) => item.id === unhappy.id).autoReply).toBeNull();
    expect((await auto(agent, unhappy.id)).body.error.code).toBe('ALREADY_REPLIED');

    const other = request.agent(app);
    await other.post('/api/auth/register').send(account({ email: 'third@example.com' }));
    expect((await auto(other, happy.id)).status).toBe(404);
  });

  it('shows older reviews from Google without storing them', async () => {
    google.reviews = [review('a')];
    const agent = await connected();
    expect((await agent.get('/api/reviews/older')).body.data).toEqual({ reviews: [], nextPageToken: null });
    google.nextPageToken = 'page-2';
    const { data } = (await agent.get('/api/reviews/older')).body;
    expect([data.reviews[0].reviewerName, data.nextPageToken]).toEqual(['Reviewer older', 'page-3']);
    expect(await Review.countDocuments()).toBe(1);
  });

  it('says when the reviews API is switched off, and recovers once it is enabled', async () => {
    const agent = await connected();
    google.reviews = [review('a')];
    google.reviewStatus = 403;
    google.reviewError = {
      status: 'PERMISSION_DENIED',
      details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'SERVICE_DISABLED' }],
    };
    await allowSync();
    expect((await feed(agent)).connection.problem).toBe('api-disabled');
    expect((await agent.get('/api/reviews/older')).body.error.code).toBe('GOOGLE_API_DISABLED');

    google.reviewError = { status: 'PERMISSION_DENIED' };
    await allowSync();
    await agent.post('/api/reviews/sync');
    expect((await feed(agent)).connection.problem).toBe('no-access');

    google.reviewStatus = 200;
    await GoogleConnection.updateMany({}, { $set: { syncStartedAt: null } });
    expect(await feed(agent)).toMatchObject({ connection: { problem: null }, newCount: 1 });
  });

  it('stops asking every few minutes while Google refuses access', async () => {
    await connected();
    google.reviewStatus = 429;
    const count = () => google.calls.filter((c) => c.path.endsWith('/reviews')).length;
    const ago = (minutes) =>
      GoogleConnection.updateMany({}, { $set: { syncStartedAt: new Date(Date.now() - minutes * 60_000) } });
    await ago(10);
    await runJobs(app.locals.googleDeps, APP_URL);
    const before = count();
    await ago(10);
    await runJobs(app.locals.googleDeps, APP_URL);
    expect(count()).toBe(before);
    await ago(61);
    await runJobs(app.locals.googleDeps, APP_URL);
    expect(count()).toBe(before + 1);
  });

  it('revokes Google access when the owner deletes their account', async () => {
    google.reviews = [review('a')];
    const agent = await connected();
    const res = await agent.delete('/api/settings/account').send({ confirm: 'DELETE' });
    expect(res.status).toBe(204);
    expect(google.calls.at(-1)).toMatchObject({ path: 'oauth2.googleapis.com/revoke', form: { token: 'refresh-secret' } });
    expect([await GoogleConnection.countDocuments(), await Review.countDocuments(), await Lead.countDocuments()]).toEqual([0, 0, 0]);
    // The Google account no longer signs in to anything.
    expect((await viaGoogle(request.agent(app), 'signin')).location).toBe(`${APP_URL}/register?google=no_account`);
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

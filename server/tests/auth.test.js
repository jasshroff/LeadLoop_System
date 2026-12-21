import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { createToken } from '../src/services/accountLinks.js';
import { hashEmail } from '../src/services/sessionService.js';
import { account, app, signedIn, testConfig, useDatabase } from './helpers.js';

useDatabase();

describe('authentication', () => {
  it('registers, restores the session, and blocks protected routes after sign-out', async () => {
    const agent = request.agent(app);
    const registered = await agent.post('/api/auth/register').send(account({ email: ' Asha@Example.com ' }));
    expect(registered.status).toBe(201);
    expect(registered.body.data).toMatchObject({ email: 'asha@example.com', timeZone: 'UTC' });
    expect(JSON.stringify(registered.body)).not.toMatch(/password/i);
    expect(registered.headers['set-cookie'][0]).toMatch(/HttpOnly/);

    expect((await agent.get('/api/auth/me')).status).toBe(200);
    expect((await agent.post('/api/auth/logout')).status).toBe(204);
    for (const path of ['/api/auth/me', '/api/leads', '/api/dashboard/summary']) {
      expect((await agent.get(path)).status).toBe(401);
    }
  });

  it('signs in, and gives the same answer for a wrong password and an unknown email', async () => {
    await signedIn();
    const login = (body) => request(app).post('/api/auth/login').send(body);
    expect((await login({ email: 'ASHA@example.com', password: 'correct-horse' })).status).toBe(200);

    const wrong = await login({ email: 'asha@example.com', password: 'nope-nope' });
    const unknown = await login({ email: 'nobody@example.com', password: 'nope-nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  it('stores a hash, and allows one account per email even for simultaneous sign-ups', async () => {
    const results = await Promise.all(
      [1, 2].map(() => request(app).post('/api/auth/register').send(account())),
    );
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(results.find((res) => res.status === 409).body.error.fields.email).toBeTruthy();

    const users = await User.find().select('+passwordHash');
    expect(users).toHaveLength(1);
    expect(users[0].passwordHash).toMatch(/^\$2/);
  });

  it.each([
    ['name', { name: '  ' }],
    ['email', { email: 'not-an-email' }],
    ['password', { password: 'short' }],
    ['password', { password: 'é'.repeat(40) }],
    ['currencyCode', { currencyCode: 'XXX' }],
    ['timeZone', { timeZone: 'Mars/Olympus' }],
    ['timeZone', { timeZone: '+05:30' }],
    ['passwordHash', { passwordHash: 'injected' }],
  ])('rejects a bad %s at registration', async (field, override) => {
    const res = await request(app).post('/api/auth/register').send(account(override));
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields)).toEqual([field]);
  });

  it('rejects a tampered session and query-operator injection', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'leadloop_session=a.b.c');
    expect(res.status).toBe(401);
    const injected = await request(app)
      .post('/api/auth/login')
      .send({ email: { $ne: null }, password: { $ne: null } });
    expect(injected.status).toBe(400);
  });

  it('limits repeated failed sign-ins, across restarts and servers', async () => {
    const servers = [1, 2, 3].map(() => createApp({ ...testConfig, authRateLimit: 2 }));
    const attempt = () =>
      request(servers.pop()).post('/api/auth/login').send({ email: 'a@example.com', password: 'wrong' });
    expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_ATTEMPTS');
  });
});

describe('guesses at one account from many addresses', () => {
  const LIMIT = 3;
  // Behind one proxy, so each forwarded address is a different visitor.
  const live = createApp({ ...testConfig, trustProxy: 1, authRateLimit: LIMIT });
  let visitor = 0;
  const login = (client, body) => {
    visitor += 1;
    return client
      .post('/api/auth/login')
      .set('X-Forwarded-For', `203.0.113.${visitor}`)
      .send({ email: 'asha@example.com', password: 'correct-horse', ...body });
  };
  const attack = async (email = 'asha@example.com') => {
    const statuses = [];
    for (let i = 0; i <= LIMIT; i += 1) statuses.push((await login(request(live), { email, password: 'wrong' })).status);
    return statuses;
  };
  const register = async (overrides) => {
    const agent = request.agent(live);
    await agent.post('/api/auth/register').send(account(overrides));
    return agent;
  };

  it('blocks strangers but not a browser that has signed in before', async () => {
    const owner = await register();
    await owner.post('/api/auth/logout');
    expect(await attack()).toEqual([401, 401, 401, 429]);
    expect((await login(request(live))).status).toBe(429); // even with the right password
    expect((await login(owner)).status).toBe(200);
  });

  it('gives a known browser its own limit', async () => {
    const owner = await register();
    const statuses = [];
    for (let i = 0; i <= LIMIT; i += 1) statuses.push((await login(owner, { password: 'wrong' })).status);
    expect(statuses).toEqual([401, 401, 401, 429]);
    expect((await login(request(live))).status).toBe(200); // others are not affected
  });

  it('does not trust a cookie that is forged or for another account', async () => {
    await register();
    const other = await register({ email: 'other@example.com' });
    await attack();
    expect((await login(other)).status).toBe(429);
    const forged = jwt.sign({ purpose: 'device', account: hashEmail('asha@example.com') }, 'x'.repeat(32), { jwtid: '1' });
    const res = await login({ post: (path) => request(live).post(path).set('Cookie', `leadloop_device=${forged}`) });
    expect(res.status).toBe(429);
  });

  it('treats unknown emails alike', async () => {
    expect(await attack('nobody@example.com')).toEqual([401, 401, 401, 429]);
  });

  it('lets someone back in after resetting their password', async () => {
    await register();
    await attack();
    const { _id } = await User.findOne({ email: 'asha@example.com' });
    const browser = request.agent(live);
    const token = await createToken('reset', _id);
    expect((await browser.post('/api/auth/reset').send({ token, password: 'battery-staple' })).status).toBe(204);
    expect((await login(browser, { password: 'battery-staple' })).status).toBe(200);
    expect((await login(request(live), { password: 'battery-staple' })).status).toBe(429);
  });

  it('gives no access by itself', async () => {
    const res = await request(live).post('/api/auth/register').send(account());
    const device = res.headers['set-cookie'].find((cookie) => cookie.startsWith('leadloop_device='));
    expect(device).toMatch(/Path=\/api\/auth;.*HttpOnly/);
    const value = device.split(';')[0].split('=')[1];
    expect((await request(live).get('/api/auth/me').set('Cookie', `leadloop_session=${value}`)).status).toBe(401);
  });
});

describe('request safety', () => {
  it('refuses state changes from unknown origins and never sends wildcard CORS', async () => {
    const evil = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'a@example.com', password: 'x' });
    expect(evil.status).toBe(403);
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();

    const known = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(known.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('answers malformed, oversized and unknown requests without internals', async () => {
    const post = (body) =>
      request(app).post('/api/auth/login').set('Content-Type', 'application/json').send(body);
    const malformed = await post('{"email":');
    expect([malformed.status, malformed.body.error.code]).toEqual([400, 'INVALID_JSON']);
    expect((await post(JSON.stringify({ email: 'x'.repeat(30_000) }))).status).toBe(413);
    expect((await request(app).get('/api/nope')).body.error.code).toBe('NOT_FOUND');
    expect(JSON.stringify(malformed.body)).not.toMatch(/stack|node_modules/);
  });
});

it('limits successful registrations as well as failed ones', async () => {
  const strict = createApp({ ...testConfig, authRateLimit: 2 });
  const register = (n) => request(strict).post('/api/auth/register').send(account({ email: `owner${n}@example.com` }));
  expect((await register(1)).status).toBe(201);
  expect((await register(2)).status).toBe(201);
  const blocked = await register(3);
  expect([blocked.status, blocked.body.error.code]).toEqual([429, 'TOO_MANY_ATTEMPTS']);
  // Signing in is limited separately, and only by failures.
  const login = await request(strict).post('/api/auth/login').send({ email: 'owner1@example.com', password: 'correct-horse' });
  expect(login.status).toBe(200);
});

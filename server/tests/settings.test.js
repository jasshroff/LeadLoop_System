import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Session } from '../src/models/Session.js';
import { User } from '../src/models/User.js';
import { account, addLead, app, signedIn, testConfig, useDatabase } from './helpers.js';

useDatabase();

const profile = { name: 'New Name', businessName: 'New Shop', currencyCode: 'INR', timeZone: 'Asia/Kolkata' };
const login = (password) =>
  request(app).post('/api/auth/login').send({ email: 'asha@example.com', password });

describe('profile', () => {
  it('updates only the editable details', async () => {
    const agent = await signedIn();
    const res = await agent.put('/api/settings/profile').send(profile);
    expect(res.body.data).toMatchObject({ ...profile, email: 'asha@example.com' });
    expect((await agent.get('/api/auth/me')).body.data).toEqual(res.body.data);

    for (const extra of [{ email: 'new@example.com' }, { passwordHash: 'x' }, { memberOf: null }]) {
      expect((await agent.put('/api/settings/profile').send({ ...profile, ...extra })).status).toBe(400);
    }
    const bad = await agent.put('/api/settings/profile').send({ ...profile, name: ' ', timeZone: 'Nope' });
    expect(Object.keys(bad.body.error.fields).sort()).toEqual(['name', 'timeZone']);
  });

  it('needs a session', async () => {
    expect((await request(app).put('/api/settings/profile').send(profile)).status).toBe(401);
    expect((await request(app).put('/api/settings/password').send({ newPassword: 'long-enough' })).status).toBe(401);
  });
});

describe('password', () => {
  const change = (agent, body) => agent.put('/api/settings/password').send(body);

  it('changes the password, keeps this device, and signs out the others', async () => {
    const agent = await signedIn();
    const otherDevice = request.agent(app);
    await otherDevice.post('/api/auth/login').send({ email: 'asha@example.com', password: 'correct-horse' });
    expect((await otherDevice.get('/api/auth/me')).status).toBe(200);

    const res = await change(agent, { currentPassword: 'correct-horse', newPassword: 'battery-staple' });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/\$2/);
    expect((await agent.get('/api/auth/me')).status).toBe(200);
    expect((await otherDevice.get('/api/auth/me')).status).toBe(401);
    expect((await login('correct-horse')).status).toBe(401);
    expect((await login('battery-staple')).status).toBe(200);
  });

  it.each([
    ['currentPassword', { newPassword: 'battery-staple' }],
    ['currentPassword', { currentPassword: 'wrong-one', newPassword: 'battery-staple' }],
    ['newPassword', { currentPassword: 'correct-horse', newPassword: 'short' }],
    ['newPassword', { currentPassword: 'correct-horse', newPassword: 'correct-horse' }],
  ])('rejects a bad %s without signing anyone out', async (field, body) => {
    const agent = await signedIn();
    const res = await change(agent, body);
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields)).toEqual([field]);
    expect((await agent.get('/api/auth/me')).status).toBe(200);
    expect((await login('correct-horse')).status).toBe(200);
  });

  it('limits repeated wrong guesses', async () => {
    const agent = request.agent(createApp({ ...testConfig, authRateLimit: 1 }));
    await agent.post('/api/auth/register').send(account());
    const guess = { currentPassword: 'wrong-one', newPassword: 'battery-staple' };
    expect((await change(agent, guess)).status).toBe(400);
    expect((await change(agent, guess)).status).toBe(429);
  });

  it('lets a Google-only owner add a password, but only just after signing in', async () => {
    const agent = await signedIn();
    await User.updateOne({}, { $unset: { passwordHash: 1 }, $set: { googleSub: 'g-1' } });
    expect((await agent.get('/api/settings/account')).body.data.hasPassword).toBe(false);

    const signedInAt = (minutesAgo) =>
      Session.updateMany({}, { $set: { createdAt: new Date(Date.now() - minutesAgo * 60_000) } });
    await signedInAt(60);
    const stale = await change(agent, { newPassword: 'battery-staple' });
    expect(stale.body.error.code).toBe('RECENT_SIGN_IN_REQUIRED');
    await signedInAt(1);

    expect((await change(agent, { newPassword: 'battery-staple' })).status).toBe(200);
    expect((await agent.get('/api/settings/account')).body.data.hasPassword).toBe(true);
    expect((await login('battery-staple')).status).toBe(200);
  });

  it('ends a copied session as soon as its owner signs out', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send(account());
    const copied = res.headers['set-cookie'][0].split(';')[0];
    const useCopy = () => request(app).get('/api/auth/me').set('Cookie', copied);
    expect((await useCopy()).status).toBe(200);
    await agent.post('/api/auth/logout');
    expect((await useCopy()).status).toBe(401);
  });
});

describe('currency', () => {
  it.each([
    ['converts estimates when given a rate', { exchangeRate: 83.5 }, [835, 104.38, null]],
    ['keeps the numbers without one', {}, [10, 1.25, null]],
  ])('%s', async (_name, extra, expected) => {
    const agent = await signedIn();
    for (const [contactName, estimatedValue] of [['a', 10], ['b', 1.25], ['c', null]]) {
      await addLead(agent, { contactName, estimatedValue });
    }
    const res = await agent.put('/api/settings/profile').send({ ...profile, ...extra });
    expect(res.body.data.currencyCode).toBe('INR');
    const { data } = (await agent.get('/api/leads?sort=name')).body;
    expect(data.map((lead) => lead.estimatedValue)).toEqual(expected);
    // Saving again in the same currency must not convert a second time.
    await agent.put('/api/settings/profile').send({ ...profile, ...extra });
    expect((await agent.get('/api/leads?sort=name')).body.data[0].estimatedValue).toBe(expected[0]);
  });
});

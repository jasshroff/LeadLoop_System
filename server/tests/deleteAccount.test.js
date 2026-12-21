import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AccountToken } from '../src/models/AccountToken.js';
import { Lead } from '../src/models/Lead.js';
import { Review } from '../src/models/Review.js';
import { Session } from '../src/models/Session.js';
import { User } from '../src/models/User.js';
import { account, addLead, app, signedIn, useDatabase } from './helpers.js';

useDatabase();

const confirmed = { currentPassword: 'correct-horse', confirm: 'DELETE' };
const remove = (agent, body = confirmed) => agent.delete('/api/settings/account').send(body);
const login = (email, password) => request(app).post('/api/auth/login').send({ email, password });

async function teamWithLeads() {
  const owner = await signedIn();
  const lead = await addLead(owner);
  const { token } = (
    await owner.post('/api/settings/team/invitations').send({ email: 'sam@example.com', currentPassword: 'correct-horse' })
  ).body.data;
  const member = request.agent(app);
  await member.post('/api/auth/join').send({ token, name: 'Sam', password: 'sams-password' });
  await owner.post('/api/settings/team/invitations').send({ email: 'later@example.com', currentPassword: 'correct-horse' });
  return { owner, member, lead };
}

describe('deleting an account', () => {
  it('removes an owner’s business, team and sign-ins, and nobody else’s', async () => {
    const { owner, member } = await teamWithLeads();
    const stranger = await signedIn({ email: 'stranger@example.com' });
    const theirs = await addLead(stranger);
    const { _id: ownerId } = await User.findOne({ email: 'asha@example.com' });
    await Review.create({ ownerId, googleReviewId: 'r', reviewedAt: new Date(), googleUpdatedAt: new Date(), fetchedAt: new Date() });

    const res = await remove(owner);
    expect(res.status).toBe(204);
    expect(res.headers['set-cookie'][0]).toMatch(/leadloop_session=;/);

    expect(await User.find().distinct('email')).toEqual(['stranger@example.com']);
    expect(await Lead.countDocuments({ ownerId })).toBe(0);
    expect(await Review.countDocuments()).toBe(0);
    expect(await AccountToken.countDocuments({ userId: ownerId })).toBe(0);
    for (const agent of [owner, member]) expect((await agent.get('/api/auth/me')).status).toBe(401);
    expect((await login('asha@example.com', 'correct-horse')).status).toBe(401);
    expect((await login('sam@example.com', 'sams-password')).status).toBe(401);

    expect((await stranger.get(`/api/leads/${theirs.id}`)).status).toBe(200);
    // The address is free to register again.
    expect((await request(app).post('/api/auth/register').send(account())).status).toBe(201);
  });

  it('lets a team member leave without touching the owner’s leads', async () => {
    const { owner, member, lead } = await teamWithLeads();
    const res = await remove(member, { currentPassword: 'sams-password', confirm: 'delete' });
    expect(res.status).toBe(204);
    expect((await member.get('/api/auth/me')).status).toBe(401);
    expect((await owner.get(`/api/leads/${lead.id}`)).status).toBe(200);
    expect((await owner.get('/api/settings/team')).body.data.members).toEqual([]);
  });

  it.each([
    ['currentPassword', { confirm: 'DELETE' }],
    ['currentPassword', { currentPassword: 'wrong-one', confirm: 'DELETE' }],
    ['confirm', { currentPassword: 'correct-horse' }],
    ['confirm', { currentPassword: 'correct-horse', confirm: 'yes' }],
  ])('keeps everything when %s is missing or wrong', async (field, body) => {
    const agent = await signedIn();
    await addLead(agent);
    const res = await remove(agent, body);
    expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, [field]]);
    expect((await agent.get('/api/leads')).body.meta.count).toBe(1);
  });

  it('asks a Google-only owner to have signed in recently', async () => {
    const agent = await signedIn();
    await User.updateOne({}, { $unset: { passwordHash: 1 } });
    await Session.updateMany({}, { $set: { createdAt: new Date(Date.now() - 11 * 60_000) } });
    expect((await remove(agent, { confirm: 'DELETE' })).body.error.code).toBe('RECENT_SIGN_IN_REQUIRED');
    await Session.updateMany({}, { $set: { createdAt: new Date() } });
    expect((await remove(agent, { confirm: 'DELETE' })).status).toBe(204);
    expect(await User.countDocuments()).toBe(0);
  });

  it('needs a session', async () => {
    expect((await remove(request(app))).status).toBe(401);
  });
});

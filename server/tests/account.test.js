import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountToken } from '../src/models/AccountToken.js';
import { RateLimit } from '../src/models/RateLimit.js';
import { Session } from '../src/models/Session.js';
import { User } from '../src/models/User.js';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { account, addLead, app, signedIn, testConfig, useDatabase } from './helpers.js';

useDatabase();

const original = app.locals.accountMail;
let mail;
beforeEach(() => {
  mail = [];
  app.locals.accountMail = { mailer: { send: async (message) => mail.push(message) }, appUrl: 'http://localhost:5173' };
});
afterEach(() => {
  app.locals.accountMail = original;
});

const post = (path, body) => request(app).post(`/api/auth${path}`).send(body);
const tokenIn = ({ text }) => text.match(/#([\w-]+)/)[1];
const nextMail = async (count = 1) => {
  await vi.waitFor(() => expect(mail).toHaveLength(count));
  return mail.at(-1);
};

describe('forgotten password', () => {
  it('sends a link that works once and signs out every device', async () => {
    const agent = await signedIn();
    await nextMail(); // the confirmation email
    expect((await post('/forgot', { email: 'ASHA@example.com' })).status).toBe(202);
    const message = await nextMail(2);
    expect(message.to).toBe('asha@example.com');
    const token = tokenIn(message);
    expect(JSON.stringify(await AccountToken.find().lean())).not.toContain(token);

    expect((await post('/reset', { token, password: 'short' })).status).toBe(400);
    expect((await post('/reset', { token, password: 'battery-staple' })).status).toBe(204);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
    expect((await post('/login', { email: 'asha@example.com', password: 'correct-horse' })).status).toBe(401);
    expect((await post('/login', { email: 'asha@example.com', password: 'battery-staple' })).status).toBe(200);
    expect((await post('/reset', { token, password: 'another-one' })).body.error.code).toBe('LINK_EXPIRED');
  });

  it('answers the same for unknown addresses, and rejects expired or mismatched links', async () => {
    await signedIn();
    const verifyToken = tokenIn(await nextMail());
    const known = await post('/forgot', { email: 'asha@example.com' });
    const token = tokenIn(await nextMail(2));
    const unknown = await post('/forgot', { email: 'nobody@example.com' });
    expect([unknown.status, unknown.body]).toEqual([known.status, known.body]);
    expect(mail).toHaveLength(2);

    // A confirmation link must not be able to reset a password.
    expect((await post('/reset', { token: verifyToken, password: 'battery-staple' })).status).toBe(400);
    await AccountToken.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await post('/reset', { token, password: 'battery-staple' })).status).toBe(400);
  });

  describe('asked for repeatedly', () => {
    const forgot = () => post('/forgot', { email: 'asha@example.com' });
    const resets = () => mail.filter(({ subject }) => subject.startsWith('Reset'));
    const fiveMinutesLater = () =>
      User.updateOne({ email: 'asha@example.com' }, { $set: { resetSentAt: new Date(Date.now() - 5 * 60_000 - 1000) } });
    // Emails go out after the reply, so give any extra ones time to appear.
    const settle = () => new Promise((resolve) => { setTimeout(resolve, 200); });

    it('sends one email every five minutes, even for requests that arrive together', async () => {
      await signedIn();
      await nextMail();
      const replies = await Promise.all([1, 2, 3, 4, 5].map(forgot));
      expect(replies.map((res) => res.status)).toEqual([202, 202, 202, 202, 202]);
      await settle();
      expect(resets()).toHaveLength(1);
      await forgot();
      await settle();
      expect(resets()).toHaveLength(1);
      await fiveMinutesLater();
      await forgot();
      await vi.waitFor(() => expect(resets()).toHaveLength(2));
    });

    it('keeps the earlier link working, until either one is used', async () => {
      await signedIn();
      await forgot();
      await vi.waitFor(() => expect(resets()).toHaveLength(1));
      await fiveMinutesLater();
      await forgot();
      await vi.waitFor(() => expect(resets()).toHaveLength(2));
      const [first, second] = resets().map(tokenIn);
      expect((await post('/reset', { token: first, password: 'battery-staple' })).status).toBe(204);
      expect((await post('/reset', { token: second, password: 'another-one' })).body.error.code).toBe('LINK_EXPIRED');
    });

    it('can be asked for again at once if the email could not be sent', async () => {
      await signedIn();
      await nextMail();
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { mailer } = app.locals.accountMail;
      app.locals.accountMail.mailer = { send: async () => { throw new Error('mail server down'); } };
      await forgot();
      await vi.waitFor(() => expect(log).toHaveBeenCalled());
      log.mockRestore();
      app.locals.accountMail.mailer = mailer;
      await forgot();
      await vi.waitFor(() => expect(resets()).toHaveLength(1));
    });
  });

  it('says so when the server cannot send email', async () => {
    app.locals.accountMail = original;
    expect((await request(app).get('/api/auth/options')).body.data.accountEmail).toBe(false);
    expect((await post('/forgot', { email: 'a@example.com' })).body.error.code).toBe('EMAIL_NOT_CONFIGURED');
    const base = { MONGODB_URI: 'mongodb://x', JWT_SECRET: 's'.repeat(32), SMTP_HOST: 'smtp.gmail.com' };
    expect(() => loadConfig(base)).toThrow(/SMTP_USER[\s\S]*APP_URL/);
    // A leftover password without a host must not stop the app from starting.
    expect(loadConfig({ ...base, SMTP_HOST: '', SMTP_PASS: 'x', SMTP_PORT: '587' }).smtp).toBeNull();
  });
});

it('confirms an email address from its link', async () => {
  const agent = await signedIn();
  const verified = async () => (await agent.get('/api/auth/me')).body.data.emailVerified;
  const first = tokenIn(await nextMail());
  expect(await verified()).toBe(false);
  await agent.post('/api/auth/verify/resend');
  const second = tokenIn(await nextMail(2));
  expect((await post('/verify', { token: first })).status).toBe(400); // replaced by the newer one
  expect((await post('/verify', { token: second })).status).toBe(204);
  expect(await verified()).toBe(true);
});

describe('team', () => {
  async function team() {
    const owner = await signedIn();
    const invited = await owner.post('/api/settings/team/invitations').send({ email: 'Sam@example.com', currentPassword: 'correct-horse' });
    const member = request.agent(app);
    const { token } = invited.body.data;
    const joined = await member.post('/api/auth/join').send({ token, name: 'Sam', password: 'sams-password' });
    return { owner, member, token, invited, joined };
  }

  it('lets an invited person work on the owner’s leads', async () => {
    const { owner, member, token, invited, joined } = await team();
    expect(invited.body.data.emailed).toBe(false);
    expect(joined.body.data).toMatchObject({
      name: 'Sam', email: 'sam@example.com', businessName: 'Asha Repairs', currencyCode: 'USD', isOwner: false,
    });
    const lead = await addLead(owner);
    expect((await member.get('/api/leads')).body.data[0].id).toBe(lead.id);
    await member.post(`/api/leads/${lead.id}/activities`).send({ type: 'call', summary: 'Rang them' });
    expect((await owner.get(`/api/leads/${lead.id}`)).body.data.activities).toHaveLength(1);
    expect((await post('/join', { token, name: 'Eve', password: 'eves-password' })).status).toBe(400);
  });

  it('keeps business settings to the owner', async () => {
    const { owner, member } = await team();
    const attempts = [
      member.put('/api/settings/email').send({ enabled: false, subject: 'a', message: 'b' }),
      member.delete('/api/settings/email/connection'),
      member.get('/api/settings/team'),
      member.post('/api/settings/team/invitations').send({ email: 'x@example.com' }),
      member.delete('/api/google/connection'),
      member.put('/api/reviews/settings').send({ autoLead: false }),
    ];
    for (const res of await Promise.all(attempts)) expect(res.body.error.code).toBe('OWNER_ONLY');
    expect((await member.put('/api/settings/profile').send({ name: 'Sam', businessName: 'Mine' })).status).toBe(400);
    expect((await member.put('/api/settings/profile').send({ name: 'Samira' })).body.data.name).toBe('Samira');
    expect((await owner.get('/api/auth/me')).body.data.name).toBe('Asha Test');

    const change = await member
      .put('/api/settings/password')
      .send({ currentPassword: 'sams-password', newPassword: 'sams-new-password' });
    expect(change.status).toBe(200);
    expect((await owner.get('/api/auth/me')).status).toBe(200);
    expect((await post('/login', { email: 'asha@example.com', password: 'correct-horse' })).status).toBe(200);
  });

  it('removes a member at once, and only from one’s own team', async () => {
    const { owner, member } = await team();
    const [{ id }] = (await owner.get('/api/settings/team')).body.data.members;
    const stranger = await signedIn({ email: 'stranger@example.com' });
    expect((await stranger.delete(`/api/settings/team/members/${id}`)).status).toBe(404);
    const { _id: ownId } = await User.findOne({ email: 'asha@example.com' });
    expect((await owner.delete(`/api/settings/team/members/${ownId}`)).status).toBe(404);
    expect((await owner.delete(`/api/settings/team/members/${id}`)).body.data.members).toEqual([]);
    expect((await member.get('/api/leads')).status).toBe(401);
  });

  it('asks for the password before inviting anyone, and limits guesses', async () => {
    const owner = await signedIn();
    await signedIn({ email: 'taken@example.com' });
    const invite = (body, agent = owner) => agent.post('/api/settings/team/invitations').send(body);
    // The same answer for a taken address, so it does not reveal who has an account.
    for (const email of ['new@example.com', 'taken@example.com']) {
      for (const extra of [{}, { currentPassword: 'wrong-one' }]) {
        const res = await invite({ email, ...extra });
        expect([res.status, Object.keys(res.body.error.fields)]).toEqual([400, ['currentPassword']]);
      }
    }
    expect((await owner.get('/api/settings/team')).body.data.invites).toEqual([]);

    const limited = request.agent(createApp({ ...testConfig, authRateLimit: 1 }));
    await limited.post('/api/auth/login').send({ email: 'asha@example.com', password: 'correct-horse' });
    await RateLimit.deleteMany({});
    const guess = { email: 'new@example.com', currentPassword: 'wrong-one' };
    expect((await invite(guess, limited)).status).toBe(400);
    expect((await invite(guess, limited)).status).toBe(429);
  });

  it('lets a Google-only owner invite only just after signing in', async () => {
    const owner = await signedIn();
    await User.updateOne({}, { $unset: { passwordHash: 1 }, $set: { googleSub: 'g-1' } });
    const invite = () => owner.post('/api/settings/team/invitations').send({ email: 'new@example.com' });
    await Session.updateMany({}, { $set: { createdAt: new Date(Date.now() - 11 * 60_000) } });
    expect((await invite()).body.error.code).toBe('RECENT_SIGN_IN_REQUIRED');
    await Session.updateMany({}, { $set: { createdAt: new Date() } });
    expect((await invite()).status).toBe(201);
  });

  describe('when the owner resets a forgotten password', () => {
    const signIn = (email, password) => post('/login', { email, password });
    async function reset(email, password) {
      const count = mail.length;
      await post('/forgot', { email });
      await vi.waitFor(() => expect(mail.length).toBeGreaterThan(count));
      const message = mail.findLast(({ to, subject }) => to === email && subject.startsWith('Reset'));
      expect((await post('/reset', { token: tokenIn(message), password })).status).toBe(204);
    }
    const settled = () => nextMail(2); // both confirmation emails, so later ones can be counted

    it('locks out members and pending invitations until the owner allows them', async () => {
      const { owner, member } = await team();
      await settled();
      const pending = await owner
        .post('/api/settings/team/invitations')
        .send({ email: 'later@example.com', currentPassword: 'correct-horse' });
      expect(pending.status).toBe(201);

      await reset('asha@example.com', 'battery-staple');
      expect((await member.get('/api/leads')).status).toBe(401);
      expect((await signIn('sam@example.com', 'sams-password')).body.error.code).toBe('MEMBER_PAUSED');
      expect((await signIn('sam@example.com', 'wrong-password')).status).toBe(401);
      const { token } = pending.body.data;
      expect((await post('/join', { token, name: 'Eve', password: 'eves-password' })).status).toBe(400);

      const again = request.agent(app);
      await again.post('/api/auth/login').send({ email: 'asha@example.com', password: 'battery-staple' });
      const { members, invites } = (await again.get('/api/settings/team')).body.data;
      expect([members[0].paused, invites]).toEqual([true, []]);

      const path = `/api/settings/team/members/${members[0].id}/restore`;
      const stranger = await signedIn({ email: 'stranger@example.com' });
      expect((await stranger.post(path)).status).toBe(404);
      expect((await signIn('sam@example.com', 'sams-password')).status).toBe(403);
      expect((await again.post(path)).body.data.members[0].paused).toBe(false);
      expect((await signIn('sam@example.com', 'sams-password')).status).toBe(200);
    });

    it('refuses a paused member’s session even if one is left over', async () => {
      const { member } = await team();
      await User.updateOne({ email: 'sam@example.com' }, { $set: { pausedAt: new Date() } });
      expect((await member.get('/api/leads')).status).toBe(401);
    });

    it('does not let a paused member back in by resetting their own password', async () => {
      const { owner } = await team();
      await settled();
      await reset('asha@example.com', 'battery-staple');
      await reset('sam@example.com', 'sams-new-password');
      expect((await signIn('sam@example.com', 'sams-new-password')).body.error.code).toBe('MEMBER_PAUSED');
      expect((await owner.get('/api/auth/me')).status).toBe(401);
      expect((await signIn('asha@example.com', 'battery-staple')).status).toBe(200);
    });

    it('leaves members alone after a normal password change', async () => {
      const { owner, member } = await team();
      const change = { currentPassword: 'correct-horse', newPassword: 'battery-staple' };
      expect((await owner.put('/api/settings/password').send(change)).status).toBe(200);
      expect((await member.get('/api/leads')).status).toBe(200);
    });
  });

  it('refuses existing accounts and cancelled invitations', async () => {
    const owner = await signedIn();
    await signedIn({ email: 'taken@example.com' });
    const invite = (email, currentPassword = 'correct-horse') =>
      owner.post('/api/settings/team/invitations').send({ email, currentPassword });
    expect((await invite('taken@example.com')).status).toBe(409);
    const { token, team: current } = (await invite('new@example.com')).body.data;
    expect((await post('/invitation', { token })).body.data).toEqual({ email: 'new@example.com', businessName: 'Asha Repairs' });
    await owner.delete(`/api/settings/team/invitations/${current.invites[0].id}`);
    expect((await post('/invitation', { token })).status).toBe(400);
  });
});

it('needs the account password hash to stay private', async () => {
  const agent = await signedIn(account());
  expect(JSON.stringify((await agent.get('/api/auth/me')).body)).not.toMatch(/hash|\$2/i);
});

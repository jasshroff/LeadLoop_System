import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { GmailConnection } from '../src/models/GmailConnection.js';
import { GoogleConnection } from '../src/models/GoogleConnection.js';
import { Lead } from '../src/models/Lead.js';
import { User } from '../src/models/User.js';
import { runJobs } from '../src/services/jobs.js';
import { BUSINESS_SCOPE, GMAIL_SCOPE, GOOGLE_ENDPOINTS } from '../src/services/googleApi.js';
import { account, app as plainApp, leadInput, signedIn, testConfig, useDatabase } from './helpers.js';

useDatabase();

const APP_URL = 'http://localhost:5173';
const app = createApp({
  ...testConfig,
  google: {
    clientId: 'client', clientSecret: 'secret', appUrl: APP_URL,
    redirectUri: `${APP_URL}/api/google/callback`, endpoints: GOOGLE_ENDPOINTS,
  },
});

let google; // what the fake Google answers
let sent; // raw emails it accepted
beforeEach(() => {
  google = { email: 'asha@shop.in', scope: `openid ${GMAIL_SCOPE}`, sendStatus: 200, refreshStatus: 200, revoked: 0 };
  sent = [];
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (input, options) => {
    const { host, pathname } = new URL(input);
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
    if (pathname === '/token') {
      return options.body.get('grant_type') === 'refresh_token' && google.refreshStatus !== 200
        ? json({ error: 'invalid_grant' }, 400)
        : json({ access_token: 'access', refresh_token: 'refresh', scope: google.scope });
    }
    if (pathname === '/v1/userinfo') return json({ sub: google.email, email: google.email, email_verified: true });
    if (pathname === '/revoke') {
      google.revoked += 1;
      return json({});
    }
    if (host === 'gmail.googleapis.com' && pathname === '/gmail/v1/users/me/messages/send') {
      if (google.sendStatus !== 200) return json({ error: { status: 'ERROR' } }, google.sendStatus);
      expect(options.headers.Authorization).toBe('Bearer access');
      sent.push(Buffer.from(JSON.parse(options.body).raw, 'base64url').toString());
      return json({ id: '1' });
    }
    throw new Error(`Unexpected request to ${host}${pathname}`);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function viaGoogle(agent, mode) {
  const start =
    mode === 'connect'
      ? await agent.post('/api/google/connect').send({ currentPassword: 'correct-horse' })
      : await agent.get(`/api/google/start?mode=${mode}`);
  const url = new URL(start.headers.location ?? start.body.data.url);
  const back = await agent.get('/api/google/callback').query({ state: url.searchParams.get('state'), code: 'code' });
  return { url, location: back.headers.location };
}
async function unconnected(overrides) {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send(account({ email: 'asha@shop.in', ...overrides }));
  return agent;
}
async function owner() {
  const agent = await unconnected();
  await viaGoogle(agent, 'gmail');
  return agent;
}
const add = async (agent, overrides) =>
  (await agent.post('/api/leads').send(leadInput({ email: 'ravi@customer.in', ...overrides }))).body.data;

describe('connecting Gmail', () => {
  it('asks only to send, for the registered address', async () => {
    const agent = await unconnected();
    const { url, location } = await viaGoogle(agent, 'gmail');
    expect(url.searchParams.get('scope')).toBe(`openid email profile ${GMAIL_SCOPE}`);
    expect(url.searchParams.get('login_hint')).toBe('asha@shop.in');
    expect(location).toBe(`${APP_URL}/emails`);
    expect((await agent.get('/api/settings/email')).body.data).toMatchObject({
      isAvailable: true, connection: { email: 'asha@shop.in', problem: null },
    });
    const stored = await GmailConnection.findOne().select('+refreshToken').lean();
    expect(stored.refreshToken).not.toContain('refresh');
  });

  it('refuses a different address, a missing permission, and signed-out visitors', async () => {
    const agent = await unconnected();
    google.email = 'someone-else@shop.in';
    expect((await viaGoogle(agent, 'gmail')).location).toBe(`${APP_URL}/emails?google=wrong_account`);
    google.email = 'asha@shop.in';
    google.scope = 'openid';
    expect((await viaGoogle(agent, 'gmail')).location).toBe(`${APP_URL}/emails?google=no_gmail_permission`);
    expect(await GmailConnection.countDocuments()).toBe(0);
    const start = await request(app).get('/api/google/start?mode=gmail');
    expect(start.headers.location).toBe(`${APP_URL}/sign-in`);
  });

  it('keeps shared Google access until both Gmail and reviews are disconnected', async () => {
    const agent = await owner();
    google.scope = `openid ${BUSINESS_SCOPE}`;
    await viaGoogle(agent, 'connect');
    expect((await agent.delete('/api/settings/email/connection')).body.data.connection).toBeNull();
    expect([google.revoked, await GoogleConnection.countDocuments()]).toEqual([0, 1]);
    await agent.delete('/api/google/connection');
    expect(google.revoked).toBe(1);
  });
});

describe('thank-you emails', () => {
  it('come from the owner’s registered address, in the business’s name', async () => {
    const agent = await owner();
    const lead = await add(agent, { contactName: 'Ravi', source: 'walk-in' });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^From: Asha Repairs <asha@shop\.in>/m);
    expect(sent[0]).toMatch(/^To: Ravi <ravi@customer\.in>/m);
    expect(sent[0]).toMatch(/^Subject: Thank you for visiting Asha Repairs/m);
    expect(sent[0]).toContain('Hi Ravi,');
    expect(lead.thankYou.status).toBe('sent');
    expect(lead.activities[0]).toMatchObject({ type: 'message', summary: 'Thank-you email sent to ravi@customer.in.' });

    await add(agent, { source: 'phone' });
    expect(sent[1]).toMatch(/^Subject: Thank you for contacting Asha Repairs/m);
  });

  it('sends nothing without an address, when unticked, when turned off, or to sample addresses', async () => {
    const agent = await owner();
    await add(agent, { email: '' });
    await add(agent, { sendThankYou: false });
    await add(agent, { email: 'priya@example.com' });
    const { subject, message } = (await agent.get('/api/settings/email')).body.data;
    await agent.put('/api/settings/email').send({ enabled: false, subject, message });
    expect((await add(agent)).thankYou.status).toBeNull();
    expect(sent).toHaveLength(0);
  });

  it('thanks a Google reviewer once, when their address is first added', async () => {
    const agent = await owner();
    const { _id: ownerId } = await User.findOne({ email: 'asha@shop.in' });
    const reviewer = async (googleReviewId) =>
      (await Lead.create({ ownerId, googleReviewId, contactName: 'Meera', serviceRequested: 'Google review', source: 'google-review' })).id;
    const edit = async (id, body) => (await agent.patch(`/api/leads/${id}`).send(body)).body.data;

    const first = await reviewer('r1');
    await edit(first, { notes: 'Regular customer' });
    expect(sent).toHaveLength(0);
    expect((await edit(first, { email: 'meera@customer.in' })).thankYou.status).toBe('sent');
    expect(sent[0]).toMatch(/^Subject: Thank you for your review of Asha Repairs/m);
    expect(sent[0]).not.toContain('received your request');
    await edit(first, { email: 'new@customer.in' });
    await edit(first, { email: '' });
    await edit(first, { email: 'meera@customer.in' });
    expect(sent).toHaveLength(1);

    const skipped = await edit(await reviewer('r2'), { email: 'a@customer.in', sendThankYou: false });
    expect(skipped.thankYou.status).toBeNull();
    const { id: ordinary } = await add(agent, { email: '', phone: '98765 43210' });
    await edit(ordinary, { email: 'b@customer.in' });
    expect(sent).toHaveLength(1);

    await agent.put('/api/settings/email').send({ enabled: true, subject: 'Thanks for {reason} us', message: 'Hi {leadName}' });
    await edit(await reviewer('r3'), { email: 'c@customer.in' });
    expect(sent[1]).toMatch(/^Subject: Thanks for reviewing us/m);
  });

  it('sends once per lead, even when asked twice at the same time', async () => {
    const agent = await owner();
    const { id } = await add(agent, { sendThankYou: false });
    const send = () => agent.post(`/api/leads/${id}/thank-you`);
    const results = await Promise.all([send(), send()]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect((await send()).body.error.code).toBe('ALREADY_SENT');
    expect(sent).toHaveLength(1);
  });

  it('keeps the lead when Gmail fails, says why, and recovers', async () => {
    const agent = await owner();
    google.sendStatus = 403;
    const lead = await add(agent);
    expect(lead.thankYou.status).toBe('failed');
    const retry = () => agent.post(`/api/leads/${lead.id}/thank-you`);
    expect((await retry()).body.error.message).toMatch(/Gmail API/);

    google.refreshStatus = 400;
    expect((await retry()).body.error.message).toMatch(/Connect Gmail again/);
    expect((await agent.get('/api/settings/email')).body.data.connection.problem).toBe('reconnect');

    google.refreshStatus = 200;
    google.sendStatus = 200;
    await viaGoogle(agent, 'gmail');
    expect((await retry()).body.data.thankYou.status).toBe('sent');
  });

  it('uses custom wording, and treats lead details as plain text', async () => {
    const agent = await owner();
    const put = (body) => agent.put('/api/settings/email').send({ enabled: true, subject: 'Hello', message: 'Hi', ...body });
    expect((await put({ message: 'Hi {name}' })).body.error.fields.message).toMatch(/\{name\} is not available/);
    expect((await put({ subject: 'a\nBcc: x@y.in' })).status).toBe(400);
    expect((await put({ subject: 'Namaste {leadName}', message: 'About {service}' })).status).toBe(200);

    await add(agent, { contactName: 'Eve\r\nBcc: victim@other.in', serviceRequested: '{businessName} $& repair' });
    expect(sent[0]).not.toMatch(/^(Bcc|Cc):/im);
    expect(sent[0].match(/^To: .*$/m)[0]).toContain('<ravi@customer.in>');
    expect(sent[0]).toContain('About {businessName} $& repair');
  });

  it('stops at the daily limit, which deleting leads does not reset', async () => {
    const agent = await owner();
    const today = new Date().toISOString().slice(0, 10);
    await User.updateMany({}, { $set: { emailDay: today, emailsToday: 49 } });
    const last = await add(agent);
    expect(last.thankYou.status).toBe('sent');
    await agent.delete(`/api/leads/${last.id}`);
    const blocked = await add(agent);
    expect(blocked.thankYou.status).toBe('failed');
    expect((await agent.post(`/api/leads/${blocked.id}/thank-you`)).status).toBe(429);
    await User.updateMany({}, { $set: { emailDay: '2020-01-01' } });
    expect((await agent.post(`/api/leads/${blocked.id}/thank-you`)).status).toBe(200);
  });

  it('sends an email the owner wrote, and logs it', async () => {
    const agent = await owner();
    const { id } = await add(agent, { sendThankYou: false });
    const send = (body) => agent.post(`/api/leads/${id}/emails`).send(body);
    const res = await send({ subject: 'Your quote', message: 'Hello,\nIt is {ready}.' });
    expect(res.status).toBe(201);
    expect(sent[0]).toMatch(/^From: Asha Repairs <asha@shop\.in>/m);
    expect(sent[0]).toContain('It is {ready}.');
    expect(res.body.data.activities[0].summary).toBe('Email sent to ravi@customer.in: “Your quote”');
    expect(Object.keys((await send({ subject: ' ', message: '' })).body.error.fields)).toEqual(['subject', 'message']);
    const other = await unconnected({ email: 'other@shop.in' });
    expect((await other.post(`/api/leads/${id}/emails`).send({ subject: 'a', message: 'b' })).status).toBe(404);
  });

  it('cannot be used on another account’s lead', async () => {
    const { id } = await add(await owner(), { sendThankYou: false });
    const other = await unconnected({ email: 'other@shop.in' });
    expect((await other.post(`/api/leads/${id}/thank-you`)).status).toBe(404);
    expect(sent).toHaveLength(0);
  });

  it('saves leads normally while Gmail is not connected', async () => {
    for (const agent of [await unconnected(), await signedIn({ email: 'plain@shop.in' })]) {
      const lead = await add(agent);
      expect(lead.thankYou.status).toBeNull();
      expect((await agent.post(`/api/leads/${lead.id}/thank-you`)).body.error.code).toBe('GMAIL_NOT_CONNECTED');
    }
    expect((await request(plainApp).get('/api/settings/email')).status).toBe(401);
  });
});

describe('daily reminder', () => {
  afterEach(() => vi.useRealTimers());
  const run = () => runJobs(app.locals.googleDeps, APP_URL);

  it('lists due follow-ups once a day, from 8 am in the account’s timezone', async () => {
    vi.useFakeTimers({ now: new Date('2026-03-10T07:30:00Z'), toFake: ['Date'] });
    const agent = await owner(); // timezone UTC
    const lead = { email: '', contactName: 'Ravi' };
    await add(agent, { ...lead, nextFollowUpOn: '2026-03-08' });
    await add(agent, { ...lead, contactName: 'Later', nextFollowUpOn: '2026-03-20' });
    await run();
    expect(sent).toHaveLength(0);

    vi.setSystemTime(new Date('2026-03-10T08:05:00Z'));
    await Promise.all([run(), run()]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^To: Asha Test <asha@shop\.in>/m);
    expect(sent[0]).toMatch(/^Subject: 1 follow-up due today/m);
    expect(sent[0]).toContain('Ravi: Tap repair (overdue since 2026-03-08)');
    expect(sent[0]).not.toContain('Later');

    vi.setSystemTime(new Date('2026-03-11T08:05:00Z'));
    await run();
    expect(sent).toHaveLength(2);
    const { enabled, subject, message } = (await agent.get('/api/settings/email')).body.data;
    await agent.put('/api/settings/email').send({ enabled, subject, message, reminders: false });
    vi.setSystemTime(new Date('2026-03-12T08:05:00Z'));
    await run();
    expect(sent).toHaveLength(2);
  });
});

describe('public enquiry form', () => {
  async function form() {
    const agent = await owner();
    const { slug } = (await agent.put('/api/settings/enquiry').send({ enabled: true })).body.data;
    const submit = (body, path = slug) =>
      request(app)
        .post(`/api/enquiries/${path}`)
        .send({ contactName: 'Ravi', email: 'ravi@customer.in', serviceRequested: 'Tap repair', ...body });
    const leads = async () => (await agent.get('/api/leads')).body;
    return { agent, slug, submit, leads };
  }

  it('turns an enquiry into a lead due today, and thanks the customer', async () => {
    const { agent, slug, submit, leads } = await form();
    expect(slug).toMatch(/^asha-repairs-[0-9a-f]{10}$/);
    expect((await request(app).get(`/api/enquiries/${slug}`)).body.data).toEqual({ businessName: 'Asha Repairs' });

    const res = await submit({ message: 'Evenings suit me. See http://photos.in/1' });
    expect([res.status, res.body]).toEqual([201, { data: { received: true } }]);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatch(/^To: Ravi <ravi@customer\.in>/m);
    expect(sent[0]).toMatch(/^Subject: Thank you for contacting Asha Repairs/m);
    expect(sent[0]).not.toContain('photos.in');

    const { data } = await leads();
    expect(data[0]).toMatchObject({ source: 'enquiry-form', stage: 'new', followUpStatus: 'today' });
    expect((await agent.get(`/api/leads/${data[0].id}`)).body.data.notes).toContain('Evenings suit me.');
  });

  it('adds a repeated enquiry to the same lead, without a second email', async () => {
    const { agent, submit, leads } = await form();
    await submit();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const again = await submit({ serviceRequested: 'Also a shower' });
    expect(again.body).toEqual({ data: { received: true } });
    const { data, meta } = await leads();
    expect(meta.count).toBe(1);
    const { activities } = (await agent.get(`/api/leads/${data[0].id}`)).body.data;
    expect(activities[0].summary).toContain('Also a shower');
    expect(sent).toHaveLength(1);
  });

  it.each([
    ['contactName', { contactName: 'Win at www.spam.in' }],
    ['contactName', { contactName: 'spam.com' }],
    ['contactName', { contactName: 'evil.com?x' }],
    ['contactName', { contactName: 'Visit evil.com.' }],
    ['serviceRequested', { serviceRequested: 'Go to evil.in:8080' }],
    ['serviceRequested', { serviceRequested: 'Cheap deals at evil.co#top' }],
    ['serviceRequested', { serviceRequested: 'Visit https://spam.in/x now' }],
    ['ownerId', { ownerId: '507f1f77bcf86cd799439011' }],
    ['stage', { stage: 'won' }],
  ])('rejects a bad %s', async (field, body) => {
    const { submit, leads } = await form();
    const res = await submit(body);
    expect(Object.keys(res.body.error.fields)).toEqual([field]);
    expect((await leads()).meta.count).toBe(0);
  });

  it('accepts ordinary names and requests, and needs a way to reply', async () => {
    const { submit } = await form();
    expect((await submit({ contactName: 'Dr. A.P. Rao', serviceRequested: 'Repair 2.5 ton A.C. unit, approx. 3 hrs.' })).status).toBe(201);
    expect((await submit({ contactName: 'Mrs. K.S. Iyer', serviceRequested: 'Fix 1.5 kW geyser, St. Mark’s Road' })).status).toBe(201);
    const res = await submit({ email: '', phone: '' });
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['email', 'phone']);
  });

  it('quietly ignores bots, and stops at the daily limits', async () => {
    const { submit, leads, agent } = await form();
    expect((await submit({ website: 'http://spam.in' })).status).toBe(201);
    expect((await leads()).meta.count).toBe(0);

    const { _id: ownerId } = await User.findOne();
    const past = (count, extra) =>
      Lead.create(
        Array.from({ length: count }, (_, i) => ({
          ownerId, contactName: 'x', email: `x${i}@customer.in`, serviceRequested: 'x', source: 'enquiry-form', viaForm: true, ...extra,
        })),
      );
    await past(25, { thankYou: { status: 'sent', at: new Date() } });
    expect((await submit()).status).toBe(201);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(sent).toHaveLength(0);
    await past(74);
    expect((await submit({ email: 'late@customer.in' })).status).toBe(429);
    // The owner's own emails still work.
    await add(agent, { email: 'own@customer.in' });
    expect(sent).toHaveLength(1);
  });

  it('limits how often one visitor can submit', async () => {
    const { slug } = await form();
    const strict = createApp({ ...testConfig, authRateLimit: 1 });
    const post = () =>
      request(strict).post(`/api/enquiries/${slug}`).send({ contactName: 'A', phone: '98765 43210', serviceRequested: 'b' });
    expect((await post()).status).toBe(201);
    expect((await post()).status).toBe(429);
  });

  it('can be switched off or given a new link, by the owner only', async () => {
    const { agent, slug, submit } = await form();
    const next = (await agent.post('/api/settings/enquiry/link')).body.data.slug;
    expect(next).not.toBe(slug);
    expect((await submit()).status).toBe(404);
    expect((await submit({}, next)).status).toBe(201);
    await agent.put('/api/settings/enquiry').send({ enabled: false });
    expect((await request(app).get(`/api/enquiries/${next}`)).status).toBe(404);
    expect((await request(app).put('/api/settings/enquiry').send({ enabled: true })).status).toBe(401);
  });
});

import mongoose from 'mongoose';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addLead, app, leadInput, signedIn, useDatabase } from './helpers.js';

useDatabase();
afterEach(() => vi.useRealTimers());

const names = (res) => res.body.data.map((lead) => lead.contactName);

describe('lead capture', () => {
  it('accepts a phone-only and an email-only lead, saved as new', async () => {
    const agent = await signedIn();
    const phoneOnly = await addLead(agent);
    const emailOnly = await addLead(agent, { phone: '', email: 'Priya@Example.com' });
    expect(phoneOnly).toMatchObject({ stage: 'new', estimatedValue: null, activities: [] });
    expect(emailOnly.email).toBe('priya@example.com');
  });

  it.each([
    ['contactName', { contactName: ' ' }],
    ['serviceRequested', { serviceRequested: undefined }],
    ['phone', { phone: 'call me' }],
    ['email', { email: 'nope' }],
    ['source', { source: 'carrier-pigeon' }],
    ['estimatedValue', { estimatedValue: -1 }],
    ['estimatedValue', { estimatedValue: '100' }],
    ['estimatedValue', { estimatedValue: 1.005 }],
    ['nextFollowUpOn', { nextFollowUpOn: '2026-02-30' }],
    ['nextFollowUpOn', { nextFollowUpOn: '01/02/2026' }],
    ['notes', { notes: 'x'.repeat(2001) }],
    ['stage', { stage: 'won' }],
    ['ownerId', { ownerId: '507f1f77bcf86cd799439011' }],
    ['createdAt', { createdAt: '2020-01-01' }],
  ])('rejects a bad or forbidden %s', async (field, override) => {
    const agent = await signedIn();
    const res = await agent.post('/api/leads').send(leadInput(override));
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields)).toEqual([field]);
    expect((await agent.get('/api/leads')).body.meta.count).toBe(0);
  });

  it('reports every problem at once, including the missing contact method', async () => {
    const agent = await signedIn();
    const res = await agent.post('/api/leads').send({});
    expect(Object.keys(res.body.error.fields).sort()).toEqual([
      'contactName', 'email', 'phone', 'serviceRequested', 'source',
    ]);
  });

  it('edits a lead but never leaves it without a contact method', async () => {
    const agent = await signedIn();
    const { id } = await addLead(agent);
    const patch = (body) => agent.patch(`/api/leads/${id}`).send(body);

    expect((await patch({ phone: '' })).body.error.fields.phone).toBeTruthy();
    expect((await patch({})).status).toBe(400);
    expect((await patch({ phone: '', email: 'p@example.com' })).body.data).toMatchObject({
      phone: '', email: 'p@example.com', contactName: 'Priya Example',
    });

    await patch({ phone: '555-0199' });
    const racing = await Promise.all([patch({ phone: '' }), patch({ email: '' })]);
    expect(racing.map((res) => res.status).sort()).toEqual([200, 400]);
  });

  it('deletes a lead', async () => {
    const agent = await signedIn();
    const { id } = await addLead(agent);
    expect((await agent.delete(`/api/leads/${id}`)).status).toBe(204);
    expect((await agent.get(`/api/leads/${id}`)).status).toBe(404);
  });
});

describe('ownership', () => {
  it('hides another account’s leads behind the same 404 as a missing ID', async () => {
    const owner = await signedIn();
    const intruder = await signedIn({ email: 'other@example.com' });
    const lead = await addLead(owner, { estimatedValue: 500, nextFollowUpOn: '2020-01-01' });

    const attempts = (id) => [
      intruder.get(`/api/leads/${id}`),
      intruder.patch(`/api/leads/${id}`).send({ contactName: 'Hijacked' }),
      intruder.patch(`/api/leads/${id}`).send({ phone: '' }),
      intruder.patch(`/api/leads/${id}/stage`).send({ stage: 'lost' }),
      intruder.post(`/api/leads/${id}/activities`).send({ type: 'note', summary: 'Hi' }),
      intruder.delete(`/api/leads/${id}`),
    ];
    const missing = await intruder.get(`/api/leads/${new mongoose.Types.ObjectId()}`);
    for (const id of [lead.id, 'not-an-id']) {
      for (const res of await Promise.all(attempts(id))) {
        expect(res.status).toBe(404);
        expect(res.body).toEqual(missing.body);
      }
    }

    expect((await intruder.get('/api/leads')).body).toEqual({ data: [], meta: { count: 0, page: 1, pages: 1 } });
    expect((await intruder.get('/api/dashboard/summary')).body.data).toMatchObject({
      openCount: 0, openValue: 0, dueCount: 0, dueLeads: [],
    });
    expect((await owner.get(`/api/leads/${lead.id}`)).body.data).toEqual(lead);
  });

  it('requires a session', async () => {
    expect((await request(app).post('/api/leads').send(leadInput())).status).toBe(401);
  });
});

describe('activities', () => {
  it('appends to the timeline, newest first, and can reschedule in the same request', async () => {
    const agent = await signedIn();
    const { id } = await addLead(agent, { nextFollowUpOn: '2030-01-01' });
    const log = (body) => agent.post(`/api/leads/${id}/activities`).send(body);

    await log({ type: 'call', summary: 'First' });
    const res = await log({ type: 'message', summary: ' Second ', nextFollowUpOn: '2030-02-01' });
    expect(res.status).toBe(201);
    expect(res.body.data.activities.map((a) => a.summary)).toEqual(['Second', 'First']);
    expect(res.body.data.nextFollowUpOn).toBe('2030-02-01');
    expect((await agent.get(`/api/leads/${id}`)).body.data).toEqual(res.body.data);
    expect((await log({ type: 'note', summary: 'Done', nextFollowUpOn: null })).body.data.nextFollowUpOn).toBeNull();
  });

  it.each([
    ['type', { type: 'fax', summary: 'x' }],
    ['summary', { type: 'call', summary: 'x'.repeat(501) }],
    ['occurredAt', { type: 'call', summary: 'x', occurredAt: '2020-01-01' }],
  ])('rejects a bad %s', async (field, body) => {
    const agent = await signedIn();
    const { id } = await addLead(agent);
    const res = await agent.post(`/api/leads/${id}/activities`).send(body);
    expect(Object.keys(res.body.error.fields)).toEqual([field]);
  });
});

describe('stages and dashboard', () => {
  it('moves value out of the open pipeline when leads close', async () => {
    const agent = await signedIn();
    const won = await addLead(agent, { estimatedValue: 100.1, nextFollowUpOn: '2020-01-01' });
    const lost = await addLead(agent, { estimatedValue: 50 });
    await addLead(agent, { estimatedValue: 200.2 });
    await addLead(agent);
    const summary = async () => (await agent.get('/api/dashboard/summary')).body.data;
    const move = (id, stage) => agent.patch(`/api/leads/${id}/stage`).send({ stage });

    expect(await summary()).toMatchObject({ openCount: 4, openValue: 350.3, dueCount: 1, wonCount: 0 });
    await move(won.id, 'won');
    await move(lost.id, 'lost');
    expect(await summary()).toMatchObject({
      openCount: 2, openValue: 200.2, dueCount: 0, wonCount: 1, wonValue: 100.1, lostCount: 1, dueLeads: [],
    });
    expect((await agent.get('/api/leads?stage=won')).body.data[0].id).toBe(won.id);
    expect((await agent.get('/api/leads?stage=closed')).body.meta.count).toBe(2);

    expect((await move(won.id, 'maybe')).status).toBe(400);
    await move(won.id, 'contacted');
    expect(await summary()).toMatchObject({ openCount: 3, dueCount: 1, wonCount: 0 });
  });
});

describe('listing', () => {
  it('combines filters and treats search text literally', async () => {
    const agent = await signedIn();
    await addLead(agent, { contactName: 'Ana (VIP)', source: 'referral' });
    await addLead(agent, { contactName: 'Ben', source: 'referral', phone: '+1 (555) 010-7788' });
    await addLead(agent, { contactName: 'Cara', source: 'website', serviceRequested: 'Roof repair' });
    const search = (query) => agent.get('/api/leads').query(query);

    expect(names(await search({ source: 'referral', search: 'ana (v' }))).toEqual(['Ana (VIP)']);
    expect(names(await search({ search: '.*' }))).toEqual([]);
    expect(names(await search({ search: '5550107788' }))).toEqual(['Ben']);
    expect(names(await search({ search: 'ROOF', stage: 'new' }))).toEqual(['Cara']);
    expect(names(await search({ search: 'roof', stage: 'won' }))).toEqual([]);
    expect(names(await search({ sort: 'name' }))).toEqual(['Ana (VIP)', 'Ben', 'Cara']);
    expect((await search({ stage: 'bogus' })).status).toBe(400);
    expect((await search({ 'search[$ne]': 'x' })).status).toBe(400);
  });

  it('splits long lists into pages without repeating or losing leads', async () => {
    const agent = await signedIn();
    for (let i = 0; i < 27; i += 1) await addLead(agent, { contactName: 'Same name' });
    const page = async (number) => (await agent.get(`/api/leads?sort=name&page=${number}`)).body;
    const [first, second, beyond] = [await page(1), await page(2), await page(3)];
    expect(first.meta).toEqual({ count: 27, page: 1, pages: 2 });
    expect([first.data.length, second.data.length, beyond.data.length]).toEqual([25, 2, 0]);
    expect(new Set([...first.data, ...second.data].map((lead) => lead.id)).size).toBe(27);
    expect((await agent.get('/api/leads?page=0')).status).toBe(400);
  });

  it('sorts by follow-up date with undated leads last', async () => {
    const agent = await signedIn();
    await addLead(agent, { contactName: 'None' });
    await addLead(agent, { contactName: 'Later', nextFollowUpOn: '2031-01-01' });
    await addLead(agent, { contactName: 'Sooner', nextFollowUpOn: '2030-01-01' });
    expect(names(await agent.get('/api/leads?sort=followUp'))).toEqual(['Sooner', 'Later', 'None']);
    expect(names(await agent.get('/api/leads?followUp=none'))).toEqual(['None']);
  });
});

describe('follow-up dates use the account timezone', () => {
  it('classifies yesterday, today and tomorrow either side of local midnight', async () => {
    // 2026-03-10 23:30 in New York, which is already 2026-03-11 in UTC.
    vi.useFakeTimers({ now: new Date('2026-03-11T03:30:00Z'), toFake: ['Date'] });
    const agent = await signedIn({ timeZone: 'America/New_York' });
    for (const day of ['09', '10', '11']) {
      await addLead(agent, { contactName: day, nextFollowUpOn: `2026-03-${day}` });
    }
    const buckets = async () => {
      const result = {};
      for (const filter of ['overdue', 'today', 'upcoming', 'due']) {
        result[filter] = names(await agent.get(`/api/leads?sort=followUp&followUp=${filter}`));
      }
      const { body } = await agent.get('/api/leads?sort=followUp');
      result.labels = body.data.map((lead) => lead.followUpStatus);
      const summary = (await agent.get('/api/dashboard/summary')).body.data;
      result.summary = [summary.today, summary.dueCount, summary.overdueCount];
      return result;
    };

    expect(await buckets()).toEqual({
      overdue: ['09'], today: ['10'], upcoming: ['11'], due: ['09', '10'],
      labels: ['overdue', 'today', 'upcoming'],
      summary: ['2026-03-10', 2, 1],
    });

    vi.setSystemTime(new Date('2026-03-11T04:30:00Z')); // 00:30 the next day in New York
    expect(await buckets()).toEqual({
      overdue: ['09', '10'], today: ['11'], upcoming: [], due: ['09', '10', '11'],
      labels: ['overdue', 'overdue', 'today'],
      summary: ['2026-03-11', 3, 2],
    });
  });
});

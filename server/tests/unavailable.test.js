import request from 'supertest';
import { expect, it } from 'vitest';
import { loadConfig } from '../src/config/env.js';
import { app } from './helpers.js';

it('fails safely while the database is unreachable', async () => {
  const health = await request(app).get('/api/health');
  expect([health.status, health.body.data.status]).toEqual([503, 'database-unavailable']);
  const login = await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'x' });
  expect([login.status, login.body.error.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);
});

it('refuses to start with unsafe configuration', () => {
  expect(() => loadConfig({})).toThrow(/MONGODB_URI[\s\S]*JWT_SECRET/);
  const base = { MONGODB_URI: 'mongodb://x', JWT_SECRET: 's'.repeat(32) };
  expect(() => loadConfig({ ...base, CLIENT_ORIGIN: '*' })).toThrow(/wildcard/);
  expect(() => loadConfig({ ...base, COOKIE_SAMESITE: 'none' })).toThrow(/production/);
  expect(loadConfig(base)).toMatchObject({ port: 4000, cookieSameSite: 'lax' });
});

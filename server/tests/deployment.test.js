import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { account, testConfig, useDatabase } from './helpers.js';

useDatabase();

const register = (app, headers = {}) =>
  request(app).post('/api/auth/register').set(headers).send(account());
const cookies = (res) => res.headers['set-cookie'] ?? [];

describe('finding 5c: secure cookies', () => {
  it('marks every cookie Secure on an HTTPS visit, even when NODE_ENV is not production', async () => {
    const behindProxy = createApp({ ...testConfig, trustProxy: 1 });
    const res = await register(behindProxy, { 'X-Forwarded-Proto': 'https' });
    expect(cookies(res)).toHaveLength(2);
    for (const cookie of cookies(res)) expect(cookie).toMatch(/; Secure/);
  });

  it('marks cookies Secure whenever APP_URL uses https', async () => {
    const app = createApp({ ...testConfig, secureCookies: true });
    for (const cookie of cookies(await register(app))) expect(cookie).toMatch(/; Secure/);
  });

  it('ignores a forged header when there is no proxy, and keeps plain local use working', async () => {
    const local = createApp(testConfig);
    for (const cookie of cookies(await register(local, { 'X-Forwarded-Proto': 'https' }))) {
      expect(cookie).not.toMatch(/; Secure/);
    }
  });
});

describe('finding 5d: APP_URL in production', () => {
  const base = { MONGODB_URI: 'mongodb://x', JWT_SECRET: 's'.repeat(32), NODE_ENV: 'production', TRUST_PROXY: '1' };

  it.each(['http://leadloop.example.in', 'http://192.168.1.5:5173'])('refuses %s', (APP_URL) => {
    expect(() => loadConfig({ ...base, APP_URL })).toThrow(/APP_URL must start with https/);
  });

  it.each(['https://leadloop.onrender.com', 'http://localhost:4000', 'http://127.0.0.1:4000', ''])('accepts "%s"', (APP_URL) => {
    expect(loadConfig({ ...base, APP_URL }).appUrl).toBe(APP_URL);
  });

  it('turns on secure cookies for an https APP_URL outside production', () => {
    const dev = { ...base, NODE_ENV: 'development' };
    expect(loadConfig({ ...dev, APP_URL: 'https://leadloop.onrender.com' }).secureCookies).toBe(true);
    expect(loadConfig({ ...dev, APP_URL: 'http://localhost:5173' }).secureCookies).toBe(false);
  });
});

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { expect, it } from 'vitest';
import { loadConfig, loadDemoPassword } from '../src/config/env.js';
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

it('refuses to create the demo account in production or with a known password', () => {
  const example = readFileSync(new URL('../../.env.example', import.meta.url), 'utf8').match(/^DEMO_PASSWORD=(.+)$/m)[1];
  expect(() => loadDemoPassword({ DEMO_PASSWORD: example })).toThrow(/example/);
  expect(() => loadDemoPassword({})).toThrow(/Set DEMO_PASSWORD/);
  expect(() => loadDemoPassword({ DEMO_PASSWORD: 'short' })).toThrow(/8\+ characters/);
  expect(() => loadDemoPassword({ DEMO_PASSWORD: 'my-own-demo', NODE_ENV: 'production' })).toThrow(/production/);
  expect(loadDemoPassword({ DEMO_PASSWORD: 'my-own-demo', NODE_ENV: 'development' })).toBe('my-own-demo');

  // The real script must stop before it reaches a database.
  const script = fileURLToPath(new URL('../src/scripts/seed.js', import.meta.url));
  const env = {
    PATH: process.env.PATH, NODE_ENV: 'production', TRUST_PROXY: '0', DEMO_PASSWORD: 'my-own-demo',
    MONGODB_URI: 'mongodb://127.0.0.1:1/never', JWT_SECRET: 's'.repeat(32),
  };
  const run = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
  expect([run.status, run.stdout]).toEqual([1, '']);
  expect(run.stderr).toMatch(/cannot be created in production/);
});

it('needs the number of proxies to be stated in production', () => {
  const live = { MONGODB_URI: 'mongodb://x', JWT_SECRET: 's'.repeat(32), NODE_ENV: 'production' };
  for (const extra of [{}, { TRUST_PROXY: '' }, { TRUST_PROXY: ' ' }]) {
    expect(() => loadConfig({ ...live, ...extra })).toThrow(/TRUST_PROXY is required/);
  }
  expect(loadConfig({ ...live, TRUST_PROXY: '0' }).trustProxy).toBe(0);
  expect(loadConfig({ ...live, TRUST_PROXY: '1' }).trustProxy).toBe(1);
  // On Render, which runs one load balancer, an unset TRUST_PROXY means 1; an explicit value still wins.
  expect(loadConfig({ ...live, TRUST_PROXY: undefined, RENDER: 'true' }).trustProxy).toBe(1);
  expect(loadConfig({ ...live, TRUST_PROXY: '0', RENDER: 'true' }).trustProxy).toBe(0);
});

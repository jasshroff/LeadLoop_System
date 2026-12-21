import { GOOGLE_ENDPOINTS } from '../services/googleApi.js';

const SAME_SITE_VALUES = ['lax', 'strict', 'none'];

/** Google is optional. Without it, email registration and lead tracking still work. */
function loadGoogle(env, appUrl, problems) {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = env;
  if (!clientId && !clientSecret) return null;
  if (!clientId || !clientSecret) {
    problems.push('Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither.');
  }
  const redirectUri = env.GOOGLE_REDIRECT_URI || `${appUrl}/api/google/callback`;
  return { clientId, clientSecret, appUrl, redirectUri, endpoints: GOOGLE_ENDPOINTS };
}

/** LeadLoop's own mail account. Optional: without it there are no password-reset emails. */
function loadSmtp(env, problems) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass } = env;
  if (!host) return null;
  const port = Number(env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1) problems.push('SMTP_PORT must be a number, such as 587.');
  if (!user || !pass) problems.push('SMTP_USER and SMTP_PASS are required when SMTP_HOST is set.');
  const from = env.EMAIL_FROM || user || '';
  if (!/^[^\s@<>]+@[^\s@<>]+$/.test(from)) {
    problems.push('EMAIL_FROM must be a plain email address, such as hello@yourbusiness.com.');
  }
  // Port 465 is encrypted from the start; other ports must upgrade before the password is sent.
  return { from, transport: { host, port, secure: port === 465, requireTLS: true, auth: { user, pass } } };
}

/** For `npm run seed` only. The demo account's email is public, so its password must not be. */
export function loadDemoPassword(env = process.env) {
  if (env.NODE_ENV === 'production') {
    throw new Error('The demo account cannot be created in production, because its email address is public.');
  }
  const password = env.DEMO_PASSWORD;
  if (!password || password.length < 8) throw new Error('Set DEMO_PASSWORD (8+ characters) before seeding.');
  // The placeholder in .env.example, which anyone can read.
  if (password === 'replace-me-too') throw new Error('Change DEMO_PASSWORD from the example before seeding.');
  return password;
}

/** Reads and validates configuration once, so a bad deployment fails at startup. */
export function loadConfig(env = process.env) {
  const isProduction = env.NODE_ENV === 'production';
  const problems = [];

  if (!env.MONGODB_URI) problems.push('MONGODB_URI is required.');
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    problems.push('JWT_SECRET is required and must be at least 32 characters.');
  }

  const cookieSameSite = (env.COOKIE_SAMESITE || 'lax').toLowerCase();
  if (!SAME_SITE_VALUES.includes(cookieSameSite)) {
    problems.push(`COOKIE_SAMESITE must be one of: ${SAME_SITE_VALUES.join(', ')}.`);
  }
  if (cookieSameSite === 'none' && !isProduction) {
    problems.push('COOKIE_SAMESITE=none needs secure cookies, so NODE_ENV must be production.');
  }

  const clientOrigins = (env.CLIENT_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);
  if (clientOrigins.includes('*')) {
    problems.push('CLIENT_ORIGIN must list exact origins; a wildcard is not allowed.');
  }

  const port = Number(env.PORT || 4000);
  if (!Number.isInteger(port) || port < 0) problems.push('PORT must be a number.');
  // Too low and all visitors share one rate limit; too high and forged addresses avoid it.
  // Neither shows until an attack, so a live server must not fall back to a guess.
  // Render sets RENDER=true and puts exactly one load balancer in front of every web service.
  const proxySetting = env.TRUST_PROXY?.trim() || (env.RENDER === 'true' ? '1' : '');
  if (isProduction && !proxySetting) {
    problems.push('TRUST_PROXY is required in production: the number of proxies in front of the API, or 0 for none.');
  }
  const trustProxy = Number(proxySetting || 0);
  if (!Number.isInteger(trustProxy) || trustProxy < 0) {
    problems.push('TRUST_PROXY must be the number of proxies in front of the API.');
  }

  const appUrl = (env.APP_URL || '').replace(/\/$/, '');
  const google = loadGoogle(env, appUrl, problems);
  const smtp = loadSmtp(env, problems);
  if ((google || smtp) && !/^https?:\/\/[^/]+$/.test(appUrl)) {
    problems.push('APP_URL must be the address people open, such as http://localhost:5173.');
  }
  // Reset, confirmation and invitation links carry secrets, so a live server must send them
  // over HTTPS. Only this computer's own address may use plain HTTP.
  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(appUrl);
  if (isProduction && appUrl && !appUrl.startsWith('https://') && !isLocal) {
    problems.push('APP_URL must start with https:// in production, such as https://leadloop.onrender.com.');
  }

  if (problems.length) {
    throw new Error(`Invalid configuration:\n- ${problems.join('\n- ')}\nSee .env.example.`);
  }

  return {
    isProduction,
    port,
    trustProxy,
    clientOrigins,
    cookieSameSite,
    // Also true for any HTTPS request; see isSecureRequest.
    secureCookies: isProduction || appUrl.startsWith('https://'),
    mongoUri: env.MONGODB_URI,
    jwtSecret: env.JWT_SECRET,
    sessionDays: 7,
    authRateLimit: 20,
    appUrl,
    google,
    smtp,
  };
}

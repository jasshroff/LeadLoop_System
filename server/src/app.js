import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { isDbReady } from './config/db.js';
import { summary } from './controllers/leadController.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { checkOrigin } from './middleware/origin.js';
import { authRoutes } from './routes/authRoutes.js';
import { enquiryRoutes } from './routes/enquiryRoutes.js';
import { googleRoutes } from './routes/googleRoutes.js';
import { leadRoutes } from './routes/leadRoutes.js';
import { settingsRoutes } from './routes/settingsRoutes.js';
import { googleApi } from './services/googleApi.js';
import { createSystemMailer } from './services/mailer.js';
import { databaseUnavailable } from './utils/errors.js';

const CLIENT_BUILD = fileURLToPath(new URL('../../client/dist', import.meta.url));

export function createApp(config) {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  // What services need to act for an owner at Google. `google` is null until it is set up.
  const googleDeps = { google: config.google ? googleApi(config.google) : null, secret: config.jwtSecret };
  app.locals.googleDeps = googleDeps;
  app.locals.accountMail = {
    mailer: config.smtp ? createSystemMailer(config.smtp) : null,
    appUrl: config.appUrl,
  };
  app.use(helmet());

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(cors({ origin: config.clientOrigins, credentials: true }));
  api.use(checkOrigin(config.clientOrigins));
  api.use(express.json({ limit: '20kb' }));
  api.use(cookieParser());

  api.get('/health', (_req, res) => {
    const ready = isDbReady();
    res.status(ready ? 200 : 503).json({ data: { status: ready ? 'ok' : 'database-unavailable' } });
  });
  api.use((_req, _res, next) => next(isDbReady() ? undefined : databaseUnavailable()));

  api.use('/auth', authRoutes(config));
  api.use('/enquiries', enquiryRoutes(config));
  api.get('/dashboard/summary', requireAuth(config), summary);
  api.use('/leads', requireAuth(config), leadRoutes);
  api.use('/settings', requireAuth(config), settingsRoutes(config));
  const { google, reviews } = googleRoutes(config, googleDeps);
  api.use('/google', google);
  api.use('/reviews', reviews);
  api.use(notFoundHandler);
  app.use('/api', api);

  // In production the API can also serve the built client, which keeps cookies same-origin.
  if (config.isProduction && existsSync(CLIENT_BUILD)) {
    app.use(express.static(CLIENT_BUILD));
    app.get('/{*path}', (_req, res) => res.sendFile(join(CLIENT_BUILD, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}

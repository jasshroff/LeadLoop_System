import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDb } from './config/db.js';
import { loadConfig } from './config/env.js';
import { startJobs } from './services/jobs.js';

const RETRY_MS = 5000;

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

let stopping = false;

/** Keeps trying, so the API answers 503 and recovers instead of crashing without a database. */
async function connectWithRetry() {
  while (!stopping) {
    try {
      await connectDb(config.mongoUri);
      console.log('Connected to MongoDB.');
      return;
    } catch (err) {
      console.error(`MongoDB connection failed (${err.name}). Retrying in ${RETRY_MS / 1000}s.`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }
}

const app = createApp(config);
const server = app.listen(config.port, (err) => {
  if (err) {
    console.error(`Could not listen on port ${config.port}: ${err.message}`);
    process.exit(1);
  }
  console.log(`LeadLoop API listening on port ${config.port}.`);
});
connectWithRetry();
const stopJobs = startJobs(app.locals.googleDeps, config.appUrl);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    stopping = true;
    stopJobs();
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
    server.closeIdleConnections();
  });
}

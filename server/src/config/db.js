import mongoose from 'mongoose';
import { AccountToken } from '../models/AccountToken.js';
import { GmailConnection } from '../models/GmailConnection.js';
import { GoogleConnection } from '../models/GoogleConnection.js';
import { Lead } from '../models/Lead.js';
import { RateLimit } from '../models/RateLimit.js';
import { Review } from '../models/Review.js';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';

// Fail fast instead of queueing queries while the database is unreachable.
mongoose.set('bufferCommands', false);
// Indexes are created explicitly below, so startup can wait for the unique email index.
mongoose.set('autoIndex', false);
mongoose.set('autoCreate', false);

export async function connectDb(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  const models = [User, Lead, GoogleConnection, GmailConnection, Review, Session, AccountToken, RateLimit];
  await Promise.all(models.map((model) => model.createIndexes()));
}

export const isDbReady = () => mongoose.connection.readyState === 1;

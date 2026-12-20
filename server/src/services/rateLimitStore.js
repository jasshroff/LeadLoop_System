import { RateLimit } from '../models/RateLimit.js';

/** Keeps counts in MongoDB, so they survive restarts and are shared between servers. */
export class MongoRateLimitStore {
  localKeys = false;

  constructor(prefix) {
    this.prefix = prefix;
  }

  init({ windowMs }) {
    this.windowMs = windowMs;
  }

  async increment(key) {
    const now = new Date();
    const isOpen = { $gt: ['$resetAt', now] };
    const count = () =>
      RateLimit.findOneAndUpdate(
        { _id: `${this.prefix}:${key}` },
        [
          {
            $set: {
              hits: { $cond: [isOpen, { $add: ['$hits', 1] }, 1] },
              resetAt: { $cond: [isOpen, '$resetAt', new Date(now.getTime() + this.windowMs)] },
            },
          },
        ],
        { upsert: true, returnDocument: 'after', updatePipeline: true },
      );
    // Two first requests can both try to insert; the loser simply counts again.
    const record = await count().catch((err) => {
      if (err.code === 11000) return count();
      throw err;
    });
    return { totalHits: record.hits, resetTime: record.resetAt };
  }

  async decrement(key) {
    await RateLimit.updateOne({ _id: `${this.prefix}:${key}`, hits: { $gt: 0 } }, { $inc: { hits: -1 } });
  }

  async resetKey(key) {
    await RateLimit.deleteOne({ _id: `${this.prefix}:${key}` });
  }
}

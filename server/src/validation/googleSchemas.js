import mongoose from 'mongoose';
import { z } from 'zod';
import { requiredText } from './common.js';

export const chooseLocationSchema = z.strictObject({
  name: z
    .string({ error: 'Choose a business location.' })
    .regex(/^accounts\/[\w-]+\/locations\/[\w-]+$/, 'Choose a business location.'),
});

export const reviewSettingsSchema = z.strictObject({
  autoLead: z.boolean({ error: 'Choose on or off.' }),
});

export const replySchema = z.strictObject({
  // Google's limit is 4,096 bytes; some languages use up to four bytes a character.
  comment: requiredText('Write a reply.', 4000).refine(
    (value) => Buffer.byteLength(value) <= 4096,
    'That reply is too long for Google.',
  ),
});

export const olderSchema = z.strictObject({ pageToken: z.string().max(2000).optional() });

export const seenSchema = z.strictObject({
  ids: z
    .array(z.string().refine((id) => mongoose.isObjectIdOrHexString(id), 'Unknown review.'))
    .min(1)
    .max(50),
});

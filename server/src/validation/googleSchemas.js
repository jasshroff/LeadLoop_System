import mongoose from 'mongoose';
import { z } from 'zod';

export const chooseLocationSchema = z.strictObject({
  name: z
    .string({ error: 'Choose a business location.' })
    .regex(/^accounts\/[\w-]+\/locations\/[\w-]+$/, 'Choose a business location.'),
});

export const seenSchema = z.strictObject({
  ids: z
    .array(z.string().refine((id) => mongoose.isObjectIdOrHexString(id), 'Unknown review.'))
    .min(1)
    .max(50),
});

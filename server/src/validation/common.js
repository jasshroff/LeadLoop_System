import { z } from 'zod';

export const requiredText = (message, max) =>
  z.string({ error: message }).trim().min(1, message).max(max, `Use ${max} characters or fewer.`);

export const emailAddress = z
  .string({ error: 'Enter an email address.' })
  .trim()
  .toLowerCase()
  .max(254, 'Use 254 characters or fewer.')
  .pipe(z.email('Enter a valid email address.'));

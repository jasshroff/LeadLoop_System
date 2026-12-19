import { z } from 'zod';
import { CURRENCIES } from '../constants.js';
import { isTimeZone } from '../utils/dates.js';
import { emailAddress, requiredText } from './common.js';

// bcrypt ignores everything past 72 bytes, so longer passwords are rejected, not truncated.
const newPassword = z
  .string({ error: 'Enter a password.' })
  .min(8, 'Use at least 8 characters.')
  .refine((value) => Buffer.byteLength(value) <= 72, 'Use a shorter password (72 bytes at most).');

export const registerSchema = z.strictObject({
  name: requiredText('Enter your name.', 80),
  businessName: requiredText('Enter your business name.', 100),
  email: emailAddress,
  password: newPassword,
  currencyCode: z.enum(CURRENCIES, { error: 'Choose a supported currency.' }),
  timeZone: z
    .string({ error: 'Choose a timezone.' })
    .refine(isTimeZone, 'Choose a valid timezone.'),
});

export const loginSchema = z.strictObject({
  email: emailAddress,
  password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200, 'That password is too long.'),
});

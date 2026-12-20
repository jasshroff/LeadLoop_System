import { z } from 'zod';
import { CURRENCIES } from '../constants.js';
import { isTimeZone } from '../utils/dates.js';
import { emailAddress, requiredText } from './common.js';

// bcrypt ignores everything past 72 bytes, so longer passwords are rejected, not truncated.
export const newPassword = z
  .string({ error: 'Enter a password.' })
  .min(8, 'Use at least 8 characters.')
  .refine((value) => Buffer.byteLength(value) <= 72, 'Use a shorter password (72 bytes at most).');

export const profileFields = {
  name: requiredText('Enter your name.', 80),
  businessName: requiredText('Enter your business name.', 100),
  currencyCode: z.enum(CURRENCIES, { error: 'Choose a supported currency.' }),
  timeZone: z
    .string({ error: 'Choose a timezone.' })
    .refine(isTimeZone, 'Choose a valid timezone.'),
};

export const registerSchema = z.strictObject({
  ...profileFields,
  email: emailAddress,
  password: newPassword,
});

export const loginSchema = z.strictObject({
  email: emailAddress,
  password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200, 'That password is too long.'),
});

export const forgotSchema = z.strictObject({ email: emailAddress });

const token = z.string({ error: 'This link is not complete.' }).min(20, 'This link is not complete.').max(100, 'This link is not complete.');
export const tokenSchema = z.strictObject({ token });
export const resetSchema = z.strictObject({ token, password: newPassword });
export const joinSchema = z.strictObject({ token, name: profileFields.name, password: newPassword });

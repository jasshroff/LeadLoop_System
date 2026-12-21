import { z } from 'zod';
import { newPassword, profileFields } from './authSchemas.js';
import { emailAddress } from './common.js';

// Email is absent: it identifies the account and must keep matching the connected Gmail.
export const profileSchema = z.strictObject({
  ...profileFields,
  exchangeRate: z
    .number({ error: 'Enter a rate, such as 83.5.' })
    .positive('The rate must be more than zero.')
    .max(1_000_000, 'That rate is too large.')
    .optional(),
});

/** Team members can change only their own name; the rest belongs to the business. */
export const memberProfileSchema = z.strictObject({ name: profileFields.name });

// Left out only by owners who registered with Google and have no password yet; see
// confirmIdentity in services/accountService.js.
const currentPassword = z
  .string({ error: 'Enter your current password.' })
  .max(200, 'That password is too long.')
  .optional();

export const passwordSchema = z.strictObject({ currentPassword, newPassword });
export const confirmSchema = z.strictObject({ currentPassword });

export const deleteAccountSchema = z.strictObject({
  // Left out only by owners who registered with Google and have no password.
  currentPassword: z.string({ error: 'Enter your current password.' }).max(200, 'That password is too long.').optional(),
  // Guards against a slip: the API refuses unless the word was typed.
  confirm: z
    .string({ error: 'Type DELETE to confirm.' })
    .refine((value) => value.trim().toUpperCase() === 'DELETE', 'Type DELETE to confirm.'),
});

export const enquirySettingsSchema = z.strictObject({ enabled: z.boolean({ error: 'Choose on or off.' }) });

export const inviteSchema = z.strictObject({ email: emailAddress, currentPassword });

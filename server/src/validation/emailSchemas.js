import { z } from 'zod';
import { EMAIL_PLACEHOLDERS } from '../constants.js';
import { requiredText } from './common.js';

const template = (message, max) =>
  requiredText(message, max).superRefine((value, ctx) => {
    const unknown = value.match(/\{[^{}]*\}/g)?.find((item) => !EMAIL_PLACEHOLDERS.includes(item.slice(1, -1)));
    if (unknown) {
      ctx.addIssue({
        code: 'custom',
        message: `${unknown} is not available. Use ${EMAIL_PLACEHOLDERS.map((name) => `{${name}}`).join(', ')}.`,
      });
    }
  });

export const emailSettingsSchema = z.strictObject({
  enabled: z.boolean({ error: 'Choose on or off.' }),
  subject: template('Enter a subject.', 150).refine((value) => !/[\r\n]/.test(value), 'Keep the subject on one line.'),
  message: template('Enter a message.', 2000),
  reminders: z.boolean({ error: 'Choose on or off.' }).optional(),
});

export const leadEmailSchema = z.strictObject({
  subject: requiredText('Enter a subject.', 150).refine((value) => !/[\r\n]/.test(value), 'Keep the subject on one line.'),
  message: requiredText('Enter a message.', 5000),
});

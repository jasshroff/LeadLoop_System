// Early feedback only: the server applies the same rules and has the final say.

export const CONTACT_REQUIRED = 'Enter a phone number or an email address.';
const MAX_VALUE = 999_999_999.99;

export const emptyLead = {
  contactName: '',
  phone: '',
  email: '',
  serviceRequested: '',
  source: '',
  estimatedValue: '',
  nextFollowUpOn: '',
  notes: '',
};

export const toFormValues = (lead) =>
  Object.fromEntries(Object.keys(emptyLead).map((key) => [key, String(lead[key] ?? '')]));

export function toPayload(values) {
  const text = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, value.trim()]),
  );
  return {
    ...text,
    estimatedValue: text.estimatedValue === '' ? null : Number(text.estimatedValue),
    nextFollowUpOn: text.nextFollowUpOn || null,
  };
}

export function validateLead(values) {
  const errors = {};
  const get = (key) => values[key].trim();

  if (!get('contactName')) errors.contactName = 'Enter a contact name.';
  if (!get('serviceRequested')) errors.serviceRequested = 'Enter the service they need.';
  if (!values.source) errors.source = 'Choose where this lead came from.';

  const phone = get('phone');
  const email = get('email');
  if (!phone && !email) {
    errors.phone = CONTACT_REQUIRED;
    errors.email = CONTACT_REQUIRED;
  }
  if (phone && (!/^\+?[\d\s().-]+$/.test(phone) || phone.replace(/\D/g, '').length < 5)) {
    errors.phone = 'Enter a valid phone number, using digits, spaces, +, -, . or ().';
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }

  const value = get('estimatedValue');
  if (/^-/.test(value)) errors.estimatedValue = 'The amount cannot be negative.';
  else if (value && !/^\d+(\.\d{1,2})?$/.test(value)) {
    errors.estimatedValue = 'Use digits only, such as 1200 or 1200.50.';
  } else if (Number(value) > MAX_VALUE) errors.estimatedValue = 'That amount is too large.';

  return errors;
}

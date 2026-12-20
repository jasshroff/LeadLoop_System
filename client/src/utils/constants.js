// Values must match server/src/constants.js, which is the authority.
export const STAGES = [
  ['new', 'New'],
  ['contacted', 'Contacted'],
  ['quoted', 'Quoted'],
  ['won', 'Won'],
  ['lost', 'Lost'],
];
export const SOURCES = [
  ['phone', 'Phone'],
  ['walk-in', 'Walk-in'],
  ['referral', 'Referral'],
  ['social', 'Social media'],
  ['website', 'Website'],
  ['google-review', 'Google review'],
  ['enquiry-form', 'Enquiry form'],
  ['other', 'Other'],
];
export const ACTIVITY_TYPES = [
  ['call', 'Call'],
  ['message', 'Message'],
  ['meeting', 'Meeting'],
  ['note', 'Note'],
];
export const CURRENCIES = [
  ['INR', 'Indian rupee (INR)'],
  ['USD', 'US dollar (USD)'],
  ['EUR', 'Euro (EUR)'],
  ['GBP', 'British pound (GBP)'],
  ['CAD', 'Canadian dollar (CAD)'],
  ['AUD', 'Australian dollar (AUD)'],
  ['NZD', 'New Zealand dollar (NZD)'],
  ['SGD', 'Singapore dollar (SGD)'],
  ['AED', 'UAE dirham (AED)'],
  ['ZAR', 'South African rand (ZAR)'],
];

export const labelFor = (options, value) =>
  options.find(([option]) => option === value)?.[1] ?? value;

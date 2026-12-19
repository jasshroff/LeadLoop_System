export function formatMoney(value, currency) {
  if (value === null || value === undefined) return 'No estimate';
  // Indian digit grouping for rupees: ₹1,85,000.
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

/** Formats a YYYY-MM-DD calendar date without shifting it into the browser's timezone. */
export function formatDate(date) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

export function formatDateTime(timestamp, timeZone) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(timestamp));
}

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

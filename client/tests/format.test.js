import { expect, it } from 'vitest';
import { formatMoney } from '../src/utils/format.js';

it('formats rupees with Indian digit grouping', () => {
  expect(formatMoney(185000, 'INR')).toBe('₹1,85,000');
  expect(formatMoney(2500.5, 'INR')).toBe('₹2,500.50');
  expect(formatMoney(null, 'INR')).toBe('No estimate');
});

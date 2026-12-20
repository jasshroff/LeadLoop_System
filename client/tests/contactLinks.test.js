import { expect, it } from 'vitest';
import { calendarLink, whatsAppLink } from '../src/utils/contactLinks.js';

it.each([
  ['+44 20 7946 0000', 'UTC', 'https://wa.me/442079460000'],
  ['98765 43210', 'Asia/Calcutta', 'https://wa.me/919876543210'],
  ['098765-43210', 'Asia/Kolkata', 'https://wa.me/919876543210'],
  ['98765 43210', 'America/New_York', null],
  ['555-0142', 'Asia/Kolkata', null],
  ['', 'Asia/Kolkata', null],
])('WhatsApp link for "%s" in %s', (phone, timeZone, expected) => {
  expect(whatsAppLink(phone, timeZone)).toBe(expected);
});

it('makes an all-day calendar event, across a month end', () => {
  const url = new URL(calendarLink({ contactName: 'A & B', serviceRequested: 'Tap', phone: '', email: '', nextFollowUpOn: '2026-12-31' }));
  expect(url.searchParams.get('dates')).toBe('20261231/20270101');
  expect(url.searchParams.get('text')).toBe('Follow up with A & B');
});

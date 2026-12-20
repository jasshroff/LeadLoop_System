const INDIA = ['Asia/Kolkata', 'Asia/Calcutta'];

/** WhatsApp needs a country code. Returns null when it cannot be worked out safely. */
export function whatsAppLink(phone, timeZone) {
  const digits = phone.replace(/\D/g, '');
  if (phone.trim().startsWith('+')) return digits.length >= 8 ? `https://wa.me/${digits}` : null;
  const local = digits.replace(/^0/, '');
  return INDIA.includes(timeZone) && /^[6-9]\d{9}$/.test(local) ? `https://wa.me/91${local}` : null;
}

/** Opens Google Calendar with an all-day event filled in; the owner saves it there. */
export function calendarLink(lead) {
  const day = (offset) => {
    const date = new Date(`${lead.nextFollowUpOn}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10).replaceAll('-', '');
  };
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Follow up with ${lead.contactName}`,
    dates: `${day(0)}/${day(1)}`, // the end date is exclusive
    details: [lead.serviceRequested, lead.phone, lead.email].filter(Boolean).join('\n'),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

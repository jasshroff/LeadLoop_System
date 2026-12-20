import nodemailer from 'nodemailer';
import MailComposer from 'nodemailer/lib/mail-composer/index.js';

/** Builds the raw email for Gmail. Nodemailer handles encoding and header safety. */
export function buildEmail({ fromName, fromAddress, toName, toAddress, subject, text }) {
  return new MailComposer({
    // Objects, not strings, so names containing commas or quotes cannot add recipients.
    from: { name: fromName, address: fromAddress },
    to: { name: toName, address: toAddress },
    subject,
    text,
  })
    .compile()
    .build();
}

/**
 * LeadLoop's own mail account, for password and verification links. Those cannot go through
 * an owner's Gmail, because the owner may not have connected it or be able to sign in.
 */
export function createSystemMailer({ from, transport }) {
  const transporter = nodemailer.createTransport({
    ...transport,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  return {
    send: ({ to, subject, text }) =>
      transporter.sendMail({ from: { name: 'LeadLoop', address: from }, to: { address: to }, subject, text }),
  };
}

import { api } from '../services/api.js';
import { formatDateTime } from '../utils/format.js';
import { useSubmit } from '../utils/useSubmit.js';

export function ThankYouStatus({ lead, timeZone, onChange }) {
  const { submit, pending, error } = useSubmit(async () => onChange(await api.sendThankYou(lead.id)));
  const { status, at } = lead.thankYou;
  if (status === 'sent') return `Sent ${formatDateTime(at, timeZone)}`;
  if (!lead.email) return <span className="muted">Needs an email address</span>;
  return (
    <>
      <span className={status === 'failed' ? 'field-error' : 'muted'}>{status === 'failed' ? 'Could not be sent' : 'Not sent'}</span>{' '}
      <button type="button" className="link-button" disabled={pending} onClick={() => submit()}>
        {pending ? 'Sending…' : status === 'failed' ? 'Try again' : 'Send now'}
      </button>
      {error && (
        <span className="field-error" role="alert">
          {error.message}
        </span>
      )}
    </>
  );
}

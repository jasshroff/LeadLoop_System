import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { useForm } from '../utils/useForm.js';
import { Field } from './Field.jsx';
import { FormError } from './States.jsx';

/** Writes a real email to the lead, sent from the owner's Gmail. */
export function EmailForm({ lead, onSent, onCancel }) {
  const { user } = useAuth();
  const draft = lead.fromGoogleReview
    ? {
        subject: `Thank you for your review of ${user.businessName}`,
        message: `Hi ${lead.contactName},\n\nThank you for taking the time to review ${user.businessName} on Google. `,
      }
    : { subject: '', message: `Hi ${lead.contactName},\n\n` };
  const { field, onSubmit, pending, error } = useForm(
    draft,
    async (values) => onSent(await api.emailLead(lead.id, values)),
    ({ subject, message }) => ({
      ...(!subject.trim() && { subject: 'Enter a subject.' }),
      ...(!message.trim() && { message: 'Enter a message.' }),
    }),
  );
  return (
    <form className="form row-form" noValidate onSubmit={onSubmit} aria-label={`Email ${lead.contactName}`}>
      <FormError error={error} />
      <p className="hint">This sends a real email to {lead.email}.</p>
      <Field label="Subject" maxLength={150} {...field('subject')} />
      <Field label="Message" as="textarea" rows={7} maxLength={5000} {...field('message')} />
      <div className="actions">
        <button className="button primary" disabled={pending}>
          {pending ? 'Sending…' : 'Send email'}
        </button>
        <button type="button" className="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

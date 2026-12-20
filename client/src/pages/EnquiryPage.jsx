import { useState } from 'react';
import { useParams } from 'react-router';
import { Field } from '../components/Field.jsx';
import { ErrorState, FormError, Loading } from '../components/States.jsx';
import { api } from '../services/api.js';
import { validateContact } from '../utils/leadForm.js';
import { useForm } from '../utils/useForm.js';
import { useLoad } from '../utils/useLoad.js';

/** What customers see. They have no account, so nothing here assumes a signed-in user. */
export function EnquiryPage() {
  const { slug } = useParams();
  const { data: business, error, reload } = useLoad((signal) => api.enquiryForm(slug, signal), slug);
  return (
    <main className="auth">
      <title>{business ? `Contact ${business.businessName}` : 'Enquiry form'}</title>
      {error && <ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} />}
      {!business && !error && <Loading />}
      {business && <EnquiryForm slug={slug} businessName={business.businessName} />}
      <p className="hint">Form provided by LeadLoop</p>
    </main>
  );
}

const blank = { contactName: '', phone: '', email: '', serviceRequested: '', message: '', website: '' };

function EnquiryForm({ slug, businessName }) {
  const [isSent, setIsSent] = useState(false);
  const { field, onSubmit, pending, error } = useForm(
    blank,
    async (values) => {
      await api.sendEnquiry(slug, values);
      setIsSent(true);
    },
    (values) => ({
      ...(!values.contactName.trim() && { contactName: 'Enter your name.' }),
      ...validateContact(values),
      ...(!values.serviceRequested.trim() && { serviceRequested: 'Tell us what you need.' }),
    }),
  );

  if (isSent) {
    return (
      <section className="panel" role="status">
        <h1>Thank you</h1>
        <p>{businessName} has received your enquiry and will get back to you.</p>
      </section>
    );
  }
  return (
    <section className="panel">
      <h1>Contact {businessName}</h1>
      <p>Tell us what you need and how to reach you.</p>
      <form className="form" noValidate onSubmit={onSubmit}>
        <FormError error={error} />
        <Field label="Your name" autoComplete="name" maxLength={80} {...field('contactName')} />
        <p className="hint">Leave a phone number, an email address, or both.</p>
        <Field label="Phone" type="tel" autoComplete="tel" maxLength={30} {...field('phone')} />
        <Field label="Email" type="email" autoComplete="email" maxLength={254} {...field('email')} />
        <Field label="What do you need?" maxLength={120} {...field('serviceRequested')} />
        <Field label="Anything else" optional as="textarea" rows={4} maxLength={1000} {...field('message')} />
        {/* A trap for bots: hidden from people, keyboards and screen readers. */}
        <div hidden>
          <Field label="Website" tabIndex={-1} autoComplete="off" {...field('website')} />
        </div>
        <button className="button primary" disabled={pending}>
          {pending ? 'Sending…' : 'Send enquiry'}
        </button>
        <p className="hint">Your details are shared only with {businessName}, so that they can reply to you.</p>
      </form>
    </section>
  );
}

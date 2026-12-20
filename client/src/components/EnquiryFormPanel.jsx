import { useState } from 'react';
import { api } from '../services/api.js';
import { useLoad } from '../utils/useLoad.js';
import { useSubmit } from '../utils/useSubmit.js';
import { ErrorState, FormError, Loading } from './States.jsx';

export function EnquiryFormPanel() {
  const { data: form, error, reload, setData } = useLoad(api.enquirySettings);
  const [copied, setCopied] = useState('');
  const { submit, pending, error: saveError } = useSubmit(async (action) => {
    setCopied('');
    setData(await action());
  });
  const link = form?.slug && `${window.location.origin}/enquire/${form.slug}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied('Copied');
    } catch {
      // Browsers block this on plain network addresses, where the link can still be selected.
      setCopied('Select the link above to copy it');
    }
  }

  return (
    <section className="panel" aria-labelledby="enquiry-title">
      <h2 id="enquiry-title">Enquiry form</h2>
      <p>
        Share one link on Google Maps, WhatsApp or your website. Customers fill in their details and become leads by
        themselves. Those who leave an email address get your thank-you email.
      </p>
      {error && <ErrorState error={error} onRetry={reload} />}
      {!form && !error && <Loading />}
      <FormError error={saveError} />
      {form && (
        <label className="check">
          <input
            type="checkbox"
            checked={form.enabled}
            disabled={pending}
            onChange={(event) => {
              const { checked } = event.target;
              submit(() => api.saveEnquirySettings({ enabled: checked }));
            }}
          />
          <span>Accept enquiries through the form</span>
        </label>
      )}
      {form?.enabled && (
        <>
          <p className="link-text">{link}</p>
          <div className="actions">
            <button type="button" className="button primary" onClick={copy}>
              Copy link
            </button>
            <a className="button" href={link} target="_blank" rel="noreferrer">
              Open form
            </a>
            <button type="button" className="button" disabled={pending} onClick={() => submit(api.replaceEnquiryLink)}>
              Get a new link
            </button>
            <span role="status" className="saved">
              {copied}
            </span>
          </div>
          <p className="hint">If you get spam, a new link stops the old one working straight away.</p>
        </>
      )}
    </section>
  );
}

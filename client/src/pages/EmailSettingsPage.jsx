import { useState } from 'react';
import { Field, focusFirstError } from '../components/Field.jsx';
import { GoogleButton, GoogleNotice } from '../components/GoogleAuth.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { ErrorState, FormError, Loading } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { useLoad } from '../utils/useLoad.js';
import { useSubmit } from '../utils/useSubmit.js';

export function EmailSettingsPage() {
  const { data: settings, error, reload, setData } = useLoad(api.emailSettings);
  return (
    <>
      <PageHeader title="Emails" />
      <GoogleNotice />
      {error && <ErrorState error={error} onRetry={reload} />}
      {!settings && !error && <Loading />}
      {settings && <GmailPanel settings={settings} onChange={setData} />}
      {settings && <SettingsForm settings={settings} />}
    </>
  );
}

function GmailPanel({ settings, onChange }) {
  const { connection, ownerEmail } = settings;
  const { submit, pending, error } = useSubmit(async () => onChange(await api.disconnectGmail()));
  const needsReconnect = connection?.problem === 'reconnect';
  return (
    <section className="panel" aria-labelledby="gmail-title">
      <h2 id="gmail-title">{connection ? `Sending from ${connection.email}` : 'Connect your Gmail'}</h2>
      {needsReconnect && <p className="form-error">Gmail access has ended, so emails are not being sent. Connect Gmail again.</p>}
      {connection?.problem === 'no-access' && (
        <p className="form-error">
          Google refused the last email. The Gmail API may be switched off for this app, or your sending limit reached.
        </p>
      )}
      {connection?.problem === 'api-disabled' && (
        <p className="form-error">Google refused the last email. The Gmail API is switched off in this app’s Google Cloud project.</p>
      )}
      <FormError error={error} />
      <p>
        {connection
          ? 'Replies arrive in your own inbox, and sent emails appear in your Gmail Sent folder.'
          : `Emails are sent from ${ownerEmail}, the address you registered with. Nothing is sent until you connect it.`}
      </p>
      <p className="hint">LeadLoop can only send. It can’t read your mailbox.</p>
      <div className="actions">
        {(!connection || needsReconnect) && (
          <GoogleButton mode="gmail">{connection ? 'Connect Gmail again' : 'Connect Gmail'}</GoogleButton>
        )}
        {connection && (
          <button type="button" className="button danger" disabled={pending} onClick={() => submit()}>
            {pending ? 'Disconnecting…' : 'Disconnect Gmail'}
          </button>
        )}
      </div>
    </section>
  );
}

function SettingsForm({ settings }) {
  const { user } = useAuth();
  const [values, setValues] = useState({
    enabled: settings.enabled,
    subject: settings.subject,
    message: settings.message,
    reminders: settings.reminders,
  });
  const [saved, setSaved] = useState(false);
  const { submit, pending, error } = useSubmit(async (form) => {
    try {
      await api.saveEmailSettings(values);
      setSaved(true);
    } catch (err) {
      focusFirstError(form);
      throw err;
    }
  });

  const change = (name, value) => {
    setSaved(false);
    setValues({ ...values, [name]: value });
  };
  const field = (name) => ({
    name,
    value: values[name],
    error: error?.fields[name],
    onChange: (event) => change(name, event.target.value),
  });

  const sample = {
    leadName: 'Priya',
    businessName: user.businessName,
    service: 'Kitchen tap replacement',
    reason: 'contacting',
  };
  const preview = (text) => text.replace(/\{(\w+)\}/g, (match, key) => sample[key] ?? match);

  return (
    <div className="detail detail-even">
      <form
        className="panel form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit(event.currentTarget);
        }}
      >
        <FormError error={error} />
        <label className="check">
          <input type="checkbox" checked={values.enabled} onChange={(e) => change('enabled', e.target.checked)} />
          <span>Thank new leads automatically</span>
        </label>
        <p className="hint">
          Sent once, when you add a lead that has an email address. Google doesn’t share reviewers’ addresses, so they are
          thanked when you add one to their lead. You can untick it for a single lead. Up to{' '}
          {settings.dailyLimit} emails a day.
        </p>
        <Field label="Subject" maxLength={150} {...field('subject')} />
        <Field label="Message" as="textarea" rows={10} maxLength={2000} {...field('message')} />
        <dl className="facts">
          <dt>{'{leadName}'}</dt>
          <dd>The lead’s name</dd>
          <dt>{'{businessName}'}</dt>
          <dd>{user.businessName}</dd>
          <dt>{'{service}'}</dt>
          <dd>The service they need</dd>
          <dt>{'{reason}'}</dt>
          <dd>“visiting” for walk-ins, “reviewing” for Google reviewers, otherwise “contacting”</dd>
        </dl>
        <label className="check">
          <input type="checkbox" checked={values.reminders} onChange={(e) => change('reminders', e.target.checked)} />
          <span>Email me when follow-ups are due</span>
        </label>
        <p className="hint">One email a day after 8 am, only if something is due. It goes to {settings.ownerEmail}.</p>
        <div className="actions">
          <button className="button primary" disabled={pending}>
            {pending ? 'Saving…' : 'Save'}
          </button>
          <span role="status" className="saved">
            {saved && 'Saved'}
          </span>
        </div>
      </form>
      <section className="panel" aria-labelledby="preview-title">
        <h2 id="preview-title">Preview</h2>
        <dl className="facts">
          <dt>From</dt>
          <dd>
            {user.businessName} {`<${settings.ownerEmail}>`}
          </dd>
          <dt>Subject</dt>
          <dd>{preview(values.subject)}</dd>
        </dl>
        <p className="prose">{preview(values.message)}</p>
      </section>
    </div>
  );
}

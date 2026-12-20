import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { LeadForm } from '../components/LeadForm.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { useLoad } from '../utils/useLoad.js';

export function NewLeadPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: email } = useLoad(api.emailSettings);
  const canEmail = email?.connection && email.connection.problem !== 'reconnect';
  const [choice, setChoice] = useState(null); // null until the owner overrides the setting
  return (
    <>
      <PageHeader title="Add lead" />
      <LeadForm
        currency={user.currencyCode}
        submitLabel="Add lead"
        cancelTo="/leads"
        onSave={async (payload) => {
          const lead = await api.createLead(choice === null ? payload : { ...payload, sendThankYou: choice });
          navigate(`/leads/${lead.id}`, { replace: true });
        }}
      >
        {(values) =>
          canEmail && (
            <div>
              <label className="check">
                <input
                  type="checkbox"
                  disabled={!values.email.trim()}
                  checked={Boolean(values.email.trim()) && (choice ?? email.enabled)}
                  onChange={(event) => setChoice(event.target.checked)}
                />
                <span>Send a thank-you email</span>
              </label>
              <p className="hint">
                {values.email.trim() ? `Sent to ${values.email.trim()} when you add this lead.` : 'Add an email address to send one.'}{' '}
                {user.isOwner && <Link to="/emails">Edit the message</Link>}
              </p>
            </div>
          )
        }
      </LeadForm>
    </>
  );
}

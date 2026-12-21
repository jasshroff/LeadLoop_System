import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { LeadForm } from '../components/LeadForm.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { ErrorState, Loading } from '../components/States.jsx';
import { ThankYouChoice } from '../components/ThankYouChoice.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { useLoad } from '../utils/useLoad.js';

export function EditLeadPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: lead, error, reload } = useLoad((signal) => api.getLead(id, signal), id);
  const { data: email } = useLoad(api.emailSettings);
  const [choice, setChoice] = useState(null); // null until the owner overrides the setting
  // Reviewers arrive without an address, so they are thanked when one is first added.
  const canThank =
    lead?.fromGoogleReview &&
    !lead.email &&
    lead.thankYou.status !== 'sent' &&
    email?.connection &&
    email.connection.problem !== 'reconnect';
  return (
    <>
      <PageHeader title={lead ? `Edit ${lead.contactName}` : 'Edit lead'} />
      {error && <ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} />}
      {!lead && !error && <Loading />}
      {lead && (
        <LeadForm
          lead={lead}
          currency={user.currencyCode}
          submitLabel="Save changes"
          cancelTo={`/leads/${id}`}
          onSave={async (payload) => {
            await api.updateLead(id, canThank && choice !== null ? { ...payload, sendThankYou: choice } : payload);
            navigate(`/leads/${id}`, { replace: true });
          }}
        >
          {(values) =>
            canThank && (
              <ThankYouChoice
                address={values.email.trim()}
                checked={choice ?? email.enabled}
                onChange={setChoice}
                when="save"
              />
            )
          }
        </LeadForm>
      )}
    </>
  );
}

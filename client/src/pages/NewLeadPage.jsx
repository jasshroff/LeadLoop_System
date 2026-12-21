import { useState } from 'react';
import { useNavigate } from 'react-router';
import { LeadForm } from '../components/LeadForm.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { ThankYouChoice } from '../components/ThankYouChoice.jsx';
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
            <ThankYouChoice
              address={values.email.trim()}
              checked={choice ?? email.enabled}
              onChange={setChoice}
              when="add this lead"
            />
          )
        }
      </LeadForm>
    </>
  );
}

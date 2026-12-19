import { useLocation, useNavigate } from 'react-router';
import { LeadForm } from '../components/LeadForm.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';

export function NewLeadPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  // Filled in when the owner turns a Google review into a lead.
  const draft = useLocation().state?.lead;
  return (
    <>
      <PageHeader title="Add lead" />
      {draft && (
        <p className="hint">Google doesn’t share reviewers’ contact details, so add the phone number or email you have.</p>
      )}
      <LeadForm
        lead={draft}
        currency={user.currencyCode}
        submitLabel="Add lead"
        cancelTo="/leads"
        onSave={async (payload) => {
          const lead = await api.createLead(payload);
          navigate(`/leads/${lead.id}`, { replace: true });
        }}
      />
    </>
  );
}

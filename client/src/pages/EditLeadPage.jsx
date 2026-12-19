import { useNavigate, useParams } from 'react-router';
import { LeadForm } from '../components/LeadForm.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { ErrorState, Loading } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { useLoad } from '../utils/useLoad.js';

export function EditLeadPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: lead, error, reload } = useLoad((signal) => api.getLead(id, signal), id);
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
            await api.updateLead(id, payload);
            navigate(`/leads/${id}`, { replace: true });
          }}
        />
      )}
    </>
  );
}

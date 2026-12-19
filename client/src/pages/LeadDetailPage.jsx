import { Link, useNavigate, useParams } from 'react-router';
import { ActivityForm } from '../components/ActivityForm.jsx';
import { FollowUp, StageBadge } from '../components/Badges.jsx';
import { DeleteLead } from '../components/DeleteLead.jsx';
import { Field } from '../components/Field.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { EmptyState, ErrorState, FormError, Loading } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { ACTIVITY_TYPES, SOURCES, STAGES, labelFor } from '../utils/constants.js';
import { formatDateTime, formatMoney } from '../utils/format.js';
import { useLoad } from '../utils/useLoad.js';
import { useSubmit } from '../utils/useSubmit.js';

export function LeadDetailPage() {
  const { id } = useParams();
  const { data: lead, error, reload, setData } = useLoad((signal) => api.getLead(id, signal), id);

  if (error) {
    return (
      <>
        <PageHeader title="Lead" />
        <ErrorState error={error} onRetry={error.status === 404 ? undefined : reload} />
        <Link to="/leads">Back to leads</Link>
      </>
    );
  }
  if (lead?.id !== id) return <Loading />;
  return <LeadDetail key={id} lead={lead} onChange={setData} />;
}

function LeadDetail({ lead, onChange }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const stage = useSubmit(async (value) => onChange(await api.changeStage(lead.id, value)));

  return (
    <>
      <Link className="back-link" to="/leads">
        All leads
      </Link>
      <PageHeader title={lead.contactName}>
        <Link className="button" to={`/leads/${lead.id}/edit`}>
          Edit
        </Link>
        <DeleteLead lead={lead} onDeleted={() => navigate('/leads', { replace: true })} />
      </PageHeader>
      <div className="detail">
        <section className="panel" aria-labelledby="details-title">
          <div className="panel-header">
            <h2 id="details-title">{lead.serviceRequested}</h2>
            <StageBadge stage={lead.stage} />
          </div>
          <FormError error={stage.error} />
          <Field
            label="Move to stage"
            options={STAGES}
            value={lead.stage}
            disabled={stage.pending}
            onChange={(event) => stage.submit(event.target.value)}
          />
          <dl className="facts">
            <dt>Next follow-up</dt>
            <dd>
              <FollowUp lead={lead} />
            </dd>
            <dt>Phone</dt>
            <dd>{lead.phone ? <a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`}>{lead.phone}</a> : <span className="muted">Not recorded</span>}</dd>
            <dt>Email</dt>
            <dd>{lead.email ? <a href={`mailto:${lead.email}`}>{lead.email}</a> : <span className="muted">Not recorded</span>}</dd>
            <dt>Source</dt>
            <dd>{labelFor(SOURCES, lead.source)}</dd>
            <dt>Estimated value</dt>
            <dd>{formatMoney(lead.estimatedValue, user.currencyCode)}</dd>
            <dt>Added</dt>
            <dd>{formatDateTime(lead.createdAt, user.timeZone)}</dd>
          </dl>
          <h3>Notes</h3>
          {lead.notes ? <p className="prose">{lead.notes}</p> : <p className="muted">No notes yet.</p>}
        </section>
        <section className="panel" aria-labelledby="timeline-title">
          <h2 id="timeline-title">Interactions</h2>
          {/* Reset only after logging; a stage change must not discard a half-written note. */}
          <ActivityForm key={lead.activities.length} lead={lead} onSaved={onChange} />
          {lead.activities.length === 0 ? (
            <EmptyState title="No interactions yet">
              <p>Log a call, message, meeting or note to keep the full story in one place.</p>
            </EmptyState>
          ) : (
            <ol className="timeline">
              {lead.activities.map((activity) => (
                <li key={activity.id}>
                  <p className="timeline-meta">
                    <strong>{labelFor(ACTIVITY_TYPES, activity.type)}</strong>
                    <time dateTime={activity.occurredAt}>{formatDateTime(activity.occurredAt, user.timeZone)}</time>
                  </p>
                  <p className="prose">{activity.summary}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}

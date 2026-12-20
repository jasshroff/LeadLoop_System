import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ActivityForm } from '../components/ActivityForm.jsx';
import { FollowUp, StageBadge } from '../components/Badges.jsx';
import { DeleteLead } from '../components/DeleteLead.jsx';
import { EmailForm } from '../components/EmailForm.jsx';
import { Field } from '../components/Field.jsx';
import { PageHeader } from '../components/Layout.jsx';
import { ReviewReply } from '../components/ReviewReply.jsx';
import { Stars } from '../components/ReviewsPanel.jsx';
import { EmptyState, ErrorState, FormError, Loading } from '../components/States.jsx';
import { ThankYouStatus } from '../components/ThankYouStatus.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { ACTIVITY_TYPES, SOURCES, STAGES, labelFor } from '../utils/constants.js';
import { calendarLink, whatsAppLink } from '../utils/contactLinks.js';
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
  const [writing, setWriting] = useState(false);
  const whatsApp = whatsAppLink(lead.phone, user.timeZone);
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
      {lead.fromGoogleReview && <GoogleReview lead={lead} timeZone={user.timeZone} onChange={onChange} />}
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
              {lead.nextFollowUpOn && (
                <a className="fact-link" href={calendarLink(lead)} target="_blank" rel="noreferrer">
                  Add to Google Calendar
                </a>
              )}
            </dd>
            <dt>Phone</dt>
            <dd>{lead.phone ? <a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`}>{lead.phone}</a> : <span className="muted">Not recorded</span>}
              {whatsApp && (
                <a className="fact-link" href={whatsApp} target="_blank" rel="noreferrer">
                  Message on WhatsApp
                </a>
              )}
            </dd>
            <dt>Email</dt>
            <dd>{lead.email ? <a href={`mailto:${lead.email}`}>{lead.email}</a> : <span className="muted">Not recorded</span>}</dd>
            <dt>Thank-you email</dt>
            <dd>
              <ThankYouStatus lead={lead} timeZone={user.timeZone} onChange={onChange} />
            </dd>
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
          <div className="panel-header">
            <h2 id="timeline-title">Interactions</h2>
            {lead.email && !writing && (
              <button type="button" className="button" onClick={() => setWriting(true)}>
                Write an email
              </button>
            )}
          </div>
          {writing && (
            <EmailForm
              lead={lead}
              onCancel={() => setWriting(false)}
              onSent={(updated) => {
                setWriting(false);
                onChange(updated);
              }}
            />
          )}
          <ActivityForm lead={lead} onSaved={onChange} />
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

function GoogleReview({ lead, timeZone, onChange }) {
  const { review, expiresAt } = lead;
  return (
    <section className="panel" aria-labelledby="review-title">
      <h2 id="review-title">From a Google review</h2>
      {review ? (
        <>
          <Stars rating={review.starRating} />
          {review.comment ? <p className="prose">{review.comment}</p> : <p className="muted">Rating only, no comment.</p>}
          {review.hasReply && <p className="muted">You replied on Google</p>}
          <div className="actions">
            <ReviewReply
              review={review}
              name={lead.contactName}
              onReplied={async () => onChange(await api.getLead(lead.id))}
            />
          </div>
        </>
      ) : (
        <p className="muted">The review is no longer stored here. You can still find it on Google Maps.</p>
      )}
      {!lead.phone && !lead.email && (
        <p className="hint">
          Google doesn’t share reviewers’ contact details. Reply on Google to reach them, or add a phone number or email
          if you have one.
        </p>
      )}
      {expiresAt && (
        <p className="hint">
          Google lets LeadLoop keep review details for 30 days. Edit this lead or log an interaction to keep it, or it
          will be removed on {formatDateTime(expiresAt, timeZone)}.
        </p>
      )}
    </section>
  );
}

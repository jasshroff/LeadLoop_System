import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { useReviews } from '../context/ReviewsContext.jsx';
import { formatDateTime } from '../utils/format.js';
import { useSubmit } from '../utils/useSubmit.js';
import { reviewerName } from './ReviewPopup.jsx';
import { EmptyState, ErrorState, FormError, Loading } from './States.jsx';

export const PROBLEMS = {
  reconnect: 'Google access has ended, so new reviews are not arriving. Connect Google again.',
  'no-access':
    'Google is refusing access to reviews. This app’s Google project may still be waiting for approval.',
  unavailable: 'Google could not be reached. LeadLoop will keep trying.',
};

const Stars = ({ rating }) =>
  rating ? (
    <span className="stars">
      <span aria-hidden="true">
        {'★'.repeat(rating)}
        <span className="stars-off">{'★'.repeat(5 - rating)}</span>
      </span>{' '}
      {rating} out of 5
    </span>
  ) : (
    <span className="muted">No rating</span>
  );

export function ReviewsPanel() {
  const { user } = useAuth();
  const { feed, error, refresh, markSeen } = useReviews();
  const navigate = useNavigate();
  const location = useLocation();
  const panel = useRef(null);
  const { submit, pending, error: actionError } = useSubmit(markSeen);

  useEffect(() => {
    if (location.hash === '#reviews') panel.current?.scrollIntoView({ block: 'start' });
  }, [location]);

  const connection = feed?.connection;
  const newIds = feed?.reviews.filter((review) => review.isNew).map((review) => review.id) ?? [];

  function addAsLead(review) {
    if (review.isNew) submit([review.id]);
    navigate('/leads/new', {
      state: { lead: { contactName: review.reviewerName, source: 'google-review' } },
    });
  }

  return (
    <section className="panel" id="reviews" ref={panel} aria-labelledby="reviews-title">
      <div className="panel-header">
        <h2 id="reviews-title">
          Google reviews {feed?.newCount > 0 && <span className="badge due-today">{feed.newCount} new</span>}
        </h2>
        {connection?.hasLocation && (
          <div className="actions">
            {newIds.length > 0 && (
              <button type="button" className="link-button" disabled={pending} onClick={() => submit(newIds)}>
                Mark all as read
              </button>
            )}
            <Link to="/google">Manage</Link>
          </div>
        )}
      </div>
      {error && <ErrorState error={error} onRetry={refresh} />}
      <FormError error={actionError} />
      {!feed && !error && <Loading />}
      {feed && !connection?.hasLocation && (
        <EmptyState title="See your Google Maps reviews here">
          <p>Connect the Google account that manages your business. New reviews will pop up as they arrive.</p>
          <Link className="button" to="/google">
            Connect Google reviews
          </Link>
        </EmptyState>
      )}
      {connection?.hasLocation && (
        <>
          <p className="muted">
            {connection.locationTitle}
            {connection.averageRating && ` · ${connection.averageRating.toFixed(1)} average from ${connection.totalReviews} reviews`}
          </p>
          {connection.problem && (
            <p className="form-error">
              {PROBLEMS[connection.problem]} <Link to="/google">Google settings</Link>
            </p>
          )}
          {feed.reviews.length === 0 && !connection.problem && <EmptyState title="No reviews yet" />}
          <ul className="rows">
            {feed.reviews.map((review) => (
              <li key={review.id} className="review">
                <div className="review-meta">
                  <strong>{review.reviewerName || 'Google user'}</strong>
                  {review.isNew && <span className="badge due-today">New</span>}
                  <Stars rating={review.starRating} />
                  <time dateTime={review.reviewedAt}>{formatDateTime(review.reviewedAt, user.timeZone)}</time>
                </div>
                {review.comment ? <p className="prose">{review.comment}</p> : <p className="muted">Rating only, no comment.</p>}
                <div className="actions">
                  <button
                    type="button"
                    className="button"
                    aria-label={`Add ${reviewerName(review)} as a lead`}
                    onClick={() => addAsLead(review)}
                  >
                    Add as lead
                  </button>
                  {review.isNew && (
                    <button
                      type="button"
                      className="button"
                      disabled={pending}
                      aria-label={`Mark the review from ${reviewerName(review)} as read`}
                      onClick={() => submit([review.id])}
                    >
                      Mark as read
                    </button>
                  )}
                  {review.hasReply && <span className="muted review-replied">You replied on Google</span>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

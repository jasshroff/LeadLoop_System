import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { useReviews } from '../context/ReviewsContext.jsx';
import { api } from '../services/api.js';
import { formatDateTime } from '../utils/format.js';
import { useSubmit } from '../utils/useSubmit.js';
import { reviewerName } from './ReviewPopup.jsx';
import { ReviewReply } from './ReviewReply.jsx';
import { EmptyState, ErrorState, FormError, Loading } from './States.jsx';

export const PROBLEMS = {
  reconnect: 'Google access has ended, so new reviews are not arriving. Connect Google again.',
  'no-access':
    'Google is refusing access to reviews. This app’s Google project may still be waiting for approval.',
  'api-disabled':
    'The Google My Business API, which provides reviews, is switched off in this app’s Google Cloud project. Enable it there, wait a few minutes, then check again.',
  unavailable: 'Google could not be reached. LeadLoop will keep trying.',
};
const SHOWN_AT_FIRST = 5;

export const Stars = ({ rating }) =>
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

const Review = ({ review, timeZone, children }) => (
  <li className="review">
    <div className="review-meta">
      <strong>{review.reviewerName || 'Google user'}</strong>
      {review.isNew && <span className="badge due-today">New</span>}
      <Stars rating={review.starRating} />
      <time dateTime={review.reviewedAt}>{formatDateTime(review.reviewedAt, timeZone)}</time>
    </div>
    {review.comment ? <p className="prose">{review.comment}</p> : <p className="muted">Rating only, no comment.</p>}
    {children && <div className="actions">{children}</div>}
    {review.hasReply && <p className="muted">You replied on Google</p>}
  </li>
);

export function ReviewsPanel() {
  const { user } = useAuth();
  const { feed, error, refresh, accept, markSeen } = useReviews();
  const navigate = useNavigate();
  const location = useLocation();
  const panel = useRef(null);
  const [showAll, setShowAll] = useState(false);
  const { submit, pending, error: actionError } = useSubmit((action) => action());

  useEffect(() => {
    if (location.hash === '#reviews') panel.current?.scrollIntoView({ block: 'start' });
  }, [location]);

  const connection = feed?.connection;
  const newIds = feed?.reviews.filter((review) => review.isNew).map((review) => review.id) ?? [];
  const shown = showAll ? feed?.reviews : feed?.reviews.slice(0, SHOWN_AT_FIRST);

  async function addAsLead(review) {
    const { leadId } = await api.addReviewAsLead(review.id);
    navigate(`/leads/${leadId}`);
    refresh();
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
              <button
                type="button"
                className="link-button"
                disabled={pending}
                onClick={() => submit(() => markSeen(newIds))}
              >
                Mark all as read
              </button>
            )}
            {user.isOwner && <Link to="/google">Manage</Link>}
          </div>
        )}
      </div>
      {error && <ErrorState error={error} onRetry={refresh} />}
      <FormError error={actionError} />
      {!feed && !error && <Loading />}
      {feed && !connection?.hasLocation && (
        <EmptyState title="See your Google Maps reviews here">
          {user.isOwner ? (
            <>
              <p>Connect the Google account that manages your business. New reviews then become leads by themselves.</p>
              <Link className="button" to="/google">
                Connect Google reviews
              </Link>
            </>
          ) : (
            <p>The account owner can connect Google reviews.</p>
          )}
        </EmptyState>
      )}
      {connection?.hasLocation && (
        <>
          <p className="muted">
            {connection.locationTitle}
            {connection.averageRating &&
              ` · ${connection.averageRating.toFixed(1)} average from ${connection.totalReviews} reviews`}
          </p>
          {connection.problem && <p className="form-error">{PROBLEMS[connection.problem]}</p>}
          {feed.reviews.length === 0 && !connection.problem && <EmptyState title="No reviews yet" />}
          <ul className="rows">
            {shown.map((review) => (
              <Review key={review.id} review={review} timeZone={user.timeZone}>
                {review.leadId ? (
                  <Link className="button" to={`/leads/${review.leadId}`} aria-label={`Open the lead for ${reviewerName(review)}`}>
                    Open lead
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="button"
                    disabled={pending}
                    aria-label={`Add ${reviewerName(review)} as a lead`}
                    onClick={() => submit(() => addAsLead(review))}
                  >
                    Add as lead
                  </button>
                )}
                <ReviewReply review={review} name={reviewerName(review)} onReplied={accept} />
                {review.isNew && (
                  <button
                    type="button"
                    className="button"
                    disabled={pending}
                    aria-label={`Mark the review from ${reviewerName(review)} as read`}
                    onClick={() => submit(() => markSeen([review.id]))}
                  >
                    Mark as read
                  </button>
                )}
              </Review>
            ))}
          </ul>
          {feed.reviews.length > shown.length && (
            <button type="button" className="button" onClick={() => setShowAll(true)}>
              Show {feed.reviews.length - shown.length} more
            </button>
          )}
          {feed.reviews.length === shown.length && connection.totalReviews > feed.reviews.length && (
            <OlderReviews timeZone={user.timeZone} />
          )}
        </>
      )}
    </section>
  );
}

/** Fetched from Google each time, because Google does not allow storing the full history. */
function OlderReviews({ timeZone }) {
  const [reviews, setReviews] = useState([]);
  const [next, setNext] = useState(undefined); // undefined: not started; null: no more
  const { submit, pending, error } = useSubmit(async () => {
    const page = await api.olderReviews(next);
    setReviews([...reviews, ...page.reviews]);
    setNext(page.nextPageToken);
  });
  return (
    <>
      {reviews.length > 0 && (
        <ul className="rows" aria-label="Older reviews">
          {reviews.map((review) => (
            <Review key={review.id} review={review} timeZone={timeZone} />
          ))}
        </ul>
      )}
      <FormError error={error} />
      {next !== null && (
        <button type="button" className="button" disabled={pending} onClick={() => submit()}>
          {pending ? 'Loading…' : 'Load older reviews from Google'}
        </button>
      )}
    </>
  );
}

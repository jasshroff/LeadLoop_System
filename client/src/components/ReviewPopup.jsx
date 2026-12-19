import { Link } from 'react-router';
import { useReviews } from '../context/ReviewsContext.jsx';

export const reviewerName = (review) => review.reviewerName || 'a Google user';

/** The live region is always present, so screen readers announce what appears in it. */
export function ReviewPopup() {
  const { popups, dismissPopups } = useReviews();
  const [first] = popups;
  return (
    <div className="popup-region" role="status">
      {first && (
        <div className="popup">
          <p className="popup-title">
            {popups.length > 1
              ? `${popups.length} new Google reviews`
              : `New ${first.starRating ? `${first.starRating}-star ` : ''}Google review from ${reviewerName(first)}`}
          </p>
          {popups.length === 1 && first.comment && <p className="popup-text">{first.comment}</p>}
          <div className="actions">
            <Link className="button primary" to="/#reviews" onClick={dismissPopups}>
              View
            </Link>
            <button type="button" className="button" onClick={dismissPopups}>
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

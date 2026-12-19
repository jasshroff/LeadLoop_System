import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api.js';

const ReviewsContext = createContext(null);
const POLL_MS = 60_000;

export const useReviews = () => useContext(ReviewsContext);

/** Keeps one review feed for the whole app, and works out which reviews to announce. */
export function ReviewsProvider({ children }) {
  const [feed, setFeed] = useState(null);
  const [error, setError] = useState(null);
  const [popups, setPopups] = useState([]);
  const announced = useRef(new Set());

  const accept = useCallback((next) => {
    setFeed(next);
    setError(null);
    const fresh = next.reviews.filter((review) => review.isNew && !announced.current.has(review.id));
    fresh.forEach((review) => announced.current.add(review.id));
    const unread = new Set(next.reviews.filter((review) => review.isNew).map((review) => review.id));
    setPopups((current) => [...current.filter((review) => unread.has(review.id)), ...fresh]);
  }, []);

  const refresh = useCallback(
    () => api.reviews().then(accept, (err) => err.status !== 401 && setError(err)),
    [accept],
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  const isLive = Boolean(feed?.connection?.hasLocation);
  useEffect(() => {
    if (!isLive) return undefined;
    const check = () => document.visibilityState === 'visible' && refresh();
    const timer = setInterval(check, POLL_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [isLive, refresh]);

  const value = useMemo(
    () => ({
      feed,
      error,
      popups,
      accept,
      refresh,
      dismissPopups: () => setPopups([]),
      markSeen: async (ids) => accept(await api.markReviewsSeen(ids)),
    }),
    [feed, error, popups, accept, refresh],
  );
  return <ReviewsContext value={value}>{children}</ReviewsContext>;
}

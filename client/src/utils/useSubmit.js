import { useRef, useState } from 'react';

/** Shared pending and error handling for forms and one-click actions. */
export function useSubmit(action) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const busy = useRef(false);

  async function submit(...args) {
    if (busy.current) return; // ignores double clicks before React re-renders
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      await action(...args);
    } catch (err) {
      setError(err);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return { submit, pending, error };
}

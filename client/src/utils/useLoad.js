import { useCallback, useEffect, useState } from 'react';

/**
 * Loads data when `key` changes, and cancels the previous request so a slow old response
 * cannot replace a newer one. Earlier data stays available while a reload runs.
 */
export function useLoad(load, key = '') {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((previous) => ({ ...previous, error: null, loading: true }));
    load(controller.signal).then(
      (data) => !controller.signal.aborted && setState({ data, error: null, loading: false }),
      (error) =>
        !controller.signal.aborted &&
        setState((previous) => ({ data: previous.data, error, loading: false })),
    );
    return () => controller.abort();
    // `key` identifies what `load` fetches; `load` itself is a new function every render.
  }, [key, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const setData = useCallback((data) => setState({ data, error: null, loading: false }), []);
  return { ...state, reload, setData };
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler } from '../services/api.js';

const AuthContext = createContext(null);

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null, error: null });

  const setUser = useCallback((user) => setState({ status: 'ready', user, error: null }), []);

  const restore = useCallback(async () => {
    setState({ status: 'loading', user: null, error: null });
    try {
      setUser(await api.me());
    } catch (error) {
      // Only a real 401 means signed out. An outage must not look like a lost session.
      if (error.status === 401) setUser(null);
      else setState({ status: 'error', user: null, error });
    }
  }, [setUser]);

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    restore();
  }, [restore, setUser]);

  const value = useMemo(
    () => ({
      ...state,
      restore,
      updateUser: setUser,
      signedOutElsewhere: () => setUser(null),
      // Like signing out, so the sign-in page neither returns here nor keeps this account.
      accountDeleted: () =>
        setState({ status: 'ready', user: null, error: null, signedOut: true, notice: 'Your account has been deleted.' }),
      join: async (body) => setUser(await api.join(body)),
      restoreUser: async () => setUser(await api.me()),
      signIn: async (body) => setUser(await api.login(body)),
      register: async (body) => setUser(await api.register(body)),
      signOut: async () => {
        await api.logout();
        setState({ status: 'ready', user: null, error: null, signedOut: true });
      },
    }),
    [state, restore, setUser],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

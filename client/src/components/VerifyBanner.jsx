import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { useLoad } from '../utils/useLoad.js';
import { useSubmit } from '../utils/useSubmit.js';

export function VerifyBanner() {
  const { user } = useAuth();
  return user.emailVerified ? null : <Banner email={user.email} />;
}

function Banner({ email }) {
  const { data: options } = useLoad(api.authOptions);
  const [sent, setSent] = useState(false);
  const { submit, pending, error } = useSubmit(async () => {
    await api.resendVerification();
    setSent(true);
  });
  if (!options?.accountEmail) return null;
  return (
    <div className="notice">
      <p>Confirm your email address with the link sent to {email}.</p>
      {sent ? (
        <span role="status">Sent. Check your inbox and spam folder.</span>
      ) : (
        <button type="button" className="link-button" disabled={pending} onClick={() => submit()}>
          {pending ? 'Sending…' : 'Send it again'}
        </button>
      )}
      {error && <span className="field-error">{error.message}</span>}
    </div>
  );
}

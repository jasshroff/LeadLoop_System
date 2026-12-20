import { useSearchParams } from 'react-router';
import { api, googleStartUrl } from '../services/api.js';
import { useLoad } from '../utils/useLoad.js';

// Codes added to the address by server/src/controllers/googleController.js.
const MESSAGES = {
  cancelled: 'Google was not connected because the request was cancelled.',
  expired: 'That Google request expired. Please try again.',
  failed: 'Google sign-in did not work. Please try again.',
  unverified_email: 'Verify your email address with Google first, then try again.',
  no_permission: 'LeadLoop needs permission to see your Business Profile. Try again and leave that box ticked.',
  wrong_account: 'That isn’t the address you registered with. Choose the Google account that matches your LeadLoop email.',
  no_gmail_permission: 'LeadLoop needs permission to send email for you. Try again and leave that box ticked.',
  no_account: 'There is no LeadLoop account for that Google account yet. Register it here.',
  email_exists: 'An account with that email already exists. Sign in with your password, then connect Google from the dashboard.',
};

export function GoogleNotice() {
  const [params] = useSearchParams();
  const code = params.get('google');
  if (!code) return null;
  return (
    <p className="form-error" role="alert">
      {MESSAGES[code] ?? MESSAGES.failed}
    </p>
  );
}

/** Explains itself when Google cannot work, instead of sending people to a Google error. */
export function GoogleButton({ mode, children }) {
  const { data: status, error } = useLoad(api.googleStatus);
  if (error) return <p className="hint">Could not check whether Google is available.</p>;
  if (!status) return null;
  if (!status.enabled) {
    return <p className="hint">Google sign-in isn’t set up on this server yet. The README explains how.</p>;
  }
  if (status.appUrl !== window.location.origin) {
    return (
      <p className="hint">
        Google sign-in only works at <a href={status.appUrl}>{status.appUrl}</a>.
      </p>
    );
  }
  return (
    <a className="button" href={googleStartUrl(mode)}>
      {children}
    </a>
  );
}

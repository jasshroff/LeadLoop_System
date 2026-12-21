import { useSearchParams } from 'react-router';
import { api, googleStartUrl } from '../services/api.js';
import { useForm } from '../utils/useForm.js';
import { useLoad } from '../utils/useLoad.js';
import { Field } from './Field.jsx';
import { FormError } from './States.jsx';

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
function WhenGoogleWorks({ children }) {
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
  return children;
}

export const GoogleButton = ({ mode, children }) => (
  <WhenGoogleWorks>
    <a className="button" href={googleStartUrl(mode)}>
      {children}
    </a>
  </WhenGoogleWorks>
);

/** Asks for the password first, because connecting also lets that Google account sign in. */
export function ConnectGoogleForm({ children }) {
  const { data: account } = useLoad(api.account);
  // Shown unless we know there is no password, so a failed check still leaves a usable form.
  const needsPassword = account?.hasPassword !== false;
  const { field, onSubmit, pending, error } = useForm(
    { currentPassword: '' },
    async ({ currentPassword }) => {
      const { url } = await api.connectGoogle(needsPassword ? { currentPassword } : {});
      window.location.assign(url);
    },
    ({ currentPassword }) =>
      needsPassword && !currentPassword ? { currentPassword: 'Enter your current password.' } : {},
  );
  return (
    <WhenGoogleWorks>
      <form className="form" noValidate onSubmit={onSubmit} aria-label="Connect Google">
        <FormError error={error} />
        {needsPassword && (
          <Field
            label="Current password"
            type="password"
            autoComplete="current-password"
            hint="Confirms it’s you, because this Google account will also be able to sign in."
            {...field('currentPassword')}
          />
        )}
        <div className="actions">
          <button className="button" disabled={pending}>
            {pending ? 'Opening Google…' : children}
          </button>
        </div>
      </form>
    </WhenGoogleWorks>
  );
}

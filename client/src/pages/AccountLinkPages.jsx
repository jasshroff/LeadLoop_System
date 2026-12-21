import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AuthLayout } from '../components/AuthLayout.jsx';
import { Field } from '../components/Field.jsx';
import { ErrorState, FormError, Loading } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import { useForm, validateNewPassword } from '../utils/useForm.js';
import { useLoad } from '../utils/useLoad.js';

/** The secret from an emailed link. It follows #, so it is never sent to a server by itself. */
const useLinkToken = () => useState(() => window.location.hash.slice(1))[0];

const Done = ({ title, children, to = '/sign-in', action = 'Sign in' }) => (
  <AuthLayout title={title}>
    <p>{children}</p>
    <Link className="button primary" to={to}>
      {action}
    </Link>
  </AuthLayout>
);

const NewPasswordFields = ({ field }) => (
  <>
    <Field label="New password" type="password" autoComplete="new-password" hint="At least 8 characters." {...field('newPassword')} />
    <Field label="Repeat new password" type="password" autoComplete="new-password" {...field('repeatPassword')} />
  </>
);

// The API calls this field `password`; show its errors beside the right input.
async function withPasswordErrors(action) {
  try {
    return await action();
  } catch (err) {
    if (err.fields?.password) err.fields.newPassword = err.fields.password;
    throw err;
  }
}

export function ForgotPasswordPage() {
  const { data: options, error: loadError, reload } = useLoad(api.authOptions);
  const [sentTo, setSentTo] = useState('');
  const { field, onSubmit, pending, error } = useForm({ email: '' }, async ({ email }) => {
    await api.forgotPassword(email);
    setSentTo(email);
  });
  if (sentTo) {
    return (
      <Done title="Check your email" action="Back to sign in">
        If {sentTo} has a LeadLoop account, a link to choose a new password is on its way. It works for one hour. We
        send at most one every five minutes, so if you asked just before, use the email you already have.
      </Done>
    );
  }
  return (
    <AuthLayout title="Forgotten password">
      {loadError && <ErrorState error={loadError} onRetry={reload} />}
      {options && !options.accountEmail && (
        <p className="notice">
          This server can’t send password emails yet. If you have connected Google, you can still sign in with it. The
          README explains the setup.
        </p>
      )}
      {options?.accountEmail && (
        <form className="form" noValidate onSubmit={onSubmit}>
          <FormError error={error} />
          <Field label="Email" type="email" autoComplete="email" {...field('email')} />
          <button className="button primary" disabled={pending}>
            {pending ? 'Sending…' : 'Send me a link'}
          </button>
        </form>
      )}
      <p>
        <Link to="/sign-in">Back to sign in</Link>
      </p>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const token = useLinkToken();
  const { signedOutElsewhere } = useAuth();
  const [done, setDone] = useState(false);
  const { field, onSubmit, pending, error } = useForm(
    { newPassword: '', repeatPassword: '' },
    ({ newPassword }) =>
      withPasswordErrors(async () => {
        await api.resetPassword(token, newPassword);
        signedOutElsewhere(); // the reset ended every session, including any in this browser
        setDone(true);
      }),
    validateNewPassword,
  );
  if (done) {
    return (
      <Done title="Password changed">
        Sign in with your new password. Every device has been signed out. If you have a team, they are paused until you
        allow each person again in Settings. If you signed in with Google, connect it again on the Google reviews page.
      </Done>
    );
  }
  return (
    <AuthLayout title="Choose a new password">
      <form className="form" noValidate onSubmit={onSubmit}>
        <FormError error={error} />
        <NewPasswordFields field={field} />
        <button className="button primary" disabled={pending}>
          {pending ? 'Saving…' : 'Change password'}
        </button>
      </form>
      <p>
        <Link to="/forgot-password">Ask for a new link</Link>
      </p>
    </AuthLayout>
  );
}

// Outside the component, so React's development double-run does not use the link up twice.
const verifications = new Map();
const verifyOnce = (token) => {
  if (!verifications.has(token)) verifications.set(token, api.verifyEmail(token));
  return verifications.get(token);
};

export function VerifyEmailPage() {
  const token = useLinkToken();
  const { user, restoreUser } = useAuth();
  const { error, loading } = useLoad(() => verifyOnce(token), token);
  const isDone = !loading && !error;
  const isSignedIn = Boolean(user);
  useEffect(() => {
    if (isDone && isSignedIn) restoreUser().catch(() => {});
    // Only when the result arrives; `restoreUser` is a new function every render.
  }, [isDone, isSignedIn]);

  const next = { to: user ? '/' : '/sign-in', action: user ? 'Go to the dashboard' : 'Sign in' };
  if (isDone) return <Done title="Email confirmed" {...next}>Thank you. Your email address is confirmed.</Done>;
  if (error) return <Done title="That link didn’t work" {...next}>{error.message}</Done>;
  return (
    <AuthLayout title="Confirming your email">
      <Loading label="One moment…" />
    </AuthLayout>
  );
}

export function JoinPage() {
  const token = useLinkToken();
  const { data: invitation, error: loadError } = useLoad(() => api.invitation(token), token);
  const navigate = useNavigate();
  const { user, join } = useAuth();
  const { field, onSubmit, pending, error } = useForm(
    { name: '', newPassword: '', repeatPassword: '' },
    async ({ name, newPassword }) => {
      await withPasswordErrors(() => join({ token, name, password: newPassword }));
      navigate('/', { replace: true });
    },
    (values) => ({ ...(!values.name.trim() && { name: 'Enter your name.' }), ...validateNewPassword(values) }),
  );

  if (user) {
    return (
      <Done title="You’re signed in" to="/" action="Go to the dashboard">
        You are signed in as {user.email}. To accept a different invitation, sign out first and open the link again.
      </Done>
    );
  }
  if (loadError) return <Done title="That invitation didn’t work">{loadError.message}</Done>;
  if (!invitation) {
    return (
      <AuthLayout title="Join a team">
        <Loading />
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title={`Join ${invitation.businessName}`}>
      <form className="form" noValidate onSubmit={onSubmit}>
        <FormError error={error} />
        <Field label="Email" type="email" autoComplete="username" value={invitation.email} readOnly />
        <Field label="Your name" autoComplete="name" maxLength={80} {...field('name')} />
        <NewPasswordFields field={field} />
        <button className="button primary" disabled={pending}>
          {pending ? 'Joining…' : 'Join team'}
        </button>
      </form>
    </AuthLayout>
  );
}

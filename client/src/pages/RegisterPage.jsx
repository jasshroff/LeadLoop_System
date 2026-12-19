import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { AuthLayout } from '../components/AuthLayout.jsx';
import { Field, focusFirstError } from '../components/Field.jsx';
import { GoogleButton, GoogleNotice } from '../components/GoogleAuth.jsx';
import { FormError } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { CURRENCIES } from '../utils/constants.js';
import { useSubmit } from '../utils/useSubmit.js';

const detectedZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export function RegisterPage() {
  const { register } = useAuth();
  const location = useLocation();
  const [values, setValues] = useState({
    name: '',
    businessName: '',
    email: '',
    password: '',
    currencyCode: 'INR',
    timeZone: detectedZone,
  });
  const { submit, pending, error } = useSubmit(async (form) => {
    try {
      await register(values);
    } catch (err) {
      focusFirstError(form);
      throw err;
    }
  });
  const zones = useMemo(
    () =>
      [...new Set([detectedZone, 'UTC', ...Intl.supportedValuesOf('timeZone')])]
        .sort()
        .map((zone) => [zone, zone.replaceAll('_', ' ')]),
    [],
  );

  const field = (name) => ({
    name,
    value: values[name],
    error: error?.fields[name],
    onChange: (event) => setValues({ ...values, [name]: event.target.value }),
  });

  return (
    <AuthLayout title="Create your account">
      <GoogleNotice />
      <h2>With your Google business account</h2>
      <p>Use the Google account that manages your store on Google Maps. You’ll choose your verified store next.</p>
      <GoogleButton mode="register">Register with Google</GoogleButton>
      <h2>Or with an email and password</h2>
      <form
        className="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit(event.currentTarget);
        }}
      >
        <FormError error={error} />
        <Field label="Your name" autoComplete="name" maxLength={80} {...field('name')} />
        <Field label="Business name" autoComplete="organization" maxLength={100} {...field('businessName')} />
        <Field label="Email" type="email" autoComplete="email" maxLength={254} {...field('email')} />
        <Field label="Password" type="password" autoComplete="new-password" hint="At least 8 characters." {...field('password')} />
        <Field
          label="Currency"
          options={CURRENCIES}
          hint="Used for all your estimates. It can’t be changed later."
          {...field('currencyCode')}
        />
        <Field label="Timezone" options={zones} hint="Decides when a follow-up is due today or overdue." {...field('timeZone')} />
        <button className="button primary" disabled={pending}>
          {pending ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p>
        Already have an account?{' '}
        <Link to="/sign-in" state={location.state}>
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

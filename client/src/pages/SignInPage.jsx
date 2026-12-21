import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { AuthLayout } from '../components/AuthLayout.jsx';
import { Field } from '../components/Field.jsx';
import { GoogleButton, GoogleNotice } from '../components/GoogleAuth.jsx';
import { FormError } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSubmit } from '../utils/useSubmit.js';

export function SignInPage() {
  const { signIn, notice } = useAuth();
  const location = useLocation();
  const [values, setValues] = useState({ email: '', password: '' });
  const { submit, pending, error } = useSubmit(() => signIn(values));

  const field = (name) => ({
    name,
    value: values[name],
    error: error?.fields[name],
    onChange: (event) => setValues({ ...values, [name]: event.target.value }),
  });

  return (
    <AuthLayout title="Sign in">
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <GoogleNotice />
      <form
        className="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <FormError error={error} />
        <Field label="Email" type="email" autoComplete="email" {...field('email')} />
        <Field label="Password" type="password" autoComplete="current-password" {...field('password')} />
        <button className="button primary" disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <GoogleButton mode="signin">Sign in with Google</GoogleButton>
      <p>
        <Link to="/forgot-password">Forgotten your password?</Link>
      </p>
      <p>
        New to LeadLoop?{' '}
        <Link to="/register" state={location.state}>
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}

import type { LoginResponse } from '@pos/contracts';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { api, ApiProblem, fieldError } from '../api';
import { AuthCard, ErrorAlert } from '../components/AuthCard';
import { Field } from '../components/Field';
import { session } from '../session';

/** B-12 step 1: email and password. */
export function SignInPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<LoginResponse>('POST', '/auth/login', { email, password });
      if (r.stage === 'mfa') {
        session.setEmailHint(r.emailHint);
        await navigate({ to: '/signin/code' });
      } else {
        session.set(r.me);
        await navigate({ to: '/' });
      }
    } catch (err) {
      setError(err);
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  const message =
    error instanceof ApiProblem && error.code !== 'VALIDATION_FAILED' ? error.message : null;
  return (
    <AuthCard
      title="Sign in"
      lead="Use the email and password for your back-office account. Till staff sign in on the till with their PIN."
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <ErrorAlert message={message} />
        <Field
          label="Email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldError(error, 'email')}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldError(error, 'password')}
        />
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          fontSize: 14,
        }}
      >
        <Link to="/signin/reset">Forgot password?</Link>
        <Link to="/signin/recover">Lost access to your email?</Link>
      </div>
    </AuthCard>
  );
}

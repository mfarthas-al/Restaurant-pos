import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { api, ApiProblem, fieldError } from '../api';
import { AuthCard, ErrorAlert } from '../components/AuthCard';
import { Field } from '../components/Field';

/** The link from the email: /reset-password#token=… (the token never reaches server logs). */
export function ResetPasswordPage() {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const mismatch =
    again.length > 0 && again !== password ? 'The two passwords are not the same' : undefined;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (mismatch) return;
    setError(null);
    try {
      await api('POST', '/auth/password-reset/confirm', { token, password });
      setDone(true);
    } catch (err) {
      setError(err);
    }
  }

  if (done) {
    return (
      <AuthCard title="Password changed">
        <div role="status" className="alert alert-ready">
          Your new password is set. You have been signed out everywhere else.
        </div>
        <Link to="/sign-in">Sign in</Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard
      title="Choose a new password"
      lead="At least 10 characters. A short sentence is easy to remember and hard to guess."
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <ErrorAlert
          message={
            !token
              ? 'This link is not complete. Open it again from the email.'
              : error instanceof ApiProblem && error.code !== 'VALIDATION_FAILED'
                ? error.message
                : null
          }
        />
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={
            fieldError(error, 'password') ??
            (error instanceof ApiProblem && error.code === 'VALIDATION_FAILED'
              ? error.message
              : undefined)
          }
        />
        <Field
          label="New password again"
          type="password"
          autoComplete="new-password"
          required
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          error={mismatch}
        />
        <button className="btn btn-primary" type="submit" disabled={!token}>
          Set the new password
        </button>
      </form>
    </AuthCard>
  );
}

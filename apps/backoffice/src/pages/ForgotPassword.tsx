import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { api, ApiProblem, fieldError } from '../api';
import { AuthCard, ErrorAlert } from '../components/AuthCard';
import { Field } from '../components/Field';

/** B-12 password reset: always the same answer, so nobody learns which emails have accounts. */
export function ForgotPasswordPage({ mode = 'reset' }: { mode?: 'reset' | 'recovery' }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const recovery = mode === 'recovery';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api('POST', recovery ? '/auth/recovery' : '/auth/password-reset', { email });
      setSent(true);
    } catch (err) {
      setError(err);
    }
  }

  if (sent) {
    return (
      <AuthCard title={recovery ? 'Request sent' : 'Check your email'}>
        <div role="status" className="alert alert-ready">
          {recovery
            ? 'Support will contact you. They check your identity (business registration and national ID) and send a notice to the registered email and phone. After 48 hours they send a one-time recovery link. Support never sees or sets a PIN.'
            : `If ${email} has a back-office account, a link to choose a new password is on its way. It works for 60 minutes.`}
        </div>
        <Link to="/sign-in">Back to sign in</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={recovery ? 'Lost access to your email?' : 'Reset your password'}
      lead={
        recovery
          ? 'Owners who have lost both their password and their email account can ask support to recover the account (DEC-087). This takes at least 48 hours.'
          : 'Enter your email. We send a link to choose a new password.'
      }
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <ErrorAlert
          message={
            error instanceof ApiProblem && error.code !== 'VALIDATION_FAILED' ? error.message : null
          }
        />
        <Field
          label={recovery ? 'The email on the account' : 'Email'}
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldError(error, 'email')}
        />
        <button className="btn btn-primary" type="submit">
          {recovery ? 'Ask support to recover the account' : 'Send the link'}
        </button>
      </form>
      <Link to="/sign-in" style={{ fontSize: 14 }}>
        Back to sign in
      </Link>
    </AuthCard>
  );
}

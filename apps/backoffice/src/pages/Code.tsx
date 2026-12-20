import type { Me } from '@pos/contracts';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { api, ApiProblem } from '../api';
import { AuthCard, ErrorAlert } from '../components/AuthCard';
import { Field } from '../components/Field';
import { session } from '../session';

/** B-12 step 2, owners only (DEC-087): the six-digit code from the email. */
export function CodePage() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const hint = session.emailHint;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ me: Me }>('POST', '/auth/mfa/verify', { code });
      session.setEmailHint(null);
      session.set(r.me);
      await navigate({ to: '/' });
    } catch (err) {
      if (err instanceof ApiProblem && err.code === 'UNAUTHENTICATED') {
        await navigate({ to: '/sign-in' });
        return;
      }
      setError(err instanceof ApiProblem ? err.message : 'Something went wrong');
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    try {
      const r = await api<{ emailHint: string }>('POST', '/auth/mfa/resend');
      setNotice(`A new code is on its way to ${r.emailHint}.`);
    } catch (err) {
      setError(err instanceof ApiProblem ? err.message : 'Something went wrong');
    }
  }

  return (
    <AuthCard
      title="Enter your code"
      lead={
        <>
          We emailed a six-digit code
          {hint ? (
            <>
              {' '}
              to <strong>{hint}</strong>
            </>
          ) : null}
          . It works for 10 minutes.
        </>
      }
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <ErrorAlert message={error} />
        {notice && (
          <div role="status" className="alert alert-ready">
            {notice}
          </div>
        )}
        <Field
          label="Code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          style={{ letterSpacing: '0.3em', fontSize: 20 }}
          className="num"
        />
        <button className="btn btn-primary" type="submit" disabled={busy || code.length !== 6}>
          {busy ? 'Checking…' : 'Continue'}
        </button>
      </form>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14 }}>
        <button className="btn-link" onClick={resend}>
          Send a new code
        </button>
        <Link to="/sign-in">Use a different account</Link>
      </div>
    </AuthCard>
  );
}

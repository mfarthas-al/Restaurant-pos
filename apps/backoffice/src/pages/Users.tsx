import {
  ROLES,
  type Me,
  type RoleCode,
  type RoleMatrix as Matrix,
  type UserDetail,
  type UserRow,
} from '@pos/contracts';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiProblem, fieldError } from '../api';
import { ErrorAlert } from '../components/AuthCard';
import { Dialog } from '../components/Dialog';
import { Field } from '../components/Field';
import { RoleMatrix } from '../components/RoleMatrix';
import { Shell } from '../components/Shell';
import { STATUS, StatusTag } from '../components/StatusTag';
import { session } from '../session';

/** B-08 Users and roles (board G4-8, DEC-087). The server decides; the screen explains. */
const ROLE_ORDER: RoleCode[] = ['cashier', 'shift_manager', 'branch_manager', 'owner'];
const level = (r: RoleCode) => ROLES[r].level;
const canGive = (me: Me, r: RoleCode) => me.role === 'owner' || level(r) < me.level;

const ACTION_WORDS: Record<string, string> = {
  'user.created': 'added',
  'user.reset_pin': 'PIN reset',
  'user.own_pin_reset': 'reset their own PIN',
  'user.unlock': 'unlocked',
  'user.deactivate': 'deactivated',
  'user.reactivate': 'reactivated · must choose a new PIN',
  'user.role_changed': 'role changed',
  'auth.login': 'signed in to the back office',
  'auth.password_changed': 'password changed',
};

function when(iso: string): string {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return today
    ? `Today ${time}`
    : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${time}`;
}

export function UsersPage() {
  const me = session.me!;
  const [tab, setTab] = useState<'users' | 'roles'>('users');
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [matrix, setMatrix] = useState<Matrix | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (keep?: string) => {
    const rows = await api<UserRow[]>('GET', '/users');
    setUsers(rows);
    const pick =
      keep ??
      rows.find((u) => u.status === 'locked' && u.actions.allowed)?.id ??
      rows[0]?.id ??
      null;
    setSelected(pick);
  }, []);

  useEffect(() => {
    load().catch((e) => setError(e instanceof ApiProblem ? e.message : String(e)));
  }, [load]);
  useEffect(() => {
    if (!selected) return setDetail(null);
    api<UserDetail>('GET', `/users/${selected}`)
      .then(setDetail)
      .catch((e) => setError(e instanceof ApiProblem ? e.message : String(e)));
  }, [selected]);
  useEffect(() => {
    api<Matrix>('GET', '/roles')
      .then(setMatrix)
      .catch(() => undefined);
  }, []);

  const updated = async (u: UserDetail) => {
    setDetail(u);
    await load(u.id);
  };

  const newLabel = me.role === 'owner' ? '+ New user' : '+ New cashier or shift manager';
  return (
    <Shell>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Users and roles</h1>
        <div role="group" aria-label="View" className="segmented">
          {(
            [
              ['users', 'Users'],
              ['roles', 'Roles and limits'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
        <span style={{ marginLeft: 'auto', fontSize: 13, color: 'var(--ink-3)' }}>
          Signed in as {me.displayName} · {me.roleLabel}
        </span>
        {tab === 'users' && (
          <button
            className="btn btn-primary"
            style={{ height: 40 }}
            onClick={() => setCreating(true)}
          >
            {newLabel}
          </button>
        )}
      </div>
      <ErrorAlert message={error} />

      {tab === 'users' && (
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <section
            className="card"
            style={{ flex: '3 1 480px', minWidth: 0, overflow: 'hidden' }}
            aria-label="People"
          >
            <div style={{ overflowX: 'auto' }}>
              <table className="t" style={{ minWidth: 560 }}>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '28%' }}>
                      Name
                    </th>
                    <th scope="col" style={{ width: '22%' }}>
                      Role
                    </th>
                    <th scope="col" style={{ width: '20%' }}>
                      Signs in with
                    </th>
                    <th scope="col" style={{ width: '30%' }}>
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(users ?? []).map((u) => (
                    <tr
                      key={u.id}
                      style={{ background: u.id === selected ? 'var(--selected-row)' : '#fff' }}
                    >
                      <th scope="row">
                        <button
                          onClick={() => {
                            setCreating(false);
                            setSelected(u.id);
                          }}
                          aria-pressed={u.id === selected}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            minHeight: 40,
                            fontSize: 14,
                            fontWeight: 700,
                            color: 'var(--ink)',
                            textAlign: 'left',
                          }}
                        >
                          {u.displayName}
                        </button>
                      </th>
                      <td style={{ color: 'var(--ink-2)' }}>{u.roleLabel}</td>
                      <td style={{ color: 'var(--ink-2)' }}>{u.email ? 'Email + PIN' : 'PIN'}</td>
                      <td>
                        <StatusTag status={u.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {creating ? (
            <NewUserPanel
              me={me}
              onCancel={() => setCreating(false)}
              onCreated={async (u) => {
                setCreating(false);
                await updated(u);
              }}
            />
          ) : (
            detail && (
              <UserPanel
                me={me}
                user={detail}
                tries={matrix?.limits.pinAttemptsBeforeLock ?? null}
                onChange={updated}
              />
            )
          )}
        </div>
      )}
      {tab === 'roles' && matrix && <RoleMatrix matrix={matrix} />}
    </Shell>
  );
}

function UserPanel({
  me,
  user,
  tries,
  onChange,
}: {
  me: Me;
  user: UserDetail;
  /** S-10 from the settings; null until known. */
  tries: number | null;
  onChange: (u: UserDetail) => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | 'deactivate' | 'reset'>(null);
  const [reauth, setReauth] = useState(false);
  const self = user.id === me.userId;
  const status = STATUS[user.status];
  const triesWords = tries ? `${tries} wrong tries` : 'too many wrong tries';
  const statusText = status.text.replace('too many wrong tries', triesWords);
  const place = user.branchName ?? 'All branches';

  const run = async (call: () => Promise<UserDetail>) => {
    setError(null);
    try {
      await onChange(await call());
    } catch (e) {
      if (e instanceof ApiProblem && e.code === 'REAUTH_REQUIRED') return setReauth(true);
      setError(e instanceof ApiProblem ? e.message : String(e));
    }
  };
  const act = (a: string) => run(() => api<UserDetail>('POST', `/users/${user.id}/${a}`));

  const blocked = !user.actions.allowed;
  const blockText = self
    ? 'You can’t change your own role or reset or deactivate yourself. Change your own PIN on the POS with your current PIN.'
    : `${user.displayName} is ${user.role === 'owner' ? 'an owner' : `a ${user.roleLabel.toLowerCase()}`}. Only an owner can reset, deactivate or change the role of someone at branch manager level or above.`;

  return (
    <section
      className="card"
      style={{
        flex: '2 1 360px',
        minWidth: 0,
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
      aria-label={`${user.displayName} details`}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{user.displayName}</h2>
        <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>
          {user.roleLabel} · {place}
          {user.email ? ` · ${user.email}` : ''}
        </span>
      </div>
      <div
        role="status"
        className={`alert alert-${status.tone === 'neutral' ? 'neutral' : status.tone}`}
        style={{ fontWeight: 600 }}
      >
        {statusText}
      </div>
      <ErrorAlert message={error} />
      {blocked && (
        <div className="alert alert-neutral">
          <strong>{user.actions.reason}</strong>{' '}
          {user.actions.reason === 'This is you.' ||
          user.actions.reason === 'Above what you can manage.'
            ? blockText
            : ''}
        </div>
      )}
      {blocked && self && me.role === 'owner' && (
        <button className="btn" onClick={() => setConfirm('reset')}>
          Reset my own PIN
        </button>
      )}
      {!blocked && (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span id="role-label" style={{ fontSize: 13, fontWeight: 700 }}>
              Role
            </span>
            <div
              role="group"
              aria-labelledby="role-label"
              style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}
            >
              {ROLE_ORDER.map((r) => {
                const ok = canGive(me, r);
                const on = user.role === r;
                return (
                  <button
                    key={r}
                    aria-pressed={on}
                    aria-disabled={!ok}
                    title={ok ? undefined : 'Only an owner can give this role'}
                    onClick={() =>
                      ok &&
                      !on &&
                      run(() => api<UserDetail>('PUT', `/users/${user.id}/role`, { role: r }))
                    }
                    style={{
                      height: 40,
                      padding: '0 12px',
                      borderRadius: 8,
                      fontSize: 13,
                      fontWeight: 600,
                      border: on ? '2px solid var(--primary)' : '1px solid var(--border-strong)',
                      background: on ? 'var(--selected)' : ok ? '#fff' : '#F1F5F9',
                      color: ok ? 'var(--ink)' : '#94A3B8',
                    }}
                  >
                    {ROLES[r].label}
                  </button>
                );
              })}
            </div>
            <span style={{ fontSize: 12, color: 'var(--ink-3)' }}>
              {me.role === 'owner'
                ? 'Owners can give any role, including owner.'
                : 'You can give only roles below your own. Branch manager and Owner are set by the owner.'}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {user.status === 'locked' && (
              <button className="btn btn-primary" onClick={() => act('reset-pin')}>
                Unlock and reset PIN
              </button>
            )}
            {user.status === 'active' && (
              <button className="btn" onClick={() => setConfirm('reset')}>
                Reset PIN
              </button>
            )}
            {user.status === 'inactive' ? (
              <button className="btn" onClick={() => act('reactivate')}>
                Reactivate
              </button>
            ) : (
              <button className="btn btn-danger-text" onClick={() => setConfirm('deactivate')}>
                Deactivate
              </button>
            )}
          </div>
        </>
      )}
      <span style={{ fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.5 }}>
        Nobody sees or types another person’s PIN. A reset makes the old PIN stop working; the user
        chooses a new 4–6 digit PIN on the POS the next time they sign in.{' '}
        {tries ? `${tries} wrong tries` : 'Too many wrong tries'} lock the PIN until a manager
        resets it. Deactivated users stay on past orders and reports. Back-office users also have an
        email sign-in; POS staff need only a PIN. You can’t create, reset, deactivate or change the
        role of anyone at your level or above, or change your own role (DEC-087).
      </span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={{ fontSize: 13, fontWeight: 700 }}>Recent</span>
        {user.recent.length === 0 && (
          <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>No recent changes</span>
        )}
        {user.recent.map((r, i) => (
          <span key={i} style={{ fontSize: 13, color: 'var(--ink-2)' }}>
            {when(r.at)} · {ACTION_WORDS[r.action] ?? r.action}
            {r.by && r.action.startsWith('user.') && r.action !== 'user.own_pin_reset'
              ? ` by ${r.by}`
              : ''}
            {
              r.reason && !/^[a-z_]+$/.test(r.reason)
                ? ` · ${r.reason}`
                : '' /* written reasons only, never codes */
            }
          </span>
        ))}
      </div>

      {confirm && (
        <Dialog
          title={
            confirm === 'deactivate'
              ? `Deactivate ${user.displayName}?`
              : self
                ? 'Reset your own PIN?'
                : `Reset ${user.displayName}’s PIN?`
          }
          onClose={() => setConfirm(null)}
        >
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: 'var(--ink-2)' }}>
            {confirm === 'deactivate'
              ? 'They can no longer sign in, on the till or here. They stay on past orders and reports, and you can reactivate them later.'
              : 'The current PIN stops working at once. A new 4–6 digit PIN is chosen on the POS at the next sign-in.'}
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => setConfirm(null)}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              style={confirm === 'deactivate' ? { background: 'var(--danger)' } : undefined}
              onClick={async () => {
                const a = confirm === 'deactivate' ? 'deactivate' : 'reset-pin';
                setConfirm(null);
                await act(a);
              }}
            >
              {confirm === 'deactivate' ? 'Deactivate' : 'Reset PIN'}
            </button>
          </div>
        </Dialog>
      )}
      {reauth && (
        <ReauthDialog
          onCancel={() => setReauth(false)}
          onDone={async () => {
            setReauth(false);
            await act('reset-pin');
          }}
        />
      )}
    </section>
  );
}

/** Re-authentication before a sensitive action: password again, then a new emailed code. */
function ReauthDialog({ onCancel, onDone }: { onCancel: () => void; onDone: () => Promise<void> }) {
  const [step, setStep] = useState<'password' | 'code'>('password');
  const [value, setValue] = useState('');
  const [hint, setHint] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (step === 'password') {
        const r = await api<{ emailHint: string }>('POST', '/auth/reauth', { password: value });
        setHint(r.emailHint);
        setValue('');
        setStep('code');
      } else {
        const r = await api<{ me: Me }>('POST', '/auth/reauth/verify', { code: value });
        session.set(r.me);
        await onDone();
      }
    } catch (err) {
      setError(err instanceof ApiProblem ? err.message : String(err));
      setValue('');
    }
  };
  return (
    <Dialog title="Confirm it’s you" onClose={onCancel}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-2)', lineHeight: 1.5 }}>
          {step === 'password'
            ? 'Enter your password again. Then we email you a new code.'
            : `Enter the code we emailed to ${hint}.`}
        </p>
        <ErrorAlert message={error} />
        {step === 'password' ? (
          <Field
            label="Password"
            type="password"
            autoComplete="current-password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        ) : (
          <Field
            label="Code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))}
          />
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Continue
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function NewUserPanel({
  me,
  onCancel,
  onCreated,
}: {
  me: Me;
  onCancel: () => void;
  onCreated: (u: UserDetail) => Promise<void>;
}) {
  const roles = ROLE_ORDER.filter((r) => canGive(me, r));
  const [name, setName] = useState('');
  const [role, setRole] = useState<RoleCode>('cashier');
  const [branchId, setBranchId] = useState(me.branches[0]?.id ?? '');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<unknown>(null);
  const backOffice = role !== 'cashier';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const u = await api<UserDetail>('POST', '/users', {
        displayName: name,
        role,
        branchId: role === 'owner' ? null : branchId,
        email: backOffice && email ? email : null,
      });
      await onCreated(u);
    } catch (err) {
      setError(err);
    }
  };
  return (
    <section
      className="card"
      style={{ flex: '2 1 360px', minWidth: 0, padding: '16px 18px' }}
      aria-label="New user"
    >
      <form
        onSubmit={submit}
        noValidate
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>New user</h2>
        <ErrorAlert
          message={
            error instanceof ApiProblem && error.code !== 'VALIDATION_FAILED' ? error.message : null
          }
        />
        <Field
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldError(error, 'displayName')}
          hint="As it should appear on the till and on receipts."
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span id="new-role" style={{ fontSize: 13, fontWeight: 700 }}>
            Role
          </span>
          <div
            role="group"
            aria-labelledby="new-role"
            style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}
          >
            {roles.map((r) => (
              <button
                type="button"
                key={r}
                aria-pressed={role === r}
                onClick={() => setRole(r)}
                style={{
                  height: 40,
                  padding: '0 12px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  border:
                    role === r ? '2px solid var(--primary)' : '1px solid var(--border-strong)',
                  background: role === r ? 'var(--selected)' : '#fff',
                  color: 'var(--ink)',
                }}
              >
                {ROLES[r].label}
              </button>
            ))}
          </div>
        </div>
        {role !== 'owner' && me.branches.length > 1 && (
          <div className="field">
            <label htmlFor="new-branch">Branch</label>
            <select
              id="new-branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              style={{
                height: 44,
                borderRadius: 10,
                border: '1px solid var(--border-strong)',
                padding: '0 10px',
                fontSize: 15,
              }}
            >
              {me.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {backOffice && (
          <Field
            label="Email (optional)"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldError(error, 'email')}
            hint="For a back-office sign-in. They choose their own password from the emailed link."
          />
        )}
        <span style={{ fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.5 }}>
          They choose their own 4–6 digit PIN on the POS at their first sign-in. Nobody else sees or
          sets it.
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="submit" className="btn btn-primary">
            Add user
          </button>
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}

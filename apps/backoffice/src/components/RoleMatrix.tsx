import type { GrantKind, RoleMatrix as Matrix } from '@pos/contracts';
import { summarise } from '../roleSummary';

/** Doc 20 grants in words (doc 17 RoleMatrix: yes / needs approval / no). */
const WORDS: Record<GrantKind, string> = {
  do: 'Yes',
  ask: 'Needs approval',
  approve: 'Approves others',
  ask_approve: 'Needs approval · approves others',
  do_then_ask: 'Yes, then needs approval above the limit',
  do_then_ask_approve: 'Yes, then needs approval above the limit · approves others',
};

export function grantWords(kind: GrantKind | undefined): string {
  return kind ? WORDS[kind] : 'No';
}

export function RoleMatrix({ matrix }: { matrix: Matrix }) {
  const rows = summarise(matrix);
  return (
    <section
      className="card"
      style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>What each role can do</h2>
        <span style={{ fontSize: 13, color: 'var(--ink-3)' }}>
          Limits are example values to confirm (doc 15). A manager can approve on a cashier’s screen
          with their own PIN.
        </span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="t" style={{ minWidth: 760 }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: '32%' }}>
                Action
              </th>
              {matrix.roles.map((r) => (
                <th scope="col" key={r.code} style={{ width: '17%' }}>
                  {r.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.action}>
                <th scope="row" style={{ fontWeight: 600 }}>
                  {row.action}
                </th>
                {matrix.roles.map((r) => (
                  <td
                    key={r.code}
                    style={{
                      color:
                        row.cells[r.code] === 'No' || row.cells[r.code] === 'Needs approval'
                          ? 'var(--ink-3)'
                          : 'var(--ink)',
                    }}
                  >
                    {row.cells[r.code]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="alert alert-waiting">
        <strong>Approvals need a second person.</strong> Whoever asks for a void, refund, discount,
        paid-out, recount, carry-over or platform override can’t approve it with their own PIN, even
        if their role allows it; a different user with that right must approve (DEC-091).
      </div>
      <div className="alert alert-neutral">
        <strong>Who manages whom.</strong> Owner: everyone, including other owners. Branch manager:
        shift managers and cashiers in their branch. Shift manager and cashier: nobody. Nobody
        changes their own role. <strong>Owner locked out:</strong> another owner resets them; a sole
        owner resets their own POS PIN from the back office after signing in with email, password
        and a one-time code; if the email is lost too, support recovers the account after an
        identity check and a 48-hour notice to the registered email and phone (DEC-087).
      </div>
      <span style={{ fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.45 }}>
        Riders and kitchen staff have no POS role: riders are picked from a list at dispatch and
        settlement; kitchen screens are signed in once per station. Roles are fixed in R1; custom
        roles come later.
      </span>
      <details>
        <summary
          style={{
            cursor: 'pointer',
            fontSize: 14,
            fontWeight: 700,
            color: 'var(--primary)',
            minHeight: 32,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          Show every permission (doc 20)
        </summary>
        <FullMatrix matrix={matrix} />
      </details>
    </section>
  );
}

/** Every doc 20 permission, grouped by where it is enforced. */
function FullMatrix({ matrix }: { matrix: Matrix }) {
  const groups: [string, 'hub' | 'cloud'][] = [
    ['On the till and kitchen screens', 'hub'],
    ['In the back office', 'cloud'],
  ];
  return (
    <div style={{ overflowX: 'auto', marginTop: 8 }}>
      <table className="t" style={{ minWidth: 860 }}>
        <thead>
          <tr>
            <th scope="col" style={{ width: '32%' }}>
              Permission
            </th>
            {matrix.roles.map((r) => (
              <th scope="col" key={r.code} style={{ width: '17%' }}>
                {r.label}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map(([title, enforcer]) => (
          <tbody key={enforcer}>
            <tr>
              <th
                colSpan={matrix.roles.length + 1}
                scope="colgroup"
                style={{
                  background: 'var(--ground)',
                  fontSize: 12,
                  fontWeight: 700,
                  color: 'var(--ink-3)',
                  height: 32,
                }}
              >
                {title.toUpperCase()}
              </th>
            </tr>
            {matrix.permissions
              .filter((p) => p.enforcer === enforcer && Object.keys(p.grants).length > 0)
              .map((p) => (
                <tr key={p.code}>
                  <th scope="row" style={{ fontWeight: 600 }}>
                    {p.label}
                  </th>
                  {matrix.roles.map((r) => (
                    <td
                      key={r.code}
                      style={{
                        color: p.grants[r.code] ? 'var(--ink)' : 'var(--ink-3)',
                        fontSize: 13,
                      }}
                    >
                      {grantWords(p.grants[r.code])}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

import { Link, useRouterState } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { session } from '../session';

/** Sidebar from board G4 (Sidebar). Screens not built yet are shown as plain text. */
const NAV: [string, [string, string | null][]][] = [
  ['', [['Dashboard', null]]],
  [
    'SALES',
    [
      ['Orders', null],
      ['Reports', null],
      ['Platform payouts', null],
    ],
  ],
  [
    'MENU',
    [
      ['Items', null],
      ['Modifier groups', null],
      ['Combos and meals', null],
      ['Price lists', null],
    ],
  ],
  [
    'PEOPLE',
    [
      ['Users and roles', '/users'],
      ['Customers', null],
      ['Riders and zones', null],
    ],
  ],
  [
    'BRANCH',
    [
      ['Branch settings', null],
      ['Day close (on the POS)', null],
    ],
  ],
];

export function Shell({ children }: { children: ReactNode }) {
  const me = session.me;
  const path = useRouterState({ select: (s) => s.location.pathname });
  if (!me) return null;
  const place = me.allBranches
    ? 'All branches'
    : `${me.branches.map((b) => b.name).join(', ')} branch`;
  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Back office">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '0 8px' }}>
          <span className="eyebrow">BACK OFFICE</span>
          <span style={{ fontSize: 17, fontWeight: 800 }}>{place}</span>
        </div>
        {NAV.map(([title, items]) => (
          <div className="group" key={title || 'top'}>
            {title && <span className="group-title">{title}</span>}
            {items.map(([label, href]) =>
              href && (href !== '/users' || session.can('users.manage')) ? (
                <Link
                  key={label}
                  to={href}
                  aria-current={path.startsWith(href) ? 'page' : undefined}
                >
                  {label}
                </Link>
              ) : (
                <span key={label} className="plain">
                  {label}
                </span>
              ),
            )}
          </div>
        ))}
        <div
          className="alert alert-neutral"
          style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 2 }}
        >
          <span style={{ fontWeight: 700 }}>Branch hub not paired yet</span>
          <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>
            Tills and kitchen screens are paired from Devices.
          </span>
        </div>
        <div style={{ padding: '0 8px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>
            {me.displayName} · {me.roleLabel}
          </span>
          <button
            className="btn-link"
            style={{ alignSelf: 'flex-start' }}
            onClick={async () => {
              await session.signOut();
              window.location.assign('/sign-in');
            }}
          >
            Sign out
          </button>
        </div>
      </nav>
      <main className="main">{children}</main>
    </div>
  );
}

import type { ReactNode } from 'react';

/** B-12: centred card in the back-office foundations style (doc 16). */
export function AuthCard({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="auth-page">
      <section className="card auth-card" aria-labelledby="auth-title">
        <span className="eyebrow">BACK OFFICE</span>
        <h1 id="auth-title">{title}</h1>
        {lead && <p className="lead">{lead}</p>}
        {children}
      </section>
    </main>
  );
}

export function ErrorAlert({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="alert alert-problem">
      {message}
    </div>
  );
}

import { Shell } from '../components/Shell';
import { session } from '../session';

/** Landing page for back-office users without a built screen yet (shift managers see reports later). */
export function WelcomePage() {
  const me = session.me;
  return (
    <Shell>
      <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Welcome, {me?.displayName}</h1>
      <div
        className="card"
        style={{ padding: '16px 18px', fontSize: 14, color: 'var(--ink-2)', lineHeight: 1.5 }}
      >
        You are signed in as {me?.roleLabel.toLowerCase()}. Your reports will appear here.
      </div>
    </Shell>
  );
}

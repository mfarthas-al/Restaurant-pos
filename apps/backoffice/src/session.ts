import type { Me } from '@pos/contracts';
import { api, ApiProblem } from './api';

/** The signed-in user, shared by the router and the screens. */
type Listener = () => void;
let current: Me | null = null;
let pendingEmailHint: string | null = null;
const listeners = new Set<Listener>();

export const session = {
  get me(): Me | null {
    return current;
  },
  set(me: Me | null) {
    current = me;
    listeners.forEach((l) => l());
  },
  /** After a correct password, owners still need the emailed code. */
  get emailHint(): string | null {
    return pendingEmailHint;
  },
  setEmailHint(hint: string | null) {
    pendingEmailHint = hint;
  },
  subscribe(l: Listener): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  async load(): Promise<Me | null> {
    try {
      session.set(await api<Me>('GET', '/me'));
    } catch (e) {
      if (!(e instanceof ApiProblem) || e.problem.status !== 401) throw e;
      session.set(null);
    }
    return current;
  },
  async signOut(): Promise<void> {
    await api('POST', '/auth/logout').catch(() => undefined);
    session.set(null);
  },
  can(permission: string): boolean {
    return !!current?.permissions[permission as keyof Me['permissions']];
  },
};

import type { Mailer } from '@pos/auth';

/** Injection tokens. Explicit tokens everywhere: tsx emits no decorator metadata. */
export const DB = Symbol('DB'); // pg.Pool connected as pos_app
export const CLOCK = Symbol('CLOCK');
export const MAILER = Symbol('MAILER');
export const API_CONFIG = Symbol('API_CONFIG');

export type Clock = () => Date;
export type { Mailer };

/** Security parameters of the API (not business settings: those are in doc 15). */
export type ApiConfig = {
  /** Session ends after this long without a request. */
  sessionIdleMinutes: number;
  /** Session ends this long after sign-in, whatever happens. */
  sessionMaxHours: number;
  /** A re-authentication (password + code) counts for this long. */
  reauthMinutes: number;
  /** Cookies only over HTTPS. Off for local development on http://localhost. */
  secureCookies: boolean;
  /** Where the back office runs, for links in emails. */
  backofficeUrl: string;
  /** Override tokens (P-14) are valid this long. */
  overrideTokenSeconds: number;
};

export const DEFAULT_API_CONFIG: ApiConfig = {
  sessionIdleMinutes: 30,
  sessionMaxHours: 12,
  reauthMinutes: 10,
  secureCookies: false,
  backofficeUrl: 'http://localhost:5173',
  overrideTokenSeconds: 60,
};

/* eslint-disable @typescript-eslint/no-explicit-any -- test helper: response bodies are checked by the assertions */
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Module } from '@nestjs/common';
import { MemoryMailbox } from '@pos/auth';
import { seed } from '@pos/db/seed';
import { createTestDatabase, type TestDb } from '@pos/db/testing';
import { ApiModule } from '../api.module';
import { createApp } from '../create-app';
import { DEFAULT_API_CONFIG } from '../infra/tokens';

/** A running API on a fresh seeded test database, with a clock the test moves and an in-memory mailbox. */
export type Harness = {
  db: TestDb;
  app: INestApplication;
  url: string;
  mail: MemoryMailbox;
  clock: { now: Date; advance(ms: number): void };
  client(): Client;
  close(): Promise<void>;
};

export async function startHarness(): Promise<Harness> {
  const db = await createTestDatabase();
  const c = await db.admin.connect();
  try {
    await seed(c);
  } finally {
    c.release();
  }
  const mail = new MemoryMailbox();
  const clock = {
    now: new Date(),
    advance(ms: number) {
      this.now = new Date(this.now.getTime() + ms);
    },
  };
  @Module({
    imports: [
      ApiModule.register({
        pool: db.app,
        clock: () => clock.now,
        mailer: mail,
        config: DEFAULT_API_CONFIG,
      }),
    ],
  })
  class TestModule {}
  const app = await createApp(TestModule);
  await app.listen(0, '127.0.0.1');
  const url = `${await app.getUrl()}/v1`;
  return {
    db,
    app,
    url,
    mail,
    clock,
    client: () => new Client(url),
    close: async () => {
      await app.close();
      await db.drop();
    },
  };
}

export type Res<T = any> = { status: number; body: T; cookie?: string; headers: Headers };

/** Keeps the session cookie between requests, like a browser. */
export class Client {
  cookie: string | undefined;
  constructor(private readonly base: string) {}

  async req<T = any>(method: string, path: string, body?: unknown): Promise<Res<T>> {
    const res = await fetch(this.base + path, {
      method,
      headers: {
        ...(body !== undefined || method !== 'GET' ? { 'content-type': 'application/json' } : {}),
        ...(this.cookie ? { cookie: this.cookie } : {}),
      },
      body: body === undefined ? (method === 'GET' ? undefined : '{}') : JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie') ?? undefined;
    if (setCookie) {
      const pair = setCookie.split(';')[0] ?? '';
      this.cookie = pair.endsWith('=') ? undefined : pair;
    }
    const text = await res.text();
    return {
      status: res.status,
      body: text ? JSON.parse(text) : undefined,
      cookie: setCookie,
      headers: res.headers,
    };
  }
  get = <T = any>(p: string) => this.req<T>('GET', p);
  post = <T = any>(p: string, b?: unknown) => this.req<T>('POST', p, b);
  put = <T = any>(p: string, b?: unknown) => this.req<T>('PUT', p, b);
}

/** The code in the latest email to `to`. */
export function codeFrom(mail: MemoryMailbox, to: string): string {
  const m = mail.last(to)?.text.match(/\b(\d{6})\b/);
  if (!m?.[1]) throw new Error(`No code emailed to ${to}`);
  return m[1];
}

/** Signs in by email (owners complete the code step). */
export async function signInAs(
  h: Harness,
  email: string,
  password = 'demo-only-password',
): Promise<Client> {
  const c = h.client();
  const r = await c.post('/auth/login', { email, password });
  if (r.status !== 200) throw new Error(`sign-in ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  if (r.body.stage === 'mfa') {
    const v = await c.post('/auth/mfa/verify', { code: codeFrom(h.mail, email) });
    if (v.status !== 200) throw new Error(`code ${email}: ${v.status}`);
  }
  return c;
}

/** Signs in as a seeded user (owners complete the code step). */
export async function signIn(
  h: Harness,
  who: 'dilan' | 'kumari' | 'ruwan',
  password = 'demo-only-password',
): Promise<Client> {
  const c = h.client();
  const email = `${who}@demo.pos.local`;
  const r = await c.post('/auth/login', { email, password });
  if (r.status !== 200) throw new Error(`sign-in ${who}: ${r.status} ${JSON.stringify(r.body)}`);
  if (r.body.stage === 'mfa') {
    const v = await c.post('/auth/mfa/verify', { code: codeFrom(h.mail, email) });
    if (v.status !== 200) throw new Error(`code ${who}: ${v.status}`);
  }
  return c;
}

import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiProblem, fieldError } from './api';

afterEach(() => vi.unstubAllGlobals());

const respond = (status: number, body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json' },
        }),
    ),
  );

describe('api client', () => {
  it('returns the body of a successful call and sends JSON on writes', async () => {
    respond(200, { ok: 1 });
    expect(await api('POST', '/auth/login', { a: 1 })).toEqual({ ok: 1 });
    const call = (fetch as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0]!;
    expect(call[0]).toBe('/v1/auth/login');
    expect(call[1].headers).toEqual({ 'content-type': 'application/json' });
  });

  it('turns problem+json into an ApiProblem whose message is the detail, else the title', async () => {
    respond(403, {
      code: 'ROLE_LIMIT',
      title: 'Above what you can manage',
      detail: 'Above what you can manage.',
      status: 403,
    });
    const e = await api<never>('POST', '/users/x/reset-pin').catch((x: ApiProblem) => x);
    expect(e).toBeInstanceOf(ApiProblem);
    expect(e.code).toBe('ROLE_LIMIT');
    expect(e.message).toBe('Above what you can manage.');
  });

  it('finds field errors from validation problems', async () => {
    respond(400, {
      code: 'VALIDATION_FAILED',
      title: 'Some fields are not valid',
      status: 400,
      errors: [{ path: 'email', message: 'Invalid email' }],
    });
    const e = await api<never>('POST', '/auth/login', {}).catch((x: ApiProblem) => x);
    expect(fieldError(e, 'email')).toBe('Invalid email');
    expect(fieldError(e, 'password')).toBeUndefined();
  });

  it('explains a network failure in plain words', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    const e = await api<never>('GET', '/me').catch((x: ApiProblem) => x);
    expect(e.message).toMatch(/Can’t reach the server/);
  });
});

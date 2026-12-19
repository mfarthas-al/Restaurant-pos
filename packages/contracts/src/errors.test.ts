import { describe, expect, it } from 'vitest';
import { ERROR_CODES, ProblemDetails, problem } from './errors';

describe('problem+json (doc 09)', () => {
  it('builds a valid body for every code', () => {
    for (const code of Object.keys(ERROR_CODES) as (keyof typeof ERROR_CODES)[]) {
      const body = problem(code, 'detail');
      expect(ProblemDetails.parse(body)).toEqual(body);
      expect(body.status).toBe(ERROR_CODES[code].status);
    }
  });

  it('uses the approval-sheet wording for an approver who is the requester (DEC-091)', () => {
    expect(problem('APPROVER_IS_REQUESTER').title).toBe('A different manager must approve');
  });

  it('leaves detail out when not given', () => {
    expect('detail' in problem('NOT_FOUND')).toBe(false);
  });
});

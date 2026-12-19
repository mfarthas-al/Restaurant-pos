import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEVICE_GRANTS,
  GRANTS,
  PERMISSIONS,
  PERMISSION_CODES,
  ROLE_CODES,
  ROLES,
  canApprove,
  grantFor,
  type PermissionCode,
} from './permissions';

const docs = resolve(import.meta.dirname, '..', '..', '..', 'docs');
const codesIn = (file: string): string[] => {
  const text = readFileSync(join(docs, file), 'utf8');
  return [...new Set([...text.matchAll(/`([a-z_]+(?:\.[a-z_]+)+)`/g)].map((m) => m[1] ?? ''))];
};
const looksLikePermission = (code: string) =>
  !code.includes('/') && !/\.(ts|md|json|html|sqlite|tsx)$/.test(code) && !code.startsWith('app.');

describe('roles (DEC-087)', () => {
  it('has four levels in strict order', () => {
    expect(ROLE_CODES.map((r) => ROLES[r].level)).toEqual([1, 2, 3, 4]);
  });
});

describe('grant matrix (doc 20)', () => {
  it('only uses known roles', () => {
    for (const code of PERMISSION_CODES) {
      for (const role of Object.keys(GRANTS[code])) expect(ROLE_CODES).toContain(role);
    }
  });

  it('gives every user permission to at least one role', () => {
    const deviceOnly = new Set(Object.values(DEVICE_GRANTS).flat());
    for (const code of PERMISSION_CODES) {
      if (deviceOnly.has(code)) continue;
      expect(Object.keys(GRANTS[code]).length, code).toBeGreaterThan(0);
    }
  });

  it('every action that can need approval has an approver at shift manager or above, and cashiers never approve', () => {
    for (const code of PERMISSION_CODES) {
      const def = PERMISSIONS[code] as { approval?: boolean };
      expect(canApprove('cashier', code), code).toBe(false);
      if (def.approval) {
        const approvers = ROLE_CODES.filter((r) => canApprove(r, code));
        expect(approvers.length, code).toBeGreaterThan(0);
        expect(
          approvers.every((r) => ROLES[r].level >= 2),
          code,
        ).toBe(true);
      }
    }
  });

  it('an action someone must ask for is always approvable by someone', () => {
    for (const code of PERMISSION_CODES) {
      const asks = ROLE_CODES.some((r) => {
        const kind = grantFor(r, code)?.kind;
        return kind === 'ask' || kind === 'ask_approve' || kind?.startsWith('do_then_ask');
      });
      if (asks)
        expect(
          ROLE_CODES.some((r) => canApprove(r, code)),
          code,
        ).toBe(true);
    }
  });

  it('single-manager carry-over is branch manager and owner only, always flagged (DEC-093)', () => {
    const g = GRANTS['business_day.carry_over.single'];
    expect(Object.keys(g).sort()).toEqual(['branch_manager', 'owner']);
    expect(g.branch_manager?.flagged).toBe(true);
    expect(g.owner?.flagged).toBe(true);
    expect(Object.keys(GRANTS['carry_over.review'])).toEqual(['owner']);
  });

  it('matches doc 20 rows that are easy to get wrong', () => {
    const allowed = (code: PermissionCode) => ROLE_CODES.filter((r) => grantFor(r, code));
    expect(allowed('business_day.close')).toEqual(['branch_manager', 'owner']);
    expect(allowed('manager.menu')).toEqual(['shift_manager', 'branch_manager', 'owner']);
    expect(allowed('menu.edit')).toEqual(['owner']);
    expect(allowed('backoffice.signin')).not.toContain('cashier');
    expect(grantFor('shift_manager', 'business_day.carry_over')?.kind).toBe('approve');
    expect(grantFor('shift_manager', 'reports.view')?.readOnly).toBe(true);
    expect(grantFor('owner', 'users.manage')?.scope).toBe('all_branches');
  });
});

describe('docs and code stay in step', () => {
  it('every permission code named in docs 18 and 20 exists', () => {
    const named = [...codesIn('18-routes.md'), ...codesIn('20-permission-matrix.md')].filter(
      looksLikePermission,
    );
    const unknown = named.filter((c) => !(c in PERMISSIONS));
    expect(unknown).toEqual([]);
  });

  it('every permission in the code is listed in doc 20', () => {
    const inDoc = new Set(codesIn('20-permission-matrix.md'));
    expect(PERMISSION_CODES.filter((c) => !inDoc.has(c))).toEqual([]);
  });
});

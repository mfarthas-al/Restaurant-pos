import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..', '..');

function workspaceDirs(): string[] {
  const dirs: string[] = [join(root, 'tooling')];
  for (const group of ['apps', 'packages']) {
    const base = join(root, group);
    if (!existsSync(base)) continue;
    for (const name of readdirSync(base, { withFileTypes: true })) {
      if (name.isDirectory()) dirs.push(join(base, name.name));
    }
  }
  return dirs.filter((d) => existsSync(join(d, 'package.json')));
}

type Pkg = { name?: string; private?: boolean; type?: string; scripts?: Record<string, string> };
const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

describe('workspace conventions (doc 22 §1.1)', () => {
  const dirs = workspaceDirs();

  it('finds the workspace packages', () => {
    expect(dirs.length).toBeGreaterThan(0);
  });

  for (const dir of dirs) {
    const pkg = read(join(dir, 'package.json')) as Pkg;
    describe(pkg.name ?? dir, () => {
      it('is a private @pos/* ES module package', () => {
        expect(pkg.name).toMatch(/^@pos\//);
        expect(pkg.private).toBe(true);
        expect(pkg.type).toBe('module');
      });

      it('has typecheck and test scripts so CI covers it', () => {
        expect(pkg.scripts?.typecheck).toBeTruthy();
        expect(pkg.scripts?.test).toBeTruthy();
      });

      it('extends the strict base tsconfig', () => {
        const tsconfig = read(join(dir, 'tsconfig.json')) as { extends?: string };
        expect(tsconfig.extends).toMatch(/tsconfig\.base\.json$/);
      });
    });
  }

  it('base tsconfig stays strict', () => {
    const base = read(join(root, 'tsconfig.base.json')) as {
      compilerOptions: Record<string, unknown>;
    };
    expect(base.compilerOptions.strict).toBe(true);
    expect(base.compilerOptions.noUncheckedIndexedAccess).toBe(true);
  });
});

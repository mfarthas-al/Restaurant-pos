import { expect, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const PASSWORD = 'demo-only-password'; // local demo value (packages/db/src/seed/demo-credentials.ts)
const MAILBOX = resolve(import.meta.dirname, '..', '..', '..', 'data', 'e2e-mailbox');
export const SHOTS = resolve(import.meta.dirname, '..', '..', '..', 'docs', 'screenshots', 'm2');

/** The latest email to `to` in the end-to-end mailbox. */
export function lastMail(to: string): string {
  const files = readdirSync(MAILBOX)
    .filter((f) => f.includes(to))
    .sort();
  const last = files.at(-1);
  if (!last) throw new Error(`No email to ${to}`);
  return readFileSync(join(MAILBOX, last), 'utf8');
}

export function codeFor(to: string): string {
  const m = lastMail(to).match(/Your code is (\d{6})/);
  if (!m?.[1]) throw new Error(`No code for ${to}`);
  return m[1];
}

export async function signIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  if (email.startsWith('dilan')) {
    await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
    await page.getByLabel('Code', { exact: true }).fill(codeFor(email));
    await page.getByRole('button', { name: 'Continue' }).click();
  }
  await expect(page.getByRole('navigation', { name: 'Back office' })).toBeVisible();
}

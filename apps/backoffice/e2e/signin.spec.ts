import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { PASSWORD, SHOTS, codeFor, lastMail, signIn } from './helpers';

test.describe('B-12 sign-in', () => {
  test('a wrong password shows one plain message and clears the password', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/signin$/);
    await page.screenshot({ path: join(SHOTS, 'B-12-sign-in.png') });
    await page.getByLabel('Email').fill('kumari@demo.pos.local');
    await page.getByLabel('Password').fill('not the password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toHaveText('Email or password is not right');
    await expect(page.getByLabel('Password')).toHaveValue('');
    await page.screenshot({ path: join(SHOTS, 'B-12-sign-in-wrong-password.png') });
  });

  test('the owner enters the emailed code, then lands in the back office', async ({ page }) => {
    await page.goto('/signin');
    await page.getByLabel('Email').fill('dilan@demo.pos.local');
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible();
    await expect(page.getByText('d****@demo.pos.local')).toBeVisible();
    await page.screenshot({ path: join(SHOTS, 'B-12-owner-code.png') });
    await page
      .getByLabel('Code', { exact: true })
      .fill('000000' === codeFor('dilan@demo.pos.local') ? '111111' : '000000');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toHaveText('That code is not right or has expired');
    await page.getByLabel('Code', { exact: true }).fill(codeFor('dilan@demo.pos.local'));
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('All branches')).toBeVisible();
    await page.screenshot({ path: join(SHOTS, 'B-12-signed-in-shell.png') });
    await expect(page.getByText('Dilan F. · Owner', { exact: true })).toBeVisible();
  });

  test('forgot password: the same answer for every email, and the emailed link sets a new password', async ({
    page,
  }) => {
    await page.goto('/signin');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await page.getByLabel('Email').fill('kumari@demo.pos.local');
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByRole('status')).toContainText(
      'If kumari@demo.pos.local has a back-office account',
    );
    await page.screenshot({ path: join(SHOTS, 'B-12-reset-sent.png') });

    const link = lastMail('kumari@demo.pos.local').match(
      /http\S+\/signin\/reset#token=[\w-]+/,
    )?.[0];
    expect(link).toBeTruthy();
    await page.goto(link!);
    await page.getByLabel('New password', { exact: true }).fill('kumari new password');
    await page.getByLabel('New password again').fill('kumari new password');
    await page.screenshot({ path: join(SHOTS, 'B-12-choose-new-password.png') });
    await page.getByRole('button', { name: 'Set the new password' }).click();
    await expect(page.getByRole('heading', { name: 'Password changed' })).toBeVisible();
    await signIn(page, 'kumari@demo.pos.local', 'kumari new password');
    // set it back for the other tests
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await page.getByLabel('Email').fill('kumari@demo.pos.local');
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByRole('status')).toBeVisible();
    await page.goto(
      lastMail('kumari@demo.pos.local').match(/http\S+\/signin\/reset#token=[\w-]+/)![0],
    );
    await page.getByLabel('New password', { exact: true }).fill(PASSWORD);
    await page.getByLabel('New password again').fill(PASSWORD);
    await page.getByRole('button', { name: 'Set the new password' }).click();
    await expect(page.getByRole('heading', { name: 'Password changed' })).toBeVisible();
  });

  test('signing out returns to the sign-in screen and the session is gone', async ({ page }) => {
    await signIn(page, 'kumari@demo.pos.local');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/signin$/);
    await page.goto('/');
    await expect(page).toHaveURL(/\/signin$/);
  });
});

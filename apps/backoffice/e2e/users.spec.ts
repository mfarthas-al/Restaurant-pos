import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { SHOTS, signIn } from './helpers';

// The M2 manual check (doc 22) on board B-08, on the seeded sample data.
const panel = (page: Page) => page.locator('section[aria-label$="details"]');
const row = (page: Page, name: string) =>
  page.getByRole('row').filter({ has: page.getByRole('button', { name, exact: true }) });
const pick = async (page: Page, name: string) => {
  await page.getByRole('button', { name, exact: true }).click();
  await expect(panel(page).getByRole('heading', { name, exact: true })).toBeVisible();
};

test.describe.serial('B-08 users and roles', () => {
  test('Kumari sees her branch with Sanduni’s locked PIN first, and unlocks it', async ({
    page,
  }) => {
    await signIn(page, 'kumari@demo.pos.local');
    await expect(page).toHaveURL(/\/users$/);
    await expect(page.getByRole('heading', { name: 'Users and roles' })).toBeVisible();
    await expect(page.getByText('Nugegoda branch')).toBeVisible();
    await expect(row(page, 'Sanduni W.').getByText('PIN locked')).toBeVisible();
    await expect(row(page, 'Ishara M.').getByText('Choosing new PIN')).toBeVisible();
    await expect(row(page, 'Tharindu K.').getByText('Deactivated')).toBeVisible();
    await expect(row(page, 'Kumari P.').getByText('Email + PIN')).toBeVisible();
    await expect(panel(page).getByRole('heading', { name: 'Sanduni W.' })).toBeVisible();
    await expect(panel(page).getByRole('status')).toHaveText(/PIN locked after 5 wrong tries/); // S-10 from settings
    await expect(
      page.getByRole('button', { name: '+ New cashier or shift manager' }),
    ).toBeVisible();
    await page.screenshot({ path: join(SHOTS, 'B-08-users-kumari.png') });

    await panel(page).getByRole('button', { name: 'Unlock and reset PIN' }).click();
    await expect(row(page, 'Sanduni W.').getByText('Choosing new PIN')).toBeVisible();
    await expect(panel(page).getByRole('status')).toContainText('the POS will ask for a new PIN');
    await expect(panel(page).getByText(/PIN reset by Kumari P\./)).toBeVisible();
    await page.screenshot({ path: join(SHOTS, 'B-08-after-reset.png') });
  });

  test('Kumari is refused for the owner and for herself, with the B-08 messages', async ({
    page,
  }) => {
    await signIn(page, 'kumari@demo.pos.local');
    await pick(page, 'Dilan F.');
    await expect(panel(page).getByText('Above what you can manage.')).toBeVisible();
    await expect(panel(page).getByRole('button', { name: /Reset PIN|Deactivate/ })).toHaveCount(0);
    await page.screenshot({ path: join(SHOTS, 'B-08-above-your-level.png') });

    await pick(page, 'Kumari P.');
    await expect(panel(page).getByText('This is you.')).toBeVisible();
    await expect(panel(page).getByText(/Change your own PIN on the POS/)).toBeVisible();
    await expect(panel(page).getByRole('button', { name: /Reset PIN|Deactivate/ })).toHaveCount(0);
    await page.screenshot({ path: join(SHOTS, 'B-08-this-is-you.png') });
  });

  test('Kumari promotes Nimal to shift manager; roles at her level stay out of reach', async ({
    page,
  }) => {
    await signIn(page, 'kumari@demo.pos.local');
    await pick(page, 'Nimal P.');
    const owner = panel(page).getByRole('button', { name: 'Owner' });
    await expect(owner).toHaveAttribute('aria-disabled', 'true');
    await expect(owner).toHaveAttribute('title', 'Only an owner can give this role');
    await expect(panel(page).getByRole('button', { name: 'Branch manager' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await panel(page).getByRole('button', { name: 'Shift manager' }).click();
    await expect(row(page, 'Nimal P.').getByText('Shift manager')).toBeVisible();
    await expect(panel(page).getByRole('button', { name: 'Shift manager' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(panel(page).getByText(/role changed by Kumari P\./)).toBeVisible();
  });

  test('the roles tab shows doc 20 in words', async ({ page }) => {
    await signIn(page, 'kumari@demo.pos.local');
    await page.getByRole('button', { name: 'Roles and limits' }).click();
    await expect(page.getByRole('heading', { name: 'What each role can do' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Shift manager' })).toBeVisible();
    await expect(page.getByText('Approvals need a second person.')).toBeVisible();
    const discounts = page.getByRole('row', { name: /^Discounts/ });
    await expect(discounts).toContainText('Presets only');
    await expect(discounts).toContainText('Up to 20%');
    await expect(
      page.getByRole('rowheader', { name: 'Paid-out over Rs 2,000 · safe drop' }),
    ).toBeVisible();
    await page.screenshot({ path: join(SHOTS, 'B-08-roles-and-limits.png'), fullPage: true });
  });

  test('a new cashier is added and chooses their PIN on the till', async ({ page }) => {
    await signIn(page, 'kumari@demo.pos.local');
    await page.getByRole('button', { name: '+ New cashier or shift manager' }).click();
    const form = page.locator('section[aria-label="New user"]');
    await expect(form.getByRole('button', { name: 'Branch manager' })).toHaveCount(0);
    await form.getByLabel('Name').fill('Amali R.');
    await page.screenshot({ path: join(SHOTS, 'B-08-new-user.png') });
    await form.getByRole('button', { name: 'Add user' }).click();
    await expect(row(page, 'Amali R.').getByText('Choosing new PIN')).toBeVisible();
    await expect(panel(page).getByText(/added by Kumari P\./)).toBeVisible();
  });

  test('Dilan (owner, with the emailed code) resets Kumari’s PIN; deactivating and reactivating asks for a new PIN', async ({
    page,
  }) => {
    await signIn(page, 'dilan@demo.pos.local');
    await expect(page.getByRole('button', { name: '+ New user' })).toBeVisible();
    await pick(page, 'Kumari P.');
    await panel(page).getByRole('button', { name: 'Reset PIN' }).click();
    const dialog = page.getByRole('dialog', { name: 'Reset Kumari P.’s PIN?' });
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: join(SHOTS, 'B-08-owner-reset-confirm.png') });
    await dialog.getByRole('button', { name: 'Reset PIN' }).click();
    await expect(row(page, 'Kumari P.').getByText('Choosing new PIN')).toBeVisible();
    await expect(panel(page).getByText(/PIN reset by Dilan F\./)).toBeVisible();

    await pick(page, 'Dilan F.');
    await expect(panel(page).getByText('This is you.')).toBeVisible();
    await expect(panel(page).getByRole('button', { name: 'Reset my own PIN' })).toBeVisible();

    await pick(page, 'Ruwan S.');
    await panel(page).getByRole('button', { name: 'Deactivate' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
    await expect(row(page, 'Ruwan S.').getByText('Deactivated')).toBeVisible();
    await panel(page).getByRole('button', { name: 'Reactivate' }).click();
    await expect(row(page, 'Ruwan S.').getByText('Choosing new PIN')).toBeVisible();
    await expect(
      panel(page).getByText(/reactivated · must choose a new PIN by Dilan F\./),
    ).toBeVisible();
    await page.screenshot({ path: join(SHOTS, 'B-08-owner-view.png') });
  });
});

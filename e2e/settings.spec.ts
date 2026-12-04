import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { API, apiRegister, expect, loginViaUi, PASSWORD, test } from './fixtures';
import { signInWithDemoData } from './helpers';

const PROTOTYPE = readFileSync(new URL('./fixtures-data/prototype-v2.json', import.meta.url));

async function openSettings(page: Page) {
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
}
/** Waits for the list to settle (the header says "0 transactions" while loading), then asserts the count. */
const expectTxnCount = async (page: Page, text: string) => {
  await page.goto('/transactions');
  await expect(page.getByRole('heading', { name: 'Transactions', level: 1 })).toBeVisible();
  await expect(page.getByText(/^\d+ transactions?$/).first()).toHaveText(text);
};

test.describe('settings', () => {
  test('TC-SET-01 export backup downloads a v3 JSON with every entity', async ({
    page,
    request,
  }) => {
    await signInWithDemoData(page, request);
    await openSettings(page);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export Backup' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^moneywise-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const body = JSON.parse(readFileSync((await download.path()) as string, 'utf8'));
    expect(body).toMatchObject({ app: 'moneywise', backupVersion: 3 });
    for (const k of [
      'categories',
      'transactions',
      'budgets',
      'bills',
      'billPayments',
      'goals',
      'goalContributions',
    ])
      expect(Array.isArray(body[k]), k).toBe(true);
    expect(body.transactions).toHaveLength(39);
  });

  test('TC-SET-02 restore a valid backup replaces the data (export → clear → restore)', async ({
    page,
    request,
  }) => {
    await signInWithDemoData(page, request);
    await openSettings(page);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export Backup' }).click(),
    ]);
    const file = readFileSync((await download.path()) as string);

    await page.getByRole('button', { name: 'Clear Finance Data' }).click();
    await page.getByLabel(/type delete/i).fill('DELETE');
    await page.getByRole('button', { name: 'Delete everything' }).click();
    await expect(page.getByText(/Finance data cleared/)).toBeVisible();
    await expectTxnCount(page, '0 transactions');

    await openSettings(page);
    await page
      .getByLabel('Backup file')
      .setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: file });
    await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
    await expect(page.getByText('Backup restored: 39 transactions')).toBeVisible();
    await expectTxnCount(page, '39 transactions');
  });

  test('TC-SET-03 a corrupted file shows an error and changes nothing', async ({
    page,
    request,
  }) => {
    await signInWithDemoData(page, request);
    await openSettings(page);
    await page.getByLabel('Backup file').setInputFiles({
      name: 'bad.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"app":"moneywise", oops'),
    });
    await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
    await expect(page.getByRole('alert')).toContainText('Nothing was changed');
    await expectTxnCount(page, '39 transactions');
  });

  test('TC-SET-04 a prototype (v2) backup is restored and mapped', async ({ page, request }) => {
    await signInWithDemoData(page, request);
    await openSettings(page);
    await page
      .getByLabel('Backup file')
      .setInputFiles({ name: 'prototype.json', mimeType: 'application/json', buffer: PROTOTYPE });
    await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click();
    await expect(page.getByText('Backup restored: 38 transactions')).toBeVisible();
    await expectTxnCount(page, '38 transactions');
    await page.goto('/bills');
    await expect(page.getByText('Airtel Wifi Bill')).toBeVisible();
    await expect(page.getByText('Subscriptions').first()).toBeVisible();
  });

  test('TC-SET-05 clear finance data needs DELETE and keeps categories', async ({
    page,
    request,
  }) => {
    await signInWithDemoData(page, request);
    await openSettings(page);
    await page.getByRole('button', { name: 'Clear Finance Data' }).click();
    const confirm = page.getByRole('button', { name: 'Delete everything' });
    await expect(confirm).toBeDisabled();
    await page.getByLabel(/type delete/i).fill('delete');
    await expect(confirm).toBeDisabled();
    await page.getByLabel(/type delete/i).fill('DELETE');
    await confirm.click();
    await expect(page.getByText(/Finance data cleared/)).toBeVisible();
    await expectTxnCount(page, '0 transactions');
    await page.goto('/categories');
    await expect(page.getByText('Groceries').first()).toBeVisible();
  });

  test('TC-SET-06 reset to demo needs RESET and loads the demo dataset', async ({
    page,
    request,
  }) => {
    const s = await apiRegister(request);
    await loginViaUi(page, s.email);
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    await openSettings(page);
    await page.getByRole('button', { name: 'Reset to Demo Data' }).click();
    await page.getByLabel(/type reset/i).fill('RESET');
    await page.getByRole('dialog').getByRole('button', { name: 'Reset to demo' }).click();
    await expect(page.getByText('Demo data loaded')).toBeVisible();
    await expectTxnCount(page, '39 transactions');
  });

  test('TC-SET-07 System Health shows API and database as Healthy', async ({ page, request }) => {
    await signInWithDemoData(page, request);
    await openSettings(page);
    const card = page
      .getByRole('heading', { name: 'System Health' })
      .locator('xpath=ancestor::div[contains(@class,"rounded-card")][1]');
    await expect(card.getByText('Healthy')).toHaveCount(2);
    await expect(card.getByText('Nov 11, 2026')).toBeVisible();
    await card.getByRole('button', { name: 'Refresh' }).click();
    await expect(card.getByText('Healthy')).toHaveCount(2);
  });

  test('TC-SET-08 change password: old password required; old password stops working', async ({
    page,
    request,
  }) => {
    const s = await apiRegister(request);
    await loginViaUi(page, s.email);
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    await openSettings(page);
    await page.getByRole('button', { name: 'Change Password' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Current password').fill('not-the-password');
    await dialog.getByLabel(/New password/).fill('a-brand-new-pass');
    await dialog.getByRole('button', { name: 'Change Password' }).click();
    await expect(dialog.getByText('Current password is incorrect')).toBeVisible();

    await dialog.getByLabel('Current password').fill(PASSWORD);
    await dialog.getByRole('button', { name: 'Change Password' }).click();
    await expect(page.getByText(/Password changed/)).toBeVisible();

    const old = await request.post(`${API}/auth/login`, {
      data: { email: s.email, password: PASSWORD },
    });
    expect(old.status()).toBe(401);
    const fresh = await request.post(`${API}/auth/login`, {
      data: { email: s.email, password: 'a-brand-new-pass' },
    });
    expect(fresh.status()).toBe(200);
  });
});

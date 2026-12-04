import type { Page } from '@playwright/test';
import { apiRegister, expect, loginViaUi, test } from './fixtures';

async function openCategories(page: Page, email: string) {
  await loginViaUi(page, email);
  await page.getByRole('link', { name: 'Categories' }).first().click();
  await expect(page.getByRole('heading', { name: 'Categories', level: 1 })).toBeVisible();
}

test.describe('categories', () => {
  test('TC-CAT-01 create an expense category; it is listed and offered in the transaction form', async ({
    page,
    request,
  }) => {
    const { email } = await apiRegister(request);
    await openCategories(page, email);
    await expect(page.getByRole('tab', { name: 'Expense (12)' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Income (5)' })).toBeVisible();

    await page.getByRole('button', { name: 'New Category' }).click();
    const d = page.getByRole('dialog', { name: 'New Category' });
    await d.getByLabel('Name').fill('Pet Care');
    await d.getByLabel('Icon').selectOption('paw-print');
    await d.getByRole('button', { name: 'Create Category' }).click();
    await expect(d).toBeHidden();
    await expect(page.getByRole('list', { name: 'expense categories' })).toContainText('Pet Care');
    await expect(page.getByRole('tab', { name: 'Expense (13)' })).toBeVisible();

    await page.getByRole('link', { name: 'Transactions' }).first().click();
    await page.locator('header').getByRole('button', { name: 'Add Transaction' }).click();
    await expect(
      page.getByRole('dialog').getByLabel('Category').locator('option', { hasText: 'Pet Care' }),
    ).toHaveCount(1);
  });

  test('TC-CAT-02 duplicate name → error on the field', async ({ page, request }) => {
    const { email } = await apiRegister(request);
    await openCategories(page, email);
    await page.getByRole('button', { name: 'New Category' }).click();
    const d = page.getByRole('dialog', { name: 'New Category' });
    await d.getByLabel('Name').fill('Groceries');
    await d.getByRole('button', { name: 'Create Category' }).click();
    await expect(d.getByText('A category with this name already exists')).toBeVisible();
  });

  test('TC-CAT-03 New Category: icon placeholder and a preview that shows an icon, never "Tags"', async ({
    page,
    request,
  }) => {
    const { email } = await apiRegister(request);
    await openCategories(page, email);
    await page.getByRole('button', { name: 'New Category' }).click();
    const d = page.getByRole('dialog', { name: 'New Category' });
    await expect(d.getByLabel('Icon')).toHaveValue('');
    await expect(d.getByLabel('Icon').locator('option').first()).toHaveText('Select an icon');
    await expect(d.getByTestId('category-preview-avatar').locator('svg')).toBeVisible();
    await expect(d.getByText(/tags/i)).toHaveCount(0);
  });

  test('TC-CAT-04 colour picker: unused first, used flagged, no reserved green/red', async ({
    page,
    request,
  }) => {
    const { email } = await apiRegister(request);
    await openCategories(page, email);
    await page.getByRole('button', { name: 'New Category' }).click();
    const d = page.getByRole('dialog', { name: 'New Category' });
    const labels = await d
      .getByRole('radio')
      .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
    expect(labels).toHaveLength(24);
    const firstUsed = labels.findIndex((l) => l.includes('(in use)'));
    expect(firstUsed).toBeGreaterThan(0);
    expect(labels.slice(firstUsed).every((l) => l.includes('(in use)'))).toBe(true); // used all last
    expect(labels.some((l) => l.startsWith('#16A34A') || l.startsWith('#DC2626'))).toBe(false);
  });

  test('TC-CAT-05 a category in use cannot be deleted; TC-CAT-06 an unused one can', async ({
    page,
    request,
  }) => {
    const { email, add } = await apiRegister(request);
    await add({ title: 'Lunch', amount: 100, category: 'Food Orders', txnDate: '2026-11-01' });
    await openCategories(page, email);

    await page.getByRole('button', { name: 'Delete Food Orders' }).click();
    const blocked = page.getByRole('dialog', { name: 'Category in use' });
    await expect(blocked).toContainText('1 transaction');
    await expect(blocked).toContainText(/reassign/i);
    await blocked.getByText('Close', { exact: true }).click();
    await expect(page.getByRole('list', { name: 'expense categories' })).toContainText(
      'Food Orders',
    );

    await page.getByRole('button', { name: 'Delete Subscriptions' }).click();
    await page
      .getByRole('dialog', { name: 'Delete category?' })
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(page.getByRole('list', { name: 'expense categories' })).not.toContainText(
      'Subscriptions',
    );
  });

  test('TC-CAT-05 reassign: choose a category, transactions move, the old one is deleted', async ({
    page,
    request,
  }) => {
    const { email, add } = await apiRegister(request);
    await add({ title: 'Lunch', amount: 100, category: 'Food Orders', txnDate: '2026-11-01' });
    await add({ title: 'Dinner', amount: 200, category: 'Food Orders', txnDate: '2026-11-02' });
    await openCategories(page, email);

    await page.getByRole('button', { name: 'Delete Food Orders' }).click();
    const dialog = page.getByRole('dialog', { name: 'Category in use' });
    await expect(dialog).toContainText('2 transactions');
    await expect(dialog.getByRole('button', { name: 'Reassign & delete' })).toBeDisabled();
    await dialog.getByLabel('Move everything to').selectOption({ label: 'Groceries' });
    await dialog.getByRole('button', { name: 'Reassign & delete' }).click();
    await expect(page.getByText(/Reassigned to "Groceries"/)).toBeVisible();

    const list = page.getByRole('list', { name: 'expense categories' });
    await expect(list).not.toContainText('Food Orders');
    await expect(list.getByRole('listitem').filter({ hasText: 'Groceries' })).toContainText(
      '2 transactions',
    );
  });
});

import type { Page } from '@playwright/test';
import { API, apiRegister, expect, loginViaUi, test } from './fixtures';

const modal = (page: Page, name: string) => page.getByRole('dialog', { name });

async function openTransactions(page: Page, email: string) {
  await loginViaUi(page, email);
  await page.getByRole('link', { name: 'Transactions' }).first().click();
  await expect(page.getByRole('heading', { name: 'Transactions', level: 1 })).toBeVisible();
}

async function addViaUi(
  page: Page,
  v: { title: string; amount: string; category: string; income?: boolean },
) {
  await page.locator('header').getByRole('button', { name: 'Add Transaction' }).click();
  const d = modal(page, 'Add Transaction');
  if (v.income) await d.getByRole('button', { name: /Income/ }).click();
  await d.getByLabel('Title').fill(v.title);
  await d.getByLabel('Amount').fill(v.amount);
  await d.getByLabel('Category').selectOption({ label: v.category });
  await d.getByRole('button', { name: 'Add Transaction' }).click();
  await expect(d).toBeHidden();
}

test.describe('add / edit / delete', () => {
  test('TC-TXN-01 add ₹505 Food Orders; listed, totals update, date defaults to the server today', async ({
    page,
    request,
  }) => {
    const { email } = await apiRegister(request);
    await openTransactions(page, email);
    await expect(page.getByText(/No transactions yet/)).toBeVisible();

    await page.locator('header').getByRole('button', { name: 'Add Transaction' }).click();
    await expect(modal(page, 'Add Transaction').getByLabel('Date')).toHaveValue('2026-11-11');
    await modal(page, 'Add Transaction').getByRole('button', { name: 'Cancel' }).click();

    await addViaUi(page, { title: 'Merry World snacks', amount: '505', category: 'Food Orders' });
    const row = page.getByRole('listitem').filter({ hasText: 'Merry World snacks' });
    await expect(row).toContainText('Food Orders');
    await expect(row).toContainText('-₹505');
    await expect(row).toContainText('Nov 11, 2026');
    await expect(page.getByTestId('stat-expenses')).toContainText('₹505');
    await expect(page.getByText('1 transaction', { exact: true })).toBeVisible();
  });

  test('TC-TXN-02 / TC-TXN-03 validation messages', async ({ page, request }) => {
    const { email } = await apiRegister(request);
    await openTransactions(page, email);
    await page.locator('header').getByRole('button', { name: 'Add Transaction' }).click();
    const d = modal(page, 'Add Transaction');
    await d.getByLabel('Title').fill('x');
    await d.getByLabel('Amount').fill('0');
    await d.getByRole('button', { name: 'Add Transaction' }).click();
    await expect(d.getByText('Must be greater than 0')).toBeVisible();
    await expect(d.getByText('Category is required')).toBeVisible();
    await d.getByLabel('Amount').fill('-4');
    await d.getByRole('button', { name: 'Add Transaction' }).click();
    await expect(d.getByText('Must be greater than 0')).toBeVisible();
  });

  test('TC-TXN-04 Income lists only income categories', async ({ page, request }) => {
    const { email } = await apiRegister(request);
    await openTransactions(page, email);
    await page.locator('header').getByRole('button', { name: 'Add Transaction' }).click();
    const d = modal(page, 'Add Transaction');
    await d.getByRole('button', { name: /Income/ }).click();
    const options = await d.getByLabel('Category').locator('option').allTextContents();
    expect(options).toEqual([
      'Select category',
      'Freelance',
      'Gifts',
      'Investments',
      'Other Income',
      'Salary',
    ]);
  });

  test('TC-TXN-05 edit amount; list and totals update', async ({ page, request }) => {
    const { email, add } = await apiRegister(request);
    await add({ title: 'Lunch', amount: 100, category: 'Food Orders', txnDate: '2026-11-01' });
    await openTransactions(page, email);
    await page.getByRole('button', { name: 'Actions for Lunch' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const d = modal(page, 'Edit Transaction');
    await expect(d.getByLabel('Amount')).toHaveValue('100');
    await d.getByLabel('Amount').fill('250');
    await d.getByRole('button', { name: 'Save Changes' }).click();
    await expect(d).toBeHidden();
    await expect(page.getByRole('listitem').filter({ hasText: 'Lunch' })).toContainText('-₹250');
    await expect(page.getByTestId('stat-expenses')).toContainText('₹250');
  });

  test('TC-TXN-06 delete asks for confirmation; Cancel keeps it, Delete removes it and reduces totals', async ({
    page,
    request,
  }) => {
    const { email, add } = await apiRegister(request);
    await add({ title: 'Keep me', amount: 40, category: 'Groceries', txnDate: '2026-11-01' });
    await add({ title: 'Remove me', amount: 60, category: 'Groceries', txnDate: '2026-11-02' });
    await openTransactions(page, email);
    await expect(page.getByTestId('stat-expenses')).toContainText('₹100');

    await page.getByRole('button', { name: 'Actions for Remove me' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const d = modal(page, 'Delete transaction?');
    await d.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Remove me')).toBeVisible();

    await page.getByRole('button', { name: 'Actions for Remove me' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await d.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText('Remove me')).toHaveCount(0);
    await expect(page.getByTestId('stat-expenses')).toContainText('₹40');
  });

  test('TC-TXN-14 ₹1,234.56 is exact in the list and in the edit form', async ({
    page,
    request,
  }) => {
    const { email } = await apiRegister(request);
    await openTransactions(page, email);
    await addViaUi(page, { title: 'Decimal', amount: '1234.56', category: 'Groceries' });
    await expect(page.getByRole('listitem').filter({ hasText: 'Decimal' })).toContainText(
      '-₹1,234.56',
    );
    await page.getByRole('button', { name: 'Actions for Decimal' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await expect(modal(page, 'Edit Transaction').getByLabel('Amount')).toHaveValue('1234.56');
  });

  test('TC-SEC-04 a <script> title is shown as text and never executed', async ({
    page,
    request,
  }) => {
    const { email } = await apiRegister(request);
    await page.addInitScript(() => {
      (window as unknown as { __pwned?: boolean }).__pwned = undefined;
    });
    await openTransactions(page, email);
    await addViaUi(page, {
      title: '<script>window.__pwned=true</script>',
      amount: '5',
      category: 'Groceries',
    });
    await expect(page.getByText('<script>window.__pwned=true</script>')).toBeVisible();
    expect(
      await page.evaluate(() => (window as unknown as { __pwned?: boolean }).__pwned),
    ).toBeUndefined();
  });
});

test.describe('filters and pagination', () => {
  test('TC-TXN-07/08/09 search, type and date range', async ({ page, request }) => {
    const { email, add } = await apiRegister(request);
    await add({
      type: 'INCOME',
      title: 'Sep Salary',
      amount: 1000,
      category: 'Salary',
      txnDate: '2026-09-01',
    });
    await add({
      title: 'Petrol for car',
      amount: 100,
      category: 'Transportation',
      txnDate: '2026-09-12',
    });
    await add({ title: 'Milk', amount: 50, category: 'Groceries', txnDate: '2026-09-15' });
    await add({ title: 'Taxi', amount: 30, category: 'Transportation', txnDate: '2026-09-20' });
    await openTransactions(page, email);
    const items = page.getByRole('list', { name: 'Transactions' }).getByRole('listitem');
    await expect(items).toHaveCount(4);

    await page.getByLabel('Search transactions').fill('Petrol');
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText('Petrol for car');
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(items).toHaveCount(4);

    await page.getByLabel('Type').selectOption('INCOME');
    await expect(items).toHaveCount(1);
    await expect(page.getByTestId('stat-shown')).toContainText('1');
    await expect(page.getByTestId('stat-income')).toContainText('₹1,000');
    await page.getByRole('button', { name: 'Clear filters' }).click();

    await page.locator('#txn-from').fill('2026-09-01');
    await page.locator('#txn-to').fill('2026-09-15');
    await expect(items).toHaveCount(3);
    await expect(page.getByText('Taxi')).toHaveCount(0);
  });

  test('TC-TXN-10 more than 25 transactions paginate', async ({ page, request }) => {
    const { email, add } = await apiRegister(request);
    for (let i = 1; i <= 27; i++) {
      await add({
        title: `Bulk ${String(i).padStart(2, '0')}`,
        amount: 10,
        category: 'Groceries',
        txnDate: `2026-09-${String((i % 28) + 1).padStart(2, '0')}`,
      });
    }
    await openTransactions(page, email);
    const items = page.getByRole('list', { name: 'Transactions' }).getByRole('listitem');
    await expect(items).toHaveCount(25);
    const nav = page.getByRole('navigation', { name: 'Pagination' });
    await expect(nav).toContainText('Page 1 of 2');
    await nav.getByRole('button', { name: 'Next' }).click();
    await expect(items).toHaveCount(2);
    await expect(nav).toContainText('Page 2 of 2');
  });
});

test.describe('CSV', () => {
  test('TC-TXN-11 export downloads a CSV with the right columns and rows', async ({
    page,
    request,
  }) => {
    const { email, add } = await apiRegister(request);
    await add({
      type: 'INCOME',
      title: 'Pay',
      amount: 1000,
      category: 'Salary',
      txnDate: '2026-09-01',
    });
    await add({
      title: 'Milk',
      amount: 60,
      category: 'Groceries',
      txnDate: '2026-09-02',
      note: 'fresh',
    });
    await openTransactions(page, email);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export CSV/ }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('moneywise-transactions-2026-11-11.csv');
    const { readFile } = await import('node:fs/promises');
    const text = await readFile((await download.path()) as string, 'utf8');
    expect(text.trim().split('\r\n')).toEqual([
      'date,type,category,title,amount,note',
      '2026-09-02,expense,Groceries,Milk,60,fresh',
      '2026-09-01,income,Salary,Pay,1000,',
    ]);
  });

  test('TC-TXN-12 import 10 valid rows → summary, rows listed', async ({ page, request }) => {
    const { email } = await apiRegister(request);
    await openTransactions(page, email);
    const rows = Array.from(
      { length: 10 },
      (_, i) =>
        `2026-09-${String(i + 1).padStart(2, '0')},expense,Groceries,Imported ${i + 1},${i + 1}0,`,
    );
    await page.getByRole('button', { name: /Import CSV/ }).click();
    const d = modal(page, 'Import Transactions');
    await d.getByLabel('CSV file').setInputFiles({
      name: 'ten.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(`date,type,category,title,amount,note\n${rows.join('\n')}\n`),
    });
    await d.getByRole('button', { name: 'Import' }).click();
    await expect(d.getByRole('status')).toContainText('10 imported · 0 skipped · 0 failed');
    await d.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByTestId('stat-shown')).toContainText('10');
  });

  test('TC-TXN-13 import with 2 invalid rows → valid rows imported, errors listed', async ({
    page,
    request,
  }) => {
    const { email } = await apiRegister(request);
    await openTransactions(page, email);
    await page.getByRole('button', { name: /Import CSV/ }).click();
    const d = modal(page, 'Import Transactions');
    await d.getByLabel('CSV file').setInputFiles({
      name: 'mixed.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'date,type,category,title,amount,note\n' +
          '2026-09-01,expense,Groceries,Good,10,\n' +
          '2026-09-02,expense,Groceries,Bad amount,abc,\n' +
          '2026-09-03,expense,Nope,Unknown cat,5,\n' +
          '2026-09-04,income,Salary,Good 2,20,\n',
      ),
    });
    await d.getByRole('button', { name: 'Import' }).click();
    await expect(d.getByRole('status')).toContainText('2 imported · 0 skipped · 2 failed');
    const table = d.getByRole('table');
    await expect(table).toContainText('amount');
    await expect(table).toContainText('Unknown category "Nope"');
    await d.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByTestId('stat-shown')).toContainText('2');
  });

  test('import with "create missing categories" creates the category', async ({
    page,
    request,
  }) => {
    const { email, headers } = await apiRegister(request);
    await openTransactions(page, email);
    await page.getByRole('button', { name: /Import CSV/ }).click();
    const d = modal(page, 'Import Transactions');
    await d.getByLabel('CSV file').setInputFiles({
      name: 'cat.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'date,type,category,title,amount,note\n2026-09-01,expense,Pet Care,Vet,500,\n',
      ),
    });
    await d.getByLabel('Create missing categories').check();
    await d.getByRole('button', { name: 'Import' }).click();
    await expect(d.getByRole('status')).toContainText('1 imported');
    const cats = (await (await request.get(`${API}/categories`, { headers })).json()) as {
      data: { name: string }[];
    };
    expect(cats.data.map((c) => c.name)).toContain('Pet Care');
  });
});

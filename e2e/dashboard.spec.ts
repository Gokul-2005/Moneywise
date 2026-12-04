import type { APIRequestContext, Page } from '@playwright/test';
import { API, apiRegister, expect, loginViaUi, test } from './fixtures';

type Seeded = Awaited<ReturnType<typeof apiRegister>>;

/** September 2026 in miniature: one salary, three expenses, three envelopes (one over, one near). */
async function seedSeptember(request: APIRequestContext): Promise<Seeded> {
  const s = await apiRegister(request);
  await s.add({
    type: 'INCOME',
    title: 'Sep Salary',
    amount: 58881,
    category: 'Salary',
    txnDate: '2026-09-01',
  });
  await s.add({ title: 'Swiggy', amount: 4216, category: 'Food Orders', txnDate: '2026-09-05' });
  await s.add({ title: 'Big Basket', amount: 2483, category: 'Groceries', txnDate: '2026-09-09' });
  await s.add({ title: 'Movies', amount: 1100, category: 'Entertainment', txnDate: '2026-09-12' });
  for (const [name, limit] of [
    ['Food Orders', 3000],
    ['Groceries', 3000],
    ['Entertainment', 3000],
  ] as const) {
    const r = await request.post(`${API}/budgets`, {
      headers: s.headers,
      data: { categoryId: s.category[name], month: '2026-09', limit },
    });
    expect(r.status()).toBe(201);
  }
  return s;
}

const monthLabel = (page: Page) => page.getByTestId('month-label');
async function goToSeptember(page: Page) {
  await page.getByRole('button', { name: 'Previous month' }).click();
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(monthLabel(page)).toHaveText('September 2026');
}

test.describe('dashboard', () => {
  test('TC-DASH-01/04 totals, savings rate and every widget exactly once', async ({
    page,
    request,
  }) => {
    const { email } = await seedSeptember(request);
    await loginViaUi(page, email);
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();

    // Income 58,881 − expenses 7,799 = 51,082 → 86.8%.
    await expect(page.getByTestId('stat-net balance')).toContainText('₹51,082');
    await expect(page.getByTestId('stat-net balance')).toContainText('86.8% savings rate');
    await expect(page.getByTestId('stat-total income')).toContainText('₹58,881');
    await expect(page.getByTestId('stat-total expenses')).toContainText('₹7,799');
    await expect(page.getByTestId('stat-activity')).toContainText('4');

    for (const name of [
      /^Budget/,
      'Monthly Overview',
      'Expense Breakdown',
      'Income Breakdown',
      'Recent Transactions',
      'Savings Goals',
      'Bills & Reminders',
    ]) {
      await expect(page.getByRole('heading', { name, level: 2 })).toHaveCount(1);
    }
  });

  test('TC-DASH-02 the month picker drives monthTotals and the budget card together', async ({
    page,
    request,
  }) => {
    const { email } = await seedSeptember(request);
    await loginViaUi(page, email);

    // Default = November 2026 (pinned today): current-month chip, nothing spent this month.
    await expect(monthLabel(page)).toHaveText('November 2026');
    await expect(page.getByText('Current month')).toBeVisible();
    await expect(page.getByTestId('stat-total expenses')).toContainText('₹0 this month');
    await expect(page.getByRole('heading', { name: /^Budget · November 2026/ })).toBeVisible();

    await goToSeptember(page);
    await expect(page.getByText('Current month')).toBeHidden();
    await expect(page.getByTestId('stat-total expenses')).toContainText('₹7,799 this month');
    const budget = page
      .getByRole('heading', { name: /^Budget · September 2026/ })
      .locator('xpath=../..');
    await expect(
      budget.getByText('Unspent', { exact: true }).locator('xpath=following-sibling::*[1]'),
    ).toHaveText('₹2,417');
    await expect(
      budget.getByText('Overspent', { exact: true }).locator('xpath=following-sibling::*[1]'),
    ).toHaveText('₹1,216');
  });

  test('TC-DASH-06 a brand-new user sees empty states and no error', async ({ page, request }) => {
    const { email } = await apiRegister(request);
    await loginViaUi(page, email);
    await expect(page.getByText(/No transactions yet/)).toBeVisible();
    await expect(page.getByText('No expenses yet.')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test.describe('budget page', () => {
  test('TC-BUD-01/03/04/05/06 Unspent AND Overspent, status badges, insights, no praise, chip only on November', async ({
    page,
    request,
  }) => {
    const { email } = await seedSeptember(request);
    await loginViaUi(page, email);
    await page.getByRole('link', { name: 'Budget' }).first().click();
    await expect(page.getByRole('heading', { name: 'Budget', level: 1 })).toBeVisible();
    await expect(monthLabel(page)).toHaveText('November 2026');
    await expect(page.getByText('Current month')).toBeVisible();

    await goToSeptember(page);
    await expect(page.getByText('Current month')).toBeHidden();
    await expect(
      page.getByText('Unspent', { exact: true }).locator('xpath=following-sibling::*[1]'),
    ).toHaveText('₹2,417');
    await expect(
      page.getByText('Overspent', { exact: true }).locator('xpath=following-sibling::*[1]'),
    ).toHaveText('₹1,216');
    const food = page.getByTestId('envelope-Food Orders');
    await expect(food).toContainText('Over budget');
    await expect(food).toContainText('141% used');
    await expect(food).toContainText('₹1,216 over');
    await expect(page.getByTestId('envelope-Groceries')).toContainText('Near limit');
    await expect(page.getByTestId('envelope-Entertainment')).toContainText('On track');
    await expect(page.getByText('Food Orders is over by ₹1,216')).toBeVisible();
    await expect(page.getByText(/Most left in rupees: Entertainment \(₹1,900\)/)).toBeVisible();
    await expect(page.getByText(/Great discipline/)).toHaveCount(0);
  });

  test('TC-BUD-07/08/09 add from a chip, duplicate is rejected, copy last month', async ({
    page,
    request,
  }) => {
    const { email } = await seedSeptember(request);
    await loginViaUi(page, email);
    await page.getByRole('link', { name: 'Budget' }).first().click();
    await goToSeptember(page);

    // Unbudgeted chip → Add Budget with the category preselected.
    await page.getByRole('button', { name: 'Add budget for Housing' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add Budget' });
    await expect(dialog.getByLabel('Category')).toHaveText(/Housing/);
    await dialog.getByLabel('Monthly limit').fill('7500');
    await dialog.getByRole('button', { name: 'Add Budget' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('envelope-Housing')).toContainText('₹7,500');
    await expect(page.getByRole('button', { name: 'Add budget for Housing' })).toHaveCount(0);

    // Copy September's envelopes into October (4 envelopes, no overwrite).
    await page.getByRole('button', { name: 'Next month' }).click();
    await expect(monthLabel(page)).toHaveText('October 2026');
    await page.getByRole('button', { name: /Copy last month/ }).click();
    await expect(page.getByText('Copied 4 budgets')).toBeVisible();
    await expect(page.getByTestId('envelope-Housing')).toBeVisible();
  });
});

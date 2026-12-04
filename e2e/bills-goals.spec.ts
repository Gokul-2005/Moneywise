import { API, apiRegister, expect, loginViaUi, test } from './fixtures';

test.describe('bills', () => {
  test('TC-BILL-02/03 overdue bill → Mark as Paid advances the date and adds the expense', async ({
    page,
    request,
  }) => {
    const { email, headers, category } = await apiRegister(request);
    const created = await request.post(`${API}/bills`, {
      headers,
      data: {
        name: 'Airtel Wifi Bill',
        amount: 883,
        categoryId: category['Subscriptions'],
        frequency: 'MONTHLY',
        nextDueDate: '2026-10-17',
        reminderDays: 3,
      },
    });
    expect(created.status()).toBe(201);

    await loginViaUi(page, email);
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    await page.goto('/bills');
    await expect(page.getByRole('heading', { name: 'Bills & Reminders', level: 1 })).toBeVisible();
    await expect(page.getByTestId('stat-overdue')).toContainText('1');
    await expect(page.getByTestId('stat-total unpaid')).toContainText('₹883');
    await expect(page.getByText('Overdue by 25 days')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Overdue (1)' })).toBeVisible();

    await page.getByRole('button', { name: 'Mark as Paid: Airtel Wifi Bill' }).click();
    const dialog = page.getByRole('dialog', { name: 'Mark as Paid' });
    await expect(dialog.getByLabel('Paid on')).toHaveValue('2026-11-11');
    await dialog.getByRole('button', { name: 'Confirm payment' }).click();

    await expect(page.getByText('Due in 6 days')).toBeVisible();
    await expect(page.getByTestId('stat-total unpaid')).toContainText('₹0');
    await expect(page.getByRole('tab', { name: 'Paid (1)' })).toBeVisible();

    await page.goto('/transactions');
    await expect(page.getByText('Airtel Wifi Bill')).toBeVisible();
  });
});

test.describe('goals', () => {
  test('TC-GOAL-01/02/03 new goal is At Risk; contributing ₹10,000 shows 10%', async ({
    page,
    request,
  }) => {
    const { email } = await apiRegister(request);
    await loginViaUi(page, email);
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    await page.goto('/goals');
    await expect(page.getByText(/No savings goals yet/)).toBeVisible();

    await page.getByRole('button', { name: 'New Goal' }).first().click();
    const form = page.getByRole('dialog', { name: 'New Goal' });
    await form.getByLabel('Goal name').fill('Bike Down Payment');
    await form.getByLabel('Target amount').fill('100000');
    await form.getByLabel('Target date').fill('2026-12-31');
    await form.getByRole('button', { name: 'Create Goal' }).click();

    const card = page.getByTestId('goal-Bike Down Payment');
    await expect(card).toContainText('50 days left');
    await expect(card).toContainText('₹60,000/mo needed');
    await expect(card).toContainText('At risk');
    await expect(page.getByTestId('stat-needs attention')).toContainText('1');

    await page.getByRole('button', { name: 'Contribute to Bike Down Payment' }).click();
    const dialog = page.getByRole('dialog', { name: 'Contribute' });
    await dialog.getByLabel('Amount').fill('10000');
    await dialog.getByRole('button', { name: 'Save contribution' }).click();
    await expect(card).toContainText('10.0%');
    await expect(card).toContainText('History (1)');
  });
});

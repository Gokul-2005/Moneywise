import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';

export const API = 'http://127.0.0.1:4100/api/v1';
export const PASSWORD = 'password123';

let n = 0;
export const uniqueEmail = (prefix = 'e2e') => `${prefix}${Date.now()}${++n}@example.com`;

export const test = base.extend({
  page: async ({ page }, use) => {
    // docs/06: pin the browser clock to the reference date for every e2e test.
    await page.clock.setFixedTime(new Date('2026-11-11T10:00:00+05:30'));
    await use(page);
  },
});
export { expect };

export async function registerViaUi(
  page: Page,
  opts: { name?: string; email?: string; password?: string } = {},
) {
  const email = opts.email ?? uniqueEmail();
  await page.goto('/register');
  await page.getByLabel('Name').fill(opts.name ?? 'E2E User');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(opts.password ?? PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  return email;
}

export async function loginViaUi(page: Page, email: string, password = PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** Register through the API (fast) and return what's needed to seed data + sign in via the UI. */
export async function apiRegister(request: APIRequestContext) {
  const email = uniqueEmail('data');
  const res = await request.post(`${API}/auth/register`, {
    data: { name: 'Data User', email, password: PASSWORD },
  });
  const body = (await res.json()) as { accessToken: string };
  const headers = { Authorization: `Bearer ${body.accessToken}` };
  const cats = (await (await request.get(`${API}/categories`, { headers })).json()) as {
    data: { id: string; name: string }[];
  };
  const category = Object.fromEntries(cats.data.map((c) => [c.name, c.id])) as Record<
    string,
    string
  >;
  const add = async (t: {
    type?: 'INCOME' | 'EXPENSE';
    title: string;
    amount: number;
    category: string;
    txnDate: string;
    note?: string;
  }) => {
    const r = await request.post(`${API}/transactions`, {
      headers,
      data: {
        type: t.type ?? 'EXPENSE',
        title: t.title,
        amount: t.amount,
        categoryId: category[t.category],
        txnDate: t.txnDate,
        note: t.note,
      },
    });
    if (r.status() !== 201) throw new Error(`seed txn failed: ${r.status()} ${await r.text()}`);
  };
  return { email, headers, category, add };
}

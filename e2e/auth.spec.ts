import { API, expect, loginViaUi, PASSWORD, registerViaUi, test, uniqueEmail } from './fixtures';

const MENU = ['Dashboard', 'Transactions', 'Categories', 'Budget', 'Bills', 'Goals', 'Settings'];

test.describe('registration', () => {
  test('TC-AUTH-01 register → empty app shell → reload stays signed in → sign out', async ({
    page,
  }) => {
    await registerViaUi(page, { name: 'Asha Rao' });

    // Lands on the app shell, signed in.
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    const sidebar = page.locator('aside');
    await expect(sidebar.getByTestId('sidebar-user-name')).toHaveText('Asha Rao');
    const labels = await sidebar
      .getByRole('navigation', { name: 'Main menu' })
      .getByRole('link')
      .allTextContents();
    expect(labels).toEqual(MENU);

    // Refresh the page: session is restored from the HttpOnly cookie via /auth/refresh.
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    await expect(sidebar.getByTestId('sidebar-user-name')).toHaveText('Asha Rao');

    // Sign out.
    await sidebar.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // The cookie is gone: a reload stays on the login page.
    await page.reload();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  });

  test('TC-AUTH-01 every menu item opens its (empty) page', async ({ page }) => {
    await registerViaUi(page);
    const nav = page.locator('aside').getByRole('navigation', { name: 'Main menu' });
    const headings: Record<string, string> = {
      Dashboard: 'Dashboard',
      Transactions: 'Transactions',
      Categories: 'Categories',
      Budget: 'Budget',
      Bills: 'Bills & Reminders',
      Goals: 'Savings Goals',
      Settings: 'Settings',
    };
    for (const item of MENU) {
      await nav.getByRole('link', { name: item }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(headings[item] as string);
    }
  });

  test('TC-AUTH-02 registering an existing email shows an error', async ({ page, request }) => {
    const email = uniqueEmail('dup');
    const seeded = await request.post(`${API}/auth/register`, {
      data: { name: 'First', email, password: PASSWORD },
    });
    expect(seeded.status()).toBe(201);

    await registerViaUi(page, { email });

    await expect(page.getByText('An account with this email already exists')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  test('TC-AUTH-03 a password under 8 characters is rejected with a field error', async ({
    page,
  }) => {
    await registerViaUi(page, { password: 'short' });

    await expect(page.getByText('Password must be at least 8 characters')).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });
});

test.describe('login', () => {
  test('TC-AUTH-04 correct credentials open the dashboard; refresh cookie is HttpOnly and not in JS', async ({
    page,
    context,
    request,
  }) => {
    const email = uniqueEmail('login');
    await request.post(`${API}/auth/register`, {
      data: { name: 'Login User', email, password: PASSWORD },
    });

    await loginViaUi(page, email);
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();

    const cookie = (await context.cookies()).find((c) => c.name === 'mw_refresh');
    expect(cookie).toBeDefined();
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/api/v1/auth' });
    // Not readable from page scripts…
    expect(await page.evaluate(() => document.cookie)).not.toContain('mw_refresh');
    // …and nothing auth-related is persisted in browser storage (docs/07 D11).
    const storage = await page.evaluate(() => ({
      local: Object.keys(localStorage),
      session: Object.keys(sessionStorage),
    }));
    expect(storage).toEqual({ local: [], session: [] });
  });

  test('TC-AUTH-05 wrong password shows a generic message and stays on /login', async ({
    page,
    request,
  }) => {
    const email = uniqueEmail('wrong');
    await request.post(`${API}/auth/register`, {
      data: { name: 'Wrong', email, password: PASSWORD },
    });

    await loginViaUi(page, email, 'not-the-password');

    await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
    await expect(page).toHaveURL(/\/login$/);
    // Same message for an unknown email: no account enumeration.
    await loginViaUi(page, uniqueEmail('ghost'), 'whatever123');
    await expect(page.getByRole('alert')).toHaveText('Invalid email or password');
  });

  test('TC-AUTH-09 the password never ends up in storage, cookies or the URL', async ({ page }) => {
    const password = 'Un1queSecret-Value!';
    await registerViaUi(page, { password });
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();

    const leaked = await page.evaluate((secret) => {
      const haystack = [
        JSON.stringify(localStorage),
        JSON.stringify(sessionStorage),
        document.cookie,
        location.href,
      ];
      return haystack.some((h) => h.includes(secret));
    }, password);
    expect(leaked).toBe(false);
  });
});

test.describe('session', () => {
  test('TC-AUTH-07 an expired access token is silently refreshed and the request retried', async ({
    page,
  }) => {
    await registerViaUi(page, { name: 'Silent Refresh' });
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();

    // Record what the browser sends from here on.
    const calls: string[] = [];
    page.on('response', (r) => {
      const path = new URL(r.url()).pathname.replace('/api/v1', '');
      if (path === '/auth/me' || path === '/auth/refresh') calls.push(`${path} ${r.status()}`);
    });

    // The e2e API issues 3-second access tokens: wait for the current one to expire.
    await page.waitForTimeout(3500);

    // Settings loads /auth/me with the now-expired token → 401 → refresh → retry → 200.
    await page.locator('aside').getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
    await expect.poll(() => calls).toEqual(['/auth/me 401', '/auth/refresh 200', '/auth/me 200']);

    // The user was never bounced to the login page, and the account card shows their details.
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('main').getByText('Silent Refresh')).toBeVisible();
  });

  test('TC-AUTH-08 after signing out, browser Back redirects to /login', async ({ page }) => {
    await registerViaUi(page);
    await page.locator('aside').getByRole('link', { name: 'Transactions' }).click();
    await expect(page.getByRole('heading', { name: 'Transactions', level: 1 })).toBeVisible();

    await page.locator('aside').getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByTestId('sidebar-user-name')).toHaveCount(0);

    // Deep-linking to a protected page is also redirected.
    await page.goto('/budget');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('a signed-out visitor to a protected URL lands on /login and returns there after signing in', async ({
    page,
    request,
  }) => {
    const email = uniqueEmail('deeplink');
    await request.post(`${API}/auth/register`, {
      data: { name: 'Deep', email, password: PASSWORD },
    });

    await page.goto('/bills');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/bills$/);
  });
});

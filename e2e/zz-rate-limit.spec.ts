import { API, expect, PASSWORD, test, uniqueEmail } from './fixtures';

// Named zz-* so it runs LAST: it deliberately exhausts the per-IP login limiter
// (the API process is fresh each run, so other specs are unaffected next time).
test('TC-AUTH-06 repeated failed logins are blocked with a rate-limit message', async ({
  page,
  request,
}) => {
  const email = uniqueEmail('rate');
  await request.post(`${API}/auth/register`, { data: { name: 'Rate', email, password: PASSWORD } });

  await page.goto('/login');
  // Earlier specs may already have used some of the 5 allowed failures, so the block
  // must appear within 6 attempts at the latest (the exact 6th is asserted in the API test).
  let blocked = false;
  for (let attempt = 1; attempt <= 6 && !blocked; attempt += 1) {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(`wrong-password-${attempt}`);
    await page.getByRole('button', { name: 'Sign in' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toBeVisible();
    blocked = /too many login attempts/i.test((await alert.textContent()) ?? '');
    if (!blocked) await expect(alert).toHaveText('Invalid email or password');
  }
  expect(blocked).toBe(true);

  // Even the correct password is refused while blocked.
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText(/too many login attempts/i);
  await expect(page).toHaveURL(/\/login$/);
});

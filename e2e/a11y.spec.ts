import { expect, test } from './fixtures';
import { PAGES, seriousViolations, signInWithDemoData } from './helpers';

// TC-NF-05: no serious/critical axe violations on any page (desktop and mobile).
for (const viewport of [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 375, height: 812 },
]) {
  test.describe(`TC-NF-05 axe @ ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('Login and Register', async ({ page }) => {
      for (const path of ['/login', '/register']) {
        await page.goto(path);
        await expect(page.getByRole('button', { name: /sign in|create account/i })).toBeVisible();
        expect.soft(await seriousViolations(page), path).toEqual([]);
      }
    });

    test('every signed-in page', async ({ page, request }) => {
      await signInWithDemoData(page, request);
      for (const [name, path] of PAGES) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.waitForLoadState('networkidle');
        expect.soft(await seriousViolations(page), name).toEqual([]);
      }
    });

    test('dialogs', async ({ page, request }) => {
      await signInWithDemoData(page, request);
      const open = async (path: string, button: string | RegExp) => {
        await page.goto(path);
        await page.getByRole('button', { name: button }).first().click();
        await expect(page.getByRole('dialog')).toBeVisible();
        expect.soft(await seriousViolations(page), `${path} ${String(button)}`).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toBeHidden();
      };
      await open('/transactions', /add transaction/i);
      await open('/categories', /new category/i);
      await open('/budget', /add budget/i);
      await open('/bills', /add bill/i);
      await open('/goals', /new goal|add goal/i);
      await open('/settings', 'Change Password');
      await open('/settings', 'Clear Finance Data');
    });
  });
}

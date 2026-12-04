import { expect, test } from './fixtures';
import { hasHorizontalScroll, PAGES, signInWithDemoData } from './helpers';

const VIEWPORTS = [
  { name: '375', width: 375, height: 812 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
] as const;

for (const vp of VIEWPORTS) {
  test.describe(`TC-NF-03 layout @ ${vp.name}px`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    // TC-NF-03: no horizontal scroll on any page (also with a dialog open at 375).
    test('no horizontal scroll on any page', async ({ page, request }) => {
      await signInWithDemoData(page, request);
      for (const [name, path] of PAGES) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.waitForLoadState('networkidle');
        expect(await hasHorizontalScroll(page), `${name} scrolls horizontally`).toBe(false);
      }
    });

    test('navigation matches the breakpoint', async ({ page, request }) => {
      await signInWithDemoData(page, request);
      const mobile = vp.width < 768;
      await expect(page.getByRole('navigation', { name: 'Bottom navigation' })).toBeVisible({
        visible: mobile,
      });
      await expect(page.getByRole('navigation', { name: 'Main menu' })).toBeVisible({
        visible: !mobile,
      });
      if (mobile) {
        const nav = page.getByRole('navigation', { name: 'Bottom navigation' });
        await expect(nav.getByRole('link')).toHaveCount(4);
        await nav.getByRole('button', { name: 'More' }).click();
        for (const label of ['Categories', 'Goals', 'Settings']) {
          await expect(nav.getByRole('link', { name: label })).toBeVisible();
        }
      }
    });
  });
}

test.describe('TC-NF-03 mobile dialogs and lists', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('dialogs fit the screen and transaction rows stay inside it', async ({ page, request }) => {
    await signInWithDemoData(page, request);
    await page.goto('/transactions');
    await page
      .getByRole('button', { name: /add transaction/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    const box = await dialog.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 375).toBe(true);
    expect(await hasHorizontalScroll(page)).toBe(false);
    await page.keyboard.press('Escape');

    // Every row's right edge (amount, menu) is on screen.
    const rows = page.getByRole('list', { name: 'Transactions' }).getByRole('listitem');
    const n = await rows.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < Math.min(n, 5); i++) {
      const b = await rows.nth(i).boundingBox();
      expect(b && b.x + b.width <= 376).toBe(true);
    }
  });
});

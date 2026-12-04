import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { signInWithDemoData } from './helpers';

/** Press Tab until `matches` is focused (bounded, so a broken tab order fails fast). */
async function tabTo(page: Page, name: RegExp, max = 40) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const label = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? '';
    });
    if (name.test(label)) return;
  }
  throw new Error(`Never reached an element named ${name} with Tab`);
}

// TC-NF-04: keyboard-only Add Transaction flow (Tab / Enter / Esc), 375×812.
test.use({ viewport: { width: 375, height: 812 } });

test('TC-NF-04 keyboard-only: skip link → Add Transaction → fill → save; Esc closes and restores focus', async ({
  page,
  request,
}) => {
  await signInWithDemoData(page, request);
  await page.goto('/transactions');
  await expect(page.getByRole('heading', { name: 'Transactions', level: 1 })).toBeVisible();

  // First Tab stop is the skip link.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();

  // Open the dialog with Enter, then Esc: focus returns to the trigger.
  await tabTo(page, /add transaction/i);
  const trigger = page.locator(':focus');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(trigger).toBeFocused();

  // Do it for real. Focus starts on the Title field.
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Title')).toBeFocused();
  await page.keyboard.type('Keyboard Coffee');
  await page.keyboard.press('Tab');
  await page.keyboard.type('123.45');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Gro'); // native <select>: type-ahead picks "Groceries"
  await expect(dialog.getByLabel('Category')).toHaveValue(/.+/);
  // Focus must stay trapped inside the dialog however far we Tab.
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(
      true,
    );
  }
  await page.keyboard.press('Shift+Tab'); // keep within the loop; now walk to submit
  await tabTo(page, /^Add Transaction$/);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('Keyboard Coffee').first()).toBeVisible();
});

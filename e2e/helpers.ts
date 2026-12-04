import AxeBuilder from '@axe-core/playwright';
import type { APIRequestContext, Page } from '@playwright/test';
import { API, apiRegister, expect, loginViaUi } from './fixtures';

/** A user holding the docs/02 reference dataset (via reset-demo), signed in through the UI. */
export async function signInWithDemoData(page: Page, request: APIRequestContext) {
  const s = await apiRegister(request);
  const res = await request.post(`${API}/settings/reset-demo`, {
    headers: s.headers,
    data: { confirm: 'RESET' },
  });
  expect(res.status()).toBe(200);
  await loginViaUi(page, s.email);
  await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
  return s;
}

export const PAGES = [
  ['Dashboard', '/'],
  ['Transactions', '/transactions'],
  ['Categories', '/categories'],
  ['Budget', '/budget'],
  ['Bills', '/bills'],
  ['Goals', '/goals'],
  ['Settings', '/settings'],
] as const;

/** Serious/critical axe violations (WCAG 2.0/2.1 A + AA) on the current page state. */
export async function seriousViolations(page: Page, include?: string) {
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes
        .slice(0, 4)
        .map((n) => `${n.target.join(' ')} :: ${n.failureSummary?.split('\n')[1] ?? ''}`),
    }));
}

/** True when the page content is wider than the viewport. */
export const hasHorizontalScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

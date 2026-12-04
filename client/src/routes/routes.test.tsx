import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../api/auth';
import * as billsApi from '../api/bills';
import * as budgetsApi from '../api/budgets';
import * as categoriesApi from '../api/categories';
import * as dashboardApi from '../api/dashboard';
import * as goalsApi from '../api/goals';
import * as healthApi from '../api/health';
import * as transactionsApi from '../api/transactions';
import { NAV_ITEMS } from '../lib/constants';
import { dashboard, NOV_BUDGET, SEED_BILLS, SEED_GOALS } from '../test/fixtures';
import { apiError, renderApp, TEST_SESSION } from '../test/utils';

vi.mock('../api/auth');
vi.mock('../api/bills');
vi.mock('../api/budgets');
vi.mock('../api/categories');
vi.mock('../api/dashboard');
vi.mock('../api/goals');
vi.mock('../api/health');
vi.mock('../api/transactions');
const mocked = vi.mocked(authApi);

beforeEach(() => {
  vi.resetAllMocks();
  mocked.restoreSession.mockRejectedValue(apiError(401, 'REFRESH_INVALID'));
  mocked.me.mockResolvedValue(TEST_SESSION.user);
  // Pages that load data get empty-but-valid responses (no real network in unit tests).
  vi.mocked(categoriesApi.listCategories).mockResolvedValue([]);
  vi.mocked(dashboardApi.getDashboardSummary).mockResolvedValue(dashboard());
  vi.mocked(budgetsApi.getBudgets).mockResolvedValue(NOV_BUDGET);
  vi.mocked(billsApi.getBills).mockResolvedValue(SEED_BILLS);
  vi.mocked(goalsApi.getGoals).mockResolvedValue(SEED_GOALS);
  vi.mocked(categoriesApi.getPalette).mockResolvedValue({ colors: [] });
  vi.mocked(healthApi.getHealth).mockResolvedValue({ api: 'ok', db: 'ok', today: '2026-11-11' });
  vi.mocked(transactionsApi.listTransactions).mockResolvedValue({
    data: [],
    meta: { total: 0, page: 1, limit: 25 },
    sums: { income: 0, expenses: 0 },
  });
});

describe('ProtectedRoute', () => {
  it('TC-AUTH-08 sends a signed-out visitor to /login for every app page', async () => {
    for (const item of NAV_ITEMS) {
      const { unmount } = renderApp(item.to);
      expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
      unmount();
    }
  });

  it('shows a loading state while the session is being restored (no flash of the login page)', async () => {
    mocked.restoreSession.mockReturnValue(new Promise(() => {})); // never settles
    renderApp('/transactions');

    expect(await screen.findByRole('status')).toHaveTextContent('Loading');
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  it('renders the requested page once the session is restored', async () => {
    mocked.restoreSession.mockResolvedValue(TEST_SESSION);
    renderApp('/transactions');
    expect(await screen.findByRole('heading', { name: 'Transactions' })).toBeInTheDocument();
  });

  it('unknown URLs fall back to the dashboard for a signed-in user', async () => {
    mocked.restoreSession.mockResolvedValue(TEST_SESSION);
    renderApp('/definitely-not-a-page');
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });
});

describe('App shell', () => {
  beforeEach(() => mocked.restoreSession.mockResolvedValue(TEST_SESSION));

  it('lists the 7 menu items in the sidebar, in order', async () => {
    renderApp('/');
    const nav = within(await screen.findByRole('navigation', { name: 'Main menu' }));
    const labels = nav.getAllByRole('link').map((a) => a.textContent);
    expect(labels).toEqual([
      'Dashboard',
      'Transactions',
      'Categories',
      'Budget',
      'Bills',
      'Goals',
      'Settings',
    ]);
  });

  it('marks the active page in the sidebar', async () => {
    renderApp('/budget');
    const nav = within(await screen.findByRole('navigation', { name: 'Main menu' }));
    expect(nav.getByRole('link', { name: 'Budget' })).toHaveAttribute('aria-current', 'page');
    expect(nav.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
  });

  it.each(NAV_ITEMS.map((i) => [i.label, i.to] as const))(
    'has a %s page at %s',
    async (_label, to) => {
      renderApp(to);
      // Each page has exactly one h1.
      expect(await screen.findAllByRole('heading', { level: 1 })).toHaveLength(1);
    },
  );

  it('shows the signed-in user in the sidebar and no prototype badge', async () => {
    renderApp('/');
    expect(await screen.findByTestId('sidebar-user-name')).toHaveTextContent('Asha Rao');
    expect(screen.queryByText(/made with/i)).not.toBeInTheDocument();
  });

  it('bottom nav has 4 items plus More → Categories / Goals / Settings', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const bottom = within(await screen.findByRole('navigation', { name: 'Bottom navigation' }));

    expect(bottom.getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Dashboard',
      'Transactions',
      'Budget',
      'Bills',
    ]);

    await user.click(bottom.getByRole('button', { name: 'More' }));
    const more = within(document.getElementById('more-menu') as HTMLElement);
    expect(more.getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Categories',
      'Goals',
      'Settings',
    ]);

    await user.keyboard('{Escape}');
    expect(bottom.queryByRole('link', { name: 'Goals' })).not.toBeInTheDocument();
  });
});

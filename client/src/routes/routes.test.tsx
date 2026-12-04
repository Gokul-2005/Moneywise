import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../api/auth';
import { NAV_ITEMS } from '../lib/constants';
import { apiError, renderApp, TEST_SESSION } from '../test/utils';

vi.mock('../api/auth');
const mocked = vi.mocked(authApi);

beforeEach(() => {
  vi.resetAllMocks();
  mocked.restoreSession.mockRejectedValue(apiError(401, 'REFRESH_INVALID'));
  mocked.me.mockResolvedValue(TEST_SESSION.user);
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
    'has an (empty) %s page at %s',
    async (_label, to) => {
      renderApp(to);
      // Each page has exactly one h1 and an empty state, no data yet.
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

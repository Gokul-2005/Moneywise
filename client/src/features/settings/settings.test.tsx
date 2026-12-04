import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as healthApi from '../../api/health';
import * as api from '../../api/settings';
import { apiError, renderApp, TEST_SESSION } from '../../test/utils';

vi.mock('../../api/auth');
vi.mock('../../api/health');
vi.mock('../../api/settings');

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.restoreSession).mockResolvedValue(TEST_SESSION);
  vi.mocked(authApi.me).mockResolvedValue(TEST_SESSION.user);
  vi.mocked(healthApi.getHealth).mockResolvedValue({ api: 'ok', db: 'ok', today: '2026-11-11' });
});

describe('Settings page', () => {
  it('TC-SET-07 System Health shows API and database as Healthy with the server date', async () => {
    renderApp('/settings');
    const card = (await screen.findByRole('heading', { name: 'System Health' })).closest(
      'div',
    )!.parentElement!;
    await waitFor(() => expect(within(card).getAllByText('Healthy')).toHaveLength(2));
    expect(within(card).getByText(/11 Nov 2026|Nov 11, 2026|11 November 2026/)).toBeInTheDocument();
  });

  it('shows "Down" in words when the database is down or the API is unreachable', async () => {
    vi.mocked(healthApi.getHealth).mockResolvedValue({
      api: 'ok',
      db: 'down',
      today: '2026-11-11',
    });
    const user = userEvent.setup();
    renderApp('/settings');
    expect(await screen.findByText('Down')).toBeInTheDocument();
    vi.mocked(healthApi.getHealth).mockRejectedValue(new Error('network'));
    await user.click(screen.getByRole('button', { name: /refresh/i }));
    await waitFor(() => expect(screen.getAllByText('Down')).toHaveLength(2));
  });

  it('Clear Finance Data stays disabled until DELETE is typed exactly', async () => {
    vi.mocked(api.clearFinanceData).mockResolvedValue();
    const user = userEvent.setup();
    renderApp('/settings');
    await user.click(await screen.findByRole('button', { name: 'Clear Finance Data' }));
    const dialog = screen.getByRole('dialog', { name: 'Clear finance data?' });
    const confirm = within(dialog).getByRole('button', { name: 'Delete everything' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/type delete/i), 'delete');
    expect(confirm).toBeDisabled();
    await user.clear(within(dialog).getByLabelText(/type delete/i));
    await user.type(within(dialog).getByLabelText(/type delete/i), 'DELETE');
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    await waitFor(() => expect(api.clearFinanceData).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('Reset to Demo needs RESET (DELETE is not enough) and Esc cancels', async () => {
    vi.mocked(api.resetToDemo).mockResolvedValue({ restored: {} });
    const user = userEvent.setup();
    renderApp('/settings');
    await user.click(await screen.findByRole('button', { name: 'Reset to Demo Data' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/type reset/i), 'DELETE');
    expect(within(dialog).getByRole('button', { name: 'Reset to demo' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.resetToDemo).not.toHaveBeenCalled();
  });

  it('TC-SET-02 restore asks for confirmation, then uploads the file text', async () => {
    vi.mocked(api.restoreBackup).mockResolvedValue({ restored: { transactions: 39 } });
    const user = userEvent.setup();
    renderApp('/settings');
    const input = await screen.findByLabelText('Backup file');
    await user.upload(
      input,
      new File(['{"app":"moneywise"}'], 'b.json', { type: 'application/json' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Restore backup?' });
    expect(api.restoreBackup).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(api.restoreBackup).toHaveBeenCalled());
    expect(vi.mocked(api.restoreBackup).mock.calls[0]?.[0]).toBe('{"app":"moneywise"}');
    expect(await screen.findByText('Backup restored: 39 transactions')).toBeInTheDocument();
  });

  it('TC-SET-03 a rejected file shows the error and says nothing was changed', async () => {
    vi.mocked(api.restoreBackup).mockRejectedValue(
      apiError(422, 'INVALID_BACKUP', 'Backup file is invalid'),
    );
    const user = userEvent.setup();
    renderApp('/settings');
    await user.upload(await screen.findByLabelText('Backup file'), new File(['nope'], 'bad.json'));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Restore' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Backup file is invalid.*Nothing was changed/,
    );
  });

  it('TC-SET-08 Change Password: server rejects a wrong current password on that field', async () => {
    vi.mocked(authApi.changePassword).mockRejectedValue(
      apiError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect'),
    );
    const user = userEvent.setup();
    renderApp('/settings');
    await user.click(await screen.findByRole('button', { name: 'Change Password' }));
    const dialog = screen.getByRole('dialog', { name: 'Change Password' });
    await user.type(within(dialog).getByLabelText('Current password'), 'wrong-one');
    await user.type(within(dialog).getByLabelText(/New password/), 'brand-new-pass');
    await user.click(within(dialog).getByRole('button', { name: 'Change Password' }));
    expect(await within(dialog).findByText('Current password is incorrect')).toBeInTheDocument();
    expect(authApi.changePassword).toHaveBeenCalledWith({
      currentPassword: 'wrong-one',
      newPassword: 'brand-new-pass',
    });
  });

  it('Change Password validates a short new password before calling the API', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    await user.click(await screen.findByRole('button', { name: 'Change Password' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Current password'), 'x');
    await user.type(within(dialog).getByLabelText(/New password/), 'short');
    await user.click(within(dialog).getByRole('button', { name: 'Change Password' }));
    expect(await within(dialog).findByText(/at least 8/i)).toBeInTheDocument();
    expect(authApi.changePassword).not.toHaveBeenCalled();
  });

  it('Sign Out ends the session', async () => {
    vi.mocked(authApi.logout).mockResolvedValue();
    const user = userEvent.setup();
    renderApp('/settings');
    await user.click(await screen.findByRole('button', { name: 'Sign Out' }));
    await waitFor(() => expect(authApi.logout).toHaveBeenCalled());
  });
});

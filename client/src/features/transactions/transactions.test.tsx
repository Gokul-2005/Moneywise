import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as categoriesApi from '../../api/categories';
import * as healthApi from '../../api/health';
import * as api from '../../api/transactions';
import { apiError, renderApp, TEST_SESSION } from '../../test/utils';
import { CATS, listOf, txn } from '../../test/fixtures';

vi.mock('../../api/auth');
vi.mock('../../api/categories');
vi.mock('../../api/health');
vi.mock('../../api/transactions');
const auth = vi.mocked(authApi);
const tx = vi.mocked(api);

beforeEach(() => {
  vi.resetAllMocks();
  auth.restoreSession.mockResolvedValue(TEST_SESSION);
  auth.me.mockResolvedValue(TEST_SESSION.user);
  vi.mocked(categoriesApi.listCategories).mockResolvedValue(CATS);
  vi.mocked(healthApi.getHealth).mockResolvedValue({ api: 'ok', db: 'ok', today: '2026-11-11' });
  tx.listTransactions.mockResolvedValue(listOf([txn()]));
});

async function openAddModal() {
  const user = userEvent.setup();
  renderApp('/transactions');
  await screen.findByText('Merry World snacks');
  const add = screen.getByRole('button', { name: /add transaction/i });
  await waitFor(() => expect(add).toBeEnabled());
  await user.click(add);
  const dialog = await screen.findByRole('dialog', { name: 'Add Transaction' });
  return { user, dialog };
}

describe('Transactions page', () => {
  it('shows stat cards, subtitle and a row with category badge, date and signed amount', async () => {
    tx.listTransactions.mockResolvedValue(
      listOf(
        [
          txn(),
          txn({
            id: '2',
            type: 'INCOME',
            title: 'Oct Salary',
            amount: 61600,
            txnDate: '2026-10-01',
            category: { id: CATS[2]!.id, name: 'Salary', color: '#16A34A', icon: 'briefcase' },
          }),
        ],
        {
          sums: { income: 61600, expenses: 505 },
        },
      ),
    );
    renderApp('/transactions');
    expect(await screen.findByText('Oct Salary')).toBeInTheDocument();
    expect(screen.getByText('2 transactions')).toBeInTheDocument();
    expect(screen.getByText('₹61,600')).toBeInTheDocument(); // Income card
    expect(screen.getByText('₹505')).toBeInTheDocument(); // Expenses card
    expect(screen.getByText('+₹61,600')).toBeInTheDocument();
    expect(screen.getByText('-₹505')).toBeInTheDocument();
    expect(screen.getByText('Sep 13, 2026')).toBeInTheDocument();
    expect(screen.getByText('Food Orders', { selector: 'span' })).toBeInTheDocument();
  });

  it('shows an empty state with an action when there are no transactions', async () => {
    tx.listTransactions.mockResolvedValue(listOf([]));
    renderApp('/transactions');
    expect(await screen.findByText(/No transactions yet/)).toBeInTheDocument();
  });

  it('TC-SEC-04 renders a <script> title as inert text', async () => {
    tx.listTransactions.mockResolvedValue(
      listOf([txn({ title: '<script>window.__pwned=1</script>' })]),
    );
    const { container } = renderApp('/transactions');
    expect(await screen.findByText('<script>window.__pwned=1</script>')).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });

  it('TC-TXN-10 shows pagination for more than 25 rows and requests the next page', async () => {
    tx.listTransactions.mockResolvedValue(
      listOf([txn()], { meta: { total: 39, page: 1, limit: 25 } }),
    );
    const user = userEvent.setup();
    renderApp('/transactions');
    const nav = await screen.findByRole('navigation', { name: 'Pagination' });
    expect(nav).toHaveTextContent('Page 1 of 2');
    expect(nav).toHaveTextContent('Showing 1–25 of 39');
    expect(within(nav).getByRole('button', { name: 'Previous' })).toBeDisabled();
    await user.click(within(nav).getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(tx.listTransactions).toHaveBeenLastCalledWith(expect.anything(), 2));
  });

  it('hides pagination for 25 rows or fewer', async () => {
    renderApp('/transactions');
    await screen.findByText('Merry World snacks');
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('TC-TXN-07/08/09 search, type and date-range filters reach the API; Clear resets them', async () => {
    const user = userEvent.setup();
    renderApp('/transactions');
    await screen.findByText('Merry World snacks');

    await user.type(screen.getByLabelText('Search transactions'), 'Petrol');
    await waitFor(() =>
      expect(tx.listTransactions).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'Petrol' }),
        1,
      ),
    );
    await user.selectOptions(screen.getByLabelText('Type'), 'INCOME');
    await waitFor(() =>
      expect(tx.listTransactions).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: 'INCOME' }),
        1,
      ),
    );
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-09-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-09-15' } });
    await waitFor(() =>
      expect(tx.listTransactions).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'Petrol',
          type: 'INCOME',
          from: '2026-09-01',
          to: '2026-09-15',
        }),
        1,
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    // (The unfiltered query is still cached, so no new request is needed — assert the controls.)
    expect(screen.getByLabelText('Type')).toHaveValue('');
    expect(screen.getByLabelText('From')).toHaveValue('');
    expect(screen.getByLabelText('To')).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Search transactions')).toHaveValue('');
  });

  it('TC-TXN-06 deletes after a confirmation dialog', async () => {
    const user = userEvent.setup();
    tx.deleteTransaction.mockResolvedValue();
    renderApp('/transactions');
    await user.click(await screen.findByRole('button', { name: 'Actions for Merry World snacks' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete transaction?' });
    expect(tx.deleteTransaction).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(tx.deleteTransaction).toHaveBeenCalledWith(txn().id));
    expect(await screen.findByText('Transaction deleted')).toBeInTheDocument();
  });

  it('Cancel on the delete dialog keeps the transaction', async () => {
    const user = userEvent.setup();
    renderApp('/transactions');
    await user.click(await screen.findByRole('button', { name: 'Actions for Merry World snacks' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }),
    );
    expect(tx.deleteTransaction).not.toHaveBeenCalled();
  });

  it('Export sends the current filters and triggers a download', async () => {
    const user = userEvent.setup();
    const createUrl = vi.fn(() => 'blob:x');
    URL.createObjectURL = createUrl;
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {}); // jsdom can't navigate
    tx.exportTransactions.mockResolvedValue({
      blob: new Blob(['a']),
      filename: 'moneywise-transactions-2026-11-11.csv',
    });
    renderApp('/transactions');
    await screen.findByText('Merry World snacks');
    await user.selectOptions(screen.getByLabelText('Type'), 'EXPENSE');
    await user.click(screen.getByRole('button', { name: /export csv/i }));
    await waitFor(() =>
      expect(tx.exportTransactions).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'EXPENSE' }),
      ),
    );
    expect(createUrl).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });
});

describe('Add / Edit transaction modal', () => {
  it("defaults the date to the server's today (from /health), not the browser clock", async () => {
    const { dialog } = await openAddModal();
    expect(within(dialog).getByLabelText('Date')).toHaveValue('2026-11-11');
    expect(within(dialog).getByLabelText('Title')).toBeInTheDocument();
  });

  it('TC-TXN-01 adds an expense: sends rupees, closes, and refreshes the list', async () => {
    const { user, dialog } = await openAddModal();
    tx.createTransaction.mockResolvedValue(txn());
    await user.type(within(dialog).getByLabelText('Title'), 'Merry World snacks');
    await user.type(within(dialog).getByLabelText('Amount'), '505');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Food Orders');
    await user.click(within(dialog).getByRole('button', { name: 'Add Transaction' }));
    await waitFor(() =>
      expect(tx.createTransaction).toHaveBeenCalledWith({
        type: 'EXPENSE',
        title: 'Merry World snacks',
        amount: 505,
        categoryId: CATS[0]!.id,
        txnDate: '2026-11-11',
        note: undefined,
      }),
    );
    expect(await screen.findByText('Transaction added')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(tx.listTransactions.mock.calls.length).toBeGreaterThan(1); // invalidated → refetched
  });

  it('TC-TXN-02 rejects 0 and negative amounts without calling the API', async () => {
    const { user, dialog } = await openAddModal();
    const amount = within(dialog).getByLabelText('Amount');
    await user.type(within(dialog).getByLabelText('Title'), 'x');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Food Orders');
    for (const bad of ['0', '-5']) {
      await user.clear(amount);
      await user.type(amount, bad);
      await user.click(within(dialog).getByRole('button', { name: 'Add Transaction' }));
      expect(await within(dialog).findByText('Must be greater than 0')).toBeInTheDocument();
    }
    expect(tx.createTransaction).not.toHaveBeenCalled();
  });

  it('TC-TXN-03 requires a category ("Category is required")', async () => {
    const { user, dialog } = await openAddModal();
    await user.type(within(dialog).getByLabelText('Title'), 'x');
    await user.type(within(dialog).getByLabelText('Amount'), '5');
    await user.click(within(dialog).getByRole('button', { name: 'Add Transaction' }));
    expect(await within(dialog).findByText('Category is required')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Category')).toHaveAttribute('aria-invalid', 'true');
    expect(tx.createTransaction).not.toHaveBeenCalled();
  });

  it('requires an amount and a title', async () => {
    const { user, dialog } = await openAddModal();
    await user.click(within(dialog).getByRole('button', { name: 'Add Transaction' }));
    expect(await within(dialog).findByText('Amount is required')).toBeInTheDocument();
    expect(within(dialog).getByText('Title is required')).toBeInTheDocument();
  });

  it('TC-TXN-04 choosing Income lists only income categories and clears a mismatched choice', async () => {
    const { user, dialog } = await openAddModal();
    const select = within(dialog).getByLabelText('Category') as HTMLSelectElement;
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Select category', 'Food Orders', 'Groceries']);
    await user.selectOptions(select, 'Groceries');
    await user.click(within(dialog).getByRole('button', { name: /Income/ }));
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Select category', 'Salary']);
    expect(select.value).toBe('');
  });

  it('TC-TXN-14 decimal amounts are exact: edit shows 1234.56 and submits 1234.56', async () => {
    const user = userEvent.setup();
    tx.listTransactions.mockResolvedValue(listOf([txn({ title: 'Decimal', amount: 1234.56 })]));
    tx.updateTransaction.mockResolvedValue(txn({ amount: 1234.56 }));
    renderApp('/transactions');
    await user.click(await screen.findByRole('button', { name: 'Actions for Decimal' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Transaction' });
    expect(within(dialog).getByLabelText('Amount')).toHaveValue('1234.56');
    expect(within(dialog).getByLabelText('Title')).toHaveValue('Decimal');
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }));
    await waitFor(() =>
      expect(tx.updateTransaction).toHaveBeenCalledWith(
        txn().id,
        expect.objectContaining({ amount: 1234.56, title: 'Decimal' }),
      ),
    );
  });

  it('rejects more than two decimals', async () => {
    const { user, dialog } = await openAddModal();
    await user.type(within(dialog).getByLabelText('Title'), 'x');
    await user.type(within(dialog).getByLabelText('Amount'), '1.234');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Food Orders');
    await user.click(within(dialog).getByRole('button', { name: 'Add Transaction' }));
    expect(await within(dialog).findByText('Use at most 2 decimal places')).toBeInTheDocument();
  });

  it('maps a server field error onto the field', async () => {
    const { user, dialog } = await openAddModal();
    tx.createTransaction.mockRejectedValue(
      apiError(422, 'VALIDATION_ERROR', 'Invalid request', [
        { field: 'title', message: 'Title is too long' },
      ]),
    );
    await user.type(within(dialog).getByLabelText('Title'), 'x');
    await user.type(within(dialog).getByLabelText('Amount'), '5');
    await user.selectOptions(within(dialog).getByLabelText('Category'), 'Food Orders');
    await user.click(within(dialog).getByRole('button', { name: 'Add Transaction' }));
    expect(await within(dialog).findByText('Title is too long')).toBeInTheDocument();
  });

  it('closes on Escape', async () => {
    const { user } = await openAddModal();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('Import modal', () => {
  it('TC-TXN-12/13 uploads the file with the checkbox and shows a summary with a failed-rows table', async () => {
    const user = userEvent.setup();
    tx.importTransactions.mockResolvedValue({
      imported: 8,
      skipped: 1,
      failed: [
        { row: 3, reason: 'amount: Must be greater than 0' },
        { row: 5, reason: 'Unknown category "X"' },
      ],
    });
    renderApp('/transactions');
    await screen.findByText('Merry World snacks');
    await user.click(screen.getByRole('button', { name: /import csv/i }));
    const dialog = await screen.findByRole('dialog', { name: 'Import Transactions' });
    const importBtn = within(dialog).getByRole('button', { name: 'Import' });
    expect(importBtn).toBeDisabled();
    const file = new File(['date,type,category,title,amount,note\n'], 'tx.csv', {
      type: 'text/csv',
    });
    await user.upload(within(dialog).getByLabelText('CSV file'), file);
    await user.click(within(dialog).getByLabelText('Create missing categories'));
    await user.click(importBtn);
    await waitFor(() => expect(tx.importTransactions).toHaveBeenCalledWith(file, true));
    expect(await within(dialog).findByRole('status')).toHaveTextContent(
      '8 imported · 1 skipped · 2 failed',
    );
    const table = within(dialog).getByRole('table');
    expect(within(table).getByText('Unknown category "X"')).toBeInTheDocument();
    expect(within(table).getByText('5')).toBeInTheDocument();
  });

  it('rejects a file over 2 MB on the client', async () => {
    const user = userEvent.setup();
    renderApp('/transactions');
    await screen.findByText('Merry World snacks');
    await user.click(screen.getByRole('button', { name: /import csv/i }));
    const dialog = await screen.findByRole('dialog', { name: 'Import Transactions' });
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.csv', { type: 'text/csv' });
    await user.upload(within(dialog).getByLabelText('CSV file'), big);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('larger than 2 MB');
    expect(within(dialog).getByRole('button', { name: 'Import' })).toBeDisabled();
  });
});

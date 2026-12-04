import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as api from '../../api/bills';
import * as categoriesApi from '../../api/categories';
import * as healthApi from '../../api/health';
import { bill, CATS, SEED_BILLS } from '../../test/fixtures';
import { renderApp, TEST_SESSION } from '../../test/utils';

vi.mock('../../api/auth');
vi.mock('../../api/bills');
vi.mock('../../api/categories');
vi.mock('../../api/health');
const bills = vi.mocked(api);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.restoreSession).mockResolvedValue(TEST_SESSION);
  vi.mocked(authApi.me).mockResolvedValue(TEST_SESSION.user);
  vi.mocked(categoriesApi.listCategories).mockResolvedValue(CATS);
  vi.mocked(healthApi.getHealth).mockResolvedValue({ api: 'ok', db: 'ok', today: '2026-11-11' });
  bills.getBills.mockResolvedValue(SEED_BILLS);
});

describe('Bills page', () => {
  it('D1 / TC-BILL-02 shows all three bills as Overdue with the server totals, never "paid"', async () => {
    renderApp('/bills');
    await screen.findByText('Netflix');
    expect(screen.getByTestId('stat-overdue')).toHaveTextContent('3');
    expect(screen.getByTestId('stat-total unpaid')).toHaveTextContent('₹1,983');
    expect(screen.getAllByText('Overdue by 25 days')).toHaveLength(2);
    expect(screen.getByText('Overdue by 36 days')).toBeInTheDocument();
    expect(screen.queryByText(/Paid on/)).not.toBeInTheDocument();
  });

  it('TC-BILL-07 tabs carry counts and filter the list', async () => {
    const user = userEvent.setup();
    bills.getBills.mockResolvedValue({
      items: [
        ...SEED_BILLS.items,
        bill({
          id: '20000000-0000-4000-8000-000000000009',
          name: 'Gym',
          status: 'DUE_SOON',
          daysToDue: 2,
        }),
      ],
      counts: { all: 4, OVERDUE: 3, DUE_SOON: 1, UPCOMING: 0, PAID: 0 },
      summary: { overdue: 3, dueSoon: 1, paidThisMonth: 0, totalUnpaid: 2866 },
    });
    renderApp('/bills');
    await screen.findByText('Gym');
    expect(screen.getByRole('tab', { name: 'All (4)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Overdue (3)' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Due Soon (1)' }));
    expect(screen.getByText('Gym')).toBeInTheDocument();
    expect(screen.getByText('Due in 2 days')).toBeInTheDocument();
    expect(screen.queryByText('Netflix')).not.toBeInTheDocument();
  });

  it('TC-BILL-03 Mark as Paid confirms with editable date and amount, then refreshes bills + dashboard', async () => {
    const user = userEvent.setup();
    bills.payBill.mockResolvedValue({
      bill: bill({ nextDueDate: '2026-11-17', status: 'UPCOMING', daysToDue: 6 }),
      payment: {
        id: 'p1',
        billId: SEED_BILLS.items[1]!.id,
        transactionId: 't1',
        cycleDueDate: '2026-10-17',
        paidOn: '2026-11-11',
        amount: 883,
      },
      transaction: {} as never,
    });
    renderApp('/bills');
    await screen.findByText('Netflix');
    await user.click(screen.getByRole('button', { name: 'Mark as Paid: Airtel Wifi Bill' }));
    const dialog = await screen.findByRole('dialog', { name: 'Mark as Paid' });
    expect(within(dialog).getByLabelText('Paid on')).toHaveValue('2026-11-11');
    expect(within(dialog).getByLabelText('Amount paid')).toHaveValue('883');
    await user.clear(within(dialog).getByLabelText('Amount paid'));
    await user.type(within(dialog).getByLabelText('Amount paid'), '900');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm payment' }));
    await waitFor(() =>
      expect(bills.payBill).toHaveBeenCalledWith(SEED_BILLS.items[1]!.id, {
        paidOn: '2026-11-11',
        amount: 900,
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // list refetched after the mutation
    await waitFor(() => expect(bills.getBills.mock.calls.length).toBeGreaterThan(1));
  });

  it('TC-BILL-04 a 409 ALREADY_PAID is shown in the dialog', async () => {
    const user = userEvent.setup();
    const { apiError } = await import('../../test/utils');
    bills.payBill.mockRejectedValue(
      apiError(409, 'ALREADY_PAID', 'This bill cycle has already been paid'),
    );
    renderApp('/bills');
    await screen.findByText('Netflix');
    await user.click(screen.getByRole('button', { name: 'Mark as Paid: Netflix' }));
    const dialog = await screen.findByRole('dialog', { name: 'Mark as Paid' });
    await user.click(within(dialog).getByRole('button', { name: 'Confirm payment' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already been paid');
  });

  it('opens the payment history drawer from the More menu', async () => {
    const user = userEvent.setup();
    bills.getBillPayments.mockResolvedValue([
      {
        id: 'p1',
        billId: 'b',
        transactionId: 't',
        cycleDueDate: '2026-09-17',
        paidOn: '2026-09-17',
        amount: 883,
      },
    ]);
    renderApp('/bills');
    await screen.findByText('Netflix');
    await user.click(screen.getByRole('button', { name: 'More actions for Netflix' }));
    await user.click(screen.getByRole('menuitem', { name: /Payment history/ }));
    const drawer = await screen.findByRole('dialog', { name: /Netflix: payment history/ });
    expect(await within(drawer).findByText('Paid Sep 17, 2026')).toBeInTheDocument();
  });

  it('shows an empty state with an Add Bill action when there are no bills', async () => {
    bills.getBills.mockResolvedValue({
      items: [],
      counts: { all: 0, OVERDUE: 0, DUE_SOON: 0, UPCOMING: 0, PAID: 0 },
      summary: { overdue: 0, dueSoon: 0, paidThisMonth: 0, totalUnpaid: 0 },
    });
    renderApp('/bills');
    expect(await screen.findByText(/No bills yet/)).toBeInTheDocument();
  });
});

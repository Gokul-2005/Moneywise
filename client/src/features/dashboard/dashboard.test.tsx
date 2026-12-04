import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as categoriesApi from '../../api/categories';
import * as api from '../../api/dashboard';
import * as healthApi from '../../api/health';
import { CATS, dashboard, NOV_BUDGET, SEP_BUDGET } from '../../test/fixtures';
import { renderApp, TEST_SESSION } from '../../test/utils';

vi.mock('../../api/auth');
vi.mock('../../api/categories');
vi.mock('../../api/dashboard');
vi.mock('../../api/health');
const dash = vi.mocked(api);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.restoreSession).mockResolvedValue(TEST_SESSION);
  vi.mocked(authApi.me).mockResolvedValue(TEST_SESSION.user);
  vi.mocked(categoriesApi.listCategories).mockResolvedValue(CATS);
  vi.mocked(healthApi.getHealth).mockResolvedValue({ api: 'ok', db: 'ok', today: '2026-11-11' });
  dash.getDashboardSummary.mockResolvedValue(dashboard());
});

const WIDGETS = [
  /^Budget/,
  'Monthly Overview',
  'Expense Breakdown',
  'Income Breakdown',
  'Recent Transactions',
  'Savings Goals',
  'Bills & Reminders',
];

/** The picker label, not other places the month name is printed. */
async function expectMonth(label: string) {
  await waitFor(() => expect(screen.getByTestId('month-label')).toHaveTextContent(label));
}

describe('Dashboard page', () => {
  it('D9 / TC-DASH-04 renders every widget heading exactly once (no duplicated Budget/Bills)', async () => {
    renderApp('/');
    await screen.findByText('Your financial overview · 39 transactions tracked');
    for (const name of WIDGETS) {
      expect(screen.getAllByRole('heading', { name }), String(name)).toHaveLength(1);
    }
  });

  it('TC-DASH-01 shows the stat cards: ₹75,886 with 63.0% savings rate, ₹1,20,481, ₹44,595, 39', async () => {
    renderApp('/');
    const net = await screen.findByTestId('stat-net balance');
    expect(net).toHaveTextContent('₹75,886');
    expect(net).toHaveTextContent('63.0% savings rate');
    expect(screen.getByTestId('stat-total income')).toHaveTextContent('₹1,20,481');
    expect(screen.getByTestId('stat-total income')).toHaveTextContent('₹0 this month');
    expect(screen.getByTestId('stat-total expenses')).toHaveTextContent('₹44,595');
    expect(screen.getByTestId('stat-activity')).toHaveTextContent('39');
    expect(screen.getByTestId('stat-activity')).toHaveTextContent('19 categories');
  });

  it('TC-DASH-02 month picker drives the request; the chip comes from the server flag', async () => {
    const user = userEvent.setup();
    dash.getDashboardSummary.mockImplementation(async (month) =>
      month === '2026-09'
        ? dashboard({
            month: '2026-09',
            isCurrentMonth: false,
            monthTotals: { income: 58881, expenses: 44595, net: 14286 },
            budget: SEP_BUDGET,
          })
        : dashboard({ budget: NOV_BUDGET }),
    );
    renderApp('/');
    await expectMonth('November 2026');
    expect(screen.getByText('Current month')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await expectMonth('September 2026');
    expect(dash.getDashboardSummary).toHaveBeenLastCalledWith('2026-09');
    expect(screen.queryByText('Current month')).not.toBeInTheDocument();
    // Budget card follows the same month and shows Unspent AND Overspent.
    const budget = (
      await screen.findByRole('heading', { name: /^Budget · September 2026/ })
    ).closest('div')!.parentElement as HTMLElement;
    expect(within(budget).getByText('Unspent').nextElementSibling).toHaveTextContent('₹3,742');
    expect(within(budget).getByText('Overspent').nextElementSibling).toHaveTextContent('₹1,216');
    expect(within(budget).getByText('1 over')).toBeInTheDocument();
    expect(within(budget).getByText('1 near')).toBeInTheDocument();
    expect(screen.getByTestId('stat-total expenses')).toHaveTextContent('₹44,595 this month');
  });

  it('D8 / TC-DASH-03 expense breakdown shows pct, amount and an Others row; bars use the category colour', async () => {
    renderApp('/');
    const card = (await screen.findByRole('heading', { name: 'Expense Breakdown' })).closest('div')!
      .parentElement as HTMLElement;
    expect(within(card).getByText('44.8%')).toBeInTheDocument();
    expect(within(card).getByText('₹20,000')).toBeInTheDocument();
    expect(within(card).getByText('Others')).toBeInTheDocument();
    expect(within(card).getByText('4.4%')).toBeInTheDocument();
    const amma = within(card).getByRole('progressbar', { name: 'Amma share' });
    expect((amma.firstElementChild as HTMLElement).style.backgroundColor).toBe('rgb(236, 72, 153)');
  });

  it('TC-DASH-05 lists recent transactions', async () => {
    renderApp('/');
    expect(await screen.findByText('Merry World snacks')).toBeInTheDocument();
    expect(screen.getByText('-₹505')).toBeInTheDocument();
  });

  it('TC-DASH-06 a new user sees empty states and no errors', async () => {
    dash.getDashboardSummary.mockResolvedValue(
      dashboard({
        totals: {
          income: 0,
          expenses: 0,
          net: 0,
          savingsRate: 0,
          transactionCount: 0,
          categoryCount: 17,
        },
        expenseBreakdown: [],
        incomeBreakdown: [],
        recentTransactions: [],
      }),
    );
    renderApp('/');
    expect(await screen.findByText('No expenses yet.')).toBeInTheDocument();
    expect(screen.getByText('No income yet.')).toBeInTheDocument();
    expect(screen.getByText(/No transactions yet/)).toBeInTheDocument();
    expect(screen.getByText(/No budgets set for November 2026/)).toBeInTheDocument();
    expect(screen.getByText(/No savings goals yet/)).toBeInTheDocument();
    expect(screen.getByText(/No upcoming bills/)).toBeInTheDocument();
    expect(screen.getByTestId('stat-net balance')).toHaveTextContent('0.0% savings rate');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

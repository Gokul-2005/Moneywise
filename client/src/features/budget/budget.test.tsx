import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as api from '../../api/budgets';
import * as categoriesApi from '../../api/categories';
import * as healthApi from '../../api/health';
import { CATS, NOV_BUDGET, SEP_BUDGET } from '../../test/fixtures';
import { renderApp, TEST_SESSION } from '../../test/utils';

vi.mock('../../api/auth');
vi.mock('../../api/budgets');
vi.mock('../../api/categories');
vi.mock('../../api/health');
const budgets = vi.mocked(api);
const HOUSING_ID = '00000000-0000-4000-8000-0000000000a1';

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.restoreSession).mockResolvedValue(TEST_SESSION);
  vi.mocked(authApi.me).mockResolvedValue(TEST_SESSION.user);
  vi.mocked(categoriesApi.listCategories).mockResolvedValue(CATS);
  vi.mocked(healthApi.getHealth).mockResolvedValue({ api: 'ok', db: 'ok', today: '2026-11-11' });
  budgets.getBudgets.mockImplementation(async (month) =>
    month === '2026-09'
      ? SEP_BUDGET
      : month && month !== '2026-11'
        ? { ...NOV_BUDGET, month, isCurrentMonth: false }
        : NOV_BUDGET,
  );
});

async function openSeptember() {
  const user = userEvent.setup();
  renderApp('/budget');
  await expectMonth('November 2026');
  await user.click(screen.getByRole('button', { name: 'Previous month' }));
  await user.click(screen.getByRole('button', { name: 'Previous month' }));
  await expectMonth('September 2026');
  await screen.findByText('Food Orders is over by ₹1,216');
  return user;
}

/** The picker label, not other places the month name is printed. */
async function expectMonth(label: string) {
  await waitFor(() => expect(screen.getByTestId('month-label')).toHaveTextContent(label));
}

describe('Budget page', () => {
  it('D2 / TC-BUD-04 shows the "Current month" chip on November only (from the server flag), not September', async () => {
    const user = userEvent.setup();
    renderApp('/budget');
    await expectMonth('November 2026');
    expect(screen.getByText('Current month')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await expectMonth('September 2026');
    expect(screen.queryByText('Current month')).not.toBeInTheDocument();
  });

  it('D6 / TC-BUD-03 shows Unspent ₹3,742 AND Overspent ₹1,216 and no "Left"/"Remaining" total', async () => {
    await openSeptember();
    expect(screen.getByText('Unspent').nextElementSibling).toHaveTextContent('₹3,742');
    expect(screen.getByText('Overspent').nextElementSibling).toHaveTextContent('₹1,216');
    expect(screen.getByText('Total Budget').nextElementSibling).toHaveTextContent('₹10,500');
    expect(screen.queryByText(/^(left|remaining)$/i)).not.toBeInTheDocument();
  });

  it('TC-BUD-01 renders each envelope with status badge, whole-number % and left/over text', async () => {
    await openSeptember();
    const food = within(screen.getByTestId('envelope-Food Orders'));
    expect(food.getByText('Over budget')).toBeInTheDocument();
    expect(food.getByText('141% used')).toBeInTheDocument();
    expect(food.getByText('₹1,216 over')).toBeInTheDocument();
    const groceries = within(screen.getByTestId('envelope-Groceries'));
    expect(groceries.getByText('Near limit')).toBeInTheDocument();
    expect(groceries.getByText('₹517 left')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('envelope-Entertainment')).getByText('On track'),
    ).toBeInTheDocument();
    expect(screen.getByText('1 category over budget')).toBeInTheDocument();
    expect(screen.getByText('1 near limit')).toBeInTheDocument();
  });

  it('D5 / TC-BUD-05/06 renders the danger and info insights and no praise', async () => {
    await openSeptember();
    expect(screen.getByText('Food Orders is over by ₹1,216')).toBeInTheDocument();
    expect(screen.getByText(/Most left in rupees: Entertainment \(₹1,900\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Great discipline/)).not.toBeInTheDocument();
  });

  it('TC-BUD-09 lists unbudgeted categories as "+" chips that open Add Budget preselected', async () => {
    const user = await openSeptember();
    const section = screen
      .getByRole('heading', { name: 'Categories without a budget' })
      .closest('div') as HTMLElement;
    expect(
      within(section).getByRole('button', { name: 'Add budget for Housing' }),
    ).toBeInTheDocument();
    expect(
      within(section).getByRole('button', { name: 'Add budget for Amma' }),
    ).toBeInTheDocument();
    await user.click(within(section).getByRole('button', { name: 'Add budget for Housing' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add Budget' });
    expect(within(dialog).getByLabelText('Category')).toHaveValue(HOUSING_ID);
  });

  it('Add Budget validates the limit with the shared schema and submits rupees', async () => {
    const user = userEvent.setup();
    budgets.createBudget.mockResolvedValue({
      id: 'n',
      categoryId: HOUSING_ID,
      month: '2026-11',
      limit: 2500,
    });
    renderApp('/budget');
    await expectMonth('November 2026');
    await user.click(screen.getAllByRole('button', { name: /^add budget$/i })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Add Budget' });
    await user.click(within(dialog).getByRole('button', { name: 'Add Budget' }));
    expect(await within(dialog).findByText('Category is required')).toBeInTheDocument();
    expect(within(dialog).getByText('Amount is required')).toBeInTheDocument();
    expect(budgets.createBudget).not.toHaveBeenCalled();

    await user.selectOptions(within(dialog).getByLabelText('Category'), HOUSING_ID);
    await user.type(within(dialog).getByLabelText('Monthly limit'), '2500');
    await user.click(within(dialog).getByRole('button', { name: 'Add Budget' }));
    await waitFor(() =>
      expect(budgets.createBudget).toHaveBeenCalledWith({
        categoryId: HOUSING_ID,
        month: '2026-11',
        limit: 2500,
      }),
    );
  });

  it('Copy last month copies from the previous month into the shown month', async () => {
    const user = userEvent.setup();
    budgets.copyBudgets.mockResolvedValue({ created: 3 });
    renderApp('/budget');
    await expectMonth('November 2026');
    await user.click(screen.getByRole('button', { name: /copy last month/i }));
    await waitFor(() => expect(budgets.copyBudgets).toHaveBeenCalledWith('2026-10', '2026-11'));
    expect(await screen.findByText('Copied 3 budgets')).toBeInTheDocument();
  });

  it('shows an empty state for a month with no envelopes', async () => {
    renderApp('/budget');
    expect(await screen.findByText(/No budgets for November 2026/)).toBeInTheDocument();
  });

  it('deleting an envelope asks for confirmation first', async () => {
    const user = await openSeptember();
    budgets.deleteBudget.mockResolvedValue();
    await user.click(screen.getByRole('button', { name: 'Delete Food Orders budget' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete budget' });
    expect(budgets.deleteBudget).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(budgets.deleteBudget).toHaveBeenCalledWith('env-Food Orders'));
  });
});

import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as api from '../../api/goals';
import * as healthApi from '../../api/health';
import { goal, SEED_GOALS } from '../../test/fixtures';
import { renderApp, TEST_SESSION } from '../../test/utils';

vi.mock('../../api/auth');
vi.mock('../../api/goals');
vi.mock('../../api/health');
const goals = vi.mocked(api);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(authApi.restoreSession).mockResolvedValue(TEST_SESSION);
  vi.mocked(authApi.me).mockResolvedValue(TEST_SESSION.user);
  vi.mocked(healthApi.getHealth).mockResolvedValue({ api: 'ok', db: 'ok', today: '2026-11-11' });
  goals.getGoals.mockResolvedValue(SEED_GOALS);
});

describe('Goals page', () => {
  it('D4 / TC-GOAL-02 a 0% goal needing ₹60,000/mo is "At risk", counted in Needs Attention', async () => {
    renderApp('/goals');
    const card = await screen.findByTestId('goal-Bike Down Payment');
    expect(within(card).getByText('At risk')).toBeInTheDocument();
    expect(within(card).queryByText('On track')).not.toBeInTheDocument();
    expect(within(card).getByText('₹60,000/mo needed')).toBeInTheDocument();
    expect(within(card).getByText('50 days left')).toBeInTheDocument();
    expect(screen.getByTestId('stat-needs attention')).toHaveTextContent('1');
    expect(screen.getByTestId('stat-total saved')).toHaveTextContent('₹0');
    expect(screen.getByTestId('stat-total saved')).toHaveTextContent('of ₹1,00,000');
    expect(screen.getByText(/Overall Progress/)).toBeInTheDocument();
  });

  it('tabs include At Risk with counts and filter goals', async () => {
    const user = userEvent.setup();
    renderApp('/goals');
    await screen.findByTestId('goal-Bike Down Payment');
    expect(screen.getByRole('tab', { name: 'At Risk (1)' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Completed (0)' }));
    expect(screen.queryByTestId('goal-Bike Down Payment')).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'At Risk (1)' }));
    expect(screen.getByTestId('goal-Bike Down Payment')).toBeInTheDocument();
  });

  it('TC-GOAL-03 Contribute modal posts the amount and refetches goals', async () => {
    const user = userEvent.setup();
    goals.addContribution.mockResolvedValue({
      contribution: {
        id: 'c1',
        goalId: SEED_GOALS.items[0]!.id,
        amount: 10000,
        contributedOn: '2026-11-11',
        note: null,
      },
      goal: goal({ saved: 10000, progressPct: 10, contributionCount: 1 }),
    });
    renderApp('/goals');
    await screen.findByTestId('goal-Bike Down Payment');
    await user.click(screen.getByRole('button', { name: 'Contribute to Bike Down Payment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Contribute' });
    await user.type(within(dialog).getByLabelText('Amount'), '10000');
    await user.click(within(dialog).getByRole('button', { name: 'Save contribution' }));
    await waitFor(() =>
      expect(goals.addContribution).toHaveBeenCalledWith(
        SEED_GOALS.items[0]!.id,
        expect.objectContaining({ amount: 10000, contributedOn: '2026-11-11' }),
      ),
    );
    await waitFor(() => expect(goals.getGoals.mock.calls.length).toBeGreaterThan(1));
  });

  it('rejects a zero contribution with a field error and does not call the API', async () => {
    const user = userEvent.setup();
    renderApp('/goals');
    await screen.findByTestId('goal-Bike Down Payment');
    await user.click(screen.getByRole('button', { name: 'Contribute to Bike Down Payment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Contribute' });
    await user.type(within(dialog).getByLabelText('Amount'), '0');
    await user.click(within(dialog).getByRole('button', { name: 'Save contribution' }));
    expect(await within(dialog).findByText('Amount cannot be 0')).toBeInTheDocument();
    expect(goals.addContribution).not.toHaveBeenCalled();
  });

  it('History lists contributions and can remove one', async () => {
    const user = userEvent.setup();
    goals.getGoals.mockResolvedValue({
      ...SEED_GOALS,
      items: [goal({ saved: 10000, progressPct: 10, contributionCount: 1 })],
    });
    goals.getContributions.mockResolvedValue([
      { id: 'c1', goalId: 'g', amount: 10000, contributedOn: '2026-11-11', note: 'Bonus' },
    ]);
    goals.removeContribution.mockResolvedValue(goal());
    renderApp('/goals');
    await user.click(
      await screen.findByRole('button', { name: 'History (1) for Bike Down Payment' }),
    );
    const dialog = await screen.findByRole('dialog', { name: /contributions/ });
    expect(await within(dialog).findByText('Bonus')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Remove contribution/ }));
    await waitFor(() => expect(goals.removeContribution).toHaveBeenCalled());
  });

  it('shows an empty state when there are no goals', async () => {
    goals.getGoals.mockResolvedValue({
      items: [],
      counts: { all: 0, COMPLETED: 0, OVERDUE: 0, DUE_SOON: 0, AT_RISK: 0, ON_TRACK: 0 },
      summary: {
        totalSaved: 0,
        totalTarget: 0,
        active: 0,
        completed: 0,
        needsAttention: 0,
        avgMonthlySavings: 0,
      },
    });
    renderApp('/goals');
    expect(await screen.findByText(/No savings goals yet/)).toBeInTheDocument();
  });
});

import type { GoalDto, GoalStatus } from '@moneywise/shared';
import { History, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { parseApiError } from '../../api/client';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { CategoryIcon } from '../../components/CategoryIcon';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { ProgressBar } from '../../components/ProgressBar';
import { StatCard } from '../../components/StatCard';
import { Tabs } from '../../components/Tabs';
import { useToast } from '../../components/Toast';
import { formatDisplayDate, formatOneDecimal, formatRupees } from '../../lib/format';
import { useServerToday } from '../transactions/hooks';
import { ContributeModal } from './ContributeModal';
import { GoalFormModal } from './GoalFormModal';
import { HistoryModal } from './HistoryModal';
import { useDeleteGoal, useGoals } from './hooks';
import { GOAL_STATUS, GoalStatusBadge } from './status';

type TabId = 'ALL' | GoalStatus;
const TABS: { id: TabId; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'ON_TRACK', label: 'On Track' },
  { id: 'AT_RISK', label: 'At Risk' },
  { id: 'DUE_SOON', label: 'Due Soon' },
  { id: 'OVERDUE', label: 'Overdue' },
  { id: 'COMPLETED', label: 'Completed' },
];

type FormState = { goal?: GoalDto } | null;

export function GoalsPage() {
  const { data, isLoading, isError, refetch } = useGoals();
  const today = useServerToday();
  const toast = useToast();
  const remove = useDeleteGoal();
  const [tab, setTab] = useState<TabId>('ALL');
  const [form, setForm] = useState<FormState>(null);
  const [contributing, setContributing] = useState<GoalDto | null>(null);
  const [history, setHistory] = useState<GoalDto | null>(null);
  const [deleting, setDeleting] = useState<GoalDto | null>(null);

  const header = (
    <PageHeader
      title="Savings Goals"
      subtitle="Track progress towards what matters"
      action={
        <Button onClick={() => setForm({})}>
          <Plus size={16} aria-hidden="true" /> New Goal
        </Button>
      }
    />
  );

  if (isLoading || (!data && !isError)) {
    return (
      <>
        {header}
        <p className="text-text-body">Loading goals…</p>
      </>
    );
  }
  if (isError || !data) {
    return (
      <>
        {header}
        <EmptyState
          icon={Target}
          message="Could not load your goals."
          action={<Button onClick={() => void refetch()}>Try again</Button>}
        />
      </>
    );
  }

  const { summary } = data;
  const visible = data.items.filter((g) => tab === 'ALL' || g.status === tab);
  const overallPct =
    summary.totalTarget > 0
      ? Math.round((summary.totalSaved * 1000) / summary.totalTarget) / 10
      : 0;

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      toast.success('Goal deleted');
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
    setDeleting(null);
  };

  return (
    <>
      {header}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Total Saved"
          value={formatRupees(summary.totalSaved)}
          hint={`of ${formatRupees(summary.totalTarget)}`}
          tone="income"
        />
        <StatCard label="Active Goals" value={summary.active} />
        <StatCard label="Completed" value={summary.completed} />
        <StatCard
          label="Needs Attention"
          value={summary.needsAttention}
          tone={summary.needsAttention > 0 ? 'expense' : 'default'}
        />
      </div>

      {data.items.length === 0 ? (
        <EmptyState
          icon={Target}
          message="No savings goals yet. Create one to start tracking."
          action={
            <Button onClick={() => setForm({})}>
              <Plus size={16} aria-hidden="true" /> New Goal
            </Button>
          }
        />
      ) : (
        <>
          <Card className="mb-6">
            <h2 className="mb-2 text-card-title">Overall Progress</h2>
            <div className="mb-1 flex justify-between text-sm">
              <span className="text-text-body">
                {formatRupees(summary.totalSaved)} of {formatRupees(summary.totalTarget)}
              </span>
              <span className="font-medium tabular-nums text-text-heading">
                {formatOneDecimal(overallPct)}%
              </span>
            </div>
            <ProgressBar pct={overallPct} color="#16A34A" label="Overall progress" height={10} />
            <p className="mt-2 text-xs text-text-body">
              Average monthly savings (last 3 months):{' '}
              {formatRupees(Math.round(summary.avgMonthlySavings))}
            </p>
          </Card>

          <Tabs
            label="Goal status"
            value={tab}
            onChange={setTab}
            tabs={TABS.map((t) => ({
              ...t,
              count: t.id === 'ALL' ? data.counts.all : data.counts[t.id],
            }))}
          />
          {visible.length === 0 ? (
            <EmptyState icon={Target} message="No goals in this tab." />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {visible.map((g) => (
                <li key={g.id}>
                  <GoalCard
                    goal={g}
                    onContribute={() => setContributing(g)}
                    onHistory={() => setHistory(g)}
                    onEdit={() => setForm({ goal: g })}
                    onDelete={() => setDeleting(g)}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {form && <GoalFormModal open onClose={() => setForm(null)} goal={form.goal} />}
      <ContributeModal
        goal={contributing}
        onClose={() => setContributing(null)}
        today={today.data ?? ''}
      />
      <HistoryModal goal={history} onClose={() => setHistory(null)} />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete goal?"
        message={
          <>
            Delete <strong>{deleting?.name}</strong> and its contribution history?
          </>
        }
        busy={remove.isPending}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}

function GoalCard({
  goal,
  onContribute,
  onHistory,
  onEdit,
  onDelete,
}: {
  goal: GoalDto;
  onContribute: () => void;
  onHistory: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const s = GOAL_STATUS[goal.status];
  const done = goal.status === 'COMPLETED';
  return (
    <Card className="overflow-hidden !p-0" data-testid={`goal-${goal.name}`}>
      <div className="h-1.5" style={{ backgroundColor: s.bar }} aria-hidden="true" />
      <div className="p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
            <CategoryIcon name={goal.icon ?? 'tag'} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-semibold text-text-heading">{goal.name}</h3>
            {goal.goalType && <p className="text-sm text-text-body">{goal.goalType}</p>}
          </div>
          <GoalStatusBadge status={goal.status} />
        </div>

        <div className="mt-4 flex justify-between text-sm">
          <span className="font-semibold tabular-nums text-text-heading">
            {formatRupees(goal.saved)}{' '}
            <span className="font-normal text-text-body">/ {formatRupees(goal.target)}</span>
          </span>
          <span className="tabular-nums text-text-body">{formatOneDecimal(goal.progressPct)}%</span>
        </div>
        <div className="mt-1.5">
          <ProgressBar
            pct={goal.progressPct}
            color={s.bar}
            label={`${goal.name} progress`}
            height={8}
          />
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt className="text-text-body">Remaining</dt>
          <dd className="text-right tabular-nums text-text-heading">
            {formatRupees(goal.remaining)}
          </dd>
          <dt className="text-text-body">Target date</dt>
          <dd className="text-right text-text-heading">{formatDisplayDate(goal.targetDate)}</dd>
          {!done && (
            <>
              <dt className="text-text-body">Time left</dt>
              <dd className="text-right text-text-heading">
                {goal.daysLeft < 0
                  ? `${-goal.daysLeft} day${goal.daysLeft === -1 ? '' : 's'} overdue`
                  : `${goal.daysLeft} day${goal.daysLeft === 1 ? '' : 's'} left`}
              </dd>
            </>
          )}
        </dl>
        {!done && (
          <p className="mt-2 text-sm font-medium text-text-heading">
            {formatRupees(goal.requiredPerMonth)}/mo needed
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={onContribute} aria-label={`Contribute to ${goal.name}`}>
            <Plus size={14} aria-hidden="true" /> Contribute
          </Button>
          <Button
            variant="secondary"
            onClick={onHistory}
            aria-label={`History (${goal.contributionCount}) for ${goal.name}`}
          >
            <History size={14} aria-hidden="true" /> History ({goal.contributionCount})
          </Button>
          <span className="ml-auto flex">
            <button
              type="button"
              aria-label={`Edit ${goal.name}`}
              onClick={onEdit}
              className="rounded-control p-2 text-text-body hover:bg-page"
            >
              <Pencil size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={`Delete ${goal.name}`}
              onClick={onDelete}
              className="rounded-control p-2 text-expense-text hover:bg-page"
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </span>
        </div>
      </div>
    </Card>
  );
}

import type { BudgetsResponse, EnvelopeDto, InsightDto } from '@moneywise/shared';
import {
  Copy,
  Lightbulb,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { CategoryDot } from '../../components/CategoryDot';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Card } from '../../components/Card';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState } from '../../components/EmptyState';
import { MonthPicker } from '../../components/MonthPicker';
import { PageHeader } from '../../components/PageHeader';
import { ProgressBar } from '../../components/ProgressBar';
import { useToast } from '../../components/Toast';
import { formatRupees } from '../../lib/format';
import { formatMonthLabel, shiftMonth } from '../../lib/months';
import { parseApiError } from '../../api/client';
import { BudgetFormModal } from './BudgetFormModal';
import { useBudgets, useCopyBudgets, useDeleteBudget } from './hooks';
import { STATUS, StatusBadge } from './status';

type ModalState = { envelope?: EnvelopeDto; categoryId?: string } | null;

export function BudgetPage() {
  const [selected, setSelected] = useState<string | undefined>();
  const { data, isLoading, isError, refetch } = useBudgets(selected);
  const [modal, setModal] = useState<ModalState>(null);
  const [deleting, setDeleting] = useState<EnvelopeDto | null>(null);
  const toast = useToast();
  const copy = useCopyBudgets();
  const remove = useDeleteBudget();

  if (isLoading || (!data && !isError)) {
    return (
      <>
        <PageHeader title="Budget" subtitle="Envelope-style spending limits" />
        <p className="text-text-body">Loading budgets…</p>
      </>
    );
  }
  if (isError || !data) {
    return (
      <>
        <PageHeader title="Budget" subtitle="Envelope-style spending limits" />
        <EmptyState
          icon={Wallet}
          message="Could not load your budgets."
          action={<Button onClick={() => void refetch()}>Try again</Button>}
        />
      </>
    );
  }

  const copyLastMonth = async () => {
    try {
      const { created } = await copy.mutateAsync({
        fromMonth: shiftMonth(data.month, -1),
        toMonth: data.month,
      });
      if (created > 0) toast.success(`Copied ${created} budget${created === 1 ? '' : 's'}`);
      else toast.success('Nothing new to copy from last month');
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      toast.success('Budget deleted');
      setDeleting(null);
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  // Navigate from the month the user picked, not the last one that finished loading, so rapid clicks stack.
  const shown = selected ?? data.month;
  const count = data.envelopes.length;
  return (
    <>
      <PageHeader
        title="Budget"
        subtitle={`Envelope-style spending limits · ${count} envelope${count === 1 ? '' : 's'} active`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => void copyLastMonth()}
              disabled={copy.isPending}
            >
              <Copy size={16} aria-hidden="true" />
              Copy last month
            </Button>
            <Button onClick={() => setModal({})}>
              <Plus size={16} aria-hidden="true" />
              Add Budget
            </Button>
          </div>
        }
      />
      <div className="mb-5">
        <MonthPicker
          month={shown}
          isCurrentMonth={data.month === shown && data.isCurrentMonth}
          onChange={setSelected}
        />
      </div>

      {count === 0 ? (
        <EmptyState
          icon={Wallet}
          message={`No budgets for ${formatMonthLabel(data.month)}. Add one, or copy last month's limits.`}
          action={<Button onClick={() => setModal({})}>Add Budget</Button>}
        />
      ) : (
        <div className="space-y-5">
          <SummaryCard data={data} />
          <InsightsCard insights={data.insights} />
          <section aria-labelledby="envelopes-heading">
            <h2
              id="envelopes-heading"
              className="mb-3 text-xs font-semibold uppercase tracking-wide text-text-body"
            >
              {count} Envelope{count === 1 ? '' : 's'}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {data.envelopes.map((e) => (
                <EnvelopeCard
                  key={e.id}
                  envelope={e}
                  onEdit={() => setModal({ envelope: e })}
                  onDelete={() => setDeleting(e)}
                />
              ))}
            </div>
          </section>
        </div>
      )}

      {data.unbudgetedCategories.length > 0 && (
        <Card className="mt-5">
          <h2 className="mb-3 text-sm font-semibold text-text-body">Categories without a budget</h2>
          <ul className="flex flex-wrap gap-2">
            {data.unbudgetedCategories.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setModal({ categoryId: c.id })}
                  aria-label={`Add budget for ${c.name}`}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-sm text-text-heading hover:bg-page"
                >
                  <CategoryDot color={c.color} />
                  {c.name}
                  <Plus size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {modal && (
        <BudgetFormModal
          open
          onClose={() => setModal(null)}
          month={data.month}
          available={data.unbudgetedCategories}
          envelope={modal.envelope}
          categoryId={modal.categoryId}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Delete budget"
        message={
          <>
            Delete the <strong>{deleting?.category}</strong> budget for{' '}
            {formatMonthLabel(data.month)}? Your transactions are not affected.
          </>
        }
        busy={remove.isPending}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}

function Figure({
  label,
  value,
  hint,
  tone = 'text-text-heading',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
}) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-text-body">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-text-body">{hint}</p>}
    </div>
  );
}

/** Unspent and Overspent are shown side by side; there is deliberately no netted "left" (D6). */
function SummaryCard({ data }: { data: BudgetsResponse }) {
  const { summary, envelopes } = data;
  const over = envelopes.filter((e) => e.status === 'OVER').length;
  const near = envelopes.filter((e) => e.status === 'NEAR').length;
  return (
    <Card>
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        <Figure
          label="Total Budget"
          value={formatRupees(summary.budgeted)}
          hint={formatMonthLabel(data.month)}
        />
        <Figure
          label="Spent"
          value={formatRupees(summary.spent)}
          hint={`${summary.usedPct}% of budget`}
        />
        <Figure label="Unspent" value={formatRupees(summary.unspent)} tone="text-income-text" />
        <Figure
          label="Overspent"
          value={formatRupees(summary.overspent)}
          tone="text-expense-text"
        />
      </div>
      <div className="mt-5">
        <div className="mb-1 flex justify-between text-xs text-text-body">
          <span>Overall spending</span>
          <span className="tabular-nums">{summary.usedPct}%</span>
        </div>
        <ProgressBar
          pct={summary.usedPct}
          color={summary.usedPct > 100 ? STATUS.OVER.bar : STATUS.ON_TRACK.bar}
          label="Overall spending"
        />
      </div>
      <ul className="mt-4 space-y-1.5">
        {envelopes.map((e) => (
          <li key={e.id} className="flex items-center gap-3 text-xs text-text-body">
            <span className="flex w-36 shrink-0 items-center gap-2 truncate">
              <CategoryDot color={e.color} size={8} />
              {e.category}
            </span>
            <span className="flex-1">
              <ProgressBar
                pct={e.usedPct}
                color={STATUS[e.status].bar}
                label={`${e.category} spending`}
                height={4}
              />
            </span>
            <span className={`w-10 text-right tabular-nums ${STATUS[e.status].text}`}>
              {Math.round(e.usedPct)}%
            </span>
          </li>
        ))}
      </ul>
      {(over > 0 || near > 0) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {over > 0 && (
            <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
              {over} {over === 1 ? 'category' : 'categories'} over budget
            </span>
          )}
          {near > 0 && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
              {near} near limit
            </span>
          )}
        </div>
      )}
    </Card>
  );
}

const INSIGHT_STYLE: Record<InsightDto['level'], { box: string; icon: typeof Lightbulb }> = {
  danger: { box: 'border-red-200 bg-red-50 text-red-700', icon: TriangleAlert },
  info: { box: 'border-amber-200 bg-amber-50 text-amber-900', icon: Lightbulb },
  success: { box: 'border-green-200 bg-green-50 text-green-800', icon: ShieldCheck },
};

function InsightsCard({ insights }: { insights: InsightDto[] }) {
  if (insights.length === 0) return null;
  return (
    <Card>
      <h2 className="mb-3 flex items-center gap-2 text-card-title text-text-heading">
        <Sparkles size={18} className="text-primary" aria-hidden="true" />
        Budget Insights
      </h2>
      <ul className="space-y-2">
        {insights.map((i) => {
          const { box, icon: Icon } = INSIGHT_STYLE[i.level];
          return (
            <li
              key={i.text}
              data-level={i.level}
              className={`flex items-start gap-3 rounded-control border px-4 py-3 text-sm font-medium ${box}`}
            >
              <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{i.text}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function EnvelopeCard({
  envelope: e,
  onEdit,
  onDelete,
}: {
  envelope: EnvelopeDto;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const s = STATUS[e.status];
  const border =
    e.status === 'OVER' ? 'border-red-200' : e.status === 'NEAR' ? 'border-amber-200' : '';
  return (
    <Card className={border} data-testid={`envelope-${e.category}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-control"
            style={{ backgroundColor: `${e.color}26`, color: '#0F172A' }}
          >
            <CategoryIcon name={e.icon} />
          </span>
          <div>
            <p className="font-semibold text-text-heading">{e.category}</p>
            <StatusBadge status={e.status} />
          </div>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit ${e.category} budget`}
            className="rounded-control p-1.5 text-text-body hover:bg-page"
          >
            <Pencil size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${e.category} budget`}
            className="rounded-control p-1.5 text-text-body hover:bg-page"
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="mt-4">
        <ProgressBar pct={e.usedPct} color={s.bar} label={`${e.category} used`} />
        <div className="mt-1.5 flex justify-between text-xs">
          <span className="text-text-body tabular-nums">{Math.round(e.usedPct)}% used</span>
          <span className={`font-medium tabular-nums ${s.text}`}>
            {e.remaining >= 0
              ? `${formatRupees(e.remaining)} left`
              : `${formatRupees(-e.remaining)} over`}
          </span>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-3 text-xs text-text-body">
        <div>
          <dt>Spent</dt>
          <dd className={`mt-0.5 text-sm font-semibold tabular-nums ${s.text}`}>
            {formatRupees(e.spent)}
          </dd>
        </div>
        <div className="text-right">
          <dt>Budget</dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums text-text-heading">
            {formatRupees(e.limit)}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

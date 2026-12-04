import type { GoalDto } from '@moneywise/shared';
import { Trash2 } from 'lucide-react';
import { parseApiError } from '../../api/client';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/Toast';
import { formatDisplayDate, formatRupees } from '../../lib/format';
import { useContributions, useRemoveContribution } from './hooks';

interface Props {
  goal: GoalDto | null;
  onClose: () => void;
}

export function HistoryModal({ goal, onClose }: Props) {
  return (
    <Modal
      open={goal !== null}
      title={goal ? `${goal.name}: contributions` : 'Contributions'}
      onClose={onClose}
    >
      {goal && <History goal={goal} />}
    </Modal>
  );
}

function History({ goal }: { goal: GoalDto }) {
  const { data, isLoading, isError } = useContributions(goal.id);
  const remove = useRemoveContribution(goal.id);
  const toast = useToast();

  if (isLoading) return <p className="text-text-body">Loading…</p>;
  if (isError || !data) {
    return (
      <p role="alert" className="text-expense-text">
        Could not load contributions.
      </p>
    );
  }
  if (data.length === 0) return <p className="text-text-body">No contributions yet.</p>;

  const onRemove = async (id: string) => {
    try {
      await remove.mutateAsync(id);
      toast.success('Contribution removed');
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };
  return (
    <ul className="divide-y divide-border">
      {data.map((c) => (
        <li key={c.id} className="flex items-center justify-between gap-3 py-3 text-sm">
          <span className="min-w-0">
            <span className="block font-medium text-text-heading">
              {formatDisplayDate(c.contributedOn)}
            </span>
            {c.note && <span className="block truncate text-xs text-text-body">{c.note}</span>}
          </span>
          <span className="flex items-center gap-2">
            <span
              className={`font-semibold tabular-nums ${c.amount < 0 ? 'text-expense-text' : 'text-income-text'}`}
            >
              {formatRupees(c.amount)}
            </span>
            <button
              type="button"
              aria-label={`Remove contribution of ${formatRupees(c.amount)} on ${formatDisplayDate(c.contributedOn)}`}
              disabled={remove.isPending}
              onClick={() => void onRemove(c.id)}
              className="rounded-control p-1.5 text-text-body hover:bg-page disabled:opacity-60"
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}

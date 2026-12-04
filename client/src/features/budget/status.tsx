import type { BudgetStatus } from '@moneywise/shared';
import { AlertTriangle, CheckCircle2, TrendingUp } from 'lucide-react';

export const STATUS: Record<
  BudgetStatus,
  { label: string; bar: string; text: string; badge: string }
> = {
  ON_TRACK: {
    label: 'On track',
    bar: '#16A34A',
    text: 'text-income-text',
    badge: 'border-green-200 bg-green-50 text-green-800',
  },
  NEAR: {
    label: 'Near limit',
    bar: '#F59E0B',
    text: 'text-amber-700',
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  OVER: {
    label: 'Over budget',
    bar: '#DC2626',
    text: 'text-expense-text',
    badge: 'border-red-200 bg-red-50 text-red-700',
  },
};

const ICONS = { ON_TRACK: CheckCircle2, NEAR: TrendingUp, OVER: AlertTriangle } as const;

/** Always a word plus an icon: status never relies on colour alone (docs/05). */
export function StatusBadge({ status }: { status: BudgetStatus }) {
  const s = STATUS[status];
  const Icon = ICONS[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${s.badge}`}
    >
      <Icon size={12} aria-hidden="true" />
      {s.label}
    </span>
  );
}

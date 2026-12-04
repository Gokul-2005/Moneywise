import type { GoalStatus } from '@moneywise/shared';
import { AlertTriangle, CheckCircle2, Clock, TrendingDown, TrendingUp } from 'lucide-react';

export const GOAL_STATUS: Record<
  GoalStatus,
  { label: string; badge: string; bar: string; icon: typeof Clock }
> = {
  COMPLETED: {
    label: 'Completed',
    badge: 'border-green-200 bg-green-50 text-green-800',
    bar: '#16A34A',
    icon: CheckCircle2,
  },
  ON_TRACK: {
    label: 'On track',
    badge: 'border-green-200 bg-green-50 text-green-800',
    bar: '#16A34A',
    icon: TrendingUp,
  },
  AT_RISK: {
    label: 'At risk',
    badge: 'border-orange-200 bg-orange-50 text-orange-800',
    bar: '#F97316',
    icon: TrendingDown,
  },
  DUE_SOON: {
    label: 'Due soon',
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    bar: '#F59E0B',
    icon: Clock,
  },
  OVERDUE: {
    label: 'Overdue',
    badge: 'border-red-200 bg-red-50 text-red-700',
    bar: '#DC2626',
    icon: AlertTriangle,
  },
};

export function GoalStatusBadge({ status }: { status: GoalStatus }) {
  const s = GOAL_STATUS[status];
  const Icon = s.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${s.badge}`}
    >
      <Icon size={12} aria-hidden="true" />
      {s.label}
    </span>
  );
}

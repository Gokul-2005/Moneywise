import type { BillDto, BillStatus } from '@moneywise/shared';
import { AlertTriangle, CheckCircle2, Clock, Hourglass } from 'lucide-react';
import { formatDisplayDate } from '../../lib/format';

export const BILL_STATUS: Record<
  BillStatus,
  { label: string; badge: string; text: string; icon: typeof Clock }
> = {
  OVERDUE: {
    label: 'Overdue',
    badge: 'border-red-200 bg-red-50 text-red-700',
    text: 'text-expense-text',
    icon: AlertTriangle,
  },
  DUE_SOON: {
    label: 'Due soon',
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    text: 'text-amber-700',
    icon: Clock,
  },
  UPCOMING: {
    label: 'Upcoming',
    badge: 'border-sky-200 bg-sky-50 text-sky-800',
    text: 'text-text-body',
    icon: Hourglass,
  },
  PAID: {
    label: 'Paid',
    badge: 'border-green-200 bg-green-50 text-green-800',
    text: 'text-income-text',
    icon: CheckCircle2,
  },
};

const plural = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

/** "Overdue by 25 days" / "Due today" / "Due in 2 days" / "Paid on Nov 11, 2026". */
export function dueText(b: Pick<BillDto, 'status' | 'daysToDue' | 'lastPayment' | 'isActive'>) {
  if (b.status === 'PAID') {
    return b.lastPayment ? `Paid on ${formatDisplayDate(b.lastPayment.paidOn)}` : 'Paid';
  }
  if (b.daysToDue < 0) return `Overdue by ${plural(-b.daysToDue)}`;
  if (b.daysToDue === 0) return 'Due today';
  return `Due in ${plural(b.daysToDue)}`;
}

export function BillStatusBadge({ status }: { status: BillStatus }) {
  const s = BILL_STATUS[status];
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

export const FREQUENCY_LABEL: Record<BillDto['frequency'], string> = {
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  QUARTERLY: 'Quarterly',
  YEARLY: 'Yearly',
  ONE_TIME: 'One time',
};

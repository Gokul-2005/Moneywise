import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthLabel, shiftMonth } from '../lib/months';

interface Props {
  /** "YYYY-MM" as returned by the server. */
  month: string;
  /** From the server (D2): the chip is never inferred on the client. */
  isCurrentMonth: boolean;
  onChange: (month: string) => void;
}

const NAV =
  'flex h-8 w-8 items-center justify-center rounded-control border border-border bg-surface text-text-body hover:bg-page';

export function MonthPicker({ month, isCurrentMonth, onChange }: Props) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className={NAV}
        aria-label="Previous month"
        onClick={() => onChange(shiftMonth(month, -1))}
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      <span
        className="min-w-[8.5rem] text-center text-sm font-semibold text-text-heading"
        aria-live="polite"
        data-testid="month-label"
      >
        {formatMonthLabel(month)}
      </span>
      <button
        type="button"
        className={NAV}
        aria-label="Next month"
        onClick={() => onChange(shiftMonth(month, 1))}
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
      {isCurrentMonth && (
        <span className="rounded-full border border-primary/30 bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary">
          Current month
        </span>
      )}
    </div>
  );
}

import { ArrowDown, ArrowUp } from 'lucide-react';

interface Props {
  value: 'INCOME' | 'EXPENSE';
  onChange: (v: 'INCOME' | 'EXPENSE') => void;
  label?: string;
}

/** Income / Expense switch used by both the category and the transaction forms. */
export function TypeToggle({ value, onChange, label = 'Type' }: Props) {
  const base =
    'flex flex-1 items-center justify-center gap-1.5 rounded-control border px-3 py-2 text-sm font-medium';
  return (
    <div role="group" aria-label={label}>
      <span className="mb-1.5 block text-sm font-medium text-text-heading">{label}</span>
      <div className="flex gap-2">
        <button
          type="button"
          aria-pressed={value === 'INCOME'}
          onClick={() => onChange('INCOME')}
          className={`${base} ${value === 'INCOME' ? 'border-income bg-income/10 text-income-text' : 'border-border bg-surface text-text-heading'}`}
        >
          <ArrowUp size={14} aria-hidden="true" /> Income
        </button>
        <button
          type="button"
          aria-pressed={value === 'EXPENSE'}
          onClick={() => onChange('EXPENSE')}
          className={`${base} ${value === 'EXPENSE' ? 'border-expense bg-expense/10 text-expense-text' : 'border-border bg-surface text-text-heading'}`}
        >
          <ArrowDown size={14} aria-hidden="true" /> Expense
        </button>
      </div>
    </div>
  );
}

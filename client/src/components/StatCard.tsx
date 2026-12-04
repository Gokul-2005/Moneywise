import type { ReactNode } from 'react';
import { Card } from './Card';

interface Props {
  label: string;
  value: ReactNode;
  tone?: 'default' | 'income' | 'expense';
  hint?: ReactNode;
}

export function StatCard({ label, value, tone = 'default', hint }: Props) {
  const color =
    tone === 'income'
      ? 'text-income-text'
      : tone === 'expense'
        ? 'text-expense-text'
        : 'text-text-heading';
  return (
    <Card className="text-center" data-testid={`stat-${label.toLowerCase()}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-text-body">{label}</p>
      <p className={`mt-1 text-xl font-bold tabular-nums ${color}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-text-body">{hint}</p>}
    </Card>
  );
}

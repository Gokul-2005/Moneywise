import { formatINR, toPaise } from '@moneywise/shared';

interface Props {
  /** Rupees, as the API returns them. */
  amount: number;
  /** INCOME → green "+", EXPENSE → red "−", NEUTRAL → plain. */
  type?: 'INCOME' | 'EXPENSE' | 'NEUTRAL';
  className?: string;
}

/** The only place amounts are formatted for display (formatINR, tabular figures). */
export function AmountText({ amount, type = 'NEUTRAL', className = '' }: Props) {
  const text = formatINR(toPaise(Math.abs(amount)));
  const tone =
    type === 'INCOME'
      ? 'text-income-text'
      : type === 'EXPENSE'
        ? 'text-expense-text'
        : 'text-text-heading';
  const sign = type === 'INCOME' ? '+' : type === 'EXPENSE' ? '-' : amount < 0 ? '-' : '';
  return (
    <span className={`font-semibold tabular-nums ${tone} ${className}`}>{`${sign}${text}`}</span>
  );
}

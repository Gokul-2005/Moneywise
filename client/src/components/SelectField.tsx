import { forwardRef, useId, type SelectHTMLAttributes } from 'react';

interface Props extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string;
  /** Visually hide the label (e.g. filter bars) — it still labels the control. */
  hideLabel?: boolean;
}

export const SelectField = forwardRef<HTMLSelectElement, Props>(function SelectField(
  { label, error, hideLabel, className = '', children, ...props },
  ref,
) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div>
      <label
        htmlFor={id}
        className={hideLabel ? 'sr-only' : 'mb-1.5 block text-sm font-medium text-text-heading'}
      >
        {label}
      </label>
      <select
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`block w-full rounded-control border bg-surface px-3 py-2.5 text-sm text-text-heading ${
          error ? 'border-expense' : 'border-border'
        } ${className}`}
        {...props}
      >
        {children}
      </select>
      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-expense-text">
          {error}
        </p>
      )}
    </div>
  );
});

import { forwardRef, useId, type InputHTMLAttributes } from 'react';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  /** Fixed text inside the left edge of the input, e.g. "₹". */
  prefixText?: string;
  /** Shown after the label, e.g. "(optional)". */
  hint?: string;
}

/** Labelled input with an accessible, field-level error message. */
export const TextField = forwardRef<HTMLInputElement, Props>(function TextField(
  { label, error, prefixText, hint, className = '', ...props },
  ref,
) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-text-heading">
        {label}
        {hint && <span className="ml-1 font-normal text-text-body">{hint}</span>}
      </label>
      <div className="relative">
        {prefixText && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-text-body"
          >
            {prefixText}
          </span>
        )}
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`block w-full rounded-control border bg-surface py-2.5 pr-3 ${prefixText ? 'pl-7' : 'pl-3'} text-sm text-text-heading placeholder:text-text-body/60 ${
            error ? 'border-expense' : 'border-border'
          } ${className}`}
          {...props}
        />
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-expense-text">
          {error}
        </p>
      )}
    </div>
  );
});

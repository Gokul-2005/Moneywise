import type { ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Category colour: tints the pill, text stays dark so contrast holds for every palette colour. */
  color?: string;
  className?: string;
}

/** Pill badge. Always carries a word (docs/05: status never relies on colour alone). */
export function Badge({ children, color, className = '' }: Props) {
  const style = color ? { backgroundColor: `${color}1A`, borderColor: `${color}66` } : undefined;
  return (
    <span
      style={style}
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium text-slate-700 ${
        color ? '' : 'border-border bg-page'
      } ${className}`}
    >
      {children}
    </span>
  );
}

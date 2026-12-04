import type { ReactNode } from 'react';

interface Props {
  title: string;
  subtitle?: string;
  /** Primary action, top-right. */
  action?: ReactNode;
}

export function PageHeader({ title, subtitle, action }: Props) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-page-title text-text-heading">{title}</h1>
        {subtitle && <p className="mt-1 text-text-body">{subtitle}</p>}
      </div>
      {action && <div className="min-w-0 max-w-full">{action}</div>}
    </header>
  );
}

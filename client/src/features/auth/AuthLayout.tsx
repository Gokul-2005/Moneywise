import type { ReactNode } from 'react';
import { Logo } from '../../components/Logo';

interface Props {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

/** Centered card used by Login and Register (docs/05). */
export function AuthLayout({ title, subtitle, children, footer }: Props) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-page px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        <div className="rounded-card border border-border bg-surface p-6 shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold text-text-heading">{title}</h1>
          <p className="mt-1 text-sm text-text-body">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
        <p className="mt-6 text-center text-sm text-text-body">{footer}</p>
      </div>
    </main>
  );
}

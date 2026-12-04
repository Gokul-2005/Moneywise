import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from './Card';

interface Props {
  icon: LucideIcon;
  /** One sentence. */
  message: string;
  /** Primary action, once the screen has one. */
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, message, action }: Props) {
  return (
    <Card className="flex flex-col items-center gap-3 py-16 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
        <Icon size={24} aria-hidden="true" />
      </span>
      <p className="max-w-sm text-text-body">{message}</p>
      {action}
    </Card>
  );
}

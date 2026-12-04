import { Receipt } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';

export function BillsPage() {
  return (
    <>
      <PageHeader title="Bills & Reminders" subtitle="Never miss a recurring payment" />
      <EmptyState
        icon={Receipt}
        message="No bills yet. Recurring bills and reminders will appear here."
      />
    </>
  );
}

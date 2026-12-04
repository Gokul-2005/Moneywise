import { ArrowLeftRight } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';

export function TransactionsPage() {
  return (
    <>
      <PageHeader title="Transactions" subtitle="Track your income and expenses" />
      <EmptyState
        icon={ArrowLeftRight}
        message="No transactions yet. They will appear here once you add some."
      />
    </>
  );
}

import { Wallet } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';

export function BudgetPage() {
  return (
    <>
      <PageHeader title="Budget" subtitle="Plan your monthly envelopes" />
      <EmptyState icon={Wallet} message="No budgets yet. Set monthly limits per category here." />
    </>
  );
}

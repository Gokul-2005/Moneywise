import { Target } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';

export function GoalsPage() {
  return (
    <>
      <PageHeader title="Savings Goals" subtitle="Save towards what matters" />
      <EmptyState icon={Target} message="No goals yet. Your savings goals will appear here." />
    </>
  );
}

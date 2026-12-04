import { Tags } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';

export function CategoriesPage() {
  return (
    <>
      <PageHeader title="Categories" subtitle="Organise your income and spending" />
      <EmptyState icon={Tags} message="Your categories will be managed here." />
    </>
  );
}

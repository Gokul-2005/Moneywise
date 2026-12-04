import { LayoutDashboard } from 'lucide-react';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';

export function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Your financial overview" />
      <EmptyState
        icon={LayoutDashboard}
        message="Your dashboard will fill up once you add your first transaction."
      />
    </>
  );
}

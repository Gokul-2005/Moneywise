import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getDashboardSummary } from '../../api/dashboard';

export function useDashboard(month?: string) {
  return useQuery({
    queryKey: ['dashboard', month ?? 'default'],
    queryFn: () => getDashboardSummary(month),
    placeholderData: keepPreviousData,
  });
}

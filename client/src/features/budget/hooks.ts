import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '../../api/budgets';
import { invalidateFinanceData } from '../../lib/queryKeys';

export function useBudgets(month?: string) {
  return useQuery({
    queryKey: ['budgets', month ?? 'default'],
    queryFn: () => api.getBudgets(month),
    placeholderData: keepPreviousData,
  });
}
export function useCreateBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof api.createBudget>[0]) => api.createBudget(input),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
export function useUpdateBudget(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (limit: number) => api.updateBudget(id, limit),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
export function useDeleteBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteBudget(id),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
export function useCopyBudgets() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { fromMonth: string; toMonth: string }) =>
      api.copyBudgets(v.fromMonth, v.toMonth),
    onSuccess: () => invalidateFinanceData(qc),
  });
}

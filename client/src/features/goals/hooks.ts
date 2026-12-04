import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ContributionInput, GoalInput } from '@moneywise/shared';
import * as api from '../../api/goals';
import { invalidateFinanceData } from '../../lib/queryKeys';

export function useGoals() {
  return useQuery({ queryKey: ['goals', 'list'], queryFn: () => api.getGoals() });
}
export function useContributions(id: string | null) {
  return useQuery({
    queryKey: ['goals', 'contributions', id],
    queryFn: () => api.getContributions(id as string),
    enabled: id !== null,
  });
}
export function useSaveGoal(id?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GoalInput) => (id ? api.updateGoal(id, input) : api.createGoal(input)),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
export function useDeleteGoal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteGoal(id),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
export function useAddContribution(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ContributionInput) => api.addContribution(id, input),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
export function useRemoveContribution(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cid: string) => api.removeContribution(id, cid),
    onSuccess: () => invalidateFinanceData(qc),
  });
}

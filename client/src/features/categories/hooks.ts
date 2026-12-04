import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as api from '../../api/categories';
import { invalidateFinanceData } from '../../lib/queryKeys';

export function useCategories(type?: 'INCOME' | 'EXPENSE') {
  return useQuery({
    queryKey: ['categories', type ?? 'all'],
    queryFn: () => api.listCategories(type),
  });
}
export function usePalette(enabled = true) {
  // Always refetched when a form opens: "used" colours change as categories are added.
  return useQuery({
    queryKey: ['categories', 'palette'],
    queryFn: api.getPalette,
    enabled,
    staleTime: 0,
  });
}
export function useSaveCategory(id?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof api.createCategory>[0]) =>
      id ? api.updateCategory(id, input) : api.createCategory(input),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
export function useDeleteCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteCategory(id),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
export function useReassignCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, toCategoryId }: { id: string; toCategoryId: string }) =>
      api.reassignCategory(id, { toCategoryId, deleteSource: true }),
    onSuccess: () => invalidateFinanceData(qc),
  });
}

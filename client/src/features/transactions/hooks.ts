import type { TransactionInput } from '@moneywise/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getHealth } from '../../api/health';
import * as api from '../../api/transactions';
import { invalidateFinanceData } from '../../lib/queryKeys';

/** The server's calendar day (APP_TODAY in tests) — never `new Date()` on the client. */
export function useServerToday() {
  return useQuery({
    queryKey: ['health'],
    queryFn: getHealth,
    staleTime: 60_000,
    select: (h) => h.today,
  });
}
export function useTransactions(filters: api.TransactionFilters, page: number) {
  return useQuery({
    queryKey: ['transactions', filters, page],
    queryFn: () => api.listTransactions(filters, page),
    placeholderData: keepPreviousData,
  });
}
export function useSaveTransaction(id?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TransactionInput) =>
      id ? api.updateTransaction(id, input) : api.createTransaction(input),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
export function useDeleteTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteTransaction(id),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
export function useImportTransactions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { file: File; createMissing: boolean }) =>
      api.importTransactions(v.file, v.createMissing),
    onSuccess: () => invalidateFinanceData(qc),
  });
}

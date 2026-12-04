import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BillInput, BillPayInput } from '@moneywise/shared';
import * as api from '../../api/bills';
import { invalidateFinanceData } from '../../lib/queryKeys';

export function useBills() {
  return useQuery({ queryKey: ['bills', 'list'], queryFn: () => api.getBills() });
}
export function useBillPayments(id: string | null) {
  return useQuery({
    queryKey: ['bills', 'payments', id],
    queryFn: () => api.getBillPayments(id as string),
    enabled: id !== null,
  });
}
export function useSaveBill(id?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: BillInput) => (id ? api.updateBill(id, input) : api.createBill(input)),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
export function useDeleteBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteBill(id),
    onSuccess: () => invalidateFinanceData(qc),
  });
}
/** Paying creates a transaction, so transactions/budgets/dashboard refresh too. */
export function usePayBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; input: BillPayInput }) => api.payBill(v.id, v.input),
    onSuccess: () => invalidateFinanceData(qc),
  });
}

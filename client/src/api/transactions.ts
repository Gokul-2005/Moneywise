import type {
  ImportResult,
  TransactionDto,
  TransactionInput,
  TransactionListResponse,
} from '@moneywise/shared';
import { api } from './client';

export interface TransactionFilters {
  search?: string;
  type?: 'INCOME' | 'EXPENSE' | '';
  categoryId?: string;
  from?: string;
  to?: string;
}

/** Only send filters that are set — the server also tolerates empty strings. */
function cleanParams(f: TransactionFilters): Record<string, string> {
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as Record<string, string>;
}

export async function listTransactions(
  filters: TransactionFilters,
  page: number,
  limit = 25,
): Promise<TransactionListResponse> {
  const { data } = await api.get<TransactionListResponse>('/transactions', {
    params: { ...cleanParams(filters), page, limit },
  });
  return data;
}
export async function createTransaction(input: TransactionInput): Promise<TransactionDto> {
  const { data } = await api.post<TransactionDto>('/transactions', input);
  return data;
}
export async function updateTransaction(
  id: string,
  input: TransactionInput,
): Promise<TransactionDto> {
  const { data } = await api.put<TransactionDto>(`/transactions/${id}`, input);
  return data;
}
export async function deleteTransaction(id: string): Promise<void> {
  await api.delete(`/transactions/${id}`);
}
export async function importTransactions(
  file: File,
  createMissingCategories: boolean,
): Promise<ImportResult> {
  const form = new FormData();
  form.append('file', file);
  const { data } = await api.post<ImportResult>('/transactions/import', form, {
    params: { createMissingCategories },
  });
  return data;
}
/** Returns the CSV blob and the server-chosen filename. */
export async function exportTransactions(
  filters: TransactionFilters,
): Promise<{ blob: Blob; filename: string }> {
  const res = await api.get<Blob>('/transactions/export', {
    params: cleanParams(filters),
    responseType: 'blob',
  });
  const disposition = String(res.headers['content-disposition'] ?? '');
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'moneywise-transactions.csv';
  return { blob: res.data, filename };
}

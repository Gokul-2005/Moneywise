import type { BudgetsResponse } from '@moneywise/shared';
import { api } from './client';

export interface BudgetRowDto {
  id: string;
  categoryId: string;
  month: string;
  limit: number;
}

/** `month` omitted → the server uses the month of its today(). */
export async function getBudgets(month?: string): Promise<BudgetsResponse> {
  const { data } = await api.get<BudgetsResponse>('/budgets', { params: month ? { month } : {} });
  return data;
}
export async function createBudget(input: {
  categoryId: string;
  month: string;
  limit: number;
}): Promise<BudgetRowDto> {
  const { data } = await api.post<BudgetRowDto>('/budgets', input);
  return data;
}
export async function updateBudget(id: string, limit: number): Promise<BudgetRowDto> {
  const { data } = await api.put<BudgetRowDto>(`/budgets/${id}`, { limit });
  return data;
}
export async function deleteBudget(id: string): Promise<void> {
  await api.delete(`/budgets/${id}`);
}
export async function copyBudgets(
  fromMonth: string,
  toMonth: string,
): Promise<{ created: number }> {
  const { data } = await api.post<{ created: number }>('/budgets/copy', { fromMonth, toMonth });
  return data;
}

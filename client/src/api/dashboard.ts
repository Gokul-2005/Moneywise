import type { DashboardSummaryDto } from '@moneywise/shared';
import { api } from './client';

export async function getDashboardSummary(month?: string): Promise<DashboardSummaryDto> {
  const { data } = await api.get<DashboardSummaryDto>('/dashboard/summary', {
    params: month ? { month } : {},
  });
  return data;
}

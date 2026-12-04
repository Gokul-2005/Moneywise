import type {
  ContributionDto,
  ContributionInput,
  GoalDto,
  GoalInput,
  GoalsResponse,
} from '@moneywise/shared';
import { api } from './client';

export async function getGoals(): Promise<GoalsResponse> {
  const { data } = await api.get<GoalsResponse>('/goals');
  return data;
}
export async function createGoal(input: GoalInput): Promise<GoalDto> {
  const { data } = await api.post<GoalDto>('/goals', input);
  return data;
}
export async function updateGoal(id: string, input: GoalInput): Promise<GoalDto> {
  const { data } = await api.put<GoalDto>(`/goals/${id}`, input);
  return data;
}
export async function deleteGoal(id: string): Promise<void> {
  await api.delete(`/goals/${id}`);
}
export async function getContributions(id: string): Promise<ContributionDto[]> {
  const { data } = await api.get<ContributionDto[]>(`/goals/${id}/contributions`);
  return data;
}
export async function addContribution(
  id: string,
  input: ContributionInput,
): Promise<{ contribution: ContributionDto; goal: GoalDto }> {
  const { data } = await api.post<{ contribution: ContributionDto; goal: GoalDto }>(
    `/goals/${id}/contributions`,
    input,
  );
  return data;
}
export async function removeContribution(id: string, cid: string): Promise<GoalDto> {
  const { data } = await api.delete<GoalDto>(`/goals/${id}/contributions/${cid}`);
  return data;
}

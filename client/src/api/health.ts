import { api } from './client';

export interface Health {
  api: 'ok';
  db: 'ok' | 'down';
  today: string;
  version?: string;
}

export async function getHealth(): Promise<Health> {
  const { data } = await api.get<Health>('/health');
  return data;
}

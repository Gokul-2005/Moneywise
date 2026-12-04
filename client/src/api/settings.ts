import { api } from './client';

export interface RestoreResult {
  restored: Record<string, number>;
  source?: 'v3' | 'prototype-v2';
}

export async function exportBackup(): Promise<{ blob: Blob; filename: string }> {
  const res = await api.get<Blob>('/settings/backup', { responseType: 'blob' });
  const header = String(res.headers['content-disposition'] ?? '');
  const filename = /filename="?([^";]+)"?/.exec(header)?.[1] ?? 'moneywise-backup.json';
  return { blob: res.data, filename };
}

/** The raw file text is sent as-is; the server validates it (an unreadable file → 422, nothing changes). */
export async function restoreBackup(text: string): Promise<RestoreResult> {
  const { data } = await api.post<RestoreResult>('/settings/restore', text, {
    headers: { 'Content-Type': 'application/json' },
    transformRequest: [(d: unknown) => d as string],
  });
  return data;
}

export async function clearFinanceData(): Promise<void> {
  await api.delete('/settings/finance-data', { data: { confirm: 'DELETE' } });
}

export async function resetToDemo(): Promise<RestoreResult> {
  const { data } = await api.post<RestoreResult>('/settings/reset-demo', { confirm: 'RESET' });
  return data;
}

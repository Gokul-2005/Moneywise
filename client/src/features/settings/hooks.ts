import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getHealth } from '../../api/health';
import * as api from '../../api/settings';

export const HEALTH_POLL_MS = 30_000;

export const useHealth = () =>
  useQuery({
    queryKey: ['health'],
    queryFn: getHealth,
    refetchInterval: HEALTH_POLL_MS,
    retry: false,
    staleTime: 0,
  });

/** After any bulk data change every cached list/summary is stale (except the session itself). */
function useRefreshAll() {
  const qc = useQueryClient();
  return () =>
    qc.invalidateQueries({
      predicate: (q) => q.queryKey[0] !== 'auth' && q.queryKey[0] !== 'health',
    });
}

export function useRestore() {
  const refresh = useRefreshAll();
  return useMutation({ mutationFn: api.restoreBackup, onSuccess: refresh });
}
export function useClearFinanceData() {
  const refresh = useRefreshAll();
  return useMutation({ mutationFn: api.clearFinanceData, onSuccess: refresh });
}
export function useResetDemo() {
  const refresh = useRefreshAll();
  return useMutation({ mutationFn: api.resetToDemo, onSuccess: refresh });
}

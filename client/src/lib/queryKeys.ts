import type { QueryClient } from '@tanstack/react-query';

/** Anything that changes money data refreshes every view built on it. */
export function invalidateFinanceData(qc: QueryClient): Promise<unknown> {
  return Promise.all(
    ['transactions', 'categories', 'dashboard', 'budgets', 'bills', 'goals'].map((k) =>
      qc.invalidateQueries({ queryKey: [k] }),
    ),
  );
}

import type { AuthResponse } from '@moneywise/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../components/Toast';
import { AuthProvider } from '../features/auth/AuthContext';
import { queryClient } from '../lib/queryClient';
import { AppRoutes } from '../routes/AppRoutes';

export const TEST_SESSION: AuthResponse = {
  accessToken: 'token-1',
  user: { id: '11111111-1111-4111-8111-111111111111', name: 'Asha Rao', email: 'asha@example.com' },
};

/** Render the whole routed app at `path`, with the real AuthProvider. */
export function renderApp(path = '/') {
  queryClient.clear();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={[path]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** An AxiosError shaped like our API's `{ error: { code, message, details? } }` response. */
export function apiError(
  status: number,
  code: string,
  message = code,
  details?: { field: string; message: string }[],
): AxiosError {
  const config = { headers: {} } as InternalAxiosRequestConfig;
  const response: AxiosResponse = {
    status,
    statusText: String(status),
    headers: {},
    config,
    data: { error: { code, message, ...(details ? { details } : {}) } },
  };
  return new AxiosError(message, 'ERR_BAD_REQUEST', config, null, response);
}

import type { AuthResponse } from '@moneywise/shared';
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';

export const api = axios.create({ baseURL: API_URL, withCredentials: true });

// The access token lives in memory only — never localStorage/sessionStorage (docs/07 D11).
let accessToken: string | null = null;
export const getAccessToken = (): string | null => accessToken;
export const setAccessToken = (token: string | null): void => {
  accessToken = token;
};

// Lets AuthContext react when the session cannot be recovered (→ redirect to /login).
let onSessionExpired: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler;
}

/**
 * Exchange the refresh cookie for a new access token. Refresh tokens ROTATE, so
 * concurrent callers (React StrictMode's double effect, parallel 401s) must share
 * ONE request — a second call with the old cookie would be rejected.
 */
let refreshInFlight: Promise<AuthResponse> | null = null;
export function refreshSession(): Promise<AuthResponse> {
  refreshInFlight ??= axios
    .post<AuthResponse>(`${API_URL}/auth/refresh`, null, { withCredentials: true })
    .then((res) => {
      setAccessToken(res.data.accessToken);
      return res.data;
    })
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

export interface ApiErrorInfo {
  status?: number;
  code: string;
  message: string;
  details: { field: string; message: string }[];
}

/** Normalise any thrown value into the docs/04 error shape. */
export function parseApiError(err: unknown): ApiErrorInfo {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as
      | { error?: { code?: string; message?: string; details?: ApiErrorInfo['details'] } }
      | undefined;
    if (body?.error) {
      return {
        status: err.response?.status,
        code: body.error.code ?? 'UNKNOWN',
        message: body.error.message ?? 'Something went wrong',
        details: body.error.details ?? [],
      };
    }
    if (!err.response) {
      return {
        code: 'NETWORK_ERROR',
        message: 'Cannot reach the server. Check your connection.',
        details: [],
      };
    }
    return {
      status: err.response.status,
      code: 'UNKNOWN',
      message: 'Something went wrong',
      details: [],
    };
  }
  return { code: 'UNKNOWN', message: 'Something went wrong', details: [] };
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.set('Authorization', `Bearer ${accessToken}`);
  return config;
});

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

// Auth endpoints whose 401s are real answers, not an expired session.
const NO_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh'];
// Only these codes mean "access token missing/expired": INVALID_CREDENTIALS
// (e.g. wrong current password on PUT /auth/password) must not trigger a refresh.
const REFRESHABLE_CODES = new Set(['TOKEN_EXPIRED', 'UNAUTHENTICATED']);

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as RetriableConfig | undefined;
    if (!original || error.response?.status !== 401 || original._retried) throw error;
    if (NO_REFRESH_PATHS.some((p) => original.url?.startsWith(p))) throw error;
    if (!REFRESHABLE_CODES.has(parseApiError(error).code)) throw error;

    original._retried = true;
    try {
      const { accessToken: fresh } = await refreshSession();
      original.headers.set('Authorization', `Bearer ${fresh}`);
    } catch {
      setAccessToken(null);
      onSessionExpired?.();
      throw error;
    }
    return api(original);
  },
);

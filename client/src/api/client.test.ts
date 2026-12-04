import axios, { type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiError, TEST_SESSION } from '../test/utils';
import {
  api,
  getAccessToken,
  parseApiError,
  refreshSession,
  setAccessToken,
  setSessionExpiredHandler,
} from './client';

const originalAdapter = api.defaults.adapter;

function ok(config: InternalAxiosRequestConfig, data: unknown): AxiosResponse {
  return { data, status: 200, statusText: 'OK', headers: {}, config };
}

/** Like a real adapter rejection: the error carries the ACTUAL request config (url, retry flag). */
function reject(config: InternalAxiosRequestConfig, status: number, code: string): never {
  const err = apiError(status, code);
  err.config = config;
  if (err.response) err.response.config = config;
  throw err;
}

/** Fake network: only requests carrying `Bearer <validToken>` succeed, others get a 401. */
function fakeServer(validToken: string, code = 'TOKEN_EXPIRED') {
  const seen: (string | undefined)[] = [];
  api.defaults.adapter = async (config) => {
    const auth = config.headers.get('Authorization') as string | undefined;
    seen.push(auth);
    if (auth === `Bearer ${validToken}`) return ok(config, { hello: 'world' });
    return reject(config, 401, code);
  };
  return seen;
}

function mockRefresh(token = 'fresh-token') {
  return vi.spyOn(axios, 'post').mockResolvedValue({
    data: { ...TEST_SESSION, accessToken: token },
  });
}

beforeEach(() => setAccessToken('stale-token'));
afterEach(() => {
  api.defaults.adapter = originalAdapter;
  setAccessToken(null);
  setSessionExpiredHandler(null);
  vi.restoreAllMocks();
});

describe('refresh interceptor', () => {
  it('TC-AUTH-07 on 401 TOKEN_EXPIRED silently refreshes once and retries the request', async () => {
    const seen = fakeServer('fresh-token');
    const refresh = mockRefresh('fresh-token');

    const res = await api.get('/anything');

    expect(res.data).toEqual({ hello: 'world' });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh.mock.calls[0]?.[0]).toMatch(/\/auth\/refresh$/);
    expect(refresh.mock.calls[0]?.[2]).toMatchObject({ withCredentials: true });
    expect(seen).toEqual(['Bearer stale-token', 'Bearer fresh-token']);
    expect(getAccessToken()).toBe('fresh-token');
  });

  it('TC-AUTH-07 concurrent 401s share ONE refresh call (refresh tokens rotate)', async () => {
    fakeServer('fresh-token');
    const refresh = mockRefresh('fresh-token');

    const results = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);

    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('refreshSession() calls made at the same time are de-duplicated (StrictMode double effect)', async () => {
    const refresh = mockRefresh();
    const [a, b] = await Promise.all([refreshSession(), refreshSession()]);
    expect(a).toBe(b);
    expect(refresh).toHaveBeenCalledTimes(1);
    // …and the next call after it settles goes out again.
    await refreshSession();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('TC-AUTH-08 when refresh fails, clears the token, signals session expiry and rejects', async () => {
    fakeServer('never');
    vi.spyOn(axios, 'post').mockRejectedValue(apiError(401, 'REFRESH_INVALID'));
    const expired = vi.fn();
    setSessionExpiredHandler(expired);

    await expect(api.get('/anything')).rejects.toMatchObject({ response: { status: 401 } });

    expect(expired).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
  });

  it('retries at most once: a second 401 after refreshing is returned to the caller', async () => {
    fakeServer('never-valid');
    const refresh = mockRefresh('still-rejected');

    await expect(api.get('/anything')).rejects.toMatchObject({ response: { status: 401 } });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not refresh for INVALID_CREDENTIALS (e.g. wrong current password)', async () => {
    fakeServer('never', 'INVALID_CREDENTIALS');
    const refresh = mockRefresh();

    await expect(api.put('/auth/password', {})).rejects.toMatchObject({
      response: { status: 401 },
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it('does not refresh for login / register / refresh endpoints', async () => {
    fakeServer('never');
    const refresh = mockRefresh();

    for (const url of ['/auth/login', '/auth/register']) {
      await expect(api.post(url, {})).rejects.toBeDefined();
    }
    expect(refresh).not.toHaveBeenCalled();
  });

  it('does not refresh for non-401 errors', async () => {
    api.defaults.adapter = async (config) => reject(config, 422, 'VALIDATION_ERROR');
    const refresh = mockRefresh();
    await expect(api.get('/x')).rejects.toMatchObject({ response: { status: 422 } });
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('access token storage', () => {
  it('D11 keeps the access token in memory only — nothing in localStorage/sessionStorage', () => {
    setAccessToken('secret-token');
    expect(getAccessToken()).toBe('secret-token');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});

describe('parseApiError', () => {
  it('reads the docs/04 error body including field details', () => {
    const err = apiError(422, 'VALIDATION_ERROR', 'Invalid request', [
      { field: 'password', message: 'Too short' },
    ]);
    expect(parseApiError(err)).toEqual({
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Invalid request',
      details: [{ field: 'password', message: 'Too short' }],
    });
  });

  it('describes network failures and unknown errors', () => {
    expect(parseApiError(new axios.AxiosError('Network Error')).code).toBe('NETWORK_ERROR');
    expect(parseApiError(new Error('boom')).code).toBe('UNKNOWN');
  });
});

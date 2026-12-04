import type { Express } from 'express';
import request from 'supertest';

let counter = 0;
export function uniqueEmail(prefix = 'user'): string {
  counter += 1;
  return `${prefix}${Date.now()}${counter}@example.com`;
}

export interface Registered {
  email: string;
  password: string;
  accessToken: string;
  /** Raw `mw_refresh=...` pair for the Cookie header. */
  cookie: string;
  user: { id: string; name: string; email: string };
}

/** The `name=value` pair of the mw_refresh Set-Cookie, ready to send back as a Cookie header. */
export function refreshCookiePair(setCookie: string[] | string | undefined): string {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const found = list.find((c) => c.startsWith('mw_refresh='));
  if (!found) throw new Error('No mw_refresh cookie in response');
  return found.split(';')[0] as string;
}

export async function registerUser(
  app: Express,
  overrides: Partial<{ name: string; email: string; password: string }> = {},
): Promise<Registered> {
  const email = overrides.email ?? uniqueEmail();
  const password = overrides.password ?? 'password123';
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: overrides.name ?? 'Test User', email, password });
  if (res.status !== 201)
    throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return {
    email,
    password,
    accessToken: res.body.accessToken,
    cookie: refreshCookiePair(res.headers['set-cookie']),
    user: res.body.user,
  };
}

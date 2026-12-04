import { describe, expect, it } from 'vitest';
import { loadEnv } from './env';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/dev',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
};

describe('loadEnv', () => {
  it('applies docs/01 defaults', () => {
    const e = loadEnv(base);
    expect(e).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
      ACCESS_TOKEN_TTL: '15m',
      REFRESH_TOKEN_TTL_DAYS: 7,
      CLIENT_ORIGIN: 'http://localhost:5173',
      BCRYPT_COST: 12,
    });
    expect(e.APP_TODAY).toBeUndefined();
  });

  it('treats an empty APP_TODAY (as in .env.example) as unset, and validates a set one', () => {
    expect(loadEnv({ ...base, APP_TODAY: '' }).APP_TODAY).toBeUndefined();
    expect(loadEnv({ ...base, APP_TODAY: '2026-11-11' }).APP_TODAY).toBe('2026-11-11');
    expect(() => loadEnv({ ...base, APP_TODAY: '11/11/2026' })).toThrow(/APP_TODAY/);
  });

  it('uses DATABASE_URL_TEST when NODE_ENV=test, and requires it', () => {
    const test = loadEnv({
      ...base,
      NODE_ENV: 'test',
      DATABASE_URL_TEST: 'postgresql://u:p@localhost/x_test',
    });
    expect(test.DATABASE_URL).toBe('postgresql://u:p@localhost/x_test');
    expect(() => loadEnv({ ...base, NODE_ENV: 'test' })).toThrow(/DATABASE_URL_TEST/);
  });

  it('lists every problem at once', () => {
    expect(() => loadEnv({ NODE_ENV: 'development' })).toThrow(
      /DATABASE_URL[\s\S]*JWT_ACCESS_SECRET[\s\S]*JWT_REFRESH_SECRET/,
    );
  });

  it('rejects placeholder or identical secrets in production', () => {
    expect(() =>
      loadEnv({
        ...base,
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'change-me-64-chars'.padEnd(40, 'x'),
      }),
    ).toThrow(/JWT_ACCESS_SECRET/);
    expect(() =>
      loadEnv({ ...base, NODE_ENV: 'production', JWT_REFRESH_SECRET: base.JWT_ACCESS_SECRET }),
    ).toThrow(/Must differ/);
    expect(loadEnv({ ...base, NODE_ENV: 'production' }).NODE_ENV).toBe('production');
  });
});

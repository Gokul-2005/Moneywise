import { defineConfig } from 'vitest/config';

const TEST_DB =
  process.env.DATABASE_URL_TEST ?? 'postgresql://moneywise:moneywise@localhost:5432/moneywise_test';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    globalSetup: ['src/test/globalSetup.ts'],
    setupFiles: ['src/test/setup.ts'],
    // All files share one Postgres database, so run them one at a time.
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/test/**', 'src/server.ts', 'src/types/**'],
      reporter: ['text', 'json-summary'],
      reportsDirectory: 'coverage',
    },
    testTimeout: 20_000,
    hookTimeout: 30_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DB,
      DATABASE_URL_TEST: TEST_DB,
      JWT_ACCESS_SECRET: 'test-access-secret-0123456789abcdef',
      JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789abcdef',
      ACCESS_TOKEN_TTL: '15m',
      REFRESH_TOKEN_TTL_DAYS: '7',
      CLIENT_ORIGIN: 'http://localhost:5173',
      BCRYPT_COST: '4',
      APP_TODAY: '2026-11-11',
    },
  },
});

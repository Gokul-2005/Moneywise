import { defineConfig, devices } from '@playwright/test';

// E2E runs on its own ports against the TEST database so it never collides with `npm run dev`.
const API_PORT = 4100;
const WEB_PORT = 5273;
// 127.0.0.1 (not "localhost"): reliable when an HTTP proxy is configured and avoids IPv4/IPv6 ambiguity.
const HOST = '127.0.0.1';
const WEB_ORIGIN = `http://${HOST}:${WEB_PORT}`;
const TEST_DB =
  process.env.DATABASE_URL_TEST ?? 'postgresql://moneywise:moneywise@localhost:5432/moneywise_test';

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  // One worker, in order: specs share one DB and the login rate limiter (per IP).
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: WEB_ORIGIN,
    trace: 'retain-on-failure',
    timezoneId: 'Asia/Kolkata',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Always a fresh API process so the in-memory login rate limiter starts empty.
      command: 'npx tsx src/server.ts',
      cwd: './server',
      url: `http://${HOST}:${API_PORT}/api/v1/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        DATABASE_URL: TEST_DB,
        DATABASE_URL_TEST: TEST_DB,
        JWT_ACCESS_SECRET: 'e2e-access-secret-0123456789abcdef',
        JWT_REFRESH_SECRET: 'e2e-refresh-secret-0123456789abcdef',
        // Short-lived access tokens so TC-AUTH-07 can watch a real silent refresh.
        ACCESS_TOKEN_TTL: '3s',
        REFRESH_TOKEN_TTL_DAYS: '7',
        CLIENT_ORIGIN: WEB_ORIGIN,
        BCRYPT_COST: '4',
        APP_TODAY: '2026-11-11',
        LOG_LEVEL: 'silent',
      },
    },
    {
      command: `npx vite --host ${HOST} --port ${WEB_PORT}`,
      cwd: './client',
      url: WEB_ORIGIN,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_API_URL: `http://${HOST}:${API_PORT}/api/v1` },
    },
  ],
});

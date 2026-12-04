import { execSync } from 'node:child_process';

/** Bring the test database to the latest migration before the API starts. */
export default function globalSetup(): void {
  const url =
    process.env.DATABASE_URL_TEST ??
    'postgresql://moneywise:moneywise@localhost:5432/moneywise_test';
  if (!/_test(\?|$)/.test(url)) {
    throw new Error(`Refusing to run e2e against a database not ending in _test: ${url}`);
  }
  execSync('npx prisma migrate deploy', {
    cwd: './server',
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
}

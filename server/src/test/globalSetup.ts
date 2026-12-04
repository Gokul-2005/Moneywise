import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** Runs once per `vitest run`: bring the test database to the latest migration. */
export default function setup(): void {
  const url =
    process.env.DATABASE_URL_TEST ??
    'postgresql://moneywise:moneywise@localhost:5432/moneywise_test';
  if (!/_test(\?|$)/.test(url)) {
    throw new Error(`Refusing to migrate a database whose name does not end in _test: ${url}`);
  }
  execSync('npx prisma migrate deploy', {
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
}

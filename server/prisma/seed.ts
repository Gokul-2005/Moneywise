/**
 * Idempotent dev seed: the demo user from seed/reference-dataset.json plus the
 * default categories. The reference transactions/budgets/bills/goals are loaded
 * by `npm run db:seed:reference` (Sprint 2).
 */
import bcrypt from 'bcrypt';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from '../src/config/env';
import { seedDefaultCategories } from '../src/modules/categories/defaultCategories';
import { prisma } from '../src/utils/prisma';

async function main(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to run the demo seed in production.');
  }
  const datasetPath = fileURLToPath(new URL('../../seed/reference-dataset.json', import.meta.url));
  const dataset = JSON.parse(readFileSync(datasetPath, 'utf8')) as {
    user: { name: string; email: string; password: string };
  };
  const { name, email, password } = dataset.user;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Demo user ${email} already exists — nothing to do.`);
    return;
  }
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_COST);
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { name, email, passwordHash } });
    const n = await seedDefaultCategories(tx, user.id);
    console.log(`Created demo user ${email} with ${n} default categories.`);
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

/**
 * `npm run db:seed:reference` — idempotent: deletes and recreates the demo user with the full
 * reference dataset (docs/02 "Reference figures"). Logic lives in modules/settings/referenceData.ts.
 */
import { env } from '../src/config/env';
import { loadReferenceData } from '../src/modules/settings/referenceData';
import { prisma } from '../src/utils/prisma';

async function main(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to run the reference seed in production.');
  }
  const s = await loadReferenceData();
  console.log(
    `Reference data loaded for ${s.email}: ${s.categories} categories, ${s.transactions} transactions, ` +
      `${s.budgets} budgets, ${s.bills} bills, ${s.goals} goals.`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

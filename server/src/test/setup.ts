import { afterAll, beforeAll } from 'vitest';
import { env } from '../config/env';
import { prisma } from '../utils/prisma';

/**
 * Per test file: wipe all data so files never see each other's rows.
 * (Schema is migrated once in globalSetup; TRUNCATE users CASCADE clears every
 * table that references it.)
 */
beforeAll(async () => {
  if (!/_test(\?|$)/.test(env.DATABASE_URL)) {
    throw new Error('Refusing to truncate a database whose name does not end in _test');
  }
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "users" RESTART IDENTITY CASCADE');
});

afterAll(async () => {
  await prisma.$disconnect();
});

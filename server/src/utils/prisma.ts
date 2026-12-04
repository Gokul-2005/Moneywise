import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';

// Explicit URL so NODE_ENV=test always resolves to DATABASE_URL_TEST (see config/env.ts).
export const prisma = new PrismaClient({ datasourceUrl: env.DATABASE_URL });

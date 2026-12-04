import { config as loadDotenv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Load the repo-root .env (silently skipped if absent). Never overrides real env vars.
loadDotenv({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });

const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    DATABASE_URL_TEST: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
    JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
    ACCESS_TOKEN_TTL: z
      .string()
      .regex(/^\d+[smhd]$/, 'ACCESS_TOKEN_TTL must look like 15m, 1h, 30s')
      .default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
    CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
    BCRYPT_COST: z.coerce.number().int().min(4).max(15).default(12),
    APP_TODAY: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'APP_TODAY must be YYYY-MM-DD')
        .optional(),
    ),
    // Absolute path of the built client (client/dist). When set, the API also serves the SPA.
    CLIENT_DIST: z.preprocess(emptyToUndefined, z.string().optional()),
    APP_VERSION: z.string().default('0.1.0'),
    LOG_LEVEL: z.string().optional(),
  })
  .superRefine((e, ctx) => {
    if (e.NODE_ENV === 'test' && !e.DATABASE_URL_TEST) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL_TEST'],
        message: 'Required when NODE_ENV=test',
      });
    }
    if (e.NODE_ENV === 'production') {
      for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
        if (e[key].length < 32 || e[key].startsWith('change-me')) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: 'Use a random secret of at least 32 characters in production',
          });
        }
      }
      if (e.JWT_ACCESS_SECRET === e.JWT_REFRESH_SECRET) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_REFRESH_SECRET'],
          message: 'Must differ from JWT_ACCESS_SECRET',
        });
      }
    }
  });

export type Env = Omit<z.infer<typeof schema>, 'DATABASE_URL_TEST'> & { DATABASE_URL: string };

/** Parse and validate an environment. Throws one readable Error listing every problem. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map(
      (i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`,
    );
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  const { DATABASE_URL_TEST, ...rest } = parsed.data;
  // Tests must never touch the dev database.
  const DATABASE_URL =
    rest.NODE_ENV === 'test' && DATABASE_URL_TEST ? DATABASE_URL_TEST : rest.DATABASE_URL;
  return { ...rest, DATABASE_URL };
}

export const env: Env = loadEnv();

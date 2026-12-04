import { Prisma } from '@prisma/client';
import type { AuthUser, LoginInput, RegisterInput } from '@moneywise/shared';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { addDaysToInstant, nowInstant } from '../../utils/clock';
import { randomToken, sha256 } from '../../utils/crypto';
import { AppError } from '../../utils/errors';
import { prisma } from '../../utils/prisma';
import { seedDefaultCategories } from '../categories/defaultCategories';

export interface AuthResult {
  accessToken: string;
  /** Raw refresh token — goes in the cookie only; the DB stores its SHA-256. */
  refreshToken: string;
  user: AuthUser;
}

const REFRESH_INVALID = () =>
  new AppError(401, 'REFRESH_INVALID', 'Session expired. Please sign in again.');
const INVALID_CREDENTIALS = () =>
  new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');

function toAuthUser(u: { id: string; name: string; email: string }): AuthUser {
  return { id: u.id, name: u.name, email: u.email };
}

export function signAccessToken(userId: string): string {
  return jwt.sign({}, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'],
  });
}

async function issueRefreshToken(db: Prisma.TransactionClient, userId: string): Promise<string> {
  const token = randomToken(32);
  await db.refreshToken.create({
    data: {
      userId,
      tokenHash: sha256(token),
      expiresAt: addDaysToInstant(env.REFRESH_TOKEN_TTL_DAYS),
    },
  });
  return token;
}

// A real hash to compare against when the email is unknown, so login timing
// does not reveal which emails are registered.
let dummyHash: Promise<string> | undefined;
function getDummyHash(): Promise<string> {
  dummyHash ??= bcrypt.hash(randomToken(16), env.BCRYPT_COST);
  return dummyHash;
}

export async function register(input: RegisterInput): Promise<AuthResult> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existing) throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists');

  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_COST);
  try {
    // User, default categories and first session succeed or fail together (CLAUDE.md rule 6).
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { name: input.name, email: input.email, passwordHash },
      });
      await seedDefaultCategories(tx, user.id);
      const refreshToken = await issueRefreshToken(tx, user.id);
      return { accessToken: signAccessToken(user.id), refreshToken, user: toAuthUser(user) };
    });
  } catch (err) {
    // Lost a race with a concurrent registration of the same email.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
    }
    throw err;
  }
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const matches = await bcrypt.compare(
    input.password,
    user?.passwordHash ?? (await getDummyHash()),
  );
  if (!user || !matches) throw INVALID_CREDENTIALS();

  const refreshToken = await prisma.$transaction((tx) => issueRefreshToken(tx, user.id));
  return { accessToken: signAccessToken(user.id), refreshToken, user: toAuthUser(user) };
}

/** Rotate: the presented token is revoked and a new one issued, atomically. */
export async function refresh(rawToken: string | undefined): Promise<AuthResult> {
  if (!rawToken) throw REFRESH_INVALID();
  const tokenHash = sha256(rawToken);

  return prisma.$transaction(async (tx) => {
    const now = nowInstant();
    const row = await tx.refreshToken.findFirst({ where: { tokenHash }, include: { user: true } });
    if (!row || row.revokedAt || row.expiresAt <= now) throw REFRESH_INVALID();

    // Conditional update so two concurrent refreshes cannot both rotate the same token.
    const claimed = await tx.refreshToken.updateMany({
      where: { id: row.id, revokedAt: null },
      data: { revokedAt: now },
    });
    if (claimed.count !== 1) throw REFRESH_INVALID();

    const refreshToken = await issueRefreshToken(tx, row.userId);
    return { accessToken: signAccessToken(row.userId), refreshToken, user: toAuthUser(row.user) };
  });
}

/**
 * Revoke the session's refresh token. Idempotent: a missing, unknown or already
 * revoked token is not an error (the caller is effectively signed out already).
 */
export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: sha256(rawToken), revokedAt: null },
    data: { revokedAt: nowInstant() },
  });
}

export async function me(userId: string): Promise<AuthUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
  return toAuthUser(user);
}

/** Verify the current password, set the new one, revoke every OTHER session. */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  currentRawRefreshToken: string | undefined,
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
  }

  const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_COST);
  const keepHash = currentRawRefreshToken ? sha256(currentRawRefreshToken) : undefined;
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null, ...(keepHash ? { tokenHash: { not: keepHash } } : {}) },
      data: { revokedAt: nowInstant() },
    }),
  ]);
}

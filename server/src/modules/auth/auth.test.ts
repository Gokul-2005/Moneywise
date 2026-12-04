import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app';
import { env, loadEnv } from '../../config/env';
import { refreshCookiePair, registerUser, uniqueEmail } from '../../test/helpers';
import { sha256 } from '../../utils/crypto';
import { prisma } from '../../utils/prisma';
import { DEFAULT_CATEGORIES } from '../categories/defaultCategories';
import type * as DefaultCategoriesModule from '../categories/defaultCategories';

const seedControl = vi.hoisted(() => ({ fail: false }));
vi.mock('../categories/defaultCategories', async (importOriginal) => {
  const actual = await importOriginal<typeof DefaultCategoriesModule>();
  return {
    ...actual,
    seedDefaultCategories: (...args: Parameters<typeof actual.seedDefaultCategories>) => {
      if (seedControl.fail) throw new Error('boom');
      return actual.seedDefaultCategories(...args);
    },
  };
});

const app = createApp();
const api = '/api/v1/auth';

function setCookieOf(res: request.Response): string {
  const list = res.headers['set-cookie'] as unknown as string[] | undefined;
  const found = list?.find((c) => c.startsWith('mw_refresh='));
  if (!found) throw new Error('no mw_refresh cookie');
  return found;
}

describe('POST /auth/register', () => {
  it('TC-AUTH-01 registers, seeds default categories in the same transaction and signs in', async () => {
    const email = uniqueEmail('reg');
    const res = await request(app)
      .post(`${api}/register`)
      .send({ name: 'Asha', email, password: 'password123' });

    expect(res.status).toBe(201);
    expect(typeof res.body.accessToken).toBe('string');
    expect(res.body.user).toEqual({ id: expect.any(String), name: 'Asha', email });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(setCookieOf(res)).toMatch(/^mw_refresh=[0-9a-f]{64};/);

    const categories = await prisma.category.findMany({ where: { userId: res.body.user.id } });
    expect(DEFAULT_CATEGORIES).toHaveLength(17);
    expect(categories).toHaveLength(17);
    expect(categories.every((c) => c.isDefault)).toBe(true);
    expect(categories.map((c) => c.name)).toContain('Subscriptions');

    // The returned access token works immediately.
    const me = await request(app)
      .get(`${api}/me`)
      .set('Authorization', `Bearer ${res.body.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body).toEqual({ id: res.body.user.id, name: 'Asha', email });
  });

  it('TC-AUTH-01 normalises email to lowercase', async () => {
    const res = await request(app)
      .post(`${api}/register`)
      .send({ name: 'Case', email: `  MiXeD${Date.now()}@Example.com `, password: 'password123' });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe(res.body.user.email.toLowerCase());
  });

  it('TC-AUTH-02 rejects an existing email with 409 EMAIL_TAKEN (case-insensitive)', async () => {
    const first = await registerUser(app);
    const res = await request(app)
      .post(`${api}/register`)
      .send({ name: 'Dup', email: first.email.toUpperCase(), password: 'password123' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
    expect(await prisma.user.count({ where: { email: first.email } })).toBe(1);
  });

  it('TC-AUTH-03 rejects a password shorter than 8 characters with a field error', async () => {
    const res = await request(app)
      .post(`${api}/register`)
      .send({ name: 'Weak', email: uniqueEmail(), password: 'short' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([
      { field: 'password', message: 'Password must be at least 8 characters' },
    ]);
  });

  it('TC-AUTH-03 reports every invalid field and creates nothing', async () => {
    const before = await prisma.user.count();
    const res = await request(app)
      .post(`${api}/register`)
      .send({ name: '', email: 'nope', password: '1' });
    expect(res.status).toBe(422);
    const fields = (res.body.error.details as { field: string }[]).map((d) => d.field).sort();
    expect(fields).toEqual(['email', 'name', 'password']);
    expect(await prisma.user.count()).toBe(before);
  });

  it('TC-AUTH-01 rolls back the user and session if seeding default categories fails', async () => {
    const email = uniqueEmail('atomic');
    seedControl.fail = true;
    try {
      const res = await request(app)
        .post(`${api}/register`)
        .send({ name: 'Atomic', email, password: 'password123' });
      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL');
      expect(JSON.stringify(res.body)).not.toMatch(/boom|stack/i);
    } finally {
      seedControl.fail = false;
    }
    expect(await prisma.user.count({ where: { email } })).toBe(0);
    // …and registering again afterwards succeeds (nothing half-created was left behind).
    const retry = await request(app)
      .post(`${api}/register`)
      .send({ name: 'Atomic', email, password: 'password123' });
    expect(retry.status).toBe(201);
  });
});

describe('POST /auth/login', () => {
  it('TC-AUTH-04 logs in with correct credentials and sets an HttpOnly refresh cookie', async () => {
    const u = await registerUser(app);
    const res = await request(app)
      .post(`${api}/login`)
      .send({ email: u.email, password: u.password });

    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(u.user.id);
    expect(typeof res.body.accessToken).toBe('string');

    const cookie = setCookieOf(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth(;|$)/);
    expect(cookie).toMatch(/Max-Age=604800/);
    // Secure is only set in production.
    expect(cookie).not.toMatch(/Secure/i);

    const payload = jwt.decode(res.body.accessToken) as jwt.JwtPayload;
    expect(payload.sub).toBe(u.user.id);
    expect((payload.exp as number) - (payload.iat as number)).toBe(15 * 60);
  });

  it('TC-AUTH-04 stores only the SHA-256 of the refresh token', async () => {
    const u = await registerUser(app);
    const res = await request(app)
      .post(`${api}/login`)
      .send({ email: u.email, password: u.password });
    const raw = refreshCookiePair(res.headers['set-cookie']).split('=')[1] as string;
    const rows = await prisma.refreshToken.findMany({ where: { userId: u.user.id } });
    expect(rows.some((r) => r.tokenHash === sha256(raw))).toBe(true);
    expect(rows.some((r) => r.tokenHash === raw)).toBe(false);
  });

  it('TC-AUTH-05 wrong password → 401 with the same generic message as an unknown email', async () => {
    const u = await registerUser(app);
    const wrongPassword = await request(app)
      .post(`${api}/login`)
      .send({ email: u.email, password: 'not-the-password' });
    const unknownEmail = await request(app)
      .post(`${api}/login`)
      .send({ email: uniqueEmail('ghost'), password: 'password123' });

    for (const res of [wrongPassword, unknownEmail]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.headers['set-cookie']).toBeUndefined();
  });

  it('TC-AUTH-06 blocks the sixth failed login within 15 minutes with 429', async () => {
    const freshApp = createApp(); // own rate-limit store
    const u = await registerUser(freshApp);
    const attempt = (password: string) =>
      request(freshApp).post(`${api}/login`).send({ email: u.email, password });

    for (let i = 1; i <= 5; i += 1) {
      expect((await attempt('wrong-password')).status).toBe(401);
    }
    const sixth = await attempt('wrong-password');
    expect(sixth.status).toBe(429);
    expect(sixth.body.error.code).toBe('RATE_LIMITED');

    // While blocked, even the correct password is refused.
    expect((await attempt(u.password)).status).toBe(429);
  });

  it('TC-AUTH-06 successful logins do not count towards the limit', async () => {
    const freshApp = createApp();
    const u = await registerUser(freshApp);
    for (let i = 0; i < 8; i += 1) {
      const res = await request(freshApp)
        .post(`${api}/login`)
        .send({ email: u.email, password: u.password });
      expect(res.status).toBe(200);
    }
  });
});

describe('POST /auth/refresh', () => {
  it('TC-AUTH-07 an expired access token is rejected, and the refresh cookie issues a working one', async () => {
    const u = await registerUser(app);
    const expired = jwt.sign({}, env.JWT_ACCESS_SECRET, { subject: u.user.id, expiresIn: -10 });

    const rejected = await request(app).get(`${api}/me`).set('Authorization', `Bearer ${expired}`);
    expect(rejected.status).toBe(401);
    expect(rejected.body.error.code).toBe('TOKEN_EXPIRED');

    const refreshed = await request(app).post(`${api}/refresh`).set('Cookie', u.cookie);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.user.id).toBe(u.user.id);

    const retry = await request(app)
      .get(`${api}/me`)
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`);
    expect(retry.status).toBe(200);
  });

  it('TC-AUTH-07 rotates the refresh token: the old one is revoked and cannot be reused', async () => {
    const u = await registerUser(app);
    const first = await request(app).post(`${api}/refresh`).set('Cookie', u.cookie);
    expect(first.status).toBe(200);
    const rotated = refreshCookiePair(first.headers['set-cookie']);
    expect(rotated).not.toBe(u.cookie);

    const oldRaw = u.cookie.split('=')[1] as string;
    const oldRow = await prisma.refreshToken.findFirst({ where: { tokenHash: sha256(oldRaw) } });
    expect(oldRow?.revokedAt).toBeInstanceOf(Date);

    const reuse = await request(app).post(`${api}/refresh`).set('Cookie', u.cookie);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('REFRESH_INVALID');

    // The rotated token still works.
    expect((await request(app).post(`${api}/refresh`).set('Cookie', rotated)).status).toBe(200);
  });

  it('TC-AUTH-07 rejects a missing, unknown or expired refresh token with 401 REFRESH_INVALID', async () => {
    const none = await request(app).post(`${api}/refresh`);
    expect(none.status).toBe(401);
    expect(none.body.error.code).toBe('REFRESH_INVALID');

    const unknown = await request(app)
      .post(`${api}/refresh`)
      .set('Cookie', `mw_refresh=${'0'.repeat(64)}`);
    expect(unknown.status).toBe(401);

    const u = await registerUser(app);
    await prisma.refreshToken.updateMany({
      where: { userId: u.user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await request(app).post(`${api}/refresh`).set('Cookie', u.cookie);
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe('REFRESH_INVALID');
  });

  it('TC-AUTH-07 two concurrent refreshes with the same token: exactly one wins', async () => {
    const u = await registerUser(app);
    const [a, b] = await Promise.all([
      request(app).post(`${api}/refresh`).set('Cookie', u.cookie),
      request(app).post(`${api}/refresh`).set('Cookie', u.cookie),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 401]);
  });
});

describe('POST /auth/logout', () => {
  it('TC-AUTH-08 revokes the refresh token and clears the cookie', async () => {
    const u = await registerUser(app);
    const res = await request(app)
      .post(`${api}/logout`)
      .set('Authorization', `Bearer ${u.accessToken}`)
      .set('Cookie', u.cookie);

    expect(res.status).toBe(204);
    expect(setCookieOf(res)).toMatch(/^mw_refresh=;/);
    expect(setCookieOf(res)).toMatch(/Expires=Thu, 01 Jan 1970/);

    const after = await request(app).post(`${api}/refresh`).set('Cookie', u.cookie);
    expect(after.status).toBe(401);
    expect(after.body.error.code).toBe('REFRESH_INVALID');
  });

  it('TC-AUTH-08 only ends the calling session, not the user’s other sessions', async () => {
    const u = await registerUser(app);
    const other = await request(app)
      .post(`${api}/login`)
      .send({ email: u.email, password: u.password });
    const otherCookie = refreshCookiePair(other.headers['set-cookie']);

    await request(app)
      .post(`${api}/logout`)
      .set('Authorization', `Bearer ${u.accessToken}`)
      .set('Cookie', u.cookie);
    expect((await request(app).post(`${api}/refresh`).set('Cookie', otherCookie)).status).toBe(200);
  });

  it('TC-AUTH-08 works from the refresh cookie alone, with no bearer token', async () => {
    const u = await registerUser(app);
    const res = await request(app).post(`${api}/logout`).set('Cookie', u.cookie);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(setCookieOf(res)).toMatch(/^mw_refresh=;/);
    expect(setCookieOf(res)).toMatch(/Expires=Thu, 01 Jan 1970/);

    // The token row is revoked in the database…
    const raw = u.cookie.split('=')[1] as string;
    const row = await prisma.refreshToken.findFirstOrThrow({ where: { tokenHash: sha256(raw) } });
    expect(row.revokedAt).toBeInstanceOf(Date);
    // …so it can no longer be used to refresh.
    const after = await request(app).post(`${api}/refresh`).set('Cookie', u.cookie);
    expect(after.status).toBe(401);
    expect(after.body.error.code).toBe('REFRESH_INVALID');
  });

  it('TC-AUTH-08 an expired or garbage access token cannot block signing out', async () => {
    const expiredUser = await registerUser(app);
    const expired = jwt.sign({}, env.JWT_ACCESS_SECRET, {
      subject: expiredUser.user.id,
      expiresIn: -10,
    });
    const r1 = await request(app)
      .post(`${api}/logout`)
      .set('Authorization', `Bearer ${expired}`)
      .set('Cookie', expiredUser.cookie);
    expect(r1.status).toBe(204);
    expect(
      (await request(app).post(`${api}/refresh`).set('Cookie', expiredUser.cookie)).status,
    ).toBe(401);

    const garbageUser = await registerUser(app);
    const r2 = await request(app)
      .post(`${api}/logout`)
      .set('Authorization', 'Bearer not-a-jwt')
      .set('Cookie', garbageUser.cookie);
    expect(r2.status).toBe(204);
    expect(
      (await request(app).post(`${api}/refresh`).set('Cookie', garbageUser.cookie)).status,
    ).toBe(401);
  });

  it('TC-AUTH-08 is idempotent: no cookie, unknown cookie or a repeat all give 204', async () => {
    const none = await request(app).post(`${api}/logout`);
    expect(none.status).toBe(204);
    expect(setCookieOf(none)).toMatch(/^mw_refresh=;/);

    const unknown = await request(app)
      .post(`${api}/logout`)
      .set('Cookie', `mw_refresh=${'0'.repeat(64)}`);
    expect(unknown.status).toBe(204);

    const u = await registerUser(app);
    expect((await request(app).post(`${api}/logout`).set('Cookie', u.cookie)).status).toBe(204);
    expect((await request(app).post(`${api}/logout`).set('Cookie', u.cookie)).status).toBe(204);
  });

  it('TC-AUTH-08 only revokes the presented token, never another user’s sessions', async () => {
    const a = await registerUser(app);
    const b = await registerUser(app);

    await request(app).post(`${api}/logout`).set('Cookie', a.cookie);

    expect((await request(app).post(`${api}/refresh`).set('Cookie', b.cookie)).status).toBe(200);
    expect(
      await prisma.refreshToken.count({ where: { userId: b.user.id, revokedAt: { not: null } } }),
    ).toBe(1); // only the one rotated by that refresh, not by A's logout
  });
});

describe('GET /auth/me', () => {
  it('returns {id, name, email} only', async () => {
    const u = await registerUser(app, { name: 'Me Myself' });
    const res = await request(app).get(`${api}/me`).set('Authorization', `Bearer ${u.accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: u.user.id, name: 'Me Myself', email: u.email });
  });
});

describe('TC-SET-08 PUT /auth/password', () => {
  it('rejects a wrong current password with 401 and changes nothing', async () => {
    const u = await registerUser(app);
    const res = await request(app)
      .put(`${api}/password`)
      .set('Authorization', `Bearer ${u.accessToken}`)
      .set('Cookie', u.cookie)
      .send({ currentPassword: 'definitely-wrong', newPassword: 'brand-new-pass' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(
      (await request(app).post(`${api}/login`).send({ email: u.email, password: u.password }))
        .status,
    ).toBe(200);
  });

  it('validates the new password length (422)', async () => {
    const u = await registerUser(app);
    const res = await request(app)
      .put(`${api}/password`)
      .set('Authorization', `Bearer ${u.accessToken}`)
      .send({ currentPassword: u.password, newPassword: 'short' });
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].field).toBe('newPassword');
  });

  it('changes the password and revokes all OTHER sessions but keeps the current one', async () => {
    const u = await registerUser(app);
    const second = await request(app)
      .post(`${api}/login`)
      .send({ email: u.email, password: u.password });
    const secondCookie = refreshCookiePair(second.headers['set-cookie']);

    const res = await request(app)
      .put(`${api}/password`)
      .set('Authorization', `Bearer ${u.accessToken}`)
      .set('Cookie', u.cookie)
      .send({ currentPassword: u.password, newPassword: 'brand-new-pass' });
    expect(res.status).toBe(204);

    // Other session is dead; current session survives.
    expect((await request(app).post(`${api}/refresh`).set('Cookie', secondCookie)).status).toBe(
      401,
    );
    expect((await request(app).post(`${api}/refresh`).set('Cookie', u.cookie)).status).toBe(200);

    // New password works, old one does not.
    expect(
      (await request(app).post(`${api}/login`).send({ email: u.email, password: 'brand-new-pass' }))
        .status,
    ).toBe(200);
    expect(
      (await request(app).post(`${api}/login`).send({ email: u.email, password: u.password }))
        .status,
    ).toBe(401);
  });
});

describe('password storage', () => {
  it('TC-AUTH-09 stores only a bcrypt hash, never the plaintext', async () => {
    const password = 'S3cret-plaintext!';
    const u = await registerUser(app, { password });
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.user.id } });

    expect(row.passwordHash).not.toBe(password);
    expect(row.passwordHash).not.toContain(password);
    expect(row.passwordHash).toMatch(/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/);
    // Cost factor honours BCRYPT_COST (4 in tests)…
    expect(Number(row.passwordHash.split('$')[2])).toBe(env.BCRYPT_COST);
    // …and the production default is 12 (docs/01).
    const defaults = loadEnv({
      DATABASE_URL: 'postgresql://x',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
    });
    expect(defaults.BCRYPT_COST).toBe(12);
  });

  it('TC-AUTH-09 never returns the hash from any auth endpoint', async () => {
    const u = await registerUser(app);
    const login = await request(app)
      .post(`${api}/login`)
      .send({ email: u.email, password: u.password });
    const me = await request(app).get(`${api}/me`).set('Authorization', `Bearer ${u.accessToken}`);
    for (const res of [login, me]) {
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|password_hash|\$2[aby]\$/);
    }
  });
});

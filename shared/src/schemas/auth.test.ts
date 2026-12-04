import { describe, expect, it } from 'vitest';
import { changePasswordSchema, loginSchema, registerSchema } from './auth';

describe('registerSchema', () => {
  it('accepts valid input and normalises email', () => {
    const r = registerSchema.parse({
      name: '  Asha ',
      email: ' Asha@Example.COM ',
      password: 'password1',
    });
    expect(r).toEqual({ name: 'Asha', email: 'asha@example.com', password: 'password1' });
  });

  it('rejects passwords shorter than 8 characters', () => {
    const r = registerSchema.safeParse({ name: 'A', email: 'a@b.co', password: 'short' });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0]?.path).toEqual(['password']);
    }
  });

  it('rejects passwords over 72 characters (bcrypt limit)', () => {
    const r = registerSchema.safeParse({ name: 'A', email: 'a@b.co', password: 'x'.repeat(73) });
    expect(r.success).toBe(false);
  });

  it('rejects bad email and empty name', () => {
    expect(
      registerSchema.safeParse({ name: '', email: 'a@b.co', password: 'password1' }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ name: 'A', email: 'nope', password: 'password1' }).success,
    ).toBe(false);
  });
});

describe('loginSchema', () => {
  it('requires a password but does not enforce the length rule on login', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
});

describe('changePasswordSchema', () => {
  it('enforces the length rule on the new password', () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: 'old', newPassword: 'short' }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({ currentPassword: 'old', newPassword: 'longenough' }).success,
    ).toBe(true);
  });
});

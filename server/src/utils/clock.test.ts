import { formatDate } from '@moneywise/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDaysToInstant, nowInstant, today } from './clock';

afterEach(() => vi.unstubAllEnvs());

describe('today()', () => {
  it('honours APP_TODAY outside production, as UTC midnight', () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('APP_TODAY', '2026-11-11');
    const d = today();
    expect(d.toISOString()).toBe('2026-11-11T00:00:00.000Z');
  });

  it('ignores APP_TODAY in production and uses the Asia/Kolkata date', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('APP_TODAY', '2026-11-11');
    // 20:00 UTC on 11 Nov is 01:30 IST on 12 Nov.
    expect(formatDate(today(new Date('2026-11-11T20:00:00Z')))).toBe('2026-11-12');
    // 18:00 UTC on 11 Nov is 23:30 IST, still 11 Nov.
    expect(formatDate(today(new Date('2026-11-11T18:00:00Z')))).toBe('2026-11-11');
  });

  it('falls back to the real Kolkata date when APP_TODAY is unset or blank', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('APP_TODAY', '');
    expect(formatDate(today(new Date('2027-01-01T19:00:00Z')))).toBe('2027-01-02');
  });
});

describe('instants', () => {
  it('nowInstant is the real time and is not pinned by APP_TODAY', () => {
    vi.stubEnv('APP_TODAY', '2000-01-01');
    expect(Math.abs(nowInstant().getTime() - Date.now())).toBeLessThan(1000);
  });

  it('addDaysToInstant adds whole days', () => {
    const from = new Date('2026-11-11T10:00:00Z');
    expect(addDaysToInstant(7, from).toISOString()).toBe('2026-11-18T10:00:00.000Z');
  });
});

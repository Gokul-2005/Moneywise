import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app';

const app = createApp();

describe('GET /api/v1/health', () => {
  it('TC-SET-07 is public and reports api, db, the server date (APP_TODAY) and version', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      api: 'ok',
      db: 'ok',
      today: '2026-11-11',
      version: expect.any(String),
    });
  });
});

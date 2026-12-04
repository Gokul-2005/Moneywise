import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { env } from '../../config/env';
import { registerUser } from '../../test/helpers';

const app = createApp();
const api = '/api/v1/auth';

describe('authentication required', () => {
  // (logout is deliberately absent: it is authenticated by the refresh cookie, not a bearer token.)
  it('TC-SEC-02 returns 401 without a token on every protected auth route', async () => {
    const calls = [request(app).get(`${api}/me`), request(app).put(`${api}/password`).send({})];
    for (const res of await Promise.all(calls)) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    }
  });

  it('TC-SEC-02 rejects garbage, wrong-secret, unsigned and non-Bearer tokens', async () => {
    const u = await registerUser(app);
    const wrongSecret = jwt.sign({}, 'some-other-secret-0123456789abcdef', { subject: u.user.id });
    const unsigned = jwt.sign({}, '', { subject: u.user.id, algorithm: 'none' });
    const headers = [
      'Bearer not-a-jwt',
      `Bearer ${wrongSecret}`,
      `Bearer ${unsigned}`,
      `Basic ${u.accessToken}`,
      u.accessToken, // missing the Bearer scheme
    ];
    for (const h of headers) {
      const res = await request(app).get(`${api}/me`).set('Authorization', h);
      expect(res.status, h).toBe(401);
    }
  });

  it('TC-SEC-02 rejects a validly signed token that has no subject', async () => {
    const noSub = jwt.sign({}, env.JWT_ACCESS_SECRET);
    const res = await request(app).get(`${api}/me`).set('Authorization', `Bearer ${noSub}`);
    expect(res.status).toBe(401);
  });

  it('TC-SEC-02 error body follows the docs/04 format', async () => {
    const res = await request(app).get(`${api}/me`);
    expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED', message: expect.any(String) } });
  });
});

describe('security headers', () => {
  it('TC-SEC-05 sets helmet headers and hides x-powered-by', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['referrer-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('TC-SEC-05 also sets them on error responses', async () => {
    const res = await request(app).get(`${api}/me`);
    expect(res.status).toBe(401);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('CORS', () => {
  it('TC-SEC-06 rejects an unknown origin and sends no CORS headers', async () => {
    const res = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORIGIN_NOT_ALLOWED');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('TC-SEC-06 rejects an unknown origin on preflight and on state-changing requests', async () => {
    const preflight = await request(app)
      .options(`${api}/login`)
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(preflight.status).toBe(403);
    expect(preflight.headers['access-control-allow-origin']).toBeUndefined();

    const post = await request(app)
      .post(`${api}/register`)
      .set('Origin', 'https://evil.example')
      .send({ name: 'X', email: 'x@example.com', password: 'password123' });
    expect(post.status).toBe(403);
  });

  it('TC-SEC-06 allows CLIENT_ORIGIN with credentials', async () => {
    const res = await request(app).get('/api/v1/health').set('Origin', env.CLIENT_ORIGIN);
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(env.CLIENT_ORIGIN);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('TC-SEC-06 allows requests with no Origin header (curl, server-to-server)', async () => {
    expect((await request(app).get('/api/v1/health')).status).toBe(200);
  });
});

describe('error format', () => {
  it('returns the standard body for unknown routes and malformed JSON', async () => {
    const notFound = await request(app).get('/api/v1/nope');
    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe('NOT_FOUND');

    const bad = await request(app)
      .post(`${api}/login`)
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('BAD_REQUEST');
    expect(JSON.stringify(bad.body)).not.toMatch(/SyntaxError|at .*\.js/);
  });
});

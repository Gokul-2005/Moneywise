import { CATEGORY_PALETTE } from '@moneywise/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { registerUser, type Registered } from '../../test/helpers';

const app = createApp();
const auth = (u: Registered) => ({ Authorization: `Bearer ${u.accessToken}` });
let alice: Registered;
let bob: Registered;

beforeAll(async () => {
  alice = await registerUser(app);
  bob = await registerUser(app);
});

const make = (u: Registered, body: Record<string, unknown>) =>
  request(app).post('/api/v1/categories').set(auth(u)).send(body);

describe('categories API', () => {
  it('lists the 17 seeded defaults with transactionCount, filterable by type', async () => {
    const all = await request(app).get('/api/v1/categories').set(auth(alice));
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(17);
    expect(all.body.data[0]).toHaveProperty('transactionCount', 0);
    const inc = await request(app).get('/api/v1/categories?type=INCOME').set(auth(alice));
    expect(inc.body.data).toHaveLength(5);
    expect((await request(app).get('/api/v1/categories?type=BAD').set(auth(alice))).status).toBe(
      422,
    );
  });

  it('TC-CAT-01 creates an expense category that is then listed', async () => {
    const res = await make(alice, {
      type: 'EXPENSE',
      name: 'Pets',
      color: '#f43f5e',
      icon: 'paw-print',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: 'Pets',
      color: '#F43F5E',
      icon: 'paw-print',
      isDefault: false,
      transactionCount: 0,
    });
    const list = await request(app).get('/api/v1/categories?type=EXPENSE').set(auth(alice));
    expect(list.body.data.map((c: { name: string }) => c.name)).toContain('Pets');
  });

  it('defaults the icon to "tag" (D10)', async () => {
    const res = await make(alice, { type: 'EXPENSE', name: 'NoIcon', color: '#0D9488' });
    expect(res.status).toBe(201);
    expect(res.body.icon).toBe('tag');
  });

  it('TC-CAT-02 duplicate name in the same type is 409; same name in the other type is fine', async () => {
    expect((await make(alice, { type: 'EXPENSE', name: 'Dup', color: '#0D9488' })).status).toBe(
      201,
    );
    const dup = await make(alice, { type: 'EXPENSE', name: ' dup ', color: '#F97316' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE');
    expect((await make(alice, { type: 'INCOME', name: 'Dup', color: '#0D9488' })).status).toBe(201);
  });

  it('validates the body (422 with field details)', async () => {
    const res = await make(alice, { type: 'EXPENSE', name: '', color: 'red', icon: 'nope' });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual([
      'color',
      'icon',
      'name',
    ]);
  });

  it('updates a category; renaming onto an existing name is 409', async () => {
    const a = (await make(alice, { type: 'EXPENSE', name: 'Upd A', color: '#0D9488' })).body;
    await make(alice, { type: 'EXPENSE', name: 'Upd B', color: '#0D9488' });
    const ok = await request(app)
      .put(`/api/v1/categories/${a.id}`)
      .set(auth(alice))
      .send({ type: 'EXPENSE', name: 'Upd A2', color: '#3B82F6', icon: 'gift' });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ name: 'Upd A2', color: '#3B82F6', icon: 'gift' });
    const clash = await request(app)
      .put(`/api/v1/categories/${a.id}`)
      .set(auth(alice))
      .send({ type: 'EXPENSE', name: 'upd b', color: '#3B82F6', icon: 'gift' });
    expect(clash.status).toBe(409);
  });

  it('TC-CAT-06 deletes an unused category', async () => {
    const c = (await make(alice, { type: 'EXPENSE', name: 'Temp', color: '#0D9488' })).body;
    const del = await request(app).delete(`/api/v1/categories/${c.id}`).set(auth(alice));
    expect(del.status).toBe(204);
    const list = await request(app).get('/api/v1/categories').set(auth(alice));
    expect(list.body.data.map((x: { id: string }) => x.id)).not.toContain(c.id);
  });

  it('TC-CAT-05 deleting a category in use is 409 CATEGORY_IN_USE and keeps it; type cannot change', async () => {
    const c = (await make(alice, { type: 'EXPENSE', name: 'Used', color: '#0D9488' })).body;
    const t = await request(app)
      .post('/api/v1/transactions')
      .set(auth(alice))
      .send({ type: 'EXPENSE', title: 'x', amount: 5, categoryId: c.id, txnDate: '2026-11-01' });
    expect(t.status).toBe(201);
    const del = await request(app).delete(`/api/v1/categories/${c.id}`).set(auth(alice));
    expect(del.status).toBe(409);
    expect(del.body.error.code).toBe('CATEGORY_IN_USE');
    expect(del.body.error.message).toMatch(/1 transaction/);
    const list = await request(app).get('/api/v1/categories?type=EXPENSE').set(auth(alice));
    expect(list.body.data.find((x: { id: string }) => x.id === c.id).transactionCount).toBe(1);
    const retype = await request(app)
      .put(`/api/v1/categories/${c.id}`)
      .set(auth(alice))
      .send({ type: 'INCOME', name: 'Used', color: '#0D9488', icon: 'tag' });
    expect(retype.status).toBe(409);
    expect(retype.body.error.code).toBe('CATEGORY_IN_USE');
  });

  it('TC-CAT-04 palette has 24 colours, flags used ones, and omits the reserved green/red', async () => {
    await make(alice, { type: 'EXPENSE', name: 'Palette', color: '#7C3AED' });
    const res = await request(app).get('/api/v1/categories/palette').set(auth(alice));
    expect(res.status).toBe(200);
    expect(res.body.colors).toHaveLength(24);
    expect(res.body.colors.map((c: { hex: string }) => c.hex)).toEqual([...CATEGORY_PALETTE]);
    const byHex = Object.fromEntries(
      res.body.colors.map((c: { hex: string; used: boolean }) => [c.hex, c.used]),
    );
    expect(byHex['#7C3AED']).toBe(true);
    expect(byHex['#0D9488']).toBe(true); // Housing default
    expect(byHex['#C2410C']).toBe(false);
    expect(byHex).not.toHaveProperty('#16A34A');
    expect(byHex).not.toHaveProperty('#DC2626');
    // Another user's usage is not leaked.
    const bobPal = await request(app).get('/api/v1/categories/palette').set(auth(bob));
    expect(bobPal.body.colors.find((c: { hex: string }) => c.hex === '#7C3AED').used).toBe(false);
  });

  it("TC-SEC-01 another user's category is 404 for update and delete; list never includes it", async () => {
    const c = (await make(alice, { type: 'EXPENSE', name: 'Private', color: '#0D9488' })).body;
    const put = await request(app)
      .put(`/api/v1/categories/${c.id}`)
      .set(auth(bob))
      .send({ type: 'EXPENSE', name: 'Hacked', color: '#0D9488', icon: 'tag' });
    expect(put.status).toBe(404);
    expect((await request(app).delete(`/api/v1/categories/${c.id}`).set(auth(bob))).status).toBe(
      404,
    );
    const list = await request(app).get('/api/v1/categories').set(auth(bob));
    expect(list.body.data.map((x: { name: string }) => x.name)).not.toContain('Private');
    expect(
      (await request(app).delete('/api/v1/categories/not-a-uuid').set(auth(alice))).status,
    ).toBe(404);
  });

  it('TC-SEC-02 requires a token', async () => {
    expect((await request(app).get('/api/v1/categories')).status).toBe(401);
    expect((await request(app).get('/api/v1/categories/palette')).status).toBe(401);
  });
});

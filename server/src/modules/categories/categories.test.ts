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

describe('TC-CAT-05 reassign (POST /categories/:id/reassign)', () => {
  const post = (u: Registered, path: string, body: object) =>
    request(app).post(`/api/v1/categories${path}`).set(auth(u)).send(body);
  const mk = async (u: Registered, name: string, type = 'EXPENSE', color = '#0D9488') =>
    (await make(u, { type, name, color, icon: 'tag' })).body as { id: string };
  const txn = (u: Registered, categoryId: string, type = 'EXPENSE') =>
    request(app)
      .post('/api/v1/transactions')
      .set(auth(u))
      .send({ type, title: 't', amount: 10, categoryId, txnDate: '2026-11-01' });
  const budget = (u: Registered, categoryId: string, month: string, limit: number) =>
    request(app).post('/api/v1/budgets').set(auth(u)).send({ categoryId, month, limit });
  const count = async (u: Registered, id: string) =>
    (
      (await request(app).get('/api/v1/categories').set(auth(u))).body.data as {
        id: string;
        transactionCount: number;
      }[]
    ).find((c) => c.id === id)?.transactionCount;

  it('moves transactions, budgets and bills, then the blocked delete succeeds', async () => {
    const from = await mk(alice, 'Old A');
    const to = await mk(alice, 'New A', 'EXPENSE', '#F97316');
    await txn(alice, from.id);
    await txn(alice, from.id);
    await budget(alice, from.id, '2026-11', 500);
    await request(app).post('/api/v1/bills').set(auth(alice)).send({
      name: 'B',
      amount: 50,
      categoryId: from.id,
      frequency: 'MONTHLY',
      nextDueDate: '2026-12-01',
      reminderDays: 3,
    });

    expect(
      (await request(app).delete(`/api/v1/categories/${from.id}`).set(auth(alice))).status,
    ).toBe(409);
    const res = await post(alice, `/${from.id}/reassign`, { toCategoryId: to.id });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ moved: { transactions: 2, budgets: 1, bills: 1 }, deleted: false });
    expect(await count(alice, to.id)).toBe(2);
    expect(await count(alice, from.id)).toBe(0);
    expect(
      (await request(app).delete(`/api/v1/categories/${from.id}`).set(auth(alice))).status,
    ).toBe(204);
  });

  it('deleteSource removes the emptied category in the same call', async () => {
    const from = await mk(alice, 'Old B');
    const to = await mk(alice, 'New B', 'EXPENSE', '#3B82F6');
    await txn(alice, from.id);
    const res = await post(alice, `/${from.id}/reassign`, {
      toCategoryId: to.id,
      deleteSource: true,
    });
    expect(res.body).toMatchObject({ moved: { transactions: 1 }, deleted: true });
    const ids = (await request(app).get('/api/v1/categories').set(auth(alice))).body.data.map(
      (c: { id: string }) => c.id,
    );
    expect(ids).not.toContain(from.id);
    expect(await count(alice, to.id)).toBe(1);
  });

  it('merges a budget the target already has for the same month (limits added)', async () => {
    const from = await mk(alice, 'Old C');
    const to = await mk(alice, 'New C', 'EXPENSE', '#EAB308');
    await budget(alice, from.id, '2026-10', 300);
    await budget(alice, to.id, '2026-10', 700);
    await budget(alice, from.id, '2026-09', 100);
    await post(alice, `/${from.id}/reassign`, { toCategoryId: to.id });
    const oct = await request(app).get('/api/v1/budgets?month=2026-10').set(auth(alice));
    const row = oct.body.envelopes.find((e: { categoryId: string }) => e.categoryId === to.id);
    expect(row.limit).toBe(1000);
    const sep = await request(app).get('/api/v1/budgets?month=2026-09').set(auth(alice));
    expect(sep.body.envelopes.map((e: { categoryId: string }) => e.categoryId)).toContain(to.id);
  });

  it('rejects another type (409), the same category (422), a missing target (422)', async () => {
    const exp = await mk(alice, 'Old D');
    const inc = await mk(alice, 'Inc D', 'INCOME', '#7C3AED');
    await txn(alice, exp.id);
    const type = await post(alice, `/${exp.id}/reassign`, { toCategoryId: inc.id });
    expect(type.status).toBe(409);
    expect(type.body.error.code).toBe('CATEGORY_TYPE_MISMATCH');
    expect((await post(alice, `/${exp.id}/reassign`, { toCategoryId: exp.id })).status).toBe(422);
    expect((await post(alice, `/${exp.id}/reassign`, {})).status).toBe(422);
    expect(await count(alice, exp.id)).toBe(1); // nothing moved
  });

  it("TC-SEC-01 other users' categories are 404 on either side; unauthenticated is 401", async () => {
    const mine = await mk(alice, 'Mine E');
    const theirs = await mk(bob, 'Theirs E');
    await txn(alice, mine.id);
    expect((await post(alice, `/${mine.id}/reassign`, { toCategoryId: theirs.id })).status).toBe(
      404,
    );
    expect((await post(bob, `/${mine.id}/reassign`, { toCategoryId: theirs.id })).status).toBe(404);
    expect(await count(alice, mine.id)).toBe(1);
    expect(
      (await request(app).post(`/api/v1/categories/${mine.id}/reassign`).send({})).status,
    ).toBe(401);
  });
});

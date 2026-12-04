import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { registerUser, type Registered } from '../../test/helpers';
import { loadReferenceData, readReferenceDataset } from '../settings/referenceData';

const app = createApp();
const api = '/api/v1/budgets';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
let demo: string;

async function categoryIds(token: string): Promise<Record<string, string>> {
  const res = await request(app).get('/api/v1/categories').set(auth(token));
  return Object.fromEntries(res.body.data.map((c: { name: string; id: string }) => [c.name, c.id]));
}

beforeAll(async () => {
  await loadReferenceData();
  const { user } = readReferenceDataset();
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: user.email, password: user.password });
  demo = login.body.accessToken;
});

describe('GET /budgets reference figures (Sep 2026)', () => {
  it('TC-BUD-01 Sep 2026 budgeted ₹10,500 / spent ₹7,974 / 75.9%; envelopes 141/83/37/12%', async () => {
    const res = await request(app).get(`${api}?month=2026-09`).set(auth(demo));
    expect(res.status).toBe(200);
    expect(res.body.month).toBe('2026-09');
    expect(res.body.summary).toMatchObject({ budgeted: 10500, spent: 7974, usedPct: 75.9 });
    const rows = res.body.envelopes.map(
      (e: { category: string; spent: number; limit: number; usedPct: number; status: string }) => [
        e.category,
        e.spent,
        e.limit,
        Math.round(e.usedPct),
        e.status,
      ],
    );
    expect(rows).toEqual([
      ['Food Orders', 4216, 3000, 141, 'OVER'],
      ['Groceries', 2483, 3000, 83, 'NEAR'],
      ['Entertainment', 1100, 3000, 37, 'ON_TRACK'],
      ['Instamart', 175, 1500, 12, 'ON_TRACK'],
    ]);
    expect(res.body.envelopes[0]).toMatchObject({ usedPct: 140.5, remaining: -1216 });
  });

  it('TC-BUD-02 status thresholds hold through the API (79/80/100/101%)', async () => {
    const u = await registerUser(app);
    const c = await categoryIds(u.accessToken);
    const names = ['Food Orders', 'Groceries', 'Utilities', 'Healthcare'] as const;
    const spends = [79, 80, 100, 101];
    for (const [i, name] of names.entries()) {
      await request(app)
        .post(api)
        .set(auth(u.accessToken))
        .send({ categoryId: c[name], month: '2026-08', limit: 100 })
        .expect(201);
      await request(app)
        .post('/api/v1/transactions')
        .set(auth(u.accessToken))
        .send({
          type: 'EXPENSE',
          title: 't',
          amount: spends[i],
          categoryId: c[name],
          txnDate: '2026-08-15',
        })
        .expect(201);
    }
    const res = await request(app).get(`${api}?month=2026-08`).set(auth(u.accessToken));
    const status = Object.fromEntries(
      res.body.envelopes.map((e: { category: string; status: string }) => [e.category, e.status]),
    );
    expect(status).toEqual({
      'Food Orders': 'ON_TRACK',
      Groceries: 'NEAR',
      Utilities: 'NEAR',
      Healthcare: 'OVER',
    });
  });

  it('D6 / TC-BUD-03 returns unspent ₹3,742 and overspent ₹1,216 and no netted "left"', async () => {
    const res = await request(app).get(`${api}?month=2026-09`).set(auth(demo));
    expect(res.body.summary.unspent).toBe(3742);
    expect(res.body.summary.overspent).toBe(1216);
    expect(res.body.summary).not.toHaveProperty('left');
    expect(res.body.summary).not.toHaveProperty('remaining');
  });

  it('D2 / TC-BUD-04 isCurrentMonth is true only for November 2026 (today = 2026-11-11)', async () => {
    const nov = await request(app).get(`${api}?month=2026-11`).set(auth(demo));
    const sep = await request(app).get(`${api}?month=2026-09`).set(auth(demo));
    expect(nov.body.isCurrentMonth).toBe(true);
    expect(sep.body.isCurrentMonth).toBe(false);
    // Default month = month of today().
    const def = await request(app).get(api).set(auth(demo));
    expect(def.body.month).toBe('2026-11');
    expect(def.body.isCurrentMonth).toBe(true);
  });

  it('D5 / TC-BUD-05 INFO insight says "in rupees" and names Entertainment ₹1,900', async () => {
    const res = await request(app).get(`${api}?month=2026-09`).set(auth(demo));
    const info = res.body.insights.find((i: { level: string }) => i.level === 'info');
    expect(info.text).toBe(
      '₹3,742 unspent across 3 categories. Most left in rupees: Entertainment (₹1,900)',
    );
  });

  it('TC-BUD-06 DANGER for Food Orders and no praise while an envelope is over', async () => {
    const res = await request(app).get(`${api}?month=2026-09`).set(auth(demo));
    expect(res.body.insights).toHaveLength(2);
    expect(res.body.insights[0]).toEqual({
      level: 'danger',
      text: 'Food Orders is over by ₹1,216',
    });
    expect(res.body.insights.some((i: { level: string }) => i.level === 'success')).toBe(false);
  });

  it('TC-BUD-09 lists every expense category without a budget', async () => {
    const res = await request(app).get(`${api}?month=2026-09`).set(auth(demo));
    const names = res.body.unbudgetedCategories.map((c: { name: string }) => c.name);
    expect(names).toContain('Housing');
    expect(names).toContain('Amma');
    for (const budgeted of ['Food Orders', 'Groceries', 'Entertainment', 'Instamart']) {
      expect(names).not.toContain(budgeted);
    }
    const cats = await request(app).get('/api/v1/categories?type=EXPENSE').set(auth(demo));
    expect(names.length + 4).toBe(cats.body.data.length);
    // November has no envelopes, so every expense category is unbudgeted.
    const nov = await request(app).get(`${api}?month=2026-11`).set(auth(demo));
    expect(nov.body.envelopes).toEqual([]);
    expect(nov.body.unbudgetedCategories).toHaveLength(cats.body.data.length);
    expect(nov.body.summary).toMatchObject({ budgeted: 0, spent: 0, unspent: 0, overspent: 0 });
  });
});

describe('budget writes', () => {
  let alice: Registered;
  let bob: Registered;
  let aliceCat: Record<string, string>;
  let bobCat: Record<string, string>;

  beforeAll(async () => {
    alice = await registerUser(app);
    bob = await registerUser(app);
    aliceCat = await categoryIds(alice.accessToken);
    bobCat = await categoryIds(bob.accessToken);
  });

  const create = (u: Registered, body: Record<string, unknown>) =>
    request(app).post(api).set(auth(u.accessToken)).send(body);

  it('creates, updates and deletes an envelope', async () => {
    const created = await create(alice, {
      categoryId: aliceCat['Healthcare'],
      month: '2026-10',
      limit: 2500.5,
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ month: '2026-10', limit: 2500.5 });
    const upd = await request(app)
      .put(`${api}/${created.body.id}`)
      .set(auth(alice.accessToken))
      .send({ limit: 4000 });
    expect(upd.status).toBe(200);
    expect(upd.body.limit).toBe(4000);
    const del = await request(app).delete(`${api}/${created.body.id}`).set(auth(alice.accessToken));
    expect(del.status).toBe(204);
    const gone = await request(app)
      .delete(`${api}/${created.body.id}`)
      .set(auth(alice.accessToken));
    expect(gone.status).toBe(404);
  });

  it('TC-BUD-08 a duplicate category+month envelope is 409 DUPLICATE', async () => {
    const body = { categoryId: aliceCat['Education'], month: '2026-10', limit: 500 };
    expect((await create(alice, body)).status).toBe(201);
    const dup = await create(alice, body);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE');
  });

  it('rejects an INCOME category with 422 CATEGORY_TYPE_MISMATCH', async () => {
    const res = await create(alice, { categoryId: aliceCat['Salary'], month: '2026-10', limit: 1 });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CATEGORY_TYPE_MISMATCH');
  });

  it('validates the body (limit > 0, month format)', async () => {
    const res = await create(alice, {
      categoryId: aliceCat['Education'],
      month: '2026-13',
      limit: 0,
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it("another user's category or budget is 404", async () => {
    const foreignCat = await create(alice, {
      categoryId: bobCat['Education'],
      month: '2026-10',
      limit: 500,
    });
    expect(foreignCat.status).toBe(404);
    const mine = await create(bob, {
      categoryId: bobCat['Education'],
      month: '2026-10',
      limit: 500,
    });
    const put = await request(app)
      .put(`${api}/${mine.body.id}`)
      .set(auth(alice.accessToken))
      .send({ limit: 1 });
    expect(put.status).toBe(404);
    const del = await request(app).delete(`${api}/${mine.body.id}`).set(auth(alice.accessToken));
    expect(del.status).toBe(404);
    // Alice never sees Bob's envelope.
    const list = await request(app).get(`${api}?month=2026-10`).set(auth(alice.accessToken));
    expect(list.body.envelopes.every((e: { id: string }) => e.id !== mine.body.id)).toBe(true);
  });

  it('requires authentication', async () => {
    expect((await request(app).get(api)).status).toBe(401);
  });

  it('TC-BUD-07 copy last month fills an empty month and never overwrites', async () => {
    const u = await registerUser(app);
    const c = await categoryIds(u.accessToken);
    for (const [name, limit] of [
      ['Food Orders', 3000],
      ['Groceries', 2000],
      ['Utilities', 1500],
    ] as const) {
      await create(u, { categoryId: c[name], month: '2026-09', limit });
    }
    await create(u, { categoryId: c['Groceries'], month: '2026-10', limit: 999 });

    const res = await request(app)
      .post(`${api}/copy`)
      .set(auth(u.accessToken))
      .send({ fromMonth: '2026-09', toMonth: '2026-10' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ created: 2 });

    const oct = await request(app).get(`${api}?month=2026-10`).set(auth(u.accessToken));
    const limits = Object.fromEntries(
      oct.body.envelopes.map((e: { category: string; limit: number }) => [e.category, e.limit]),
    );
    expect(limits).toEqual({ 'Food Orders': 3000, Groceries: 999, Utilities: 1500 });

    const again = await request(app)
      .post(`${api}/copy`)
      .set(auth(u.accessToken))
      .send({ fromMonth: '2026-09', toMonth: '2026-10' });
    expect(again.body).toEqual({ created: 0 });
  });
});

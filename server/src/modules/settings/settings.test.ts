import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { registerUser } from '../../test/helpers';
import { adaptPrototypeBackup } from './prototypeAdapter';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const fixture = (): { stores: Record<string, unknown> } =>
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL('./__fixtures__/prototype-v2.json', import.meta.url)),
      'utf8',
    ),
  );

type Json = Record<string, unknown[]>;
const newUser = async () => (await registerUser(app)).accessToken;
const demo = async (t: string) =>
  request(app).post('/api/v1/settings/reset-demo').set(auth(t)).send({ confirm: 'RESET' });
const backup = async (t: string) =>
  (await request(app).get('/api/v1/settings/backup').set(auth(t))).body as Json;
const restore = (t: string, body: unknown) =>
  request(app)
    .post('/api/v1/settings/restore')
    .set(auth(t))
    .send(body as object);
const sums = async (t: string) =>
  (await request(app).get('/api/v1/transactions').set(auth(t))).body.sums;
const counts = async (t: string) =>
  Object.fromEntries(
    Object.entries(await backup(t))
      .filter(([, v]) => Array.isArray(v))
      .map(([k, v]) => [k, (v as unknown[]).length]),
  );
/** Drop ids / exportedAt and resolve category links to names so two backups compare by content. */
function normalise(b: Json) {
  const cats = new Map((b.categories as { id: string; name: string }[]).map((c) => [c.id, c.name]));
  const strip = (rows: unknown[]) =>
    (rows as Record<string, unknown>[])
      .map(({ id: _id, categoryId, billId: _b, goalId: _g, transactionId: _t, ...r }) => ({
        ...r,
        ...(categoryId ? { category: cats.get(categoryId as string) } : {}),
      }))
      .map((r) => JSON.stringify(r))
      .sort();
  return Object.fromEntries(
    ['categories', 'transactions', 'budgets', 'bills', 'goals', 'goalContributions'].map((k) => [
      k,
      strip(b[k] as unknown[]),
    ]),
  );
}

describe('TC-SET-01 export backup', () => {
  it('returns v3 JSON in rupees with every entity', async () => {
    const t = await newUser();
    await demo(t);
    const res = await request(app).get('/api/v1/settings/backup').set(auth(t));
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(
      /attachment; filename="moneywise-backup-\d{4}-\d{2}-\d{2}\.json"/,
    );
    expect(res.body).toMatchObject({ app: 'moneywise', backupVersion: 3 });
    expect(Object.keys(res.body)).toEqual(
      expect.arrayContaining([
        'categories',
        'transactions',
        'budgets',
        'bills',
        'billPayments',
        'goals',
        'goalContributions',
        'exportedAt',
      ]),
    );
    expect(res.body.categories).toHaveLength(19);
    expect(res.body.transactions).toHaveLength(39);
    expect(res.body.budgets).toHaveLength(4);
    expect(res.body.bills).toHaveLength(3);
    expect(res.body.goals).toHaveLength(1);
    const rent = res.body.transactions.find((x: { title: string }) => x.title === 'House Rent');
    expect(rent.amount).toBe(6500); // rupees, never paise
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/v1/settings/backup')).status).toBe(401);
  });
});

describe('TC-SET-02 restore valid backup', () => {
  it('replaces all data; export → clear → restore round-trips exactly', async () => {
    const t = await newUser();
    await demo(t);
    const before = await backup(t);
    const beforeSums = await sums(t);

    await request(app)
      .delete('/api/v1/settings/finance-data')
      .set(auth(t))
      .send({ confirm: 'DELETE' });
    expect((await counts(t)).transactions).toBe(0);

    const res = await restore(t, before);
    expect(res.status).toBe(200);
    expect(res.body.restored.transactions).toBe(39);
    expect(normalise(await backup(t))).toEqual(normalise(before));
    expect(await sums(t)).toEqual(beforeSums);
    expect(beforeSums).toEqual({ income: 120481, expenses: 44595 });
  });

  it('replaces (not merges) whatever was there', async () => {
    const t = await newUser();
    await demo(t);
    const small = await backup(t);
    await request(app)
      .post('/api/v1/transactions')
      .set(auth(t))
      .send({
        type: 'EXPENSE',
        title: 'Extra',
        amount: 10,
        categoryId: (small.categories as { id: string; type: string }[]).find(
          (c) => c.type === 'EXPENSE',
        )?.id,
        txnDate: '2026-11-01',
      });
    expect((await counts(t)).transactions).toBe(40);
    await restore(t, small);
    expect((await counts(t)).transactions).toBe(39);
  });
});

describe('TC-SET-03 restore corrupted file', () => {
  it('invalid JSON → 422 and nothing changes', async () => {
    const t = await newUser();
    await demo(t);
    const before = await counts(t);
    const res = await request(app)
      .post('/api/v1/settings/restore')
      .set(auth(t))
      .set('Content-Type', 'application/json')
      .send('{"app":"moneywise", oops');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_BACKUP');
    expect(await counts(t)).toEqual(before);
  });

  it.each([
    ['wrong shape', () => ({ hello: 'world' })],
    ['wrong version', (b: Json) => ({ ...b, backupVersion: 99 })],
    [
      'negative amount',
      (b: Json) => ({ ...b, transactions: [{ ...(b.transactions?.[0] as object), amount: -5 }] }),
    ],
    [
      'dangling category',
      (b: Json) => ({
        ...b,
        transactions: [{ ...(b.transactions?.[0] as object), categoryId: 'nope' }],
      }),
    ],
    [
      'bad date',
      (b: Json) => ({
        ...b,
        transactions: [{ ...(b.transactions?.[0] as object), txnDate: '2026-13-45' }],
      }),
    ],
  ])('%s → 422, data unchanged', async (_name, mutate) => {
    const t = await newUser();
    await demo(t);
    const good = await backup(t);
    const before = await counts(t);
    const res = await restore(t, mutate(good));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('INVALID_BACKUP');
    expect(await counts(t)).toEqual(before);
  });
});

describe('TC-SET-04 restore prototype (v2) backup', () => {
  it('adapter maps categories, titles, bills (paid → next cycle) and goals', () => {
    const v3 = adaptPrototypeBackup(fixture()) as {
      transactions: { title: string; amount: number }[];
      categories: { name: string }[];
      bills: { name: string; nextDueDate: string; frequency: string; categoryId: string }[];
      goals: { name: string; target: number }[];
    };
    expect(v3.transactions).toHaveLength(38);
    expect(v3.transactions[0]?.title).toMatch(/sample 1$/);
    expect(v3.categories.filter((c) => c.name === 'Subscriptions')).toHaveLength(1);
    const wifi = v3.bills.find((b) => b.name === 'Airtel Wifi Bill');
    expect(wifi).toMatchObject({ frequency: 'MONTHLY', nextDueDate: '2026-10-20' }); // paid → +1 cycle
    expect(v3.goals[0]).toMatchObject({ name: 'Bike Down Payment', target: 100000 });
  });

  it('restores through the API, converting rupees and adding default categories', async () => {
    const t = await newUser();
    const res = await restore(t, fixture());
    expect(res.status).toBe(200);
    expect(res.body.source).toBe('prototype-v2');
    expect(res.body.restored).toMatchObject({ transactions: 38, budgets: 4, bills: 3, goals: 1 });
    expect(await sums(t)).toEqual({ income: 58881, expenses: 44595 });
    const b = await backup(t);
    const names = (b.categories as { name: string }[]).map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(['Subscriptions', 'Miscellaneous', 'Family']));
    const bills = (await request(app).get('/api/v1/bills').set(auth(t))).body;
    expect(JSON.stringify(bills)).toContain('2026-10-20');
  });

  it.each([
    [
      'unreadable store',
      (f: { stores: Record<string, unknown> }) => ({
        ...f,
        stores: { ...f.stores, state: { raw: '{{' } },
      }),
    ],
    [
      'missing store',
      (f: { stores: Record<string, unknown> }) => ({ ...f, stores: { state: f.stores.state } }),
    ],
  ])('%s → 422', async (_n, mutate) => {
    const t = await newUser();
    const res = await restore(t, mutate(fixture()));
    expect(res.status).toBe(422);
    expect((await counts(t)).transactions).toBe(0);
  });
});

describe('TC-SET-05 clear finance data', () => {
  it('requires the DELETE word', async () => {
    const t = await newUser();
    await demo(t);
    for (const body of [{}, { confirm: 'delete' }, { confirm: 'RESET' }]) {
      const res = await request(app)
        .delete('/api/v1/settings/finance-data')
        .set(auth(t))
        .send(body);
      expect(res.status).toBe(422);
    }
    expect((await counts(t)).transactions).toBe(39);
  });

  it('removes finance data but keeps categories', async () => {
    const t = await newUser();
    await demo(t);
    const res = await request(app)
      .delete('/api/v1/settings/finance-data')
      .set(auth(t))
      .send({ confirm: 'DELETE' });
    expect(res.status).toBe(204);
    expect(await counts(t)).toMatchObject({
      transactions: 0,
      budgets: 0,
      bills: 0,
      billPayments: 0,
      goals: 0,
      goalContributions: 0,
      categories: 19,
    });
  });
});

describe('TC-SET-06 reset to demo', () => {
  it('requires the RESET word', async () => {
    const t = await newUser();
    const res = await request(app)
      .post('/api/v1/settings/reset-demo')
      .set(auth(t))
      .send({ confirm: 'DELETE' });
    expect(res.status).toBe(422);
    expect((await counts(t)).transactions).toBe(0);
  });

  it('loads the reference dataset for the CURRENT user (docs/02 figures)', async () => {
    const reg = await registerUser(app);
    const res = await demo(reg.accessToken);
    expect(res.status).toBe(200);
    expect(res.body.restored).toMatchObject({
      categories: 19,
      transactions: 39,
      budgets: 4,
      bills: 3,
      goals: 1,
    });
    expect(await sums(reg.accessToken)).toEqual({ income: 120481, expenses: 44595 });
    const me = await request(app).get('/api/v1/auth/me').set(auth(reg.accessToken));
    expect(me.body.email).toBe(reg.email); // still the same account
    // idempotent
    await demo(reg.accessToken);
    expect((await counts(reg.accessToken)).transactions).toBe(39);
  });
});

describe('TC-SEC-01 settings are scoped to the caller', () => {
  it("restore / clear / reset never touch another user's data", async () => {
    const a = await newUser();
    const b = await newUser();
    await demo(a);
    const aBefore = await counts(a);
    await demo(b);
    await restore(b, fixture());
    await request(app)
      .delete('/api/v1/settings/finance-data')
      .set(auth(b))
      .send({ confirm: 'DELETE' });
    expect(await counts(a)).toEqual(aBefore);
  });

  it.each([
    ['post', '/api/v1/settings/restore'],
    ['post', '/api/v1/settings/reset-demo'],
    ['delete', '/api/v1/settings/finance-data'],
  ] as const)('%s %s needs a token', async (method, url) => {
    expect((await request(app)[method](url).send({})).status).toBe(401);
  });
});

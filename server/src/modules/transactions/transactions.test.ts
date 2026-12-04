import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { registerUser, type Registered } from '../../test/helpers';
import { prisma } from '../../utils/prisma';

const app = createApp();
const auth = (u: Registered) => ({ Authorization: `Bearer ${u.accessToken}` });
const api = '/api/v1/transactions';

let alice: Registered;
let bob: Registered;
let cat: Record<string, string>; // alice: name -> id
let bobCat: Record<string, string>;

async function categoryIds(u: Registered): Promise<Record<string, string>> {
  const res = await request(app).get('/api/v1/categories').set(auth(u));
  return Object.fromEntries(res.body.data.map((c: { name: string; id: string }) => [c.name, c.id]));
}
const add = (u: Registered, body: Record<string, unknown>) =>
  request(app).post(api).set(auth(u)).send(body);
const expense = (over: Record<string, unknown> = {}) => ({
  type: 'EXPENSE',
  title: 'Snacks',
  amount: 505,
  categoryId: cat['Food Orders'],
  txnDate: '2026-09-13',
  ...over,
});

beforeAll(async () => {
  alice = await registerUser(app);
  bob = await registerUser(app);
  cat = await categoryIds(alice);
  bobCat = await categoryIds(bob);
});

describe('transactions CRUD', () => {
  it('TC-TXN-01 adds ₹505 Food Orders; it is listed and totals update', async () => {
    const res = await add(alice, expense({ title: 'Merry World snacks', note: 'with friends' }));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      type: 'EXPENSE',
      title: 'Merry World snacks',
      amount: 505,
      txnDate: '2026-09-13',
      note: 'with friends',
      source: 'MANUAL',
      category: { name: 'Food Orders', color: '#D946EF', icon: 'bike' },
    });
    const list = await request(app).get(api).set(auth(alice));
    expect(list.body.data[0].id).toBe(res.body.id);
    expect(list.body.sums.expenses).toBe(505);
    expect(list.body.meta).toEqual({ total: 1, page: 1, limit: 25 });
  });

  it('TC-TXN-02 rejects amount 0 and negative with a field error', async () => {
    for (const amount of [0, -10]) {
      const res = await add(alice, expense({ amount }));
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toContainEqual({
        field: 'amount',
        message: 'Must be greater than 0',
      });
    }
  });

  it('TC-TXN-03 requires a category', async () => {
    const res = await add(alice, expense({ categoryId: undefined }));
    expect(res.status).toBe(422);
    expect(res.body.error.details).toContainEqual({
      field: 'categoryId',
      message: 'Category is required',
    });
  });

  it('rejects a category whose type differs from the transaction (422 CATEGORY_TYPE_MISMATCH)', async () => {
    const res = await add(alice, expense({ type: 'INCOME', categoryId: cat['Food Orders'] }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('CATEGORY_TYPE_MISMATCH');
  });

  it('TC-TXN-14 stores ₹1,234.56 as 123456 paise and returns it exactly', async () => {
    const res = await add(alice, expense({ title: 'Decimal', amount: 1234.56 }));
    expect(res.status).toBe(201);
    expect(res.body.amount).toBe(1234.56);
    const row = await prisma.transaction.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(row.amountPaise).toBe(123456);
    expect((await add(alice, expense({ amount: 1.005 }))).status).toBe(422);
  });

  it('TC-TXN-05 edits the amount; GET reflects it and totals change', async () => {
    const created = (await add(alice, expense({ title: 'Edit me', amount: 100 }))).body;
    const before = (await request(app).get(api).set(auth(alice))).body.sums.expenses;
    const put = await request(app)
      .put(`${api}/${created.id}`)
      .set(auth(alice))
      .send(expense({ title: 'Edit me', amount: 250 }));
    expect(put.status).toBe(200);
    expect(put.body.amount).toBe(250);
    expect((await request(app).get(`${api}/${created.id}`).set(auth(alice))).body.amount).toBe(250);
    expect((await request(app).get(api).set(auth(alice))).body.sums.expenses).toBe(before + 150);
  });

  it('TC-TXN-06 deletes; the row is gone and totals shrink', async () => {
    const created = (await add(alice, expense({ title: 'Delete me', amount: 70 }))).body;
    const before = (await request(app).get(api).set(auth(alice))).body.sums.expenses;
    expect((await request(app).delete(`${api}/${created.id}`).set(auth(alice))).status).toBe(204);
    expect((await request(app).get(`${api}/${created.id}`).set(auth(alice))).status).toBe(404);
    expect((await request(app).get(api).set(auth(alice))).body.sums.expenses).toBe(before - 70);
  });

  it('TC-TXN-01 update that changes type must use a category of the new type', async () => {
    const created = (await add(alice, expense({ title: 'Typed' }))).body;
    const bad = await request(app)
      .put(`${api}/${created.id}`)
      .set(auth(alice))
      .send(expense({ type: 'INCOME' }));
    expect(bad.status).toBe(422);
    const ok = await request(app).put(`${api}/${created.id}`).set(auth(alice)).send({
      type: 'INCOME',
      title: 'Typed',
      amount: 5,
      categoryId: cat['Salary'],
      txnDate: '2026-09-13',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.type).toBe('INCOME');
  });

  it("TC-SEC-01 another user's transaction is 404 for get/put/delete; their category cannot be used", async () => {
    const mine = (await add(alice, expense({ title: 'Alice only' }))).body;
    expect((await request(app).get(`${api}/${mine.id}`).set(auth(bob))).status).toBe(404);
    expect(
      (
        await request(app).put(`${api}/${mine.id}`).set(auth(bob)).send({
          type: 'EXPENSE',
          title: 'x',
          amount: 1,
          categoryId: bobCat['Food Orders'],
          txnDate: '2026-09-13',
        })
      ).status,
    ).toBe(404);
    expect((await request(app).delete(`${api}/${mine.id}`).set(auth(bob))).status).toBe(404);
    expect((await prisma.transaction.findUnique({ where: { id: mine.id } }))?.title).toBe(
      'Alice only',
    );
    const list = await request(app).get(api).set(auth(bob));
    expect(list.body.meta.total).toBe(0);
    // Using alice's category id as bob → 404, not a leak or a 500.
    expect((await add(bob, expense({ categoryId: cat['Food Orders'] }))).status).toBe(404);
    expect((await request(app).get(`${api}/not-a-uuid`).set(auth(alice))).status).toBe(404);
  });

  it('TC-SEC-02 needs a token on every route', async () => {
    for (const [m, p] of [
      ['get', api],
      ['post', api],
      ['get', `${api}/export`],
      ['post', `${api}/import`],
    ] as const) {
      expect((await request(app)[m](p)).status).toBe(401);
    }
  });

  it('TC-SEC-04 stores a <script> title verbatim as plain text (escaped on render by the client)', async () => {
    const title = '<script>alert(1)</script>';
    const res = await add(alice, expense({ title }));
    expect(res.status).toBe(201);
    expect(res.body.title).toBe(title);
    expect(res.headers['content-type']).toMatch(/application\/json/);
  });
});

describe('transactions list filters', () => {
  let u: Registered;
  let c: Record<string, string>;
  beforeAll(async () => {
    u = await registerUser(app);
    c = await categoryIds(u);
    const rows = [
      {
        type: 'INCOME',
        title: 'Sep Salary',
        amount: 1000,
        categoryId: c['Salary'],
        txnDate: '2026-09-01',
      },
      {
        type: 'EXPENSE',
        title: 'Petrol for car',
        amount: 100,
        categoryId: c['Transportation'],
        txnDate: '2026-09-12',
        note: 'full tank',
      },
      {
        type: 'EXPENSE',
        title: 'Milk',
        amount: 50,
        categoryId: c['Groceries'],
        txnDate: '2026-09-15',
      },
      {
        type: 'EXPENSE',
        title: 'Taxi',
        amount: 30,
        categoryId: c['Transportation'],
        txnDate: '2026-09-20',
      },
      {
        type: 'EXPENSE',
        title: '100% juice_',
        amount: 20,
        categoryId: c['Groceries'],
        txnDate: '2026-10-01',
      },
    ];
    for (const r of rows) expect((await add(u, r)).status).toBe(201);
  });
  const get = (qs: string) => request(app).get(`${api}?${qs}`).set(auth(u));

  it('TC-TXN-07 search "Petrol" returns matching rows only (case-insensitive, title or note)', async () => {
    const res = await get('search=petrol');
    expect(res.body.data.map((t: { title: string }) => t.title)).toEqual(['Petrol for car']);
    expect(res.body.sums).toEqual({ income: 0, expenses: 100 });
    expect((await get('search=FULL TANK')).body.meta.total).toBe(1);
  });

  it('TC-TXN-08 type=INCOME returns income rows with the right count and sums', async () => {
    const res = await get('type=INCOME');
    expect(res.body.meta.total).toBe(1);
    expect(res.body.sums).toEqual({ income: 1000, expenses: 0 });
  });

  it('filters by category', async () => {
    const res = await get(`categoryId=${c['Transportation']}`);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.sums.expenses).toBe(130);
  });

  it('TC-TXN-09 date range 1–15 Sep 2026 is inclusive and in-range only', async () => {
    const res = await get('from=2026-09-01&to=2026-09-15');
    expect(res.body.data.map((t: { title: string }) => t.title)).toEqual([
      'Milk',
      'Petrol for car',
      'Sep Salary',
    ]);
    expect(res.body.sums).toEqual({ income: 1000, expenses: 150 });
    expect((await get('from=2026-09-15&to=2026-09-01')).status).toBe(422);
    expect((await get('from=2026-13-40')).status).toBe(422);
  });

  it('TC-TXN-10 paginates (limit/page) and sums cover the whole filter, not the page', async () => {
    const res = await get('limit=2&page=2');
    expect(res.body.meta).toEqual({ total: 5, page: 2, limit: 2 });
    expect(res.body.data).toHaveLength(2);
    expect(res.body.sums).toEqual({ income: 1000, expenses: 200 });
    expect((await get('limit=101')).status).toBe(422);
    expect((await get('page=0')).status).toBe(422);
  });

  it('orders by date desc', async () => {
    const dates = (await get('')).body.data.map((t: { txnDate: string }) => t.txnDate);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('TC-SEC-03 treats SQL metacharacters in search as text; % and _ are literal-safe', async () => {
    const inj = await get(`search=${encodeURIComponent("'; DROP TABLE transactions; --")}`);
    expect(inj.status).toBe(200);
    expect(inj.body.meta.total).toBe(0);
    expect((await get(`search=${encodeURIComponent("' OR '1'='1")}`)).body.meta.total).toBe(0);
    expect(await prisma.transaction.count()).toBeGreaterThan(0); // table still exists
    expect((await get(`search=${encodeURIComponent('100%')}`)).body.meta.total).toBe(1);
  });

  it('TC-TXN-10 with more than 25 rows the first page has 25 and total is right', async () => {
    const p = await registerUser(app);
    const pc = await categoryIds(p);
    await prisma.transaction.createMany({
      data: Array.from({ length: 30 }, (_, i) => ({
        userId: p.user.id,
        categoryId: pc['Groceries']!,
        type: 'EXPENSE' as const,
        title: `T${i}`,
        amountPaise: 100,
        txnDate: new Date('2026-09-01'),
      })),
    });
    const res = await request(app).get(api).set(auth(p));
    expect(res.body.data).toHaveLength(25);
    expect(res.body.meta).toEqual({ total: 30, page: 1, limit: 25 });
  });
});

describe('CSV export', () => {
  it('TC-TXN-11 exports the filtered rows with the right columns, headers and filename', async () => {
    const u = await registerUser(app);
    const c = await categoryIds(u);
    await add(u, {
      type: 'INCOME',
      title: 'Pay',
      amount: 1000.5,
      categoryId: c['Salary'],
      txnDate: '2026-09-01',
    });
    await add(u, {
      type: 'EXPENSE',
      title: 'Milk, "organic"',
      amount: 60,
      categoryId: c['Groceries'],
      txnDate: '2026-09-02',
      note: 'line',
    });
    await add(u, {
      type: 'EXPENSE',
      title: '=HYPERLINK("x")',
      amount: 5,
      categoryId: c['Groceries'],
      txnDate: '2026-09-03',
    });
    const res = await request(app).get(`${api}/export`).set(auth(u));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="moneywise-transactions-2026-11-11.csv"',
    );
    const lines = res.text.trim().split('\r\n');
    expect(lines[0]).toBe('date,type,category,title,amount,note');
    expect(lines).toHaveLength(4);
    expect(lines[2]).toBe('2026-09-02,expense,Groceries,"Milk, ""organic""",60,line');
    expect(lines[3]).toBe('2026-09-01,income,Salary,Pay,1000.5,');
    expect(lines[1]).toContain("'=HYPERLINK"); // formula-escaped
    const filtered = await request(app).get(`${api}/export?type=INCOME`).set(auth(u));
    expect(filtered.text.trim().split('\r\n')).toHaveLength(2);
  });

  it('exports an empty set as just the header', async () => {
    const u = await registerUser(app);
    const res = await request(app).get(`${api}/export`).set(auth(u));
    expect(res.text).toBe('date,type,category,title,amount,note\r\n');
  });
});

describe('CSV import', () => {
  const HEADER = 'date,type,category,title,amount,note\n';
  const post = (u: Registered, csv: string | Buffer, qs = '', name = 'tx.csv') =>
    request(app)
      .post(`${api}/import${qs}`)
      .set(auth(u))
      .attach('file', Buffer.from(csv), { filename: name, contentType: 'text/csv' });

  it('TC-TXN-12 imports 10 valid rows with a summary and source CSV', async () => {
    const u = await registerUser(app);
    const csv =
      HEADER +
      Array.from(
        { length: 10 },
        (_, i) =>
          `2026-09-${String(i + 1).padStart(2, '0')},expense,Groceries,Item ${i},${10 + i}.50,`,
      ).join('\n') +
      '\n';
    const res = await post(u, csv);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ imported: 10, skipped: 0, failed: [] });
    const list = await request(app).get(api).set(auth(u));
    expect(list.body.meta.total).toBe(10);
    expect(list.body.data[0].source).toBe('CSV');
    expect(list.body.sums.expenses).toBe(10 * 10 + 45 + 5);
  });

  it('TC-TXN-13 imports valid rows and lists the 2 invalid rows with reasons', async () => {
    const u = await registerUser(app);
    const csv =
      HEADER +
      '2026-09-01,expense,Groceries,Good 1,10,\n' +
      '2026-09-02,expense,Groceries,Bad amount,abc,\n' +
      '2026-09-03,income,Salary,Good 2,500,\n' +
      '2026-13-45,expense,Groceries,Bad date,5,\n' +
      '\n' +
      '2026-09-04,expense,Groceries,Good 3,7.25,note\n';
    const res = await post(u, csv);
    expect(res.status).toBe(200);
    expect(res.body.imported).toBe(3);
    expect(res.body.skipped).toBe(1);
    expect(res.body.failed).toHaveLength(2);
    expect(res.body.failed.map((f: { row: number }) => f.row)).toEqual([3, 5]);
    expect(res.body.failed[0].reason).toMatch(/amount/i);
    expect(res.body.failed[1].reason).toMatch(/date/i);
    expect((await request(app).get(api).set(auth(u))).body.meta.total).toBe(3);
  });

  it('unknown category fails the row unless createMissingCategories=true (then created with a palette colour)', async () => {
    const u = await registerUser(app);
    const csv =
      HEADER + '2026-09-01,expense,Pet Care,Vet,500,\n2026-09-02,expense,Pet Care,Food,300,\n';
    const no = await post(u, csv);
    expect(no.body.imported).toBe(0);
    expect(no.body.failed).toHaveLength(2);
    expect(no.body.failed[0].reason).toMatch(/Unknown category "Pet Care"/);
    expect(await prisma.category.count({ where: { userId: u.user.id, name: 'Pet Care' } })).toBe(0);

    const yes = await post(u, csv, '?createMissingCategories=true');
    expect(yes.body).toEqual({ imported: 2, skipped: 0, failed: [] });
    const created = await prisma.category.findMany({
      where: { userId: u.user.id, name: 'Pet Care' },
    });
    expect(created).toHaveLength(1); // one category for both rows
    expect(created[0]).toMatchObject({ type: 'EXPENSE', icon: 'tag', isDefault: false });
  });

  it('accepts a UTF-8 BOM and CRLF line endings (Excel exports)', async () => {
    const u = await registerUser(app);
    const res = await post(
      u,
      '\uFEFFdate,type,category,title,amount,note\r\n2026-09-01,expense,Groceries,Milk,10,\r\n',
    );
    expect(res.body).toEqual({ imported: 1, skipped: 0, failed: [] });
  });

  it('matches category names case-insensitively and by type', async () => {
    const u = await registerUser(app);
    const res = await post(
      u,
      HEADER + '2026-09-01,EXPENSE,groceries,Milk,10,\n2026-09-01,income,SALARY,Pay,10,\n',
    );
    expect(res.body.imported).toBe(2);
  });

  it('is atomic: a failure after the inserts rolls back rows AND newly created categories', async () => {
    const u = await registerUser(app);
    // Prisma's client is a Proxy, so swap the method by hand (vi.spyOn().mockRestore() would delete it).
    const holder = prisma as unknown as {
      $transaction: (fn: (tx: unknown) => Promise<unknown>) => Promise<unknown>;
    };
    const original = holder.$transaction;
    holder.$transaction = (fn) =>
      original.call(prisma, async (tx: unknown) => {
        await fn(tx);
        throw new Error('boom'); // after the inserts, before commit
      });
    try {
      const res = await post(
        u,
        HEADER + '2026-09-01,expense,Brand New,Milk,10,\n',
        '?createMissingCategories=true',
      );
      expect(res.status).toBe(500);
    } finally {
      holder.$transaction = original;
    }
    expect(await prisma.transaction.count({ where: { userId: u.user.id } })).toBe(0);
    expect(await prisma.category.count({ where: { userId: u.user.id, name: 'Brand New' } })).toBe(
      0,
    );
  });

  it('rejects a bad header (422), no file (400), wrong type (422) and files over 2 MB (400)', async () => {
    const u = await registerUser(app);
    const badHeader = await post(u, 'a,b,c\n1,2,3\n');
    expect(badHeader.status).toBe(422);
    expect(badHeader.body.error.details[0].message).toMatch(/Missing column/);
    expect((await request(app).post(`${api}/import`).set(auth(u))).status).toBe(400);
    expect((await post(u, HEADER, '', 'x.exe')).status).toBe(422);
    const big = HEADER + '2026-09-01,expense,Groceries,' + 'x'.repeat(2 * 1024 * 1024) + ',1,\n';
    const res = await post(u, big);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/2 MB/);
  });

  it('round-trips: export then import into another user', async () => {
    const a = await registerUser(app);
    const ac = await categoryIds(a);
    await add(a, {
      type: 'EXPENSE',
      title: 'Tea, "hot"',
      amount: 12.34,
      categoryId: ac['Groceries'],
      txnDate: '2026-09-05',
      note: 'n',
    });
    const csv = (await request(app).get(`${api}/export`).set(auth(a))).text;
    const b = await registerUser(app);
    const res = await post(b, csv);
    expect(res.body).toEqual({ imported: 1, skipped: 0, failed: [] });
    expect((await request(app).get(api).set(auth(b))).body.data[0]).toMatchObject({
      title: 'Tea, "hot"',
      amount: 12.34,
      note: 'n',
    });
  });
});

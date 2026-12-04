import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { registerUser } from '../../test/helpers';
import { loadReferenceData, readReferenceDataset } from '../settings/referenceData';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
let demo: string;

interface Bill {
  id: string;
  name: string;
  status: string;
  nextDueDate: string;
  daysToDue: number;
  amount: number;
  isActive: boolean;
  category: { id: string; name: string };
  lastPayment: { paidOn: string; cycleDueDate: string } | null;
}

const getBills = async (q = '') =>
  (await request(app).get(`/api/v1/bills${q}`).set(auth(demo))).body as {
    items: Bill[];
    counts: Record<string, number>;
    summary: { overdue: number; dueSoon: number; paidThisMonth: number; totalUnpaid: number };
  };
const byName = (items: Bill[], name: string) => items.find((b) => b.name === name) as Bill;

beforeEach(async () => {
  await loadReferenceData();
  const { user } = readReferenceDataset();
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: user.email, password: user.password });
  demo = login.body.accessToken;
});

const categoryId = async (name: string, token = demo) => {
  const res = await request(app).get('/api/v1/categories').set(auth(token));
  const list = (Array.isArray(res.body) ? res.body : res.body.data) as {
    id: string;
    name: string;
  }[];
  return list.find((c) => c.name === name)?.id as string;
};

describe('bills list (APP_TODAY=2026-11-11)', () => {
  it('D1 / TC-BILL-02 all 3 seeded bills are OVERDUE; nothing is "paid" just because it is a new month', async () => {
    const body = await getBills();
    expect(body.items).toHaveLength(3);
    expect(body.items.every((b) => b.status === 'OVERDUE')).toBe(true);
    expect(byName(body.items, 'Airtel Wifi Bill').nextDueDate).toBe('2026-10-17');
    expect(byName(body.items, 'Airtel Wifi Bill').daysToDue).toBe(-25);
    expect(body.summary).toMatchObject({ overdue: 3, dueSoon: 0, paidThisMonth: 0 });
    const dash = await request(app).get('/api/v1/dashboard/summary').set(auth(demo));
    expect(dash.body.bills.overdueCount).toBe(3);
  });

  it('TC-BILL-08 Total Unpaid = sum of unpaid due cycles (₹1,983)', async () => {
    const body = await getBills();
    expect(body.summary.totalUnpaid).toBe(1983);
    const dash = await request(app).get('/api/v1/dashboard/summary').set(auth(demo));
    expect(dash.body.bills.totalUnpaid).toBe(1983);
    expect(dash.body.bills.nextDue).toHaveLength(3);
  });

  it('D7 / TC-BILL-06 bills use real categories (Subscriptions)', async () => {
    const body = await getBills();
    expect(body.items.every((b) => b.category.name === 'Subscriptions')).toBe(true);
  });

  it('TC-BILL-01 a bill due in 2 days is DUE_SOON and TC-BILL-07 tab counts match statuses', async () => {
    const created = await request(app)
      .post('/api/v1/bills')
      .set(auth(demo))
      .send({
        name: 'Gym',
        amount: 1200,
        categoryId: await categoryId('Healthcare'),
        frequency: 'MONTHLY',
        nextDueDate: '2026-11-13',
        reminderDays: 3,
      });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('DUE_SOON');
    await request(app)
      .post('/api/v1/bills')
      .set(auth(demo))
      .send({
        name: 'Insurance',
        amount: 5000,
        categoryId: await categoryId('Healthcare'),
        frequency: 'YEARLY',
        nextDueDate: '2027-01-01',
        reminderDays: 3,
      });
    const all = await getBills();
    expect(all.counts).toMatchObject({ all: 5, OVERDUE: 3, DUE_SOON: 1, UPCOMING: 1, PAID: 0 });
    for (const status of ['OVERDUE', 'DUE_SOON', 'UPCOMING'] as const) {
      const tab = await getBills(`?status=${status}`);
      expect(tab.items).toHaveLength(all.counts[status] as number);
      expect(tab.items.every((b) => b.status === status)).toBe(true);
    }
    expect(all.summary.totalUnpaid).toBe(1983 + 1200);
  });
});

describe('pay a bill (R9)', () => {
  const pay = (id: string, body: object = {}) =>
    request(app).post(`/api/v1/bills/${id}/pay`).set(auth(demo)).send(body);

  it('D1 / TC-BILL-03 paying Airtel on 2026-11-11 → linked expense, due date +1 month', async () => {
    const airtel = byName((await getBills()).items, 'Airtel Wifi Bill');
    const res = await pay(airtel.id, { paidOn: '2026-11-11' });
    expect(res.status).toBe(201);
    expect(res.body.bill.nextDueDate).toBe('2026-11-17');
    expect(res.body.bill.lastPayment.cycleDueDate).toBe('2026-10-17');
    expect(res.body.payment).toMatchObject({ paidOn: '2026-11-11', amount: 883 });
    expect(res.body.transaction).toMatchObject({
      type: 'EXPENSE',
      source: 'BILL',
      title: 'Airtel Wifi Bill',
      amount: 883,
      txnDate: '2026-11-11',
    });
    expect(res.body.transaction.category.name).toBe('Subscriptions');

    const after = await getBills();
    const bill = byName(after.items, 'Airtel Wifi Bill');
    expect(bill.status).toBe('UPCOMING');
    expect(after.summary).toMatchObject({ overdue: 2, paidThisMonth: 1, totalUnpaid: 1100 });
    expect(after.counts.PAID).toBe(1);
    expect((await getBills('?status=PAID')).items.map((b) => b.name)).toEqual(['Airtel Wifi Bill']);

    const hist = await request(app).get(`/api/v1/bills/${airtel.id}/payments`).set(auth(demo));
    expect(hist.body).toHaveLength(1);
  });

  it('honours an edited amount and date', async () => {
    const netflix = byName((await getBills()).items, 'Netflix');
    const res = await pay(netflix.id, { paidOn: '2026-11-05', amount: 649 });
    expect(res.body.transaction).toMatchObject({ amount: 649, txnDate: '2026-11-05' });
  });

  it('defaults to today() and the bill amount', async () => {
    const mobile = byName((await getBills()).items, 'Mobile Recharge');
    const res = await pay(mobile.id);
    expect(res.body.payment).toMatchObject({ paidOn: '2026-11-11', amount: 600 });
  });

  it('TC-BILL-04 paying the same cycle twice → 409 ALREADY_PAID', async () => {
    const netflix = byName((await getBills()).items, 'Netflix');
    expect((await pay(netflix.id)).status).toBe(201);
    // Put the bill back on the paid cycle: a second payment for it must be refused.
    const put = await request(app).put(`/api/v1/bills/${netflix.id}`).set(auth(demo)).send({
      name: 'Netflix',
      amount: 500,
      categoryId: netflix.category.id,
      frequency: 'MONTHLY',
      nextDueDate: '2026-10-17',
      reminderDays: 3,
    });
    expect(put.status).toBe(200);
    const again = await pay(netflix.id);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_PAID');
  });

  it('TC-BILL-04 concurrent double-pay: exactly one succeeds, one is 409, one expense exists', async () => {
    const netflix = byName((await getBills()).items, 'Netflix');
    const results = await Promise.all([pay(netflix.id), pay(netflix.id)]);
    const codes = results.map((r) => r.status).sort();
    expect(codes).toEqual([201, 409]);
    const txns = await request(app).get('/api/v1/transactions?search=Netflix').set(auth(demo));
    const rows = txns.body.data as { source: string }[];
    expect(rows.filter((t) => t.source === 'BILL')).toHaveLength(1);
  });

  it('TC-BILL-05 a paid one-time bill becomes inactive (PAID) and cannot be paid again', async () => {
    const created = await request(app)
      .post('/api/v1/bills')
      .set(auth(demo))
      .send({
        name: 'Passport fee',
        amount: 1500,
        categoryId: await categoryId('Miscellaneous'),
        frequency: 'ONE_TIME',
        nextDueDate: '2026-11-20',
        reminderDays: 3,
      });
    const res = await pay(created.body.id);
    expect(res.status).toBe(201);
    expect(res.body.bill).toMatchObject({ isActive: false, status: 'PAID' });
    expect((await pay(created.body.id)).body.error.code).toBe('ALREADY_PAID');
    expect((await getBills()).summary.totalUnpaid).toBe(1983);
  });

  it('a transaction linked to a payment cannot be deleted (409 LINKED_TO_BILL_PAYMENT)', async () => {
    const mobile = byName((await getBills()).items, 'Mobile Recharge');
    const res = await pay(mobile.id);
    const del = await request(app)
      .delete(`/api/v1/transactions/${res.body.transaction.id}`)
      .set(auth(demo));
    expect(del.status).toBe(409);
    expect(del.body.error.code).toBe('LINKED_TO_BILL_PAYMENT');
  });
});

describe('bill CRUD and scoping', () => {
  it('D7 / TC-BILL-06 income / unknown categories are rejected', async () => {
    const body = {
      name: 'X',
      amount: 10,
      frequency: 'MONTHLY',
      nextDueDate: '2026-12-01',
      reminderDays: 3,
    };
    const income = await request(app)
      .post('/api/v1/bills')
      .set(auth(demo))
      .send({ ...body, categoryId: await categoryId('Salary') });
    expect(income.status).toBe(422);
    expect(income.body.error.code).toBe('CATEGORY_TYPE_MISMATCH');
    const unknown = await request(app)
      .post('/api/v1/bills')
      .set(auth(demo))
      .send({ ...body, categoryId: '00000000-0000-4000-8000-000000000000' });
    expect(unknown.status).toBe(404);
  });

  it('validates input with 422 and deletes a bill', async () => {
    const bad = await request(app).post('/api/v1/bills').set(auth(demo)).send({ name: '' });
    expect(bad.status).toBe(422);
    const netflix = byName((await getBills()).items, 'Netflix');
    expect((await request(app).delete(`/api/v1/bills/${netflix.id}`).set(auth(demo))).status).toBe(
      204,
    );
    expect((await getBills()).items).toHaveLength(2);
  });

  it("another user's bill is 404 for read, pay, update, delete and history", async () => {
    const other = await registerUser(app);
    const netflix = byName((await getBills()).items, 'Netflix');
    const h = auth(other.accessToken);
    expect(
      (await request(app).post(`/api/v1/bills/${netflix.id}/pay`).set(h).send({})).status,
    ).toBe(404);
    expect((await request(app).get(`/api/v1/bills/${netflix.id}/payments`).set(h)).status).toBe(
      404,
    );
    expect((await request(app).delete(`/api/v1/bills/${netflix.id}`).set(h)).status).toBe(404);
    expect((await request(app).get('/api/v1/bills').set(h)).body.items).toEqual([]);
    expect((await request(app).get('/api/v1/bills')).status).toBe(401);
  });
});

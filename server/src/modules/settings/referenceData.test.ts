import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { prisma } from '../../utils/prisma';
import { loadReferenceData, readReferenceDataset } from './referenceData';

const app = createApp();

describe('reference seed (docs/02 reference figures)', () => {
  it('creates 19 categories and 39 transactions; GET /transactions gives total 39, income 120481, expenses 44595', async () => {
    const summary = await loadReferenceData();
    expect(summary).toMatchObject({
      categories: 19,
      transactions: 39,
      budgets: 4,
      bills: 3,
      goals: 1,
    });
    const { user } = readReferenceDataset();
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password });
    expect(login.status).toBe(200);
    const auth = { Authorization: `Bearer ${login.body.accessToken}` };

    const res = await request(app).get('/api/v1/transactions').set(auth);
    expect(res.body.meta.total).toBe(39);
    expect(res.body.sums).toEqual({ income: 120481, expenses: 44595 });
    const cats = await request(app).get('/api/v1/categories').set(auth);
    expect(cats.body.data).toHaveLength(19);
    expect(cats.body.data.map((c: { name: string }) => c.name)).toEqual(
      expect.arrayContaining(['Amma', 'Instamart', 'Subscriptions']),
    );
    // Expense rows are all September 2026; incomes are the two salaries.
    const sep = await request(app)
      .get('/api/v1/transactions?type=EXPENSE&from=2026-09-01&to=2026-09-30&limit=100')
      .set(auth);
    expect(sep.body.meta.total).toBe(37);
    expect(await prisma.billPayment.count()).toBe(0);
  });

  it('is idempotent: running twice leaves exactly one demo user with the same data', async () => {
    await loadReferenceData();
    const second = await loadReferenceData();
    const { user } = readReferenceDataset();
    expect(await prisma.user.count({ where: { email: user.email } })).toBe(1);
    expect(await prisma.transaction.count({ where: { userId: second.userId } })).toBe(39);
    expect(await prisma.category.count({ where: { userId: second.userId } })).toBe(19);
    expect(await prisma.budget.count({ where: { userId: second.userId } })).toBe(4);
  });

  it('replaces extra data the user added in between (delete + recreate)', async () => {
    const first = await loadReferenceData();
    const cat = await prisma.category.findFirstOrThrow({
      where: { userId: first.userId, name: 'Groceries' },
    });
    await prisma.transaction.create({
      data: {
        userId: first.userId,
        categoryId: cat.id,
        type: 'EXPENSE',
        title: 'extra',
        amountPaise: 100,
        txnDate: new Date('2026-11-01'),
      },
    });
    const bill = await prisma.bill.findFirstOrThrow({ where: { userId: first.userId } });
    const t = await prisma.transaction.create({
      data: {
        userId: first.userId,
        categoryId: cat.id,
        type: 'EXPENSE',
        title: 'bill pay',
        amountPaise: 100,
        txnDate: new Date('2026-11-01'),
      },
    });
    await prisma.billPayment.create({
      data: {
        billId: bill.id,
        transactionId: t.id,
        cycleDueDate: new Date('2026-10-06'),
        paidOn: new Date('2026-11-01'),
        amountPaise: 100,
      },
    });
    const second = await loadReferenceData();
    expect(await prisma.transaction.count({ where: { userId: second.userId } })).toBe(39);
    expect(await prisma.billPayment.count()).toBe(0);
  });
});

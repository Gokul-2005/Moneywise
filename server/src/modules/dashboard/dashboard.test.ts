import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { registerUser } from '../../test/helpers';
import { loadReferenceData, readReferenceDataset } from '../settings/referenceData';
import { buildBreakdown, monthsEndingAt, savingsRate } from './service';

const app = createApp();
const api = '/api/v1/dashboard/summary';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
let demo: string;

beforeAll(async () => {
  await loadReferenceData();
  const { user } = readReferenceDataset();
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: user.email, password: user.password });
  demo = login.body.accessToken;
});

describe('dashboard pure helpers', () => {
  it('D8 / TC-DASH-03 breakdown: top 6 + Others always sums to 100.0', () => {
    const rows = Array.from({ length: 9 }, (_, i) => ({
      name: `C${i}`,
      color: '#000000',
      count: 1,
      amountPaise: 1000 + i * 333,
    }));
    const out = buildBreakdown(rows);
    expect(out).toHaveLength(7);
    expect(out[6]?.name).toBe('Others');
    expect(out.reduce((s, r) => s + r.pct * 10, 0)).toBe(1000);
  });
  it('omits Others when there are six or fewer categories, and handles empty input', () => {
    const rows = [1, 2, 3].map((n) => ({ name: `C${n}`, color: '#000', count: 1, amountPaise: n }));
    expect(buildBreakdown(rows).map((r) => r.name)).not.toContain('Others');
    expect(buildBreakdown([])).toEqual([]);
  });
  it('savings rate: one decimal, 0 with no income', () => {
    expect(savingsRate(12048100, 7588600)).toBe(63);
    expect(savingsRate(0, -500)).toBe(0);
  });
  it('monthsEndingAt crosses year boundaries', () => {
    expect(monthsEndingAt('2026-02', 6)).toEqual([
      '2025-09',
      '2025-10',
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ]);
  });
});

describe('GET /dashboard/summary (reference seed, today = 2026-11-11)', () => {
  it('TC-DASH-01 totals: net ₹75,886, income ₹1,20,481, expenses ₹44,595, 63.0%, 39 txns, 19 categories', async () => {
    const res = await request(app).get(api).set(auth(demo));
    expect(res.status).toBe(200);
    expect(res.body.totals).toEqual({
      income: 120481,
      expenses: 44595,
      net: 75886,
      savingsRate: 63,
      transactionCount: 39,
      categoryCount: 19,
    });
  });

  it('TC-DASH-02 default month is Nov 2026: monthTotals 0/0 and the budget card follows the same month', async () => {
    const res = await request(app).get(api).set(auth(demo));
    expect(res.body.month).toBe('2026-11');
    expect(res.body.isCurrentMonth).toBe(true);
    expect(res.body.monthTotals).toEqual({ income: 0, expenses: 0, net: 0 });
    expect(res.body.budget.month).toBe('2026-11');
    expect(res.body.budget.envelopes).toEqual([]);
    expect(res.body.budget.isCurrentMonth).toBe(true);
    // All-time figures do not move with the selector.
    expect(res.body.totals.net).toBe(75886);
  });

  it('TC-DASH-02 month=2026-09 drives monthTotals and the budget together (D3)', async () => {
    const res = await request(app).get(`${api}?month=2026-09`).set(auth(demo));
    expect(res.body.month).toBe('2026-09');
    expect(res.body.isCurrentMonth).toBe(false);
    expect(res.body.monthTotals).toEqual({ income: 58881, expenses: 44595, net: 14286 });
    expect(res.body.budget.month).toBe('2026-09');
    expect(res.body.budget.summary).toMatchObject({
      budgeted: 10500,
      spent: 7974,
      unspent: 3742,
      overspent: 1216,
    });
    expect(res.body.budget.envelopes).toHaveLength(4);
  });

  it('TC-DASH-02 monthlyOverview has 6 months ending at the selected month (Sep net 14,286; Oct 61,600)', async () => {
    const res = await request(app).get(api).set(auth(demo));
    const months = res.body.monthlyOverview.map((m: { month: string }) => m.month);
    expect(months).toEqual(['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
    const by = Object.fromEntries(
      res.body.monthlyOverview.map((m: { month: string }) => [m.month, m]),
    );
    expect(by['2026-09']).toEqual({ month: '2026-09', income: 58881, expenses: 44595, net: 14286 });
    expect(by['2026-10']).toEqual({ month: '2026-10', income: 61600, expenses: 0, net: 61600 });
    expect(by['2026-11']).toEqual({ month: '2026-11', income: 0, expenses: 0, net: 0 });
  });

  it('D8 / TC-DASH-03 expense breakdown: top 6 + Others, matches docs/02 and sums to 100', async () => {
    const res = await request(app).get(api).set(auth(demo));
    const rows = res.body.expenseBreakdown as { name: string; amount: number; pct: number }[];
    expect(rows.map((r) => [r.name, r.amount, r.pct])).toEqual([
      ['Amma', 20000, 44.8],
      ['Housing', 7357, 16.5],
      ['Transportation', 6655, 14.9],
      ['Food Orders', 4216, 9.5],
      ['Groceries', 2483, 5.6],
      ['Utilities', 1929, 4.3],
      ['Others', 1955, 4.4],
    ]);
    expect(Math.abs(rows.reduce((s, r) => s + r.pct, 0) - 100)).toBeLessThanOrEqual(0.1);
    expect(
      rows.every((r) => /^#[0-9A-Fa-f]{6}$/.test((r as unknown as { color: string }).color)),
    ).toBe(true);
    expect(res.body.incomeBreakdown).toEqual([
      expect.objectContaining({ name: 'Salary', count: 2, amount: 120481, pct: 100 }),
    ]);
  });

  it('D9 / TC-DASH-04 each widget payload key appears exactly once', async () => {
    const res = await request(app).get(api).set(auth(demo));
    expect(Object.keys(res.body).sort()).toEqual(
      [
        'bills',
        'budget',
        'expenseBreakdown',
        'goals',
        'incomeBreakdown',
        'isCurrentMonth',
        'month',
        'monthTotals',
        'monthlyOverview',
        'recentTransactions',
        'totals',
      ].sort(),
    );
  });

  it('TC-DASH-05 recentTransactions: the last 10 by date, newest first', async () => {
    const res = await request(app).get(api).set(auth(demo));
    const recent = res.body.recentTransactions as { txnDate: string; title: string }[];
    expect(recent).toHaveLength(10);
    const dates = recent.map((t) => t.txnDate);
    expect([...dates].sort().reverse()).toEqual(dates);
    const all = await request(app).get('/api/v1/transactions?limit=100').set(auth(demo));
    const top10 = (all.body.data as { txnDate: string }[]).map((t) => t.txnDate).slice(0, 10);
    expect(dates).toEqual(top10);
  });

  it('TC-DASH-06 a new user with no data gets zeros, empty lists and no error', async () => {
    const u = await registerUser(app);
    const res = await request(app).get(api).set(auth(u.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.totals).toMatchObject({
      income: 0,
      expenses: 0,
      net: 0,
      savingsRate: 0,
      transactionCount: 0,
    });
    expect(res.body.expenseBreakdown).toEqual([]);
    expect(res.body.incomeBreakdown).toEqual([]);
    expect(res.body.recentTransactions).toEqual([]);
    expect(res.body.budget.envelopes).toEqual([]);
    expect(res.body.monthlyOverview).toHaveLength(6);
  });

  it("scopes by user: a second user never sees the demo user's data", async () => {
    const u = await registerUser(app);
    const res = await request(app).get(`${api}?month=2026-09`).set(auth(u.accessToken));
    expect(res.body.monthTotals.expenses).toBe(0);
    expect(res.body.budget.envelopes).toEqual([]);
  });

  it('rejects a malformed month with 422 and requires auth', async () => {
    expect((await request(app).get(`${api}?month=2026-13`).set(auth(demo))).status).toBe(422);
    expect((await request(app).get(api)).status).toBe(401);
  });

  it('TC-DASH-01 bills summary: 3 overdue bills, totalUnpaid ₹1,983', async () => {
    const res = await request(app).get(api).set(auth(demo));
    expect(res.body.bills).toMatchObject({ totalUnpaid: 1983, overdueCount: 3 });
    expect(res.body.bills.nextDue).toHaveLength(3);
    expect(res.body.bills.nextDue.every((b: { status: string }) => b.status === 'OVERDUE')).toBe(
      true,
    );
  });
  it('TC-DASH-01 goals summary: Bike Down Payment ₹0 / ₹1,00,000, AT_RISK', async () => {
    const res = await request(app).get(api).set(auth(demo));
    expect(res.body.goals).toMatchObject({ totalSaved: 0, totalTarget: 100000 });
    expect(res.body.goals.items).toEqual([
      expect.objectContaining({ name: 'Bike Down Payment', progressPct: 0, status: 'AT_RISK' }),
    ]);
  });
});

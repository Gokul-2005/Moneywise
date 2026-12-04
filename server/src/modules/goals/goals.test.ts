import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { registerUser } from '../../test/helpers';
import { loadReferenceData, readReferenceDataset } from '../settings/referenceData';

const app = createApp();
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
let demo: string;

interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  remaining: number;
  progressPct: number;
  daysLeft: number;
  requiredPerMonth: number;
  status: string;
  contributionCount: number;
  completedAt: string | null;
}
const getGoals = async (q = '') =>
  (await request(app).get(`/api/v1/goals${q}`).set(auth(demo))).body as {
    items: Goal[];
    counts: Record<string, number>;
    summary: Record<string, number>;
  };
const bike = async () => (await getGoals()).items[0] as Goal;
const contribute = (id: string, body: object) =>
  request(app).post(`/api/v1/goals/${id}/contributions`).set(auth(demo)).send(body);

beforeEach(async () => {
  await loadReferenceData();
  const { user } = readReferenceDataset();
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: user.email, password: user.password });
  demo = login.body.accessToken;
});

describe('goals (APP_TODAY=2026-11-11)', () => {
  it('TC-GOAL-01 Bike Down Payment: 0%, 50 days left, ₹60,000 per month', async () => {
    const g = await bike();
    expect(g).toMatchObject({
      name: 'Bike Down Payment',
      target: 100000,
      saved: 0,
      progressPct: 0,
      daysLeft: 50,
      requiredPerMonth: 60000,
      remaining: 100000,
    });
  });

  it('D4 / TC-GOAL-02 avgMonthlySavings ₹25,295.33 < required ₹60,000 → AT_RISK, needsAttention 1', async () => {
    const body = await getGoals();
    expect(body.summary.avgMonthlySavings).toBe(25295.33);
    expect(body.items[0]?.status).toBe('AT_RISK');
    expect(body.items[0]?.status).not.toBe('ON_TRACK');
    expect(body.summary).toMatchObject({ needsAttention: 1, active: 1, completed: 0 });
    expect(body.counts).toMatchObject({ all: 1, AT_RISK: 1, ON_TRACK: 0 });
    expect((await getGoals('?status=AT_RISK')).items).toHaveLength(1);
    expect((await getGoals('?status=COMPLETED')).items).toHaveLength(0);
    const dash = await request(app).get('/api/v1/dashboard/summary').set(auth(demo));
    expect(dash.body.goals).toMatchObject({ totalSaved: 0, totalTarget: 100000 });
    expect(dash.body.goals.items[0]).toMatchObject({
      name: 'Bike Down Payment',
      status: 'AT_RISK',
    });
  });

  it('TC-GOAL-03 contribute ₹10,000 → 10%, history 1', async () => {
    const g = await bike();
    const res = await contribute(g.id, {
      amount: 10000,
      contributedOn: '2026-11-11',
      note: 'Bonus',
    });
    expect(res.status).toBe(201);
    expect(res.body.goal).toMatchObject({ saved: 10000, progressPct: 10, contributionCount: 1 });
    const hist = await request(app).get(`/api/v1/goals/${g.id}/contributions`).set(auth(demo));
    expect(hist.body).toHaveLength(1);
    expect(hist.body[0]).toMatchObject({ amount: 10000, note: 'Bonus' });
  });

  it('TC-GOAL-04 reaching the target → COMPLETED with completedAt; removing it clears it', async () => {
    const g = await bike();
    const res = await contribute(g.id, { amount: 100000, contributedOn: '2026-11-11' });
    expect(res.body.goal.status).toBe('COMPLETED');
    expect(res.body.goal.completedAt).not.toBeNull();
    const body = await getGoals();
    expect(body.summary).toMatchObject({ completed: 1, active: 0, needsAttention: 0 });
    const del = await request(app)
      .delete(`/api/v1/goals/${g.id}/contributions/${res.body.contribution.id}`)
      .set(auth(demo));
    expect(del.status).toBe(200);
    expect(del.body).toMatchObject({ saved: 0, completedAt: null, status: 'AT_RISK' });
  });

  it('a negative contribution is a withdrawal but cannot take savings below zero', async () => {
    const g = await bike();
    await contribute(g.id, { amount: 5000, contributedOn: '2026-11-11' });
    const out = await contribute(g.id, { amount: -2000, contributedOn: '2026-11-11' });
    expect(out.body.goal.saved).toBe(3000);
    expect((await contribute(g.id, { amount: -5000, contributedOn: '2026-11-11' })).status).toBe(
      422,
    );
    expect((await bike()).saved).toBe(3000);
    expect((await contribute(g.id, { amount: 0, contributedOn: '2026-11-11' })).status).toBe(422);
  });

  it('TC-GOAL-05 target date passed → OVERDUE and counted in Needs Attention', async () => {
    const res = await request(app)
      .post('/api/v1/goals')
      .set(auth(demo))
      .send({ name: 'Old trip', target: 20000, targetDate: '2026-10-01', goalType: 'Travel' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'OVERDUE', daysLeft: -41 });
    const body = await getGoals();
    expect(body.summary.needsAttention).toBe(2);
    expect(body.counts.OVERDUE).toBe(1);
  });

  it('DUE_SOON within 30 days', async () => {
    const res = await request(app)
      .post('/api/v1/goals')
      .set(auth(demo))
      .send({ name: 'Gift', target: 5000, targetDate: '2026-12-05' });
    expect(res.body.status).toBe('DUE_SOON');
  });

  it('TC-GOAL-06 edit and delete a goal', async () => {
    const g = await bike();
    const put = await request(app).put(`/api/v1/goals/${g.id}`).set(auth(demo)).send({
      name: 'Bike',
      target: 80000,
      targetDate: '2027-06-30',
      goalType: 'Vehicle',
      icon: 'bike',
    });
    expect(put.status).toBe(200);
    expect(put.body).toMatchObject({ name: 'Bike', target: 80000 });
    expect((await request(app).delete(`/api/v1/goals/${g.id}`).set(auth(demo))).status).toBe(204);
    expect((await getGoals()).items).toHaveLength(0);
  });

  it('lowering the target below savings completes the goal (completed_at maintained)', async () => {
    const g = await bike();
    await contribute(g.id, { amount: 30000, contributedOn: '2026-11-11' });
    const put = await request(app)
      .put(`/api/v1/goals/${g.id}`)
      .set(auth(demo))
      .send({ name: g.name, target: 25000, targetDate: '2026-12-31' });
    expect(put.body.status).toBe('COMPLETED');
    expect(put.body.completedAt).not.toBeNull();
  });

  it('avgMonthlySavings counts months without transactions as 0 for a new user', async () => {
    const other = await registerUser(app);
    const res = await request(app).get('/api/v1/goals').set(auth(other.accessToken));
    expect(res.body.summary.avgMonthlySavings).toBe(0);
    expect(res.body.items).toEqual([]);
  });

  it("another user's goal is 404, and input is validated", async () => {
    const other = await registerUser(app);
    const g = await bike();
    const h = auth(other.accessToken);
    expect(
      (
        await request(app)
          .put(`/api/v1/goals/${g.id}`)
          .set(h)
          .send({ name: 'x', target: 1, targetDate: '2027-01-01' })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/v1/goals/${g.id}/contributions`)
          .set(h)
          .send({ amount: 5, contributedOn: '2026-11-11' })
      ).status,
    ).toBe(404);
    expect((await request(app).delete(`/api/v1/goals/${g.id}`).set(h)).status).toBe(404);
    expect(
      (await request(app).post('/api/v1/goals').set(auth(demo)).send({ name: '' })).status,
    ).toBe(422);
    expect((await request(app).get('/api/v1/goals')).status).toBe(401);
  });
});

import {
  formatINR,
  toPaise,
  type BreakdownRowDto,
  type DashboardSummaryDto,
  type MonthlyOverviewDto,
} from '@moneywise/shared';
import { ArrowRight, LayoutDashboard, Plus, Receipt, Target, Wallet } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AmountText } from '../../components/AmountText';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { CategoryDot } from '../../components/CategoryDot';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Card } from '../../components/Card';
import { EmptyState } from '../../components/EmptyState';
import { MonthPicker } from '../../components/MonthPicker';
import { PageHeader } from '../../components/PageHeader';
import { ProgressBar } from '../../components/ProgressBar';
import { StatCard } from '../../components/StatCard';
import { formatDisplayDate, formatOneDecimal, formatRupees } from '../../lib/format';
import { formatMonthLabel, formatShortMonth } from '../../lib/months';
import { STATUS } from '../budget/status';
import { useDashboard } from './hooks';

const INCOME = '#16A34A';
const EXPENSE = '#DC2626';
const NET = '#3B82F6';

export function DashboardPage() {
  const [selected, setSelected] = useState<string | undefined>();
  const { data, isLoading, isError, refetch } = useDashboard(selected);

  if (isLoading || (!data && !isError)) {
    return (
      <>
        <PageHeader title="Dashboard" subtitle="Your financial overview" />
        <p className="text-text-body">Loading dashboard…</p>
      </>
    );
  }
  if (isError || !data) {
    return (
      <>
        <PageHeader title="Dashboard" subtitle="Your financial overview" />
        <EmptyState
          icon={LayoutDashboard}
          message="Could not load your dashboard."
          action={<Button onClick={() => void refetch()}>Try again</Button>}
        />
      </>
    );
  }

  // Navigate from the month the user picked, not the last one that finished loading, so rapid clicks stack.
  const shown = selected ?? data.month;
  const { totals, monthTotals } = data;
  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`Your financial overview · ${totals.transactionCount} transactions tracked`}
        action={
          <MonthPicker
            month={shown}
            isCurrentMonth={data.month === shown && data.isCurrentMonth}
            onChange={setSelected}
          />
        }
      />
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            label="Net Balance"
            value={formatRupees(totals.net)}
            tone={totals.net < 0 ? 'expense' : 'default'}
            hint={`${formatOneDecimal(totals.savingsRate)}% savings rate`}
          />
          <StatCard
            label="Total Income"
            value={formatRupees(totals.income)}
            tone="income"
            hint={`${formatRupees(monthTotals.income)} this month`}
          />
          <StatCard
            label="Total Expenses"
            value={formatRupees(totals.expenses)}
            tone="expense"
            hint={`${formatRupees(monthTotals.expenses)} this month`}
          />
          <StatCard
            label="Activity"
            value={totals.transactionCount}
            hint={`${totals.categoryCount} categories`}
          />
        </div>

        <BudgetWidget data={data} />
        <OverviewWidget rows={data.monthlyOverview} />

        <div className="grid gap-5 lg:grid-cols-2">
          <BreakdownWidget
            title="Expense Breakdown"
            rows={data.expenseBreakdown}
            empty="No expenses yet."
          />
          <BreakdownWidget
            title="Income Breakdown"
            rows={data.incomeBreakdown}
            empty="No income yet."
          />
        </div>

        <RecentWidget rows={data.recentTransactions} />

        <div className="grid gap-5 lg:grid-cols-2">
          <GoalsWidget goals={data.goals} />
          <BillsWidget bills={data.bills} />
        </div>
      </div>
    </>
  );
}

function WidgetHeader({
  title,
  to,
  linkLabel,
}: {
  title: string;
  to?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-card-title text-text-heading">{title}</h2>
      {to && (
        <Link
          to={to}
          className="inline-flex items-center gap-1 text-sm text-text-body hover:text-primary"
        >
          {linkLabel ?? 'View all'}
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function Mini({
  label,
  value,
  tone = 'text-text-heading',
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div>
      <p className="text-xs text-text-body">{label}</p>
      <p className={`mt-0.5 text-lg font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

/** Same `month` as the stat cards' "this month" hints (D3): one selector drives both. */
function BudgetWidget({ data }: { data: DashboardSummaryDto }) {
  const { budget } = data;
  const { summary, envelopes } = budget;
  const over = envelopes.filter((e) => e.status === 'OVER').length;
  const near = envelopes.filter((e) => e.status === 'NEAR').length;
  return (
    <Card>
      <WidgetHeader title={`Budget · ${formatMonthLabel(budget.month)}`} to="/budget" />
      {envelopes.length === 0 ? (
        <p className="text-sm text-text-body">
          No budgets set for {formatMonthLabel(budget.month)}.{' '}
          <Link to="/budget" className="font-medium text-primary hover:underline">
            Set one up
          </Link>
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Mini label="Budgeted" value={formatRupees(summary.budgeted)} />
            <Mini label="Spent" value={formatRupees(summary.spent)} />
            <Mini label="Unspent" value={formatRupees(summary.unspent)} tone="text-income-text" />
            <Mini
              label="Overspent"
              value={formatRupees(summary.overspent)}
              tone="text-expense-text"
            />
          </div>
          <div className="mt-4">
            <ProgressBar
              pct={summary.usedPct}
              color={summary.usedPct > 100 ? STATUS.OVER.bar : STATUS.ON_TRACK.bar}
              label="Overall budget used"
            />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-text-body">
              <span className="tabular-nums">{Math.round(summary.usedPct)}% of budget used</span>
              <span className="flex gap-2">
                {over > 0 && (
                  <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 font-medium text-red-700">
                    {over} over
                  </span>
                )}
                {near > 0 && (
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                    {near} near
                  </span>
                )}
              </span>
            </div>
          </div>
          <ul className="mt-4 space-y-3">
            {envelopes.map((e) => (
              <li key={e.id}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-text-heading">
                    <CategoryDot color={e.color} size={8} />
                    {e.category}
                  </span>
                  <span className="tabular-nums text-text-body">
                    {formatRupees(e.spent)} / {formatRupees(e.limit)}
                  </span>
                </div>
                <ProgressBar
                  pct={e.usedPct}
                  color={STATUS[e.status].bar}
                  label={`${e.category} used`}
                  height={6}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const rupeesTick = (v: number) => `₹${compact.format(v)}`;

function OverviewWidget({ rows }: { rows: MonthlyOverviewDto[] }) {
  const chartData = rows.map((r) => ({ ...r, label: formatShortMonth(r.month) }));
  return (
    <Card>
      <WidgetHeader title="Monthly Overview" />
      <div className="h-64 w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
            <YAxis tickFormatter={rupeesTick} tick={{ fontSize: 12, fill: '#475569' }} width={56} />
            <Tooltip formatter={(v: number) => formatINR(toPaise(v))} />
            <Legend />
            <Bar dataKey="income" name="Income" fill={INCOME} radius={[4, 4, 0, 0]} />
            <Bar dataKey="expenses" name="Expenses" fill={EXPENSE} radius={[4, 4, 0, 0]} />
            <Line dataKey="net" name="Net" stroke={NET} strokeWidth={2} dot={{ r: 3 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {/* The chart is decorative for assistive tech; this table carries the same numbers. */}
      {/* sr-only on a <table> is ignored (table layout), so the wrapper must carry it. */}
      <div className="sr-only">
        <table>
          <caption>Income, expenses and net for the last six months</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Income</th>
              <th scope="col">Expenses</th>
              <th scope="col">Net</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month}>
                <th scope="row">{formatMonthLabel(r.month)}</th>
                <td>{formatRupees(r.income)}</td>
                <td>{formatRupees(r.expenses)}</td>
                <td>{formatRupees(r.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function BreakdownWidget({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: BreakdownRowDto[];
  empty: string;
}) {
  return (
    <Card>
      <WidgetHeader title={title} />
      {rows.length === 0 ? (
        <p className="text-sm text-text-body">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.name}>
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2 text-text-heading">
                  <CategoryDot color={r.color} />
                  <span className="truncate font-medium">{r.name}</span>
                  {r.name !== 'Others' && (
                    <span className="text-xs text-text-body">({r.count})</span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-3 tabular-nums">
                  <span className="text-xs text-text-body">{formatOneDecimal(r.pct)}%</span>
                  <span className="font-semibold text-text-heading">{formatRupees(r.amount)}</span>
                </span>
              </div>
              <ProgressBar pct={r.pct} color={r.color} label={`${r.name} share`} height={6} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function RecentWidget({ rows }: { rows: DashboardSummaryDto['recentTransactions'] }) {
  return (
    <Card>
      <WidgetHeader title="Recent Transactions" to="/transactions" />
      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <Receipt size={24} className="text-primary" aria-hidden="true" />
          <p className="text-sm text-text-body">
            No transactions yet. Add your first one to get started.
          </p>
          <Link to="/transactions">
            <Button>
              <Plus size={16} aria-hidden="true" />
              Add Transaction
            </Button>
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-text-heading"
                style={{ backgroundColor: `${t.category.color}26` }}
              >
                <CategoryIcon name={t.category.icon} size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-text-heading">{t.title}</p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-text-body">
                  <Badge color={t.category.color}>{t.category.name}</Badge>
                  {formatDisplayDate(t.txnDate)}
                </p>
              </div>
              <AmountText amount={t.amount} type={t.type} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function SummaryEmpty({ icon: Icon, children }: { icon: typeof Target; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-sm text-text-body">
      <Icon size={18} className="shrink-0 text-primary" aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}

function GoalsWidget({ goals }: { goals: DashboardSummaryDto['goals'] }) {
  return (
    <Card>
      <WidgetHeader title="Savings Goals" to="/goals" />
      {goals.items.length === 0 ? (
        <SummaryEmpty icon={Target}>
          No savings goals yet. Create one to start tracking.
        </SummaryEmpty>
      ) : (
        <ul className="space-y-3">
          {goals.items.map((g) => (
            <li key={g.id}>
              <div className="mb-1 flex justify-between text-sm">
                <span className="font-medium text-text-heading">{g.name}</span>
                <span className="tabular-nums text-text-body">{Math.round(g.progressPct)}%</span>
              </div>
              <ProgressBar
                pct={g.progressPct}
                color={INCOME}
                label={`${g.name} progress`}
                height={6}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function BillsWidget({ bills }: { bills: DashboardSummaryDto['bills'] }) {
  return (
    <Card>
      <WidgetHeader title="Bills & Reminders" to="/bills" />
      {bills.nextDue.length === 0 ? (
        <SummaryEmpty icon={Wallet}>
          No upcoming bills. Add recurring bills to get reminders.
        </SummaryEmpty>
      ) : (
        <ul className="divide-y divide-border">
          {bills.nextDue.map((b) => (
            <li key={b.id} className="flex items-center justify-between py-2 text-sm">
              <span>
                <span className="font-medium text-text-heading">{b.name}</span>
                <span className="ml-2 text-xs text-text-body">
                  {formatDisplayDate(b.nextDueDate)}
                </span>
              </span>
              <span className="font-semibold tabular-nums">{formatRupees(b.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 grid grid-cols-2 gap-4 border-t border-border pt-4">
        <Mini label="Total unpaid" value={formatRupees(bills.totalUnpaid)} />
        <Mini
          label="Overdue"
          value={String(bills.overdueCount)}
          tone={bills.overdueCount > 0 ? 'text-expense-text' : 'text-text-heading'}
        />
      </div>
    </Card>
  );
}

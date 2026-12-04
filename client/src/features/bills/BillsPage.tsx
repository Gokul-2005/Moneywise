import type { BillDto, BillStatus } from '@moneywise/shared';
import { History, MoreVertical, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { parseApiError } from '../../api/client';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { CategoryDot } from '../../components/CategoryDot';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { Tabs } from '../../components/Tabs';
import { useToast } from '../../components/Toast';
import { formatRupees } from '../../lib/format';
import { useServerToday } from '../transactions/hooks';
import { BillFormModal } from './BillFormModal';
import { useBills, useDeleteBill } from './hooks';
import { PayBillDialog } from './PayBillDialog';
import { PaymentHistoryDrawer } from './PaymentHistoryDrawer';
import { BillStatusBadge, BILL_STATUS, dueText, FREQUENCY_LABEL } from './status';

type TabId = 'ALL' | Exclude<BillStatus, never>;
const TABS: { id: TabId; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'OVERDUE', label: 'Overdue' },
  { id: 'DUE_SOON', label: 'Due Soon' },
  { id: 'UPCOMING', label: 'Upcoming' },
  { id: 'PAID', label: 'Paid' },
];

type FormState = { bill?: BillDto } | null;

export function BillsPage() {
  const { data, isLoading, isError, refetch } = useBills();
  const today = useServerToday();
  const toast = useToast();
  const remove = useDeleteBill();
  const [tab, setTab] = useState<TabId>('ALL');
  const [form, setForm] = useState<FormState>(null);
  const [paying, setPaying] = useState<BillDto | null>(null);
  const [history, setHistory] = useState<BillDto | null>(null);
  const [deleting, setDeleting] = useState<BillDto | null>(null);

  const header = (
    <PageHeader
      title="Bills & Reminders"
      subtitle="Never miss a recurring payment"
      action={
        <Button onClick={() => setForm({})} disabled={!today.data}>
          <Plus size={16} aria-hidden="true" /> Add Bill
        </Button>
      }
    />
  );

  if (isLoading || (!data && !isError)) {
    return (
      <>
        {header}
        <p className="text-text-body">Loading bills…</p>
      </>
    );
  }
  if (isError || !data) {
    return (
      <>
        {header}
        <EmptyState
          icon={Receipt}
          message="Could not load your bills."
          action={<Button onClick={() => void refetch()}>Try again</Button>}
        />
      </>
    );
  }

  const visible = data.items.filter((b) =>
    tab === 'ALL' ? true : tab === 'PAID' ? b.isPaid : b.status === tab,
  );
  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      toast.success('Bill deleted');
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
    setDeleting(null);
  };

  return (
    <>
      {header}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Overdue"
          value={data.summary.overdue}
          tone={data.summary.overdue > 0 ? 'expense' : 'default'}
        />
        <StatCard label="Due Soon" value={data.summary.dueSoon} />
        <StatCard label="Paid" value={data.summary.paidThisMonth} hint="this month" tone="income" />
        <StatCard label="Total Unpaid" value={formatRupees(data.summary.totalUnpaid)} />
      </div>

      {data.items.length === 0 ? (
        <EmptyState
          icon={Receipt}
          message="No bills yet. Add a recurring bill to get reminders."
          action={
            <Button onClick={() => setForm({})} disabled={!today.data}>
              <Plus size={16} aria-hidden="true" /> Add Bill
            </Button>
          }
        />
      ) : (
        <>
          <Tabs
            label="Bill status"
            value={tab}
            onChange={setTab}
            tabs={TABS.map((t) => ({
              ...t,
              count: t.id === 'ALL' ? data.counts.all : data.counts[t.id],
            }))}
          />
          {visible.length === 0 ? (
            <EmptyState icon={Receipt} message="No bills in this tab." />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {visible.map((b) => (
                <li key={b.id}>
                  <BillCard
                    bill={b}
                    inPaidTab={tab === 'PAID'}
                    onPay={() => setPaying(b)}
                    onEdit={() => setForm({ bill: b })}
                    onHistory={() => setHistory(b)}
                    onDelete={() => setDeleting(b)}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {form && (
        <BillFormModal
          open
          onClose={() => setForm(null)}
          bill={form.bill}
          today={today.data ?? ''}
        />
      )}
      <PayBillDialog bill={paying} onClose={() => setPaying(null)} today={today.data ?? ''} />
      <PaymentHistoryDrawer bill={history} onClose={() => setHistory(null)} />
      <ConfirmDialog
        open={deleting !== null}
        title="Delete bill?"
        message={
          <>
            Delete <strong>{deleting?.name}</strong>? Expenses already recorded from its payments
            stay in your transactions.
          </>
        }
        busy={remove.isPending}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}

function BillCard({
  bill,
  inPaidTab,
  onPay,
  onEdit,
  onHistory,
  onDelete,
}: {
  bill: BillDto;
  inPaidTab: boolean;
  onPay: () => void;
  onEdit: () => void;
  onHistory: () => void;
  onDelete: () => void;
}) {
  const s = BILL_STATUS[bill.status];
  const Icon = s.icon;
  // Paid this month but the next cycle is already scheduled: say so in the Paid tab.
  const paidNote =
    inPaidTab && bill.status !== 'PAID' && bill.lastPayment
      ? dueText({ ...bill, status: 'PAID' })
      : null;
  return (
    <Card data-testid={`bill-${bill.name}`}>
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 ${s.text}`}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-text-heading">{bill.name}</h3>
          <p className="flex items-center gap-1.5 text-sm text-text-body">
            <CategoryDot color={bill.category.color} />
            {bill.category.name} · {FREQUENCY_LABEL[bill.frequency]}
          </p>
          <p className={`mt-1 text-sm font-medium ${s.text}`}>{paidNote ?? dueText(bill)}</p>
          {paidNote && <p className="text-xs text-text-body">{dueText(bill)}</p>}
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="font-bold tabular-nums text-text-heading">
            {formatRupees(bill.amount)}
          </span>
          <BillStatusBadge status={bill.status} />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        {bill.isActive ? (
          <Button onClick={onPay} aria-label={`Mark as Paid: ${bill.name}`}>
            Mark as Paid
          </Button>
        ) : (
          <span />
        )}
        <BillMenu name={bill.name} onEdit={onEdit} onHistory={onHistory} onDelete={onDelete} />
      </div>
    </Card>
  );
}

function BillMenu({
  name,
  onEdit,
  onHistory,
  onDelete,
}: {
  name: string;
  onEdit: () => void;
  onHistory: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  const item = 'flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-page';
  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={`More actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded-control p-2 text-text-body hover:bg-page"
      >
        <MoreVertical size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          aria-label={`Actions for ${name}`}
          className="absolute bottom-full right-0 z-20 mb-1 w-44 overflow-hidden rounded-control border border-border bg-surface shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            className={`${item} text-text-heading`}
            onClick={choose(onEdit)}
          >
            <Pencil size={14} aria-hidden="true" /> Edit
          </button>
          <button
            type="button"
            role="menuitem"
            className={`${item} text-text-heading`}
            onClick={choose(onHistory)}
          >
            <History size={14} aria-hidden="true" /> Payment history
          </button>
          <button
            type="button"
            role="menuitem"
            className={`${item} text-expense-text`}
            onClick={choose(onDelete)}
          >
            <Trash2 size={14} aria-hidden="true" /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

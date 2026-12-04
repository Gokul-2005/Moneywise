import { formatINR, toPaise, type TransactionDto } from '@moneywise/shared';
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { parseApiError } from '../../api/client';
import { exportTransactions, type TransactionFilters } from '../../api/transactions';
import { AmountText } from '../../components/AmountText';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { SelectField } from '../../components/SelectField';
import { StatCard } from '../../components/StatCard';
import { useToast } from '../../components/Toast';
import { formatDisplayDate } from '../../lib/format';
import { useCategories } from '../categories/hooks';
import { ImportModal } from './ImportModal';
import { RowMenu } from './RowMenu';
import { TransactionFormModal } from './TransactionFormModal';
import { useDeleteTransaction, useServerToday, useTransactions } from './hooks';

const PAGE_SIZE = 25;
const inr = (rupees: number) => formatINR(toPaise(rupees));

export function TransactionsPage() {
  const toast = useToast();
  const [params] = useSearchParams();
  const today = useServerToday();
  const categories = useCategories();
  const del = useDeleteTransaction();

  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState<TransactionFilters>({
    search: '',
    type: '',
    categoryId: params.get('categoryId') ?? '',
    from: '',
    to: '',
  });
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<{ open: boolean; transaction?: TransactionDto }>({
    open: false,
  });
  const [toDelete, setToDelete] = useState<TransactionDto | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Debounce the search box so we don't query on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) =>
        f.search === searchInput.trim() ? f : { ...f, search: searchInput.trim() },
      );
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const update = (patch: Partial<TransactionFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };
  const filtered = Object.values(filters).some(Boolean);
  const clear = () => {
    setSearchInput('');
    setFilters({ search: '', type: '', categoryId: '', from: '', to: '' });
    setPage(1);
  };

  const { data, isLoading, isError } = useTransactions(filters, page);
  const total = data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const doExport = async () => {
    setExporting(true);
    try {
      const { blob, filename } = await exportTransactions(filters);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Export ready');
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await del.mutateAsync(toDelete.id);
      toast.success('Transaction deleted');
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setToDelete(null);
    }
  };

  const openAdd = () => setForm({ open: true });

  return (
    <>
      <PageHeader
        title="Transactions"
        subtitle={`${total} transaction${total === 1 ? '' : 's'}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setImporting(true)}>
              <Upload size={16} aria-hidden="true" /> Import CSV
            </Button>
            <Button variant="secondary" onClick={doExport} disabled={exporting}>
              <Download size={16} aria-hidden="true" /> Export CSV
            </Button>
            <Button onClick={openAdd} disabled={!today.data}>
              <Plus size={16} aria-hidden="true" /> Add Transaction
            </Button>
          </div>
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Shown" value={total} />
        <StatCard label="Income" tone="income" value={inr(data?.sums.income ?? 0)} />
        <StatCard label="Expenses" tone="expense" value={inr(data?.sums.expenses ?? 0)} />
      </div>

      <Card className="mb-6">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
          <div>
            <label htmlFor="txn-search" className="sr-only">
              Search transactions
            </label>
            <div className="relative">
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-body"
              />
              <input
                id="txn-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search transactions..."
                className="block w-full rounded-control border border-border bg-page py-2.5 pl-9 pr-3 text-sm text-text-heading placeholder:text-text-body/70"
              />
            </div>
          </div>
          <SelectField
            label="Type"
            hideLabel
            value={filters.type}
            onChange={(e) => update({ type: e.target.value as TransactionFilters['type'] })}
          >
            <option value="">All types</option>
            <option value="INCOME">Income</option>
            <option value="EXPENSE">Expense</option>
          </SelectField>
          <SelectField
            label="Category"
            hideLabel
            value={filters.categoryId}
            onChange={(e) => update({ categoryId: e.target.value })}
          >
            <option value="">All categories</option>
            {(categories.data ?? [])
              .filter((c) => !filters.type || c.type === filters.type)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </SelectField>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="txn-from" className="mb-1 block text-xs font-medium text-text-body">
              From
            </label>
            <input
              id="txn-from"
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(e) => update({ from: e.target.value })}
              className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-text-heading"
            />
          </div>
          <div>
            <label htmlFor="txn-to" className="mb-1 block text-xs font-medium text-text-body">
              To
            </label>
            <input
              id="txn-to"
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => update({ to: e.target.value })}
              className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-text-heading"
            />
          </div>
          {filtered && (
            <Button variant="secondary" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="mb-2 text-card-title">All Transactions</h2>
        {isError ? (
          <p role="alert" className="py-6 text-expense-text">
            Could not load transactions.
          </p>
        ) : isLoading ? (
          <p className="py-6 text-text-body">Loading…</p>
        ) : total === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            message={
              filtered
                ? 'No transactions match your filters.'
                : 'No transactions yet. Add your first one to get started.'
            }
            action={
              filtered ? (
                <Button variant="secondary" onClick={clear}>
                  Clear filters
                </Button>
              ) : (
                <Button onClick={openAdd} disabled={!today.data}>
                  Add Transaction
                </Button>
              )
            }
          />
        ) : (
          <ul aria-label="Transactions">
            {data?.data.map((t) => {
              const Icon = t.type === 'INCOME' ? ArrowUpRight : ArrowDownRight;
              return (
                <li
                  key={t.id}
                  className="flex items-center gap-3 border-b border-border py-3 last:border-b-0"
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: `${t.category.color}26`, color: t.category.color }}
                  >
                    <Icon size={16} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Rendered as React text: never interpreted as HTML (TC-SEC-04). */}
                      <span className="break-words font-medium text-text-heading">{t.title}</span>
                      <Badge color={t.category.color}>{t.category.name}</Badge>
                    </div>
                    <p className="text-xs text-text-body">{formatDisplayDate(t.txnDate)}</p>
                  </div>
                  <AmountText amount={t.amount} type={t.type} />
                  <RowMenu
                    label={`Actions for ${t.title}`}
                    onEdit={() => setForm({ open: true, transaction: t })}
                    onDelete={() => setToDelete(t)}
                  />
                </li>
              );
            })}
          </ul>
        )}

        {total > PAGE_SIZE && (
          <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
            <span className="text-text-body">
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                onClick={() => setPage((p) => p - 1)}
                disabled={page <= 1}
              >
                Previous
              </Button>
              <span aria-current="page">
                Page {page} of {pages}
              </span>
              <Button
                variant="secondary"
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= pages}
              >
                Next
              </Button>
            </div>
          </nav>
        )}
      </Card>

      <TransactionFormModal
        open={form.open}
        transaction={form.transaction}
        today={today.data ?? ''}
        onClose={() => setForm({ open: false })}
      />
      <ImportModal open={importing} onClose={() => setImporting(false)} />
      <ConfirmDialog
        open={!!toDelete}
        title="Delete transaction?"
        message={
          <>
            Delete <strong>{toDelete?.title}</strong> ({toDelete ? inr(toDelete.amount) : ''})? This
            cannot be undone.
          </>
        }
        busy={del.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}

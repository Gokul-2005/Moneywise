import type { CategoryDto } from '@moneywise/shared';
import { ArrowDownCircle, ArrowUpCircle, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { parseApiError } from '../../api/client';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { CategoryIcon } from '../../components/CategoryIcon';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState } from '../../components/EmptyState';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { useToast } from '../../components/Toast';
import { CategoryFormModal } from './CategoryFormModal';
import { SelectField } from '../../components/SelectField';
import { useCategories, useDeleteCategory, useReassignCategory } from './hooks';

type Tab = 'EXPENSE' | 'INCOME';

export function CategoriesPage() {
  const toast = useToast();
  const { data: categories = [], isLoading, isError } = useCategories();
  const del = useDeleteCategory();
  const reassign = useReassignCategory();
  const [target, setTarget] = useState('');
  const [reassignError, setReassignError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('EXPENSE');
  const [form, setForm] = useState<{ open: boolean; category?: CategoryDto }>({ open: false });
  const [toDelete, setToDelete] = useState<CategoryDto | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);

  const income = categories.filter((c) => c.type === 'INCOME');
  const expense = categories.filter((c) => c.type === 'EXPENSE');
  const shown = tab === 'EXPENSE' ? expense : income;

  const askDelete = (c: CategoryDto) => {
    setBlocked(null);
    setTarget('');
    setReassignError(null);
    setToDelete(c);
  };
  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await del.mutateAsync(toDelete.id);
      toast.success(`"${toDelete.name}" deleted`);
      setToDelete(null);
    } catch (err) {
      const info = parseApiError(err);
      if (info.code === 'CATEGORY_IN_USE') setBlocked(info.message);
      else {
        toast.error(info.message);
        setToDelete(null);
      }
    }
  };
  const inUseCount = toDelete?.transactionCount ?? 0;
  const targets = categories.filter((c) => c.type === toDelete?.type && c.id !== toDelete?.id);
  const doReassign = async () => {
    if (!toDelete || !target) return;
    setReassignError(null);
    try {
      await reassign.mutateAsync({ id: toDelete.id, toCategoryId: target });
      const to = categories.find((c) => c.id === target)?.name;
      toast.success(`Reassigned to "${to}" and deleted "${toDelete.name}"`);
      setToDelete(null);
    } catch (err) {
      setReassignError(parseApiError(err).message);
    }
  };

  return (
    <>
      <PageHeader
        title="Categories"
        subtitle={`${categories.length} categories · Organise your income and spending`}
        action={
          <Button onClick={() => setForm({ open: true })}>
            <Plus size={16} aria-hidden="true" /> New Category
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4">
        <StatCard
          label="Income"
          value={income.length}
          tone="income"
          hint={<ArrowUpCircle size={14} className="inline" aria-hidden="true" />}
        />
        <StatCard
          label="Expense"
          value={expense.length}
          tone="expense"
          hint={<ArrowDownCircle size={14} className="inline" aria-hidden="true" />}
        />
      </div>

      <Card>
        <h2 className="mb-4 text-card-title">Manage Categories</h2>
        <div
          role="tablist"
          aria-label="Category type"
          className="mb-4 inline-flex rounded-control bg-page p-1"
        >
          {(['EXPENSE', 'INCOME'] as const).map((t) => (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-control px-4 py-1.5 text-sm font-medium ${
                tab === t ? 'bg-surface text-text-heading shadow-sm' : 'text-text-body'
              }`}
            >
              {t === 'EXPENSE' ? `Expense (${expense.length})` : `Income (${income.length})`}
            </button>
          ))}
        </div>

        {isError ? (
          <p role="alert" className="text-expense-text">
            Could not load categories.
          </p>
        ) : isLoading ? (
          <p className="text-text-body">Loading…</p>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={Tags}
            message={`No ${tab.toLowerCase()} categories yet.`}
            action={<Button onClick={() => setForm({ open: true })}>New Category</Button>}
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2" aria-label={`${tab.toLowerCase()} categories`}>
            {shown.map((c) => (
              <li
                key={c.id}
                className="flex items-center gap-3 rounded-card border border-border p-3"
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                  style={{ backgroundColor: c.color }}
                >
                  <CategoryIcon name={c.icon} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium text-text-heading">{c.name}</span>
                    <Badge>{c.type === 'INCOME' ? 'Income' : 'Expense'}</Badge>
                    {c.isDefault && <Badge>Default</Badge>}
                  </div>
                  <p className="text-xs text-text-body">
                    {c.transactionCount} transaction{c.transactionCount === 1 ? '' : 's'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Edit ${c.name}`}
                  onClick={() => setForm({ open: true, category: c })}
                  className="rounded-control p-2 text-text-body hover:bg-page"
                >
                  <Pencil size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${c.name}`}
                  onClick={() => askDelete(c)}
                  className="rounded-control p-2 text-expense-text hover:bg-expense/10"
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <CategoryFormModal
        open={form.open}
        category={form.category}
        defaultType={tab}
        onClose={() => setForm({ open: false })}
      />

      {/* In use: delete is blocked and the user is told to reassign (TC-CAT-05). */}
      <Modal
        open={!!toDelete && (inUseCount > 0 || blocked !== null)}
        title="Category in use"
        onClose={() => setToDelete(null)}
      >
        <p className="text-text-body" role="alert">
          {blocked ??
            `"${toDelete?.name}" is used by ${inUseCount} transaction${inUseCount === 1 ? '' : 's'}, so it cannot be deleted. Reassign them to another category first.`}
        </p>
        <div className="mt-4">
          <SelectField
            label="Move everything to"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            disabled={targets.length === 0}
          >
            <option value="">
              {targets.length === 0 ? 'No other category of this type' : 'Select a category'}
            </option>
            {targets.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          {reassignError && (
            <p role="alert" className="mt-2 text-sm text-expense-text">
              {reassignError}
            </p>
          )}
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => setToDelete(null)} data-autofocus>
            Close
          </Button>
          <Button
            variant="danger"
            onClick={() => void doReassign()}
            disabled={!target || reassign.isPending}
          >
            {reassign.isPending ? 'Working…' : 'Reassign & delete'}
          </Button>
          {toDelete && (
            <Link
              to={`/transactions?categoryId=${toDelete.id}`}
              onClick={() => setToDelete(null)}
              className="inline-flex items-center rounded-control bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              View transactions
            </Link>
          )}
        </div>
      </Modal>
      <ConfirmDialog
        open={!!toDelete && inUseCount === 0 && blocked === null}
        title="Delete category?"
        message={
          <>
            Delete <strong>{toDelete?.name}</strong>? This cannot be undone.
          </>
        }
        busy={del.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}

import { zodResolver } from '@hookform/resolvers/zod';
import { createBudgetSchema, type CreateBudgetInput, type EnvelopeDto } from '@moneywise/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/Toast';
import { formatMonthLabel } from '../../lib/months';
import { applyServerError } from '../auth/serverErrors';
import { useCreateBudget, useUpdateBudget } from './hooks';

interface Props {
  open: boolean;
  onClose: () => void;
  month: string;
  /** Expense categories that have no envelope this month. */
  available: { id: string; name: string }[];
  /** Edit this envelope's limit; omit to add. */
  envelope?: EnvelopeDto;
  /** Pre-selected category when opened from a "Categories without a budget" chip. */
  categoryId?: string;
}

/** Mounted only while open, so the form always starts from fresh defaults. */
export function BudgetFormModal(props: Props) {
  const { open, onClose, envelope } = props;
  return (
    <Modal open={open} title={envelope ? 'Edit Budget' : 'Add Budget'} onClose={onClose}>
      <BudgetForm {...props} />
    </Modal>
  );
}

function BudgetForm({ onClose, month, available, envelope, categoryId }: Props) {
  const toast = useToast();
  const create = useCreateBudget();
  const update = useUpdateBudget(envelope?.id ?? '');
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateBudgetInput>({
    // The same Zod schema the server route uses (CLAUDE.md rule 5).
    resolver: zodResolver(createBudgetSchema),
    defaultValues: {
      categoryId: envelope?.categoryId ?? categoryId ?? '',
      month,
      limit: (envelope?.limit ?? undefined) as unknown as number,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (envelope) await update.mutateAsync(values.limit);
      else await create.mutateAsync(values);
      toast.success(envelope ? 'Budget updated' : 'Budget added');
      onClose();
    } catch (err) {
      setFormError(
        applyServerError(err, setError, ['categoryId', 'month', 'limit'], {
          DUPLICATE: { field: 'categoryId', message: 'This category already has a budget' },
        }),
      );
    }
  });

  const noneAvailable = !envelope && available.length === 0;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && (
        <div
          role="alert"
          className="rounded-control border border-expense/30 bg-expense/5 px-3 py-2.5 text-sm text-expense-text"
        >
          {formError}
        </div>
      )}
      <input type="hidden" {...register('month')} />
      {envelope ? (
        <div>
          <p className="mb-1.5 text-sm font-medium text-text-heading">Category</p>
          <p className="text-sm text-text-body">{envelope.category}</p>
          <input type="hidden" {...register('categoryId')} />
        </div>
      ) : (
        <SelectField
          label="Category"
          error={errors.categoryId?.message}
          {...register('categoryId')}
        >
          <option value="">Select category</option>
          {available.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectField>
      )}
      {noneAvailable && (
        <p className="text-sm text-text-body">Every expense category already has a budget.</p>
      )}
      <TextField
        label="Monthly limit"
        prefixText="₹"
        placeholder="0.00"
        inputMode="decimal"
        autoComplete="off"
        error={errors.limit?.message}
        {...register('limit', {
          setValueAs: (v: string | number) => (v === '' || v === undefined ? undefined : Number(v)),
        })}
      />
      <p className="text-sm text-text-body">For {formatMonthLabel(month)}</p>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={create.isPending || update.isPending || noneAvailable}>
          {envelope ? 'Save changes' : 'Add Budget'}
        </Button>
      </div>
    </form>
  );
}

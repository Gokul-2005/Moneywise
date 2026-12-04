import { zodResolver } from '@hookform/resolvers/zod';
import {
  transactionInputSchema,
  type TransactionDto,
  type TransactionInput,
} from '@moneywise/shared';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { SelectField } from '../../components/SelectField';
import { TextAreaField } from '../../components/TextAreaField';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/Toast';
import { TypeToggle } from '../../components/TypeToggle';
import { applyServerError } from '../auth/serverErrors';
import { useCategories } from '../categories/hooks';
import { useSaveTransaction } from './hooks';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Edit this transaction; omit to add. */
  transaction?: TransactionDto;
  /** Server's today (YYYY-MM-DD): the default date for a new transaction. */
  today: string;
}

const blank = (today: string) => ({
  type: 'EXPENSE' as const,
  title: '',
  amount: undefined as unknown as number,
  categoryId: '',
  txnDate: today,
  note: '',
});

/** Mounted only while the dialog is open, so the form starts from fresh defaults with no reset effect. */
export function TransactionFormModal({ open, onClose, transaction, today }: Props) {
  return (
    <Modal
      open={open}
      title={transaction ? 'Edit Transaction' : 'Add Transaction'}
      onClose={onClose}
    >
      <TransactionForm onClose={onClose} transaction={transaction} today={today} />
    </Modal>
  );
}

function TransactionForm({ onClose, transaction, today }: Omit<Props, 'open'>) {
  const toast = useToast();
  const categories = useCategories();
  const save = useSaveTransaction(transaction?.id);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<TransactionInput>({
    resolver: zodResolver(transactionInputSchema),
    defaultValues: transaction
      ? {
          type: transaction.type,
          title: transaction.title,
          amount: transaction.amount,
          categoryId: transaction.category.id,
          txnDate: transaction.txnDate,
          note: transaction.note ?? '',
        }
      : blank(today),
  });

  const type = watch('type');
  // Only categories of the selected type can be chosen (TC-TXN-04).
  const options = useMemo(
    () => (categories.data ?? []).filter((c) => c.type === type),
    [categories.data, type],
  );

  const changeType = (next: 'INCOME' | 'EXPENSE') => {
    setValue('type', next);
    const current = categories.data?.find((c) => c.id === getValues('categoryId'));
    if (current && current.type !== next) setValue('categoryId', '');
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await save.mutateAsync(values);
      toast.success(transaction ? 'Transaction updated' : 'Transaction added');
      onClose();
    } catch (err) {
      setFormError(
        applyServerError(
          err,
          setError,
          ['type', 'title', 'amount', 'categoryId', 'txnDate', 'note'],
          {
            CATEGORY_TYPE_MISMATCH: {
              field: 'categoryId',
              message: 'Pick a category of the selected type',
            },
          },
        ),
      );
    }
  });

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
      <TypeToggle value={type} onChange={changeType} />
      <TextField
        label="Title"
        placeholder="e.g. Swiggy dinner"
        maxLength={120}
        error={errors.title?.message}
        {...register('title')}
      />
      <TextField
        label="Amount"
        prefixText="₹"
        placeholder="0.00"
        inputMode="decimal"
        autoComplete="off"
        error={errors.amount?.message}
        {...register('amount', {
          // "" → undefined ("Amount is required"); the shared schema owns every other rule.
          setValueAs: (v: string | number) => (v === '' || v === undefined ? undefined : Number(v)),
        })}
      />
      <SelectField label="Category" error={errors.categoryId?.message} {...register('categoryId')}>
        <option value="">Select category</option>
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Date"
        type="date"
        error={errors.txnDate?.message}
        {...register('txnDate')}
      />
      <TextAreaField
        label="Note"
        optional
        placeholder="Add a description..."
        error={errors.note?.message}
        {...register('note')}
      />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {transaction ? 'Save Changes' : 'Add Transaction'}
        </Button>
      </div>
    </form>
  );
}

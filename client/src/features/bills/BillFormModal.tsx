import { zodResolver } from '@hookform/resolvers/zod';
import { billInputSchema, FREQUENCIES, type BillDto, type BillInput } from '@moneywise/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/Toast';
import { applyServerError } from '../auth/serverErrors';
import { useCategories } from '../categories/hooks';
import { FREQUENCY_LABEL } from './status';
import { useSaveBill } from './hooks';

interface Props {
  open: boolean;
  onClose: () => void;
  bill?: BillDto;
  /** Server's today (YYYY-MM-DD): default due date for a new bill. */
  today: string;
}

/** Mounted only while open, so the form always starts from fresh defaults. */
export function BillFormModal(props: Props) {
  return (
    <Modal open={props.open} title={props.bill ? 'Edit Bill' : 'Add Bill'} onClose={props.onClose}>
      <BillForm {...props} />
    </Modal>
  );
}

function BillForm({ onClose, bill, today }: Props) {
  const toast = useToast();
  const save = useSaveBill(bill?.id);
  const categories = useCategories('EXPENSE');
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<BillInput>({
    // The same Zod schema the server route uses (CLAUDE.md rule 5).
    resolver: zodResolver(billInputSchema),
    defaultValues: bill
      ? {
          name: bill.name,
          amount: bill.amount,
          categoryId: bill.category.id,
          frequency: bill.frequency,
          nextDueDate: bill.nextDueDate,
          reminderDays: bill.reminderDays,
        }
      : {
          name: '',
          amount: undefined as unknown as number,
          categoryId: '',
          frequency: 'MONTHLY',
          nextDueDate: today,
          reminderDays: 3,
        },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await save.mutateAsync(values);
      toast.success(bill ? 'Bill updated' : 'Bill added');
      onClose();
    } catch (err) {
      setFormError(
        applyServerError(err, setError, [
          'name',
          'amount',
          'categoryId',
          'frequency',
          'nextDueDate',
          'reminderDays',
        ]),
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
      <TextField label="Name" error={errors.name?.message} {...register('name')} />
      <TextField
        label="Amount"
        prefixText="₹"
        placeholder="0.00"
        inputMode="decimal"
        autoComplete="off"
        error={errors.amount?.message}
        {...register('amount', {
          setValueAs: (v: string | number) => (v === '' || v === undefined ? undefined : Number(v)),
        })}
      />
      <SelectField label="Category" error={errors.categoryId?.message} {...register('categoryId')}>
        <option value="">Select category</option>
        {(categories.data ?? []).map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
      <div className="grid grid-cols-2 gap-4">
        <SelectField label="Frequency" error={errors.frequency?.message} {...register('frequency')}>
          {FREQUENCIES.map((f) => (
            <option key={f} value={f}>
              {FREQUENCY_LABEL[f]}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Next due date"
          type="date"
          error={errors.nextDueDate?.message}
          {...register('nextDueDate')}
        />
      </div>
      <TextField
        label="Remind me"
        hint="(days before due)"
        inputMode="numeric"
        error={errors.reminderDays?.message}
        {...register('reminderDays', {
          setValueAs: (v: string | number) => (v === '' || v === undefined ? undefined : Number(v)),
        })}
      />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {bill ? 'Save changes' : 'Add Bill'}
        </Button>
      </div>
    </form>
  );
}

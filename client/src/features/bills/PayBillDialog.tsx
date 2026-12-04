import { zodResolver } from '@hookform/resolvers/zod';
import { billPaySchema, type BillDto } from '@moneywise/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/Toast';
import { formatDisplayDate, formatRupees } from '../../lib/format';
import { applyServerError } from '../auth/serverErrors';
import { usePayBill } from './hooks';

interface Props {
  bill: BillDto | null;
  onClose: () => void;
  today: string;
}

/** The form requires both fields (defaults pre-filled); the API treats them as optional. */
const formSchema = billPaySchema.extend({
  paidOn: billPaySchema.shape.paidOn.unwrap(),
  amount: billPaySchema.shape.amount.unwrap(),
});
type FormValues = z.infer<typeof formSchema>;

export function PayBillDialog({ bill, onClose, today }: Props) {
  return (
    <Modal open={bill !== null} title="Mark as Paid" onClose={onClose}>
      {bill && <PayForm bill={bill} onClose={onClose} today={today} />}
    </Modal>
  );
}

function PayForm({ bill, onClose, today }: { bill: BillDto; onClose: () => void; today: string }) {
  const toast = useToast();
  const pay = usePayBill();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { paidOn: today, amount: bill.amount },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const res = await pay.mutateAsync({ id: bill.id, input: values });
      toast.success(
        res.bill.isActive
          ? `${bill.name} paid. Next due ${formatDisplayDate(res.bill.nextDueDate)}`
          : `${bill.name} paid`,
      );
      onClose();
    } catch (err) {
      setFormError(applyServerError(err, setError, ['paidOn', 'amount']));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <p className="text-text-body">
        Record a payment for <strong className="text-text-heading">{bill.name}</strong> (
        {formatRupees(bill.amount)}, due {formatDisplayDate(bill.nextDueDate)}). An expense is added
        to your transactions.
      </p>
      {formError && (
        <div
          role="alert"
          className="rounded-control border border-expense/30 bg-expense/5 px-3 py-2.5 text-sm text-expense-text"
        >
          {formError}
        </div>
      )}
      <TextField
        label="Paid on"
        type="date"
        error={errors.paidOn?.message}
        {...register('paidOn')}
      />
      <TextField
        label="Amount paid"
        prefixText="₹"
        inputMode="decimal"
        autoComplete="off"
        error={errors.amount?.message}
        {...register('amount', {
          setValueAs: (v: string | number) => (v === '' || v === undefined ? undefined : Number(v)),
        })}
      />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={pay.isPending}>
          {pay.isPending ? 'Saving…' : 'Confirm payment'}
        </Button>
      </div>
    </form>
  );
}

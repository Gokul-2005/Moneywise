import { zodResolver } from '@hookform/resolvers/zod';
import { contributionInputSchema, type ContributionInput, type GoalDto } from '@moneywise/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/Toast';
import { formatRupees } from '../../lib/format';
import { applyServerError } from '../auth/serverErrors';
import { useAddContribution } from './hooks';

interface Props {
  goal: GoalDto | null;
  onClose: () => void;
  today: string;
}

export function ContributeModal({ goal, onClose, today }: Props) {
  return (
    <Modal open={goal !== null} title="Contribute" onClose={onClose}>
      {goal && <ContributeForm goal={goal} onClose={onClose} today={today} />}
    </Modal>
  );
}

function ContributeForm({
  goal,
  onClose,
  today,
}: {
  goal: GoalDto;
  onClose: () => void;
  today: string;
}) {
  const toast = useToast();
  const add = useAddContribution(goal.id);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ContributionInput>({
    resolver: zodResolver(contributionInputSchema),
    defaultValues: { amount: undefined as unknown as number, contributedOn: today, note: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const res = await add.mutateAsync(values);
      toast.success(
        res.goal.status === 'COMPLETED' ? `${goal.name} completed!` : 'Contribution saved',
      );
      onClose();
    } catch (err) {
      setFormError(applyServerError(err, setError, ['amount', 'contributedOn', 'note']));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <p className="text-text-body">
        <strong className="text-text-heading">{goal.name}</strong>: {formatRupees(goal.saved)} of{' '}
        {formatRupees(goal.target)} saved. Use a negative amount to withdraw.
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
      <TextField
        label="Date"
        type="date"
        error={errors.contributedOn?.message}
        {...register('contributedOn')}
      />
      <TextField
        label="Note"
        hint="(optional)"
        error={errors.note?.message}
        {...register('note')}
      />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={add.isPending}>
          {add.isPending ? 'Saving…' : 'Save contribution'}
        </Button>
      </div>
    </form>
  );
}

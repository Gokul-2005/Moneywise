import { zodResolver } from '@hookform/resolvers/zod';
import { goalInputSchema, type GoalDto, type GoalInput } from '@moneywise/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/Toast';
import { applyServerError } from '../auth/serverErrors';
import { useSaveGoal } from './hooks';

interface Props {
  open: boolean;
  onClose: () => void;
  goal?: GoalDto;
}

/** Mounted only while open, so the form always starts from fresh defaults. */
export function GoalFormModal(props: Props) {
  return (
    <Modal open={props.open} title={props.goal ? 'Edit Goal' : 'New Goal'} onClose={props.onClose}>
      <GoalForm {...props} />
    </Modal>
  );
}

function GoalForm({ onClose, goal }: Props) {
  const toast = useToast();
  const save = useSaveGoal(goal?.id);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<GoalInput>({
    resolver: zodResolver(goalInputSchema),
    defaultValues: goal
      ? {
          name: goal.name,
          goalType: goal.goalType ?? '',
          target: goal.target,
          targetDate: goal.targetDate,
          icon: goal.icon ?? '',
        }
      : {
          name: '',
          goalType: '',
          target: undefined as unknown as number,
          targetDate: '',
          icon: '',
        },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await save.mutateAsync(values);
      toast.success(goal ? 'Goal updated' : 'Goal created');
      onClose();
    } catch (err) {
      setFormError(
        applyServerError(err, setError, ['name', 'goalType', 'target', 'targetDate', 'icon']),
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
      <TextField label="Goal name" error={errors.name?.message} {...register('name')} />
      <TextField
        label="Type"
        hint="(optional)"
        placeholder="e.g. Vehicle, Travel"
        error={errors.goalType?.message}
        {...register('goalType')}
      />
      <TextField
        label="Target amount"
        prefixText="₹"
        placeholder="0.00"
        inputMode="decimal"
        autoComplete="off"
        error={errors.target?.message}
        {...register('target', {
          setValueAs: (v: string | number) => (v === '' || v === undefined ? undefined : Number(v)),
        })}
      />
      <TextField
        label="Target date"
        type="date"
        error={errors.targetDate?.message}
        {...register('targetDate')}
      />
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {goal ? 'Save changes' : 'Create Goal'}
        </Button>
      </div>
    </form>
  );
}

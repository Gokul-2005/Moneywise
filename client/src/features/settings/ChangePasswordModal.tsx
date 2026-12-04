import { zodResolver } from '@hookform/resolvers/zod';
import { changePasswordSchema, type ChangePasswordInput } from '@moneywise/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import * as authApi from '../../api/auth';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/Toast';
import { applyServerError } from '../auth/serverErrors';

export function ChangePasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} title="Change Password" onClose={onClose}>
      {open && <Form onClose={onClose} />}
    </Modal>
  );
}

function Form({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({ resolver: zodResolver(changePasswordSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await authApi.changePassword(values);
      toast.success('Password changed. Other devices have been signed out.');
      onClose();
    } catch (err) {
      setFormError(
        applyServerError(err, setError, ['currentPassword', 'newPassword'], {
          INVALID_CREDENTIALS: {
            field: 'currentPassword',
            message: 'Current password is incorrect',
          },
        }),
      );
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword?.message}
        {...register('currentPassword')}
      />
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        hint="(8–72 characters)"
        error={errors.newPassword?.message}
        {...register('newPassword')}
      />
      {formError && (
        <p role="alert" className="text-sm text-expense-text">
          {formError}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : 'Change Password'}
        </Button>
      </div>
    </form>
  );
}

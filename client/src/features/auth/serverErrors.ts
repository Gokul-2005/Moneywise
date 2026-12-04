import type { FieldPath, FieldValues, UseFormSetError } from 'react-hook-form';
import { parseApiError } from '../../api/client';

/**
 * Map an API failure onto a form: field-level details become field errors,
 * anything else is returned as a message for a form-level alert.
 */
export function applyServerError<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
  overrides: Partial<Record<string, { field: FieldPath<T>; message: string }>> = {},
): string | null {
  const info = parseApiError(err);

  const override = overrides[info.code];
  if (override) {
    setError(override.field, { type: 'server', message: override.message });
    return null;
  }

  let mapped = 0;
  for (const d of info.details) {
    if (fields.includes(d.field)) {
      setError(d.field as FieldPath<T>, { type: 'server', message: d.message });
      mapped += 1;
    }
  }
  if (mapped > 0) return null;

  return info.code === 'INVALID_CREDENTIALS' ? 'Invalid email or password' : info.message;
}

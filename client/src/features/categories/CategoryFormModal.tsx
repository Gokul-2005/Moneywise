import { zodResolver } from '@hookform/resolvers/zod';
import {
  CATEGORY_ICONS,
  createCategorySchema,
  type CategoryDto,
  type CreateCategoryInput,
} from '@moneywise/shared';
import { useEffect, useMemo, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { Button } from '../../components/Button';
import { CategoryIcon } from '../../components/CategoryIcon';
import { Modal } from '../../components/Modal';
import { SelectField } from '../../components/SelectField';
import { useToast } from '../../components/Toast';
import { TextField } from '../../components/TextField';
import { TypeToggle } from '../../components/TypeToggle';
import { applyServerError } from '../auth/serverErrors';
import { usePalette, useSaveCategory } from './hooks';

// The schema's icon is a z.preprocess (input type `unknown`), so the form's value type is spelled out.
interface FormValues {
  type: 'INCOME' | 'EXPENSE';
  name: string;
  color: string;
  icon: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Edit this category; omit to create. */
  category?: CategoryDto;
  defaultType?: 'INCOME' | 'EXPENSE';
}

const iconLabel = (name: string) => name.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/** Mounted only while the dialog is open, so the form starts from fresh defaults with no reset effect. */
export function CategoryFormModal({ open, onClose, category, defaultType = 'EXPENSE' }: Props) {
  return (
    <Modal open={open} title={category ? 'Edit Category' : 'New Category'} onClose={onClose}>
      <CategoryForm onClose={onClose} category={category} defaultType={defaultType} />
    </Modal>
  );
}

function CategoryForm({ onClose, category, defaultType = 'EXPENSE' }: Omit<Props, 'open'>) {
  const toast = useToast();
  const palette = usePalette();
  const save = useSaveCategory(category?.id);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues, unknown, CreateCategoryInput>({
    resolver: zodResolver(createCategorySchema) as Resolver<
      FormValues,
      unknown,
      CreateCategoryInput
    >,
    defaultValues: category
      ? { type: category.type, name: category.name, color: category.color, icon: category.icon }
      : { type: defaultType, name: '', color: '', icon: '' },
  });

  // Unused colours first (palette order kept inside each group); the category's own colour is
  // always offered, even when it is outside the palette (e.g. the default income green).
  const swatches = useMemo(() => {
    const list = [...(palette.data?.colors ?? [])];
    if (category && !list.some((c) => c.hex === category.color.toUpperCase())) {
      list.push({ hex: category.color.toUpperCase(), used: true });
    }
    return [...list.filter((c) => !c.used), ...list.filter((c) => c.used)];
  }, [palette.data, category]);

  const type = watch('type');
  const name = watch('name');
  const color = watch('color');
  const icon = watch('icon');

  // New category: preselect the first unused colour once the palette is known.
  useEffect(() => {
    if (!category && !color && swatches[0]) setValue('color', swatches[0].hex);
  }, [category, color, swatches, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await save.mutateAsync(values);
      toast.success(category ? 'Category updated' : 'Category created');
      onClose();
    } catch (err) {
      setFormError(
        applyServerError(err, setError, ['type', 'name', 'color', 'icon'], {
          DUPLICATE: { field: 'name', message: 'A category with this name already exists' },
        }),
      );
    }
  });

  const previewColor = /^#[0-9A-Fa-f]{6}$/.test(color) ? color : '#94A3B8';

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
      <TypeToggle value={type} onChange={(v) => setValue('type', v, { shouldValidate: true })} />
      <TextField
        label="Name"
        placeholder="e.g. Groceries"
        maxLength={50}
        error={errors.name?.message}
        {...register('name')}
      />

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-text-heading">Color</legend>
        <div role="radiogroup" aria-label="Color" className="flex flex-wrap gap-2">
          {swatches.map((c) => {
            const selected = color.toUpperCase() === c.hex;
            return (
              <button
                key={c.hex}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${c.hex}${c.used ? ' (in use)' : ''}`}
                data-used={c.used ? 'true' : 'false'}
                onClick={() => setValue('color', c.hex, { shouldValidate: true })}
                style={{ backgroundColor: c.hex }}
                className={`relative h-7 w-7 rounded-full ${
                  selected ? 'ring-2 ring-text-heading ring-offset-2' : ''
                } ${c.used ? 'opacity-60' : ''}`}
              >
                {c.used && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 m-auto h-1.5 w-1.5 rounded-full bg-white"
                  />
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-text-body">
          Faded colours with a dot are already used by another category.
        </p>
        {errors.color?.message && (
          <p className="mt-1.5 text-sm text-expense-text">{errors.color.message}</p>
        )}
      </fieldset>

      <SelectField label="Icon" error={errors.icon?.message} {...register('icon')}>
        <option value="">Select an icon</option>
        {CATEGORY_ICONS.map((i) => (
          <option key={i} value={i}>
            {iconLabel(i)}
          </option>
        ))}
      </SelectField>

      <div
        className="flex items-center gap-3 rounded-card border border-border bg-page p-3"
        aria-label="Preview"
        role="group"
      >
        <span
          className="flex h-10 w-10 items-center justify-center rounded-full text-white"
          style={{ backgroundColor: previewColor }}
          data-testid="category-preview-avatar"
        >
          <CategoryIcon name={icon || 'tag'} />
        </span>
        <div>
          <p className="font-medium text-text-heading">{name.trim() || 'Category Name'}</p>
          <p className="text-xs text-text-body">{type === 'INCOME' ? 'Income' : 'Expense'}</p>
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting || (!category && !palette.data)}>
          {category ? 'Save Changes' : 'Create Category'}
        </Button>
      </div>
    </form>
  );
}

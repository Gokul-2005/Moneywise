import { z } from 'zod';
import { CATEGORY_ICONS, DEFAULT_ICON } from '../palette';

export const txnTypeSchema = z.enum(['INCOME', 'EXPENSE'], {
  required_error: 'Type is required',
  invalid_type_error: 'Type must be INCOME or EXPENSE',
});

const name = z
  .string({ required_error: 'Name is required' })
  .trim()
  .min(1, 'Name is required')
  .max(50, 'Name must be at most 50 characters');

const color = z
  .string({ required_error: 'Colour is required' })
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Colour must be like #RRGGBB')
  .transform((c) => c.toUpperCase());

// An empty selection (the form's "Select an icon" placeholder) means "use the default icon" (D10).
const icon = z.preprocess(
  (v) => (v === '' || v === null ? undefined : v),
  z
    .string()
    .refine((i) => CATEGORY_ICONS.includes(i), 'Choose an icon from the list')
    .default(DEFAULT_ICON),
);

export const createCategorySchema = z.object({ type: txnTypeSchema, name, color, icon });
export const updateCategorySchema = createCategorySchema;

/** Move everything that uses a category to another one of the same type (TC-CAT-05). */
export const reassignCategorySchema = z.object({
  toCategoryId: z.string({ required_error: 'Choose a category' }).uuid('Choose a category'),
  /** Also delete the (now unused) source category, in the same transaction. */
  deleteSource: z.boolean().optional().default(false),
});
export type ReassignCategoryInput = z.infer<typeof reassignCategorySchema>;
export interface ReassignResult {
  moved: { transactions: number; budgets: number; bills: number };
  deleted: boolean;
}

export const categoryQuerySchema = z.object({ type: txnTypeSchema.optional() });

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export interface CategoryDto {
  id: string;
  type: 'INCOME' | 'EXPENSE';
  name: string;
  color: string;
  icon: string;
  isDefault: boolean;
  transactionCount: number;
}
export interface PaletteResponse {
  colors: { hex: string; used: boolean }[];
}

import { CATEGORY_ICONS } from '@moneywise/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../../api/auth';
import * as api from '../../api/categories';
import { ICON_MAP } from '../../components/CategoryIcon';
import { apiError, renderApp, TEST_SESSION } from '../../test/utils';
import { CATS, cat } from '../../test/fixtures';

vi.mock('../../api/auth');
vi.mock('../../api/categories');
const auth = vi.mocked(authApi);
const categories = vi.mocked(api);

const PALETTE = [
  { hex: '#0D9488', used: true },
  { hex: '#F97316', used: false },
  { hex: '#D946EF', used: true },
  { hex: '#3B82F6', used: false },
];

beforeEach(() => {
  vi.resetAllMocks();
  auth.restoreSession.mockResolvedValue(TEST_SESSION);
  auth.me.mockResolvedValue(TEST_SESSION.user);
  categories.listCategories.mockResolvedValue(CATS);
  categories.getPalette.mockResolvedValue({ colors: PALETTE });
});

async function openNewCategory() {
  const user = userEvent.setup();
  renderApp('/categories');
  await screen.findByText('Food Orders');
  await user.click(screen.getByRole('button', { name: /new category/i }));
  const dialog = await screen.findByRole('dialog', { name: 'New Category' });
  return { user, dialog };
}

describe('Categories page', () => {
  it('shows income/expense counts, the Expense tab by default, and switches tabs', async () => {
    const user = userEvent.setup();
    renderApp('/categories');
    expect(await screen.findByText('Food Orders')).toBeInTheDocument();
    expect(screen.queryByText('Salary')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Expense (2)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(screen.getByRole('tab', { name: 'Income (1)' }));
    expect(screen.getByText('Salary')).toBeInTheDocument();
    expect(screen.getByText('1 transaction')).toBeInTheDocument();
  });

  it('TC-CAT-01 creates an expense category with the first unused colour and the default icon', async () => {
    const { user, dialog } = await openNewCategory();
    categories.createCategory.mockResolvedValue(cat({ id: '9', name: 'Pets' }));
    await user.type(within(dialog).getByLabelText('Name'), 'Pets');
    await user.click(within(dialog).getByRole('button', { name: 'Create Category' }));
    await waitFor(() =>
      expect(categories.createCategory).toHaveBeenCalledWith({
        type: 'EXPENSE',
        name: 'Pets',
        color: '#F97316',
        icon: 'tag',
      }),
    );
    expect(await screen.findByText('Category created')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // The list is re-fetched after the mutation.
    expect(categories.listCategories.mock.calls.length).toBeGreaterThan(1);
  });

  it('TC-CAT-02 shows a field error when the name already exists (409)', async () => {
    const { user, dialog } = await openNewCategory();
    categories.createCategory.mockRejectedValue(apiError(409, 'DUPLICATE'));
    await user.type(within(dialog).getByLabelText('Name'), 'Groceries');
    await user.click(within(dialog).getByRole('button', { name: 'Create Category' }));
    expect(
      await within(dialog).findByText('A category with this name already exists'),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true');
  });

  it('requires a name', async () => {
    const { user, dialog } = await openNewCategory();
    await user.click(within(dialog).getByRole('button', { name: 'Create Category' }));
    expect(await within(dialog).findByText('Name is required')).toBeInTheDocument();
    expect(categories.createCategory).not.toHaveBeenCalled();
  });

  it('TC-CAT-03 icon select shows a placeholder and the preview renders the icon, never the text "Tags" (D10)', async () => {
    const { user, dialog } = await openNewCategory();
    const select = within(dialog).getByLabelText('Icon') as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(within(select).getByRole('option', { name: 'Select an icon' })).toBeInTheDocument();

    const avatar = within(dialog).getByTestId('category-preview-avatar');
    expect(avatar.querySelector('svg')).not.toBeNull(); // the default "tag" icon component
    expect(within(dialog).queryByText(/tags/i)).not.toBeInTheDocument();
    expect(within(dialog).getByText('Category Name')).toBeInTheDocument();

    const before = avatar.innerHTML;
    await user.selectOptions(select, 'gift');
    expect(avatar.innerHTML).not.toBe(before);
    await user.type(within(dialog).getByLabelText('Name'), 'Presents');
    expect(within(dialog).getByText('Presents')).toBeInTheDocument();
    expect(within(dialog).queryByText(/tags/i)).not.toBeInTheDocument();
  });

  it('TC-CAT-04 colour picker lists unused colours first, flags used ones, and never offers the reserved green/red', async () => {
    const { dialog } = await openNewCategory();
    const swatches = within(dialog).getAllByRole('radio');
    expect(swatches.map((s) => s.getAttribute('aria-label'))).toEqual([
      '#F97316',
      '#3B82F6',
      '#0D9488 (in use)',
      '#D946EF (in use)',
    ]);
    expect(swatches[0]).toHaveAttribute('aria-checked', 'true'); // first unused preselected
    expect(swatches[2]).toHaveAttribute('data-used', 'true');
    const labels = swatches.map((s) => s.getAttribute('aria-label') ?? '');
    expect(labels.some((l) => l.includes('#16A34A') || l.includes('#DC2626'))).toBe(false);
  });

  it('edit: prefilled, and a colour outside the palette (default income green) is still offered', async () => {
    const user = userEvent.setup();
    renderApp('/categories');
    await user.click(await screen.findByRole('tab', { name: 'Income (1)' }));
    await user.click(screen.getByRole('button', { name: 'Edit Salary' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Category' });
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Salary');
    expect(within(dialog).getByRole('radio', { name: '#16A34A (in use)' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect((within(dialog).getByLabelText('Icon') as HTMLSelectElement).value).toBe('briefcase');
  });

  it('TC-CAT-05 a category with transactions cannot be deleted; the user is asked to reassign', async () => {
    const user = userEvent.setup();
    renderApp('/categories');
    await user.click(await screen.findByRole('button', { name: 'Delete Food Orders' }));
    const dialog = await screen.findByRole('dialog', { name: 'Category in use' });
    expect(dialog).toHaveTextContent(/2 transactions/);
    expect(dialog).toHaveTextContent(/reassign/i);
    expect(categories.deleteCategory).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('link', { name: 'View transactions' })).toHaveAttribute(
      'href',
      `/transactions?categoryId=${CATS[0]!.id}`,
    );
  });

  it('TC-CAT-05 Reassign & delete moves everything to the chosen same-type category', async () => {
    const user = userEvent.setup();
    categories.reassignCategory.mockResolvedValue({
      moved: { transactions: 2, budgets: 0, bills: 0 },
      deleted: true,
    });
    renderApp('/categories');
    await user.click(await screen.findByRole('button', { name: 'Delete Food Orders' }));
    const dialog = await screen.findByRole('dialog', { name: 'Category in use' });
    const go = within(dialog).getByRole('button', { name: 'Reassign & delete' });
    expect(go).toBeDisabled();
    const select = within(dialog).getByLabelText('Move everything to') as HTMLSelectElement;
    const names = [...select.options].map((o) => o.textContent);
    expect(names).not.toContain('Food Orders'); // not itself
    expect(names).not.toContain('Salary'); // income category: wrong type
    await user.selectOptions(select, 'Groceries');
    await user.click(go);
    await waitFor(() =>
      expect(categories.reassignCategory).toHaveBeenCalledWith(CATS[0]!.id, {
        toCategoryId: CATS[1]!.id,
        deleteSource: true,
      }),
    );
    expect(await screen.findByText(/Reassigned to "Groceries"/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('TC-CAT-05 a reassign failure stays in the dialog with the reason', async () => {
    const user = userEvent.setup();
    categories.reassignCategory.mockRejectedValue(
      apiError(409, 'CATEGORY_TYPE_MISMATCH', 'Pick a category of the same type'),
    );
    renderApp('/categories');
    await user.click(await screen.findByRole('button', { name: 'Delete Food Orders' }));
    const dialog = await screen.findByRole('dialog', { name: 'Category in use' });
    await user.selectOptions(within(dialog).getByLabelText('Move everything to'), 'Groceries');
    await user.click(within(dialog).getByRole('button', { name: 'Reassign & delete' }));
    expect(await within(dialog).findByText('Pick a category of the same type')).toBeInTheDocument();
  });

  it('TC-CAT-05 a server 409 CATEGORY_IN_USE (e.g. used by a budget) is surfaced the same way', async () => {
    const user = userEvent.setup();
    categories.deleteCategory.mockRejectedValue(
      apiError(
        409,
        'CATEGORY_IN_USE',
        'Cannot delete this category: used by 1 budget. Reassign them first.',
      ),
    );
    renderApp('/categories');
    await user.click(await screen.findByRole('button', { name: 'Delete Groceries' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('dialog', { name: 'Category in use' })).toHaveTextContent(
      /used by 1 budget/,
    );
  });

  it('TC-CAT-06 deleting an unused category asks to confirm, then removes it', async () => {
    const user = userEvent.setup();
    categories.deleteCategory.mockResolvedValue();
    renderApp('/categories');
    await user.click(await screen.findByRole('button', { name: 'Delete Groceries' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete category?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(categories.deleteCategory).toHaveBeenCalledWith(CATS[1]!.id));
    expect(await screen.findByText('"Groceries" deleted')).toBeInTheDocument();
  });

  it('every allow-listed icon has a component (no blank icons)', () => {
    for (const name of CATEGORY_ICONS) expect(ICON_MAP[name], name).toBeDefined();
  });
});

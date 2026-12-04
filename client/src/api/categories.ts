import type {
  CategoryDto,
  CreateCategoryInput,
  PaletteResponse,
  UpdateCategoryInput,
} from '@moneywise/shared';
import { api } from './client';

export async function listCategories(type?: 'INCOME' | 'EXPENSE'): Promise<CategoryDto[]> {
  const { data } = await api.get<{ data: CategoryDto[] }>('/categories', { params: { type } });
  return data.data;
}
export async function getPalette(): Promise<PaletteResponse> {
  const { data } = await api.get<PaletteResponse>('/categories/palette');
  return data;
}
export async function createCategory(input: CreateCategoryInput): Promise<CategoryDto> {
  const { data } = await api.post<CategoryDto>('/categories', input);
  return data;
}
export async function updateCategory(id: string, input: UpdateCategoryInput): Promise<CategoryDto> {
  const { data } = await api.put<CategoryDto>(`/categories/${id}`, input);
  return data;
}
export async function deleteCategory(id: string): Promise<void> {
  await api.delete(`/categories/${id}`);
}

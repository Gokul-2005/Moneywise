import type {
  BillInput,
  BillPayInput,
  BillPayResponse,
  BillPaymentDto,
  BillDto,
  BillsResponse,
  BillStatus,
} from '@moneywise/shared';
import { api } from './client';

/** Bills are always fetched whole: tab counts need every status. Tabs filter client-side. */
export async function getBills(status?: BillStatus): Promise<BillsResponse> {
  const { data } = await api.get<BillsResponse>('/bills', { params: status ? { status } : {} });
  return data;
}
export async function createBill(input: BillInput): Promise<BillDto> {
  const { data } = await api.post<BillDto>('/bills', input);
  return data;
}
export async function updateBill(id: string, input: BillInput): Promise<BillDto> {
  const { data } = await api.put<BillDto>(`/bills/${id}`, input);
  return data;
}
export async function deleteBill(id: string): Promise<void> {
  await api.delete(`/bills/${id}`);
}
export async function payBill(id: string, input: BillPayInput): Promise<BillPayResponse> {
  const { data } = await api.post<BillPayResponse>(`/bills/${id}/pay`, input);
  return data;
}
export async function getBillPayments(id: string): Promise<BillPaymentDto[]> {
  const { data } = await api.get<BillPaymentDto[]>(`/bills/${id}/payments`);
  return data;
}

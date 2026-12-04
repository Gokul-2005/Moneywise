import {
  formatDate,
  toRupees,
  type BillDto,
  type BillPaymentDto,
  type BillsResponse,
} from '@moneywise/shared';
import type * as service from './service';

export const paymentDto = (p: service.PaymentRow): BillPaymentDto => ({
  id: p.id,
  billId: p.billId,
  transactionId: p.transactionId,
  cycleDueDate: formatDate(p.cycleDueDate),
  paidOn: formatDate(p.paidOn),
  amount: toRupees(p.amountPaise),
});

/** Rupees ↔ paise happens at the API boundary (CLAUDE.md rule 1). */
export const billDto = (v: service.BillView): BillDto => ({
  id: v.bill.id,
  name: v.bill.name,
  category: v.bill.category,
  amount: toRupees(v.bill.amountPaise),
  frequency: v.bill.frequency,
  nextDueDate: formatDate(v.bill.nextDueDate),
  reminderDays: v.bill.reminderDays,
  isActive: v.bill.isActive,
  status: v.status,
  daysToDue: v.daysToDue,
  lastPayment: v.lastPayment ? paymentDto(v.lastPayment) : null,
  isPaid: v.isPaid,
});

export const billsDto = (r: service.BillsResult): BillsResponse => ({
  items: r.items.map(billDto),
  counts: r.counts,
  summary: {
    overdue: r.summary.overdue,
    dueSoon: r.summary.dueSoon,
    paidThisMonth: r.summary.paidThisMonth,
    totalUnpaid: toRupees(r.summary.totalUnpaidPaise),
  },
});

import type { BillDto } from '@moneywise/shared';
import { Modal } from '../../components/Modal';
import { formatDisplayDate, formatRupees } from '../../lib/format';
import { useBillPayments } from './hooks';

interface Props {
  bill: BillDto | null;
  onClose: () => void;
}

export function PaymentHistoryDrawer({ bill, onClose }: Props) {
  return (
    <Modal
      open={bill !== null}
      title={bill ? `${bill.name}: payment history` : 'Payment history'}
      onClose={onClose}
      placement="right"
      width="max-w-md"
    >
      {bill && <History id={bill.id} />}
    </Modal>
  );
}

function History({ id }: { id: string }) {
  const { data, isLoading, isError } = useBillPayments(id);
  if (isLoading) return <p className="text-text-body">Loading…</p>;
  if (isError || !data) {
    return (
      <p role="alert" className="text-expense-text">
        Could not load payment history.
      </p>
    );
  }
  if (data.length === 0) return <p className="text-text-body">No payments recorded yet.</p>;
  return (
    <ul className="divide-y divide-border">
      {data.map((p) => (
        <li key={p.id} className="flex items-center justify-between py-3 text-sm">
          <span>
            <span className="block font-medium text-text-heading">
              Paid {formatDisplayDate(p.paidOn)}
            </span>
            <span className="text-xs text-text-body">
              For the cycle due {formatDisplayDate(p.cycleDueDate)}
            </span>
          </span>
          <span className="font-semibold tabular-nums">{formatRupees(p.amount)}</span>
        </li>
      ))}
    </ul>
  );
}

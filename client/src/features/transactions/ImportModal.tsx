import type { ImportResult } from '@moneywise/shared';
import { useState } from 'react';
import { parseApiError } from '../../api/client';
import { Button } from '../../components/Button';
import { Modal } from '../../components/Modal';
import { useImportTransactions } from './hooks';

const MAX_BYTES = 2 * 1024 * 1024;

export function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const importer = useImportTransactions();
  const [file, setFile] = useState<File | null>(null);
  const [createMissing, setCreateMissing] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setFile(null);
    setCreateMissing(false);
    setResult(null);
    setError(null);
    onClose();
  };

  const pick = (f: File | null) => {
    setResult(null);
    if (f && f.size > MAX_BYTES) {
      setFile(null);
      setError('That file is larger than 2 MB.');
      return;
    }
    setError(null);
    setFile(f);
  };

  const submit = async () => {
    if (!file) return;
    setError(null);
    try {
      setResult(await importer.mutateAsync({ file, createMissing }));
    } catch (err) {
      const info = parseApiError(err);
      setError(info.details[0]?.message ?? info.message);
    }
  };

  return (
    <Modal open={open} title="Import Transactions" onClose={close} width="max-w-xl">
      {result ? (
        <div>
          <p role="status" className="text-text-heading">
            <strong>{result.imported}</strong> imported · <strong>{result.skipped}</strong> skipped
            · <strong>{result.failed.length}</strong> failed
          </p>
          {result.failed.length > 0 && (
            <div className="mt-4 max-h-60 overflow-auto rounded-control border border-border">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Rows that could not be imported</caption>
                <thead className="bg-page text-text-body">
                  <tr>
                    <th scope="col" className="px-3 py-2">
                      Row
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Reason
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result.failed.map((f) => (
                    <tr key={f.row} className="border-t border-border">
                      <td className="px-3 py-2 tabular-nums">{f.row}</td>
                      <td className="px-3 py-2">{f.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-6 flex justify-end">
            <Button onClick={close} data-autofocus>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-text-body">
            Upload a CSV (max 2 MB) with the columns{' '}
            <code>date,type,category,title,amount,note</code>. Dates are YYYY-MM-DD; type is income
            or expense.
          </p>
          {error && (
            <div
              role="alert"
              className="rounded-control border border-expense/30 bg-expense/5 px-3 py-2.5 text-sm text-expense-text"
            >
              {error}
            </div>
          )}
          <div>
            <label
              htmlFor="import-file"
              className="mb-1.5 block text-sm font-medium text-text-heading"
            >
              CSV file
            </label>
            <input
              id="import-file"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => pick(e.target.files?.[0] ?? null)}
              className="block w-full text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-text-heading">
            <input
              type="checkbox"
              checked={createMissing}
              onChange={(e) => setCreateMissing(e.target.checked)}
            />
            Create missing categories
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={!file || importer.isPending}>
              {importer.isPending ? 'Importing…' : 'Import'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  KeyRound,
  LogOut,
  RefreshCw,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useRef, useState } from 'react';
import * as authApi from '../../api/auth';
import { parseApiError } from '../../api/client';
import { exportBackup } from '../../api/settings';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageHeader } from '../../components/PageHeader';
import { useToast } from '../../components/Toast';
import { TypedConfirmDialog } from '../../components/TypedConfirmDialog';
import { formatDisplayDate } from '../../lib/format';
import { useAuth } from '../auth/AuthContext';
import { ChangePasswordModal } from './ChangePasswordModal';
import { useClearFinanceData, useHealth, useResetDemo, useRestore } from './hooks';

const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
const INCLUDED = [
  'Categories',
  'Transactions',
  'Budgets',
  'Bills and payments',
  'Goals and contributions',
];

function readText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

function Heading({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="text-card-title">
      {children}
    </h2>
  );
}

function BackupCard() {
  const toast = useToast();
  const restore = useRestore();
  const fileInput = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [pending, setPending] = useState<{ name: string; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const doExport = async () => {
    setExporting(true);
    try {
      const { blob, filename } = await exportBackup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Backup downloaded');
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  const pick = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setError('That file is larger than 20 MB.');
      return;
    }
    try {
      setPending({ name: file.name, text: await readText(file) });
    } catch {
      setError('That file could not be read.');
    }
  };

  const doRestore = async () => {
    if (!pending) return;
    try {
      const res = await restore.mutateAsync(pending.text);
      const n = res.restored.transactions ?? 0;
      toast.success(`Backup restored: ${n} transactions`);
      setError(null);
    } catch (err) {
      const info = parseApiError(err);
      setError(
        `${info.message}${info.details[0] ? `: ${info.details[0].field} ${info.details[0].message}` : ''}. Nothing was changed.`,
      );
    } finally {
      setPending(null);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  return (
    <Card aria-labelledby="backup-heading">
      <Heading id="backup-heading">Data Backup &amp; Restore</Heading>
      <p className="mt-1 text-sm text-text-body">A backup file includes:</p>
      <ul className="mt-2 list-disc pl-5 text-sm text-text-body">
        {INCLUDED.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button onClick={() => void doExport()} disabled={exporting}>
          <Download size={16} aria-hidden="true" />
          {exporting ? 'Preparing…' : 'Export Backup'}
        </Button>
        <Button variant="secondary" onClick={() => fileInput.current?.click()}>
          <Upload size={16} aria-hidden="true" />
          Select Backup File
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          aria-label="Backup file"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => void pick(e.target.files?.[0])}
        />
      </div>
      <p className="mt-4 flex items-start gap-2 rounded-control bg-amber-50 p-3 text-sm text-amber-900">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          Restoring replaces <strong>all</strong> of your current data. Backups from the original
          MoneyWise prototype are accepted too.
        </span>
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-expense-text">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={pending !== null}
        title="Restore backup?"
        message={
          <>
            This replaces all of your current data with the contents of{' '}
            <strong className="break-all">{pending?.name}</strong>. This cannot be undone.
          </>
        }
        confirmLabel="Restore"
        busy={restore.isPending}
        onConfirm={() => void doRestore()}
        onCancel={() => setPending(null)}
      />
    </Card>
  );
}

function DangerZone() {
  const toast = useToast();
  const clear = useClearFinanceData();
  const reset = useResetDemo();
  const [dialog, setDialog] = useState<'clear' | 'reset' | null>(null);

  const run = async (kind: 'clear' | 'reset') => {
    try {
      if (kind === 'clear') {
        await clear.mutateAsync();
        toast.success('Finance data cleared. Categories were kept.');
      } else {
        await reset.mutateAsync();
        toast.success('Demo data loaded');
      }
      setDialog(null);
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  return (
    <Card aria-labelledby="danger-heading" className="border-expense/40">
      <Heading id="danger-heading">Danger Zone</Heading>
      <div className="mt-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-text-heading">Clear Finance Data</p>
            <p className="text-sm text-text-body">
              Deletes transactions, budgets, bills, payments and goals. Categories are kept.
            </p>
          </div>
          <Button variant="danger" onClick={() => setDialog('clear')}>
            <Trash2 size={16} aria-hidden="true" />
            Clear Finance Data
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="min-w-0">
            <p className="font-medium text-text-heading">Reset to Demo Data</p>
            <p className="text-sm text-text-body">Replaces everything with the sample dataset.</p>
          </div>
          <Button variant="danger" onClick={() => setDialog('reset')}>
            <RefreshCw size={16} aria-hidden="true" />
            Reset to Demo Data
          </Button>
        </div>
      </div>
      <TypedConfirmDialog
        open={dialog === 'clear'}
        title="Clear finance data?"
        message="All transactions, budgets, bills, payments and goals will be permanently deleted. Your categories stay."
        word="DELETE"
        confirmLabel="Delete everything"
        busy={clear.isPending}
        onConfirm={() => void run('clear')}
        onCancel={() => setDialog(null)}
      />
      <TypedConfirmDialog
        open={dialog === 'reset'}
        title="Reset to demo data?"
        message="Your current data and categories will be replaced with the sample dataset."
        word="RESET"
        confirmLabel="Reset to demo"
        busy={reset.isPending}
        onConfirm={() => void run('reset')}
        onCancel={() => setDialog(null)}
      />
    </Card>
  );
}

function Status({ label, state }: { label: string; state: 'ok' | 'down' | 'checking' }) {
  const text = state === 'ok' ? 'Healthy' : state === 'down' ? 'Down' : 'Checking…';
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-text-body">{label}</dt>
      <dd
        className={`inline-flex items-center gap-1.5 font-medium ${
          state === 'ok'
            ? 'text-income-text'
            : state === 'down'
              ? 'text-expense-text'
              : 'text-text-body'
        }`}
      >
        {state === 'ok' && <CheckCircle2 size={16} aria-hidden="true" />}
        {state === 'down' && <XCircle size={16} aria-hidden="true" />}
        {text}
      </dd>
    </div>
  );
}

function HealthCard() {
  const { data, isError, isFetching, refetch } = useHealth();
  const api = isError ? 'down' : data ? 'ok' : 'checking';
  const db = isError ? 'down' : data ? data.db : 'checking';
  return (
    <Card aria-labelledby="health-heading">
      <div className="flex items-center justify-between gap-3">
        <Heading id="health-heading">System Health</Heading>
        <Button variant="secondary" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} aria-hidden="true" />
          Refresh
        </Button>
      </div>
      <dl className="mt-3 divide-y divide-border" aria-live="polite">
        <Status label="API" state={api} />
        <Status label="Database" state={db} />
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-text-body">Server date</dt>
          <dd className="font-medium text-text-heading">
            {data ? formatDisplayDate(data.today) : '—'}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

function AccountCard() {
  const { user: sessionUser, logout } = useAuth();
  // Fresh from the server (also exercises the access token + silent refresh path).
  const { data: me } = useQuery({ queryKey: ['auth', 'me'], queryFn: authApi.me });
  const user = me ?? sessionUser;
  const [changing, setChanging] = useState(false);

  return (
    <Card aria-labelledby="account-heading">
      <Heading id="account-heading">Account</Heading>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-sm text-text-body">Name</dt>
          <dd className="mt-0.5 break-words font-medium text-text-heading">{user?.name}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm text-text-body">Email</dt>
          <dd className="mt-0.5 break-all font-medium text-text-heading">{user?.email}</dd>
        </div>
      </dl>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => setChanging(true)}>
          <KeyRound size={16} aria-hidden="true" />
          Change Password
        </Button>
        <Button variant="secondary" onClick={() => void logout()}>
          <LogOut size={16} aria-hidden="true" />
          Sign Out
        </Button>
      </div>
      <ChangePasswordModal open={changing} onClose={() => setChanging(false)} />
    </Card>
  );
}

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your account and data" />
      <div className="space-y-6">
        <BackupCard />
        <DangerZone />
        <HealthCard />
        <AccountCard />
      </div>
    </>
  );
}

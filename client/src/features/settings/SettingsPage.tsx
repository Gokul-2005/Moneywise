import { useQuery } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import * as authApi from '../../api/auth';
import { Card } from '../../components/Card';
import { PageHeader } from '../../components/PageHeader';
import { useAuth } from '../auth/AuthContext';

export function SettingsPage() {
  const { user: sessionUser, logout } = useAuth();
  // Fresh from the server (also exercises the access token + silent refresh path).
  const { data: me } = useQuery({ queryKey: ['auth', 'me'], queryFn: authApi.me });
  const user = me ?? sessionUser;

  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your account and data" />

      <Card aria-labelledby="account-heading">
        <h2 id="account-heading" className="text-card-title">
          Account
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-text-body">Name</dt>
            <dd className="mt-0.5 font-medium text-text-heading">{user?.name}</dd>
          </div>
          <div>
            <dt className="text-sm text-text-body">Email</dt>
            <dd className="mt-0.5 font-medium text-text-heading">{user?.email}</dd>
          </div>
        </dl>
        <div className="mt-6">
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 rounded-control border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-text-heading hover:bg-primary-soft"
          >
            <LogOut size={16} aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </Card>
    </>
  );
}

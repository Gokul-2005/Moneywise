import { LogOut } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import { NAV_ITEMS } from '../lib/constants';
import { Logo } from './Logo';

/** Desktop sidebar, 240px (docs/05). Hidden below 768px — BottomNav takes over. */
export function Sidebar() {
  const { user, logout } = useAuth();

  return (
    <aside
      aria-label="Sidebar"
      className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r border-border bg-surface md:flex"
    >
      <div className="px-5 py-5">
        <Logo />
      </div>

      <nav aria-label="Main menu" className="flex-1 px-3">
        <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-text-body">
          Menu
        </p>
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary text-white'
                      : 'text-text-body hover:bg-primary-soft hover:text-primary'
                  }`
                }
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex items-center gap-3 border-t border-border px-4 py-4">
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-sm font-semibold text-text-heading"
            data-testid="sidebar-user-name"
          >
            {user?.name}
          </p>
          <p className="truncate text-xs text-text-body">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Sign out"
          title="Sign out"
          className="rounded-control p-2 text-text-body hover:bg-primary-soft hover:text-primary"
        >
          <LogOut size={18} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

import { MoreHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { BOTTOM_NAV_MORE, BOTTOM_NAV_PRIMARY } from '../lib/constants';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex flex-1 flex-col items-center gap-0.5 px-1 py-2 text-xs font-medium ${
    isActive ? 'text-primary' : 'text-text-body'
  }`;

/** Mobile navigation (< 768px): 4 items + More → Categories / Goals / Settings (docs/05). */
export function BottomNav() {
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();
  const moreActive = BOTTOM_NAV_MORE.some((i) => pathname.startsWith(i.to));

  // Close the sheet on navigation and on Esc.
  useEffect(() => setMoreOpen(false), [pathname]);
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMoreOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  return (
    <nav
      aria-label="Bottom navigation"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface md:hidden"
    >
      {moreOpen && (
        <ul
          id="more-menu"
          className="absolute bottom-full right-2 mb-2 w-48 rounded-card border border-border bg-surface p-1 shadow-lg"
        >
          {BOTTOM_NAV_MORE.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium ${
                    isActive ? 'bg-primary text-white' : 'text-text-body hover:bg-primary-soft'
                  }`
                }
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      )}
      <div className="flex">
        {BOTTOM_NAV_PRIMARY.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={linkClass}>
            <Icon size={20} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen((o) => !o)}
          aria-expanded={moreOpen}
          aria-controls="more-menu"
          className={`flex flex-1 flex-col items-center gap-0.5 px-1 py-2 text-xs font-medium ${
            moreActive || moreOpen ? 'text-primary' : 'text-text-body'
          }`}
        >
          <MoreHorizontal size={20} aria-hidden="true" />
          More
        </button>
      </div>
    </nav>
  );
}

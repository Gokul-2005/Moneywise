import {
  ArrowLeftRight,
  LayoutDashboard,
  Receipt,
  Settings,
  Tags,
  Target,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

/** The 7 MENU items, in sidebar order (docs/05). */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/categories', label: 'Categories', icon: Tags },
  { to: '/budget', label: 'Budget', icon: Wallet },
  { to: '/bills', label: 'Bills', icon: Receipt },
  { to: '/goals', label: 'Goals', icon: Target },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const byPath = (paths: string[]) => NAV_ITEMS.filter((i) => paths.includes(i.to));

/** Bottom nav (< 768px): 4 direct items + "More" (docs/05). */
export const BOTTOM_NAV_PRIMARY = byPath(['/', '/transactions', '/budget', '/bills']);
export const BOTTOM_NAV_MORE = byPath(['/categories', '/goals', '/settings']);

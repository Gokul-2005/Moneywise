import { Wallet } from 'lucide-react';

export function LogoTile({ size = 40 }: { size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-control bg-primary text-white"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Wallet size={Math.round(size * 0.55)} />
    </span>
  );
}

/** Logo tile + "MoneyWise / Personal Finance" (docs/05 sidebar header). */
export function Logo() {
  return (
    <div className="flex items-center gap-3">
      <LogoTile />
      <div className="leading-tight">
        <div className="text-base font-bold text-text-heading">MoneyWise</div>
        <div className="text-xs text-text-body">Personal Finance</div>
      </div>
    </div>
  );
}

interface Props {
  /** Percent used; may exceed 100 (the bar simply fills). */
  pct: number;
  color: string;
  label: string;
  height?: number;
}

export function ProgressBar({ pct, color, label, height = 8 }: Props) {
  const width = Math.max(0, Math.min(100, pct));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.min(pct, 100))}
      className="w-full overflow-hidden rounded-full bg-slate-100"
      style={{ height }}
    >
      <div className="h-full rounded-full" style={{ width: `${width}%`, backgroundColor: color }} />
    </div>
  );
}
